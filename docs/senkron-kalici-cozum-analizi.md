# Senkron — Kalıcı Çözüm Analizi (çok kullanıcılı Atletron)

> **Durum:** Kararlar alındı (D1–D4, D6) · S0, S1, S2, S3 (S3a + S3b), S4, S5, S6 tamam · S7 (pilot) hazır, uygulanması sahipte: [`pilot-yonergesi.md`](pilot-yonergesi.md) · yedekler açık · **Tarih:** 2026-12-09
> İlgili belgeler: [`senkron-gecis-plani.md`](senkron-gecis-plani.md) (kayıt bazlı yapıya geçiş, Faz 0–7),
> [`senkron-hiz-plani.md`](senkron-hiz-plani.md) (R0–R6), [`veri-modeli.md`](veri-modeli.md).
> Bu belge kod okumasına dayanır; her bulgu dosya ve satırla gösterilir. Uygulama ilerlemesi en alttaki **İlerleme** bölümünde.

---

## 1. Hedef: "kusursuz" neyi garanti etmeli

Dağıtık bir sistemde "hiç çakışma olmaması" mümkün değil; mümkün olan, her çakışmanın **önceden
bilinen, kayıpsız ve görünür** bir sonuca varması. Bu analizde "kusursuz senkron" şu yedi garanti demek:

| # | Garanti | Ölçüt |
|---|---|---|
| G1 | **Sessiz kayıp yok.** Onaylanmış bir düzenleme ya son değer olarak durur ya da başka bir kişinin *daha sonraki* düzenlemesiyle (kim olduğu görünür biçimde) ezilir | N istemcili rastgele testte 0 kayıp |
| G2 | **Yakınsama.** Bütün cihazlar, düzenleme durunca birkaç saniye içinde aynı veriyi görür | Aynı test: bütün istemcilerde aynı belge kümesi |
| G3 | **Kişiler birbirini engellemez.** Farklı kayıtlar ya da aynı kaydın farklı alanları üzerinde aynı anda çalışmak çakışma üretmez | Alan düzeyinde yazım |
| G4 | **Çevrimdışı çalışır.** Bağlantı yokken yapılan düzenleme, bağlantı gelince G1–G3'e uyarak yerine oturur | `disableNetwork` senaryoları |
| G5 | **Silme geri alınabilir.** Yanlış silme, düzenleme ile silmenin çakışması ya da bir yazılım hatası veriyi kalıcı olarak götürmez | Çöp kutusu + sunucu tarafı yedek |
| G6 | **Maliyet değişiklik kadar.** Bir düzenlemenin cihazdaki ve ağdaki maliyeti hesabın boyutuna değil, değişen kayda bağlı | `tools/sync-bench.js`: düzenleme başına iş sabit |
| G7 | **Sürüm farkı veriyi bozamaz.** Eski bir sürümle açık kalmış bir sekme yeni biçimdeki veriye zarar veremez | Sürüm kapısı |

---

## 2. Mevcut yapı (ayrıntılı)

### 2.1 Uygulama veriyi nasıl tutuyor ve değiştiriyor

- Hesabın bütün verisi tek bir React durumu: `const[data,setDataRaw]=useState(…)` (`src/app/690-app.jsx:3`).
  Senkron kancası bu durumu alır: `useCloudSync(data,setDataRaw)` (`690:5`).
- **Bütün yazımlar tek bir noktadan geçiyor:** `setData` (`690:19`, salt okunurken engeller) ve onun
  üstündeki `updateTeam(id, upd)` (`690:260`). `updAth` üç ayrı yerde aynı biçimde `updateTeam` üstüne
  kurulmuş (`340:786`, `428:571`, `430:268`). Kodda **70 `setData`, 33 `updateTeam`, 31 `updAth`**
  çağrısı var (29 dosya).
- Kendiliğinden yazan yerler: Polar, sporcu detayı ve uygulama kökündeki `useEffect`'ler, ayrıca iki "gelen
  kutusu" (`CheckinInbox` `670:593`, `LiftInbox` `675:286`): Firestore'daki gönderimleri dinleyip sporcunun
  `srpeLog` / `wellness` / `liftLog` dizilerine istemcide işliyorlar. **Açık olan her koç cihazı aynı işi yapıyor.**
- Kimlikler `uid()` ile üretiliyor: zaman damgası + 4 rastgele karakter (`030:42`).
- Firestore'un çevrimdışı önbelleği açık (`00-head.html:132`, `enablePersistence({synchronizeTabs:true})`,
  SDK 10.12.2 compat).

### 2.2 Eski senkron (v1) — bugün bütün hesaplar bunda

`440-sync-infra-chunking-merge.jsx` + `450-use-cloud-sync.jsx` (~2.550 satır):

1. Her değişiklikte durumun tamamı `JSON.stringify` edilir, içeriğe göre parçalanır (`splitChunks`, Web Worker),
   parçalar `kullanici_verileri/<uid>_<hash>`'e, manifest `kullanici_verileri/<uid>`'e yazılır.
2. Diğer cihaz manifesti dinler, parçaları birleştirir ve ekrandakiyle **uygulamanın kendi** üç yönlü
   birleştirmesiyle (`merge3` `440:495`, `mergeCloud` `440:576`) birleştirir. Aynı alanda gerçek çakışmada kazananı
   cihaz saatinden sunucu saatine çevrilmiş bir tahmin belirler (`srvStamp`, `skew`, `450:594–606`).
3. Bu yapının ürettiği kayıplara karşı katman katman koruma eklenmiş: toplu seans kaybını geri koyan
   `guardSessions` (`440:677`), yedekten seans geri alma, günlük bulut yedeği (`cloudSnapshotDaily`, istemciden),
   yerel emniyet kopyası (localStorage, 3,5 MB), takılan yazımı bırakma, bağlantıyı yeniden açma, sessizlik
   sınavı, kör yazım tespiti… (`450` içindeki zaman aşımı sabitleri `440:62–77`).
4. Paylaşım yok: ana veri yalnızca sahibinin. Bugün "birden fazla kullanıcı" ancak **aynı hesaba şifre paylaşarak**
   mümkün; bu da v1'in en zayıf olduğu durum (aynı dev JSON'u birden çok cihaz yazar).

**Sonuç:** v1, çok kullanıcılı kullanım için düzeltilebilir bir yapı değil. Sorun bir hata değil, modelin kendisi:
bütün hesap tek bir değer ve çakışmayı uygulama tahmin ederek çözüyor.

### 2.3 Yeni yapı (v2) — kodda hazır, pilot düğmesinin arkasında

`455-store-v2.jsx` + `468-store-map.jsx` (~1.170 satır), kurallar `firestore.rules → workspaces/**`:

- **Belge modeli doğru ve sağlam.** Bir kayıt bir belge (`veri-modeli.md`); takım başına düz koleksiyonlar
  (sessions, athletes, tests, logs…); günlük kayıtlar ay kovasında kimlikli anahtarla; belge içindeki listeler
  anahtarlı (`_kl`), sıra kesirli (`_o`); her yazım `_at` (sunucu saati) + `_by` (yazan) taşıyor; biçim numarası
  (`_fmt`) daha yeni biçimi gören eski sürümü durduruyor.
- **Çok kullanıcı altyapısı hazır:** çalışma alanı, üyelik ve roller (sahip, yönetici, antrenör, izleyici),
  takım bazlı erişim, davet linki (`469-team-access.jsx`), kural testleri emulator'de.
- **Taşıma aracı hazır:** `smMigrate` (ön kontrol, yazım, sunucudan geri okuyup birebir doğrulama, eski yapıya
  iyimser kilit).

Ama cihazdaki **uyumluluk katmanı** v1'in varsayımını sürdürüyor. Döngü (`smController`, `468:743`):

```
GİDEN  : ekran setData → React render → useEffect([data]) → changed()      (455:124)
         → getData() → smToDocs(BÜTÜN veri) → smDiff(BÜTÜN belgeler) → smWrite
GELEN  : smListen (takım başına 10 dinleyici) → onDocs(BÜTÜN belge kopyası)
         → metaSkip / echoSkip / staleEcho kontrolleri
         → ekranda gönderilmemiş düzenleme varsa yine smToDocs+smDiff, smApply
         → fromDocs = migrate(smFromDocs(BÜTÜN belgeler))                    (468:912)
         → smCanon(bütün veri) karşılaştırması → apply → React kuyruğunda sırada
           düzenleme varsa rebase (yine smToDocs ×2 + smDiff)
```

Hız planı bu döngünün yan etkilerini tek tek kapatıyor: `metaSkip`, `echoSkip`, `pipeWrite`, `staleEcho`
(R2), ezberli eşleme ve `incMap` + `reconcile` (R3), yeniden tabanlama (#801). Hepsi varsayılan kapalı ve
gölgede. Ölçüm: 6,3 MB'lık hesapta tek bir test değeri için gönderim ~680 ms, yankı ~470 ms (R0 temel çizgisi);
R3a ezberiyle gönderim 11–19 ms'ye iniyor, gelen taraf hâlâ tam kurulum.

Durum: geçiş planında Faz 4 (pilot) yapılmadı. v2 yalnızca `?v2pilot=1` ile açılan düğmeyle etkinleşiyor;
aynı pencerede sahip "Eski senkrona dön" ile geri döner. Pilot yönergesi: [`pilot-yonergesi.md`](pilot-yonergesi.md).

### 2.4 Yan koleksiyonlar ve sunucu

`checkins`, `lift_logs`, `rpe_reports`, `wellness_alerts`, `alert_roster`, `staff_members`, `polar_*`, `ai_*`
ana veriden ayrı; `coachUid` + `teamId` + `athleteId` ile bağlanıyor (kimlikler korunduğu için v2'de değişmeden
çalışır). Cloud Functions: `processCheckins` (sahiplenme damgasıyla tek işleme, `functions/claim.js`),
`wellnessAlert`, Polar, AI, hesap silme. **Sunucu ana veriye (ne `kullanici_verileri` ne `workspaces`) yazmıyor**:
gönderimi sporcunun kaydına dönüştürmek istemcinin işi. Depoda zamanlanmış Firestore dışa aktarımı ya da
point-in-time recovery ayarı görünmüyor; bulut yedeği istemciden, günde bir, sahip açıkken alınıyor (`450:1504`).

---

## 3. Kök neden analizi — bulgular

| # | Bulgu | Kanıt | Hangi garantiyi bozuyor |
|---|---|---|---|
| **K1** | **Yazım niyetten değil, durum farkından türetiliyor.** Senkron "kullanıcı ne yaptı?" sorusunu bilmiyor; bütün veriyi belgelere çevirip önceki hâlle karşılaştırarak tahmin ediyor. Maliyet hesapla orantılı | `468:807–820` (`flush`), hız planı §1 ölçümü | G6 |
| **K2** | **Durum farkı = bir ekran hatası toplu silmeye dönüşebilir.** Bir bileşen yanlışlıkla bir sporcu listesini kısaltırsa `smDiff` her eksik belge için `delete` üretir. v1'deki `guardSessions` benzeri bir sigorta v2'de yok | `468:518`; `455`/`468`'de `guardSessions` yok | G1, G5 |
| **K3** | **İki doğruluk kaynağı.** Ekrandaki React durumu ve Firestore'un yerel önbelleği ayrı ayrı yaşıyor; ikisini her olayda birbirine uydurmak gerekiyor. Yankı, geri gitme ve sessiz olay sorunlarının tamamı bu ikilikten geliyor | R2 bayraklarının hepsi; `468:843–925` | G1, G2 |
| **K4** | **Yazım render'dan sonra gidiyor.** `setData` React kuyruğuna girer, yazım ancak render sonrası `useEffect`'te hesaplanır. Arada gelen Firestore olayı sıradaki düzenlemeyi silebiliyordu (#801 bunu yeniden tabanlamayla yamaladı) | `455:124`, `455` → `apply` + `rebase` | G1 |
| **K5** | **Gelen tarafta tam yeniden kurulum + `migrate`.** Her değişiklikte bütün veri belgelerden kuruluyor ve `migrate`'ten geçiyor. İki sürüm `migrate`'te farklı normalize ederse, iki cihaz birbirinin yazdığını "düzeltip" geri yazabilir. `_fmt` belge biçimini korur, `migrate` farkını korumaz | `468:912`, `070:288` | G6, G7 |
| **K6** | **Kişiye ait görünüm durumu paylaşılan belgede.** Seçili sezon (`team.activeSeasonId`) takım verisinin parçası ve v2'de sezon belgesindeki `_active` işaretine dönüşüyor: bir antrenör sezon değiştirince **herkesin ekranında** sezon değişir | `170:352`, `180:877`, `468:285–290` | G3 |
| **K7** | **Sert silme; düzenleme–silme çakışmasında düzenleme düşer.** Geçiş planı §3.3 yumuşak silme öngörüyordu; kodda `op:'delete'` belgeyi kaldırıyor, öbür cihazın düzenlemesi `not-found` ile reddediliyor ve yalnızca bir not gösteriliyor | `468:518`, `468:579–604` | G1, G5 |
| **K8** | **Bölünemeyen dizi sessizce bütün değer olarak kalıyor.** Kimliksiz ya da tekrarlanan kimlikli eleman taşıyan dizi tek alan olarak yazılıyor; o alanda iki kişinin düzenlemesi birbirini ezer. Bunu yalnızca elle açılan ön kontrol raporu gösteriyor | `veri-modeli.md` §1.3, `smPreflightReport` | G1, G3 |
| **K9** | **İçe aktarım istemcide ve her cihazda.** Check-in ve lift gönderimlerini sporcu kaydına her açık koç cihazı ayrı ayrı yazıyor. v2'de anahtar `k_<id>` olduğu için sonuç aynı ama yazımlar tekrarlanıyor, temizlik (gönderimi silme) cihazlar arasında yarışıyor ve kulüp yöneticileri bu akışı hiç görmüyor (Faz 5c açık) | `670:593–645`, `675:286–320` | G2, G3 |
| **K10** | **Kimlik çakışması olasılığı.** `uid()` aynı milisaniyede iki cihazda 36⁴ ≈ 1,7 milyon seçenekten birini üretiyor. Düşük ama sıfır değil; çakışma = iki kayıt tek belgede birleşir | `030:42` | G1 |
| **K11** | **Sürüm kapısı yok.** Service worker önbelleğindeki eski bir sürüm, `_fmt` aynı kaldığı sürece eski davranışıyla yazmaya devam eder | `_fmt` var, "en düşük istemci sürümü" yok | G7 |
| **K12** | **Sunucu tarafı yedek yok.** Tek bulut yedeği istemciden ve günde bir; uygulama açılmayan günlerde alınmıyor, v2'de yalnızca sahip alıyor | `450:1490–1510` | G5 |

**Özet teşhis.** Belge modeli (v2) doğru yerde; sorun, veriyi Firestore'a götüren ve geri getiren katmanın
"bütün hesap tek bir değer, fark sonradan hesaplanır" varsayımını korumasında. K1–K5 bu varsayımın doğrudan
sonucu; R2–R3'teki her bayrak bu varsayımın bir yan etkisini kapatıyor. K6–K12 ise varsayımdan bağımsız, çok
kullanıcıya geçmeden kapanması gereken ayrı açıklar.

---

## 4. Yöntemlerin karşılaştırılması

| Yöntem | Ne demek | Kayıp riski | Çok kullanıcı | Çevrimdışı | Hız (G6) | Geçiş maliyeti | Değerlendirme |
|---|---|---|---|---|---|---|---|
| **Y1** v1 + yeni yamalar | Tek JSON, `merge3`, korumalar | Yüksek (tahmine dayalı birleştirme) | Yok (şifre paylaşımı) | Kısmi | Kötü (O(hesap) metin) | — | ❌ Model sınırına dayanmış |
| **Y2** v2 + durum farkı + R2–R5 | Bugünkü yol: belgeler doğru, katman bütün veriyi karşılaştırır | Orta (K2, K4, K5 açık kalır) | Var | Var | R3a ile giden iyi, gelen kötü | Düşük (kod var) | ⚠️ Çalışır ama her yeni ekran yeni uç durum; karmaşıklık kalıcı |
| **Y3** v2 + **niyet anında yazım** + **Firestore tek kaynak** + **artımlı okuma** | Değişiklik olduğu anda, kapsamı bilinerek yazılır; ekran Firestore'un yerel görünümünü izler | Düşük (çakışmayı Firestore alan düzeyinde çözer, uygulama tahmin etmez) | Var | Var (Firestore önbelleği) | İyi (değişen kadar) | Orta (yazım noktası tek, ekranlar değişmez) | ✅ **Önerilen** |
| **Y4** CRDT (Yjs, Automerge) | Her alan çakışmasız birleşen veri tipi | Çok düşük | Var | Çok iyi | Orta (CRDT geçmişi büyür) | Çok yüksek: veri modeli, kurallar, Cloud Functions, check-in hepsi yeniden | ❌ İhtiyacın ötesinde: aynı metni aynı anda yazmak kapsam dışı (K6 kararı: son yazan kazanır) |
| **Y5** Hazır senkron motoru (PowerSync, ElectricSQL, Replicache/Zero, InstantDB…) | Postgres + istemci tarafı yerel veritabanı | Düşük | Var | Çok iyi | İyi | Çok yüksek: Firestore'dan çıkış, kurallar → sunucu yetkisi, bütün entegrasyonlar | ❌ Firestore zaten çevrimdışı + gerçek zamanlı + alan düzeyinde son yazan kazanır veriyor |
| **Y6** Sunucu otoriteli (her yazım bir Cloud Function) | İstemci yalnızca istek atar | Düşük | Var | **Yok** | Kötü (her tuşta ağ gecikmesi) | Yüksek | ❌ Sahada (salon, saha kenarı) çevrimdışı şart |

**Neden Y3:** Kalıcı çözümün ölçütü "senkron kodunun neyi bilmek zorunda olduğu". Y2'de katman, ekranın ne
yaptığını bütün veriyi karşılaştırarak *tahmin eder* ve Firestore'un zaten yaptığı işleri (yerel yazımı anında
gösterme, kendi yankısını ayırt etme, yazım sırası, çevrimdışı kuyruk) bir kez daha yapar. Y3'te katman ne
olduğunu *bilir* (hangi takım, hangi sporcu, hangi alan) ve geri kalanını Firestore'a bırakır. Belge modeli,
kurallar, taşıma aracı, eşleme fonksiyonları ve testler aynen kullanılır; değişen yalnızca katmanın iki ucu.

Y3 tek başına yetmez: K6–K12'yi kapatan **tamamlayıcı yöntemler** (§5.4–5.9) de gerekli.

---

## 5. Önerilen mimari (Y3 + tamamlayıcılar)

### 5.1 Veri modeli

`veri-modeli.md`'deki v2 modeli olduğu gibi kalır. Üç ek:

1. **Yumuşak silme alanı** (`_del: serverTimestamp`, `_delBy: uid`, `_delG`: silme grubu) takım, sporcu, seans, test, sakatlık, ölçüm
   ve kütüphane belgelerinde (§5.4).
2. **Kişiye ait görünüm durumu paylaşılan belgeden çıkar** (§5.5).
3. Yeni kimlikler `crypto.randomUUID()` ile (eski kimlikler aynen kalır; K3 kararı bozulmaz).

### 5.2 Yazım yolu: niyet anında, kapsamı bilinerek

**(a) Veri React'ın dışında bir depoda.** `data` bir dış depoda durur (küçük bir `createStore`: `get()`,
`update(fn)`, `subscribe()`); ekranlar `useSyncExternalStore` ile okur. `setData(fn)` artık `fn`'i **o anda**
depodaki en güncel veriye uygular. Bu, K4'ü kökünden kapatır: React kuyruğunda bekleyen düzenleme diye bir şey
kalmaz, yeniden tabanlamaya gerek kalmaz. Bütün yazımlar zaten `setDataRaw`'dan geçtiği için (`690:3–19`) değişiklik
tek noktada; ekranlar değişmez.

**(b) Kapsamlı fark.** Yazım fonksiyonları neyin değiştiğini zaten biliyor; bu bilgi katmana iletilir:

| Çağrı | Kapsam | Karşılaştırılan |
|---|---|---|
| `updAth(id, upd)` | tek sporcu | o sporcunun belgeleri (profil, testler, sakatlıklar, ölçümler, takvimi, log kovaları) |
| `updateTeam(id, upd)` | tek takım | o takımın belgeleri |
| `setData(fn)` (genel) | hesap | bütün belgeler (ezberli, R3a) + toplu silme sigortası |
| Sık yollar (sonra) | tek belge / alan | doğrudan işlem: `ops.sessionPatch(t, s, {name})` → `update(path, {name})` |

Kapsam içi eşleme mevcut `smToDocs` / `smDiff` ile yapılır (yalnızca bir takım ya da sporcu için). Doğruluğu
mevcut gölge altyapısı sınar: kapsamlı farkın ürettiği yazımlar tam farkla aynı mı (bayrak kapalıyken gölgede).

**(c) Yazım beklemeden Firestore'a verilir.** `batch.commit()` sonucu beklenmez; Firestore yazımı yerel
önbelleğe anında işler ve sırasını korur (bugünkü `pipeWrite`'ın varsayılan hâli). Hata yalnızca reddedilen
belgeler için ele alınır.

**(d) Toplu silme sigortası.** Niyeti bilinmeyen yoldan (genel `setData`) tek seferde bir eşiğin üstünde
belge silinecekse yazım durur, senkron günlüğüne yazılır, kullanıcıya sorulur. Açık "sil" işlemleri bu
sigortadan geçmez.

### 5.3 Okuma yolu: belge başına tek kural, artımlı yama

Firestore'un yerel görünümü = sunucudaki son belge + bu cihazın onaylanmamış yazımları (alan düzeyinde üst
üste). `metadata.hasPendingWrites` belge başına doğru bilgi verir. Bundan çıkan kural:

- **Bekleyen yazım taşıyan belge** (`hasPendingWrites = true`): ekrana konmaz. İçindeki bütün yerel düzenlemeler
  zaten ekranda; başka kişinin aynı belgedeki değişikliği onay gelince (genelde < 1 sn) gelir.
- **Bekleyen yazımı olmayan belge**: sunucunun gerçeğidir; ekrana konur. Bu cihazın o belgeye yazdığı her şey
  ya içindedir ya da daha yenisiyle ezilmiştir.
- Konurken yalnızca o belgenin ait olduğu dal (takım → sporcu → kayıt) yeniden kurulur; geri kalan veri aynı
  nesne olarak kalır. `migrate` yalnızca değişen dala uygulanır ve **asla kendiliğinden yazıma dönüşmez**:
  okurken yapılan normalleştirme farkı buluta geri yazılmaz (K5'teki sürüm ping-pong'unu kapatır).

Bu kural tek başına `metaSkip`, `echoSkip`, `staleEcho`, `pipeWrite` ve `rebase`'in yerini alır; hepsi
silinebilir. Maliyet, değişen belge sayısıyla orantılı (G6).

### 5.4 Silme: yumuşak silme + çöp kutusu + sigorta

- Silme `update({_del, _delBy})`; okurken `_del`'li kayıt listede görünmez. Ayarlar'da "Çöp kutusu" (30 gün,
  geri al düğmesi). 30 günü geçenleri zamanlanmış bir Cloud Function kalıcı siler.
- Düzenleme–silme çakışması: düzenleme reddedilmez, çöpteki kayda işlenir; geri alınınca son hâliyle döner (K7).
- Toplu silme sigortası (§5.2d) yazılım hatalarını yakalar (K2).

### 5.5 Kişiye ait durum

Seçili takım zaten cihazda (`stripDeviceOnly`). Aynısı **seçili sezon** için yapılır: `activeSeasonId`
kullanıcının tercihine (`users/{uid}/prefs/{ws}` ya da cihaz) taşınır; takım belgesinde yalnızca "varsayılan
sezon" kalır. v2 modelinde bütün sezonların seansları zaten `_season` alanıyla aynı koleksiyonda; "park etme"
(`seasonData` ↔ `days`) katmanda okunurken kurulur, sezon değiştirmek hiçbir şey yazmaz (K6).

### 5.6 Sunucu tarafı içe aktarım

`processCheckins` ve tetikleyici, sRPE / wellness / lift gönderimini doğrudan
`workspaces/{ws}/teams/{t}/logs/{athleteId}_{YYYY-MM}` belgesine `k_<gönderimKimliği>` anahtarıyla yazar
(Admin SDK, sahiplenme damgasıyla zaten tek işleme). `CheckinInbox` ve `LiftInbox` kalkar. Böylece içe
aktarım uygulama kapalıyken de olur, tekrarlanmaz ve kulüp yöneticileri de görür (K9, Faz 5c).

### 5.7 Sürüm kapısı

`config/sync.minBuild`: uygulamanın derleme numarası bunun altındaysa yazım durur, "Güncelleme var, yenile"
gösterilir (okuma sürer). Biçim değiştiren her PR bu sayıyı yükseltir (K11).

### 5.8 Sunucu tarafı güvenlik ağı

- Firestore **point-in-time recovery** (son 7 gün, dakika hassasiyetinde geri dönüş) açılır.
- Zamanlanmış **yönetilen dışa aktarım** (günlük, Cloud Storage'a, 30 gün saklama). İstemcinin günlük yedeği
  ek kopya olarak kalabilir (K12).
- Her belgede `_at` / `_by` zaten var: arayüzde "son değiştiren: X, 2 dk önce" gösterilebilir (aynı alanda son
  yazan kazandığında kimin kazandığı görünür, G1).

### 5.9 Test: garantileri otomatik kanıtlamak

Emulator'de (mevcut `rules-test/` altyapısı) **N istemcili rastgele senaryo testi**, CI'da:

- 3–5 istemci, rastgele düzenleme / ekleme / silme / geri alma; rastgele anlarda `disableNetwork` / `enableNetwork`.
- Değişmezler: (1) bütün istemciler sonunda aynı belge kümesini görür (G2); (2) onaylanan her yazım ya son değerdir
  ya da daha sonraki bir yazımla ezilmiştir (G1); (3) silinen her kayıt çöp kutusunda durur (G5); (4) düzenleme
  başına iş bütçesi aşılmaz (G6).
- Mevcut `store-map-equiv-test.js`, `store-io.test.js`, `v2-e2e-test.js` ve `sync-loop-test.js` korunur.

### 5.10 Garantiler tablosu (hedef davranış)

| Durum | Davranış |
|---|---|
| İki kişi farklı kayıtları düzenler | İkisi de kalır |
| İki kişi aynı kaydın farklı alanlarını düzenler | İkisi de kalır (alan düzeyinde `update`) |
| İki kişi aynı alanı düzenler | Sunucuya son ulaşan kazanır; "son değiştiren" görünür |
| Biri siler, öbürü düzenler | Kayıt çöpte, düzenleme üzerinde; geri alınabilir |
| İki kişi aynı listeye aynı anda kayıt ekler | İkisi de kalır (anahtarlı liste / ayrı belge) |
| Çevrimdışı 10 düzenleme, sonra bağlantı | Firestore kuyruğu sırayla gönderir; yukarıdaki kurallar |
| Ekran hatası 30 sporcuyu listeden düşürür | Toplu silme sigortası durdurur, günlüğe yazar |
| Eski sürüm açık kalmış sekme | Yazamaz, "yenile" der |
| Sezon değiştirme | Hiçbir şey yazmaz, yalnızca o kişinin görünümü değişir |
| Check-in gönderimi, uygulama kapalı | Sunucu sporcunun kaydına bir kez yazar |
| Yanlışlıkla toplu kayıp fark edildi | Çöp kutusu; değilse point-in-time recovery |

---

## 6. Geçiş planı

Her adım tek PR (gerekirse birkaç küçük PR), bayrak arkasında ve gölgede, kendi çıkış ölçütüyle. Mevcut
planların kuralları (hız planı G1–G8) geçerli. Önce bütün hesaplar için zararsız olanlar, sonra v2'ye özgü olanlar.

| Adım | İş | Çıkış ölçütü |
|---|---|---|
| **S0** Ön koşullar | Point-in-time recovery + günlük dışa aktarım (Console / `gcloud`, kod dışı); sürüm kapısı (`minBuild`); `crypto.randomUUID`; seçili sezonun kişiye taşınması | Kapı emulator'de sınandı; sezon değiştirmek v2 testinde 0 yazım |
| **S1** Dış depo | `data` React dışındaki depoya; `setData(fn)` anında uygulanır; ekranlar `useSyncExternalStore` ile okur. v1 ve v2 ikisi de kullanır | smoke-test önce/sonra aynı; sync-loop-test temiz; v2 e2e yeşil |
| **S2** Kapsamlı yazım (v2) | `updAth` / `updateTeam` kapsamı katmana iletilir; kapsam içi fark; yazım beklemeden; toplu silme sigortası. Gölge: kapsamlı fark ≡ tam fark | Gölgede 0 fark (eşdeğerlik testi + gerçek kullanım); düzenleme başına iş sabit |
| **S3** Belge başına okuma (v2) | §5.3 kuralı + artımlı dal yaması; `migrate` yazıma dönüşmez. Gölge: artımlı ≡ tam kurulum | Gölgede 0 fark; yankı ≤ 5 ms (büyük hesap) |
| **S4** Yumuşak silme | `_del`, çöp kutusu ekranı, 30 gün sonra silen zamanlanmış fonksiyon; kurallarda `_del` yalnızca yazma yetkisi olanlara | Düzenleme–silme senaryosu kayıpsız (emulator) |
| **S5** Sunucu tarafı içe aktarım | Check-in / lift → `logs` doğrudan sunucudan; gelen kutuları kalkar; yöneticiler kapsanır (Faz 5c) | İki koç cihazı açıkken gönderim bir kez; uygulama kapalıyken de işlenir |
| **S6** N istemcili test | §5.9, CI'da | 3 tekrar kararlı yeşil |
| **S7** Pilot | Geçiş planı Faz 4: test hesabı → sahibin hesabı (yedek sonrası) → 1 hafta → ikinci kullanıcı davetle (Faz 5b hazır) | 1 hafta kayıp ve takılma yok; §8.3 elle deneme listesi tamam |
| **S8** Herkese açılış ve temizlik | Faz 6: taşıma herkese (sahip onayıyla); 30 gün sonra v1 kodu (`440`/`450`'nin parçalama, birleştirme, saat düzeltme kısımları) ve R2 bayrakları, `rebase`, `reconcile` silinir | Bütün aktif hesaplar v2'de; v1 kodu yok |

**Mevcut planlarla ilişki.** Geçiş planının Faz 4–6'sı aynen kalır (S7–S8). Hız planında R3b'nin açılışı ve R4
bu yöntemle yer değiştirir: S2 giden tarafı ezber yerine kapsamla çözer, S3 gelen tarafı belge başına kuralla
çözer. R2 bayrakları S3 yayına çıkınca gereksizleşir. Taşıma aracı, eşleme fonksiyonları, kurallar ve testler
olduğu gibi kullanılır.

**Sıra mantığı.** S0 ve S1 her iki senkronda da zararsız ve tek başına değerli. S2–S6 yalnızca v2'yi etkiler
(bugün kimse v2'de değil), bu yüzden risksiz geliştirilip pilottan önce kanıtlanabilir. Pilot (S7) ancak
bunlar yeşilken başlar.

---

## 7. Riskler

| Risk | Önlem |
|---|---|
| Bir ekran veriyi yerinde değiştirir (`push`, doğrudan atama), kapsamlı fark göremez | Dış depo geliştirme modunda veriyi dondurur (`Object.freeze`), hata hemen görünür; gölge karşılaştırması; boşta tam uzlaşma S8'e kadar açık |
| Kapsam yanlış bildirilir (ör. `updateTeam` başka takımın verisine dokunur) | Kapsam dışında değişiklik varsa genel yola düşülür ve günlüğe yazılır |
| Okuma maliyeti beklenenden yüksek çıkar (çok kullanıcı × çok takım) | K8 sayıları gelince ölçüm; Aşama B (tarih aralığı sorguları) hazır yol |
| Point-in-time recovery / dışa aktarım maliyeti | Küçük (veri boyutu MB mertebesinde); K9 bütçe sınırıyla birlikte onay |
| Pilotta beklenmeyen veri | Yedek + geri dönüş (geçiş planı §7.5) |

---

## 8. Karar bekleyen sorular

| # | Soru | Öneri |
|---|---|---|
| D1 | Y3 (niyet anında yazım + Firestore tek kaynak) yöntem olarak kabul mü? | Evet |
| D2 | Seçili sezon kişiye ait olsun mu (bir antrenörün sezon değiştirmesi başkasını etkilemesin)? | Evet |
| D3 | Silinen kayıtlar 30 gün çöp kutusunda dursun mu? | Evet, 30 gün |
| D4 | Firestore point-in-time recovery ve günlük dışa aktarım açılsın mı (Console'dan, küçük ücret)? | Evet |
| D5 | Kaç kulüp / kullanıcı / takım başına sporcu bekleniyor (geçiş planı K8)? | Okuma maliyeti ve Aşama B kararı için gerekli |
| D6 | Pilot için hangi hesap? | Önce boş test hesabı, sonra senin hesabın (yedekten sonra) |

**Kararlar (2026-12-06):** D1, D2, D3, D4 ve D6 öneriler doğrultusunda onaylandı. D5 (beklenen kullanıcı ve sporcu
sayıları) için sayı henüz verilmedi; okuma maliyeti ölçümü ve Aşama B kararı pilotta gerçek verilerle yapılacak.

---

## 9. Yedek ayarları (D4) — Firebase Console / gcloud, kod dışı

**Durum (2026-12-07): açık.** Proje sahibi Console'dan açtı: point-in-time recovery (7 gün) ve günlük yedek
(98 gün saklama). Aşağıdaki komutlar yeniden kurulum ya da başka bir proje için.

Depodan ya da CI'dan yapılamaz (proje yetkisi ister). Proje sahibinin bir kez çalıştırması yeterli:

```bash
gcloud firestore databases update --database='(default)' --enable-pitr --project=periodization-planner
```

```bash
gcloud firestore backups schedules create --database='(default)' --recurrence=daily --retention=14w --project=periodization-planner
```

Birincisi son 7 günün herhangi bir dakikasına geri dönmeyi (point-in-time recovery), ikincisi Firestore'un
yönetilen günlük yedeğini (14 hafta saklama) açar. Console karşılığı: Firestore → Disaster recovery.
Doğrulama: `gcloud firestore databases describe --database='(default)'` çıktısında `pointInTimeRecoveryEnablement:
POINT_IN_TIME_RECOVERY_ENABLED`; `gcloud firestore backups schedules list --database='(default)'` bir günlük plan gösterir.

---

## 10. İlerleme

| Tarih | Adım | Ne yapıldı | PR |
|---|---|---|---|
| 2026-12-06 | — | Analiz | #814 |
| 2026-12-06 | S0 | Kimlik: zaman + 10 kriptografik rastgele karakter (`030 → uid`). Sürüm kapısı: `SYNC_CLIENT` (447), `config/sync.minClient`; eski sürüm yazmaz (eski ve yeni senkron), ekran salt okunur, "yenile" uyarısı. Kişiye ait sezon (v2): `smSeasonView` / `smSeasonShared` (468), `455`'te okurken kişinin seçimi, yazarken ortak sezon; seçim cihazda. store-map-test +13; uçtan uca bölüm 13 (kişiye ait sezon, iki cihaz + yeniden yükleme) ve 14 (sürüm kapısı), 94/94; emulator 82/82. Yedek komutları (§9) | #817 |
| 2026-12-06 | S1 | Veri deposu (`445 → createDataStore`): `data` React dışında, `690` `useSyncExternalStore` ile okur, `setData(fn)` anında uygulanır; eski senkron `dataRef`'i depodan okur (`450 → getData`) ve depoda efektin henüz görmediği düzenlemeyi bekleyen düzenleme sayar. **Eski senkronda gerçek bir veri kaybı yarışı kapandı:** kullanıcının çizilmemiş düzenlemesiyle aynı anda başka cihazın yazımı gelince düzenleme siliniyordu (sync-test yeni senaryo: eski kurulumda 2/4 düşüyor, depoyla 4/4). Araçlar `window.__COACHOS_STORE`. sync-test 132/132, uçtan uca 94/94, duman testi 14 sekme önce/sonra birebir, sync-loop-test temiz | #818 |
| 2026-12-07 | D4 | Point-in-time recovery ve günlük yedek (98 gün) Console'dan açıldı (§9) | — |
| 2026-12-07 | S2 | **Kapsamlı yazım** (`scopeWrite` bayrağı, 468): değişen parça önceki ve sonraki veri yalnızca nesne kimliğiyle karşılaştırılarak çıkarılır (`smScope`); birimler kök belge, kütüphane, takım + sezon belgeleri, takvimin tek günü, tek sporcu. Yalnızca o birimlerin belgeleri kurulur ve karşılaştırılır (`smScopeDocs`); hangi belgenin hangi birime ait olduğu bir dizinde tutulur (`smOwnIndex`, adım adım güncellenir). Kapsam ekranlara dokunmadan çıkarılır: `updAth` / `updateTeam` zaten değişmeyen her şeyi aynı nesne bırakıyor. Kapsam güvenle sınırlanamazsa (takım eklendi/silindi, bölünemeyen yapı, bir kimliğin kapsam dışında da geçmesi) takımın tamamı ya da tam yol. Bayrak kapalıyken gölge: her gönderimde kapsamlı farkın yazımları tam farkınkiyle karşılaştırılır; açıkken onarım ağı `reconcile` (boşta tam karşılaştırma, fark bulursa bayrak kapanır). **Toplu silme sigortası** (`delGuard` bayrağı, K2): üst kaydı duran 10 ya da daha fazla ana kaydı birden silen gönderim tutulur, CloudBar "Gönder / Geri al" diye sorar; tutulurken gelen başka cihaz düzenlemesi ekrana gelir, hiçbir şey silinmez. Yazımın beklemeden gitmesi mevcut `pipeWrite` bayrağı; üç bayrak pilotta (S7) `config/sync.flags` ile açılır. Testler: store-map-test 119 (kapsamlı fark 21, sigorta 7), eşdeğerlik testine D5 (3 tohum × 150 adım birebir; kapsamlı iş tam eşlemenin ~%3'ü), emulator +5 (gölge, iki cihaz aynı anda, yerinde değiştirme → onarım ağı, sigorta gölge/açık), uçtan uca bölüm 15 | #819 |
| 2026-12-07 | S3a | **Belge başına okuma** (`incRead` bayrağı, 468): gelen olayda yalnızca değişen belgelerin birimleri (kök, kütüphane koleksiyonu, takım başı, takvim günü, sporcu) yeniden kurulur ve ekrandaki veriye yamanır; birim önceki hâliyle eşdeğerse eski nesne korunur (değişmeyen sporcu aynı nesne kalır). `migrate` birimlere bölündü (070: `migrateTeamHead` / `migrateTeamDay` / `migrateTeamAthlete` / `migrateRoot`, `MIGRATE_PARTS`); sonuç tam `migrate` ile birebir aynı. Bağımlılıklar izlenir: takımın etkin günleri değişince ayna temizliği için ilgili sporcular da yeniden kurulur; takım yapısı değişince takımın tamamı; takım eklenir, silinir ya da sırası değişirse tam yol. §5.3 kuralı: onaylanmamış yerel yazım taşıyan belge ekrana yeniden konmaz, sunucunun onayı gelince (`info.settled`) konur; sırada bekleyen ya da Firestore'a verilip sonucu dönmemiş yazımın belgesi gönderilmiş hâliyle okunur. Bayrak kapalıyken gölge: her gelen olayda artımlı sonuç tam kurulumla karşılaştırılır; açıkken onarım ağı `reconcile` boşta ekranı tam kurulumla karşılaştırır, fark bulursa tam kurulumu koyar ve bayrağı kapatır. Ölçüm (büyük hesap, node): artımlı okuma ort. ~5 ms, tam kurulum ~107 ms. Testler: yeni `store-read-test` (gerçek `migrate` ile eski biçimli hesapta 24 düzenleme türü; parçalar ≡ `migrate`; CI'da), eşdeğerlik testine D6, emulator +3 (gölge, iki cihaz, onaylanmamış yazım). Kalan: **S3b** — okuma anı normalleştirmesi yazıma dönüşmez | #820 |
| 2026-12-07 | S3b | **Normalleştirme yerelde kalır** (`normLocal` bayrağı, 468; K5): ekran belgelerin normalleştirilmiş (`migrate`) hâli, belgeler buluttaki ham hâl; ham belgelerle tam fark, kişinin değiştirmediği yerlerde de normalleştirme farkını yazıyordu (eski biçimli küçük bir hesapta ilk düzenleme 273 belgeden 154'ünü yeniden yazıyordu). Bayrak açıkken gönderim yalnızca kişinin değiştirdiği birimlere gider (`smUnitsChanged` / `smKeepUnits`; birimler kapsamdan, kapsam yoksa önceki ve sonraki ekranın normalleştirilmiş belgelerinden); değişen birim bütünüyle normalleştirilmiş yazılır, dokunulmayan birim hiç yazılmaz. Bağımlı birimler de gider: takvim, etkin sezon ya da şablon temizliği işareti değişince takımın bekleyen yazımı olan sporcuları ve etkinliği değişen sezonun günleri (sporcunun normalleştirilmesi takımın etkin takvimine bağlı). Temsil değişiyorsa (bir parça üst belgenin içinden ayrı belgelere geçiyor: `_split`, `_hasAthletes`, `_hasDays`) gönderim süzülmez (`smCoupled`; eski biçimli hesapta bir kez). Kapsamlı yol (S2) da aynı durumda, ayrıca etkin sezon / şablon işareti değişince tam yola düşer. Onarım ağı normalleştirmeyi kaçırılmış değişiklik saymaz (belgelerin okunuşu ekranla karşılaştırılır). Bayrak kapalıyken gölge: kaçınılabilecek normalleştirme yazımı sayılır ve bildirilir (`nlSkip`). Yol üstünde S2'nin kapsam gölgesindeki bir boşluk kapandı: takımın tamamı kurulunca yeni birimler (yeni sezonun günü) kapsamın birimleri sayılmıyordu. Testler: `store-read-test`'e W (gerçek `migrate` ile eski biçimli hesapta 24 düzenleme türü: yazılan hâl okununca ekranın normalleştirilmiş hâliyle birebir aynı; düzenlemesiz adımda hiç yazım yok), emulator +3 (gölge, iki cihaz, kapsam + onarım ağı + takım ekleme), uçtan uca bölüm 16 (gerçek uygulama ve `migrate`) | #821 |
| 2026-12-08 | S4 | **Yumuşak silme ve çöp kutusu** (`softDel` bayrağı, 447/468; K7). Bayrak açıkken silme belgeyi kaldırmaz: `_del` (sunucu zamanı), `_delBy`, `_delG` (bir gönderimin silme grubu) birleştirilerek yazılır (`smWrite opts.soft`); denetleyicide işlem yine `delete` (fark, yankı, sigorta aynı). Okuyan **her** cihaz, bayrağı kapalı olsa da, `_delG` taşıyan belgeyi yokmuş gibi okur (`smListen`; `_del` onaylanana kadar null okunduğundan işaret `_delG`); çöpteki takımın koleksiyonları dinlenmeye devam eder. Belge durduğu için ona düşen eşzamanlı düzenleme reddedilmez, çöpteki kayda işlenir; geri alınınca son hâliyle döner ("biri siler, öbürü düzenler" kayıpsız). Ayarlar → Çöp kutusu (469 `TrashPanel`): birlikte silinenler tek satır, "Geri al" (işaretler kaldırılır; üst kaydı — takım, sporcu — ayrı bir grupla çöpteyse önce o istenir; içeriksiz koçanlar kaldırılır) ve "Kalıcı sil". 30 günü geçenleri günde bir kez sunucu siler (`functions/trash/purge.js` → `purgeTrash`, zamanlanmış; çalışma alanı ve takım listesi üzerinden koleksiyon başına sorgu, collection group indeksi gerekmez; yalnızca `_delG` taşıyan belgeler). Kurallar: takımı çöpe atmak / geri almak (`_del`, `_delG` değişimi) silme gibi yalnızca yöneticiye; çöpteki takımın öbür alanları serbest. `SYNC_CLIENT` 2: **bayrağı açmadan önce `config/sync.minClient = 2`** — çöpü gizlemeyi bilmeyen eski sürüm çöpteki kaydı canlı gösterirdi. Testler: emulator +5 (çöpe atma + bayraksız okuyan + geri al; çevrimdışı düzenleme çöpteki kayda; kalıcı sil + bayrak kapalıyken kalıcı silme; koç / yönetici / tek takımlı koç + üst kayıt engeli; kurallar), uçtan uca bölüm 17 (gerçek uygulama, Ayarlar'daki çöp kutusu), functions +5 (`purgeTrash`) | #822 |
| 2026-12-08 | S5 | **Sunucu tarafı içe aktarım** (`srvImport` bayrağı, yalnız bulut ayarı; K9, §5.6). Sporcunun check-in (sRPE, wellness) ve lift gönderimini sporcunun ay kovasına (`teams/{t}/logs/{sporcu}_{YYYY-MM}`) sunucu yazar: `processCheckin` (tetikleyici + HTTPS süpürme) ve yeni `importLift` (`lift_logs` onCreate) → `functions/import/logs.js`. Kural uygulamanınkiyle birebir aynı, çünkü kod aynı: `tools/applib.js` `mergeCheckins` / `liftMerge` / eşleme yardımcılarını src/app'ten `functions/import/applib.js`'e üretir (CI `--check`). Sporcunun bütün kovaları tek işlemde okunur, uygulamanın birleştirmesi çalışır, yalnız değişen girdiler yazılır (anahtar, `_o`, `smEnc` uygulamanınkiyle aynı); aynı gönderim ikinci kez işlense hiçbir şey yazmaz. Gönderime `importedAt` (ya da `importSkip: sebep`) damgası; eski yapıdaki hesap atlanır (gelen kutusu işler). Çöpteki sporcuya gelen gönderim aynı silme grubunda kalır. Bayrak bulutta açıkken gelen kutuları (670 / 675) birleştirmez, yalnız süpürür ve sunucuyu dürter; bayrak canlı okunur (`useSyncFlagCloud`: ayar değişince bileşen yeniden çizilir). Yöneticiler kapsanır: kayıt çalışma alanına yazıldığı için her cihaz onu normal senkronla görür. Yeni check-in girdisinin kimliği srcId (`ci-srpe-…` / `ci-w-…`): yayılma sırasında cihaz ve sunucu aynı anahtara yazar. `SYNC_CLIENT` 3: **bayrağı açmadan önce `config/sync.minClient = 3`**, sonra `config/sync.flags.srvImport = true`. Testler: emulator +4 (iki cihaz açıkken bir kez; uygulama kapalıyken + yeni gönderim eskisini değiştirir + elle düzenleme ve silinmiş kayıt korunur; lift iç içe diziler + eski yapı atlanır; gönderilmemiş yerel düzenleme + çöpteki sporcu), uçtan uca bölüm 18 (gerçek uygulama, açık bütün cihazlar; kapatma anahtarıyla gelen kutusu geri döner), functions +5 | [#823](https://github.com/emincanozer05/periodization-planner/pull/823) |
| 2026-12-08 | S6 | **N istemcili rastgele senaryo testi** (§5.9; `rules-test/test/nclient.test.js`, CI'da `npm test` içinde). 4 koç cihazı + 1 izleyici aynı çalışma alanında; her cihazın bayrakları ayrı (biri hepsi açık, biri yalnız `softDel`, ötekiler rastgele), bir kısmı ekranı React gibi gecikmeli bildirir. Rastgele: sporcu / test / seans / egzersiz alanı düzenleme, ekleme (sporcu, egzersiz, seans, test, wellness), silme (sporcu, egzersiz, seans), çöpten geri alma, `disableNetwork` / `enableNetwork` (en çok 2 çevrimdışı). Sonunda: G2 (bütün ekranlar ve yeni açılan bayraksız cihaz aynı), G1 (her alanın son değeri, ona en son yazan cihazın son yazımı; eklenen her girdi tam bir kez), G5 (ekranda olmayan her kayıt silinmişti ve çöpte; çöp geri alınınca hepsi döner), G6 (gönderim başına ortalama ≤ 4 belge, en uzun gönderim ≤ 400 ms); hata, sigorta ve bayrak kapanması yok. Tohum ve adım `NCLIENT_SEEDS` / `NCLIENT_STEPS` ile; `NCLIENT_TRACE=<yol>` o yola yapılan her yazımı adımıyla döker. Ortak cihaz düzeneği `rules-test/test/sm-harness.js`'e taşındı. **Testin bulduğu ve düzeltilen hatalar (468):** (1) `metaSkip`: kök belge dinleyicisi her olayda yeni nesne verdiği için kök belgeye yazımın onayı "sessiz olayda ekran değişti" sayılıp bayrak kapanıyordu → içerik aynıysa eski nesne kalır. (2) `incRead` + `softDel`: başka cihazın çöpe attığı seansı çevrimdışı düzenleyen cihazda seans ekranda kalıyordu → çöp olayı da "onaylandı" sayılır, çöpteki belge bekleyen yazımı olsa da okunacak hâle konmaz. (3) Aynı belgenin iki cihazda aynı anda ilk kez yazılması (sporcunun yeni ay kovası `logs/{sporcu}_{YYYY-MM}`) öbürünün girdilerini siliyordu → yeni belge birleştirerek (`merge`) yazılır (çöpte bilinen yol hariç). (4) Okunacak hâl, bekleyen yazımın belgesini olaydan önceki belgelerden alıyordu; kendi eski yankımız onları geri götürünce bir sonraki gönderim eski değeri geri yazıyor ya da çöpteki kaydı eski içerikle canlandırıyordu → en son gönderilen hâl (`lastDoc`) okunur. (5) Sıradaki (henüz verilmemiş) yazımı olan belgeye önceki yazımın onayı gelince bulut hâli ekrana konuyor, sıradaki çöpe atma gitmeden kayıt geri geliyordu → onay, sırada yazımı olan belgeyi kapsamaz. (6) `incRead` açıkken denetleyicinin belgeleri gelen (bulut) hâle geçerken ekran bekleyen belgeyi gönderilmiş hâliyle gösteriyordu; o sporcuda yapılan sonraki yerel düzenleme, başka cihazın aynı ay kovasına eklediği girdiyi silme diye gönderiyordu → artımlı okuma başarılıysa denetleyicinin belgeleri ekranın okunduğu hâldir. (7) `staleEcho`: tam yol, sıradaki yazımın yankısı gelmeden ekranı geri aldığında gönderim geçmişi kalıyor, son yazımın yankısı "eski yankı" sayılıp atlanıyor ve ekran eski sürümde kalıyordu → tam yol ekrana farklı hâl koyunca, en son sürümü ekranda olmayan belgenin geçmişi silinir. Test modeli: gecikmeli cihazda aynı gönderime düşen ekle + sil hiç yazılmaz (hayalet), çöpte ve sonda aranmaz. `SYNC_CLIENT` 4 (eski sürüm yeni ay kovasını birleştirmeden yazar): **pilottan önce `config/sync.minClient = 4`**. Not: ekranın gönderimden önce değiştiği eski (S1 öncesi) model, yani `rebase` yolu, bu testte sonsuz yazım döngüsüne giriyor; bugün ölü kod (S1'den beri ekran hemen uygulanır), S8'de silinecek. Testler: emulator +3 gerileme (store-io) + N istemci (3 tohum × 80 adım CI'da; yerelde 30 tohum × 150 adım yeşil) | [#824](https://github.com/emincanozer05/periodization-planner/pull/824) |
| 2026-12-09 | S7 hazırlık | **Geri dönüş + pilot yönergesi.** Pilotun kendisi sahibin hesabında, gerçek kullanımla yapılır ([`pilot-yonergesi.md`](pilot-yonergesi.md): `minClient = 4`, bayraklar, test hesabı → kendi hesabın → 1 hafta → ikinci kullanıcı, §8.3 listesi, izleme, geri dönüş). Uygulama içi geri dönüş: tanı penceresinde "Eski senkrona dön (pilot)" (yalnızca sahip; `450 → rollbackV2`, `468 → smRollback`, `440 → legacyWriteAll / legacyReadBack`). Yeni yapıdaki güncel veri eski yapıya yazılır ve sunucudan geri okunup doğrulanır; hesap ancak ondan sonra, tek yazımla eski senkrona döner (yarıda kalırsa yeni yapı açık kalır, yeniden denenir). Kurallar: kilitli eski yapıya yazım yalnızca çalışma alanında `rollbackAt` varken (`legacyRollback`); `migrated` / `schemaVersion` / `rollbackAt` / `migratedAt` yalnızca sahip değiştirir (önceden yönetici de `migrated`'ı çevirebiliyordu). Testler: emulator +5 (tam geri dönüş + yeniden taşıma, kurallar, yarıda kalma ve yeniden deneme, taşınmamış hesap, yöneticinin işaretleri değiştirememesi), uçtan uca bölüm 19 (gerçek uygulama: taşı → düzenle → geri dön → iki cihaz eski senkronla → yeniden taşı), 165/165 | bu PR |
