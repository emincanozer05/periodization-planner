# Senkron Pilotu (S7) — Adım Adım Yönerge

> **Kime:** proje sahibi (Firebase Console yetkisi olan kişi) · **Süre:** yaklaşık 2 hafta ·
> **Bağlam:** [`senkron-kalici-cozum-analizi.md`](senkron-kalici-cozum-analizi.md) §6 S7,
> [`senkron-gecis-plani.md`](senkron-gecis-plani.md) Faz 4 ve §8.3.

Pilot kodla yapılamaz: gerçek hesaplar, gerçek cihazlar ve bir haftalık gerçek kullanım ister. Bu belge o işi
sırasıyla anlatır. Her adımın sonunda **"devam / dur"** ölçütü var; ölçüt tutmazsa bir sonraki adıma geçme,
§6'daki geri dönüşü uygula ve senkron günlüğünü (§5) paylaş.

Pilot boyunca yeni yapıya (v2) yalnızca adres `?v2pilot=1` ile taşınan hesaplar geçer. Öbür bütün hesaplar
eski senkronda (v1) kalır ve aşağıdaki ayarlardan etkilenmez.

---

## 1. Başlamadan (bir kez)

1. **Bu sürüm yayında mı?** GitHub → Actions: main'deki son çalışmada **Deploy Cloud Functions** (kuralları
   da yayınlar: `firestore:rules`) ve **Firebase Hosting** yeşil olmalı. Kurallar yayında değilse geri dönüş
   düğmesi `permission-denied` ile durur. Check-in'i sunucunun işlemesi için `processCheckins`, `importLift`;
   çöp kutusunun 30 günlük temizliği için `purgeTrash` fonksiyonları da aynı iş akışıyla çıkar.
2. **Yedekler açık mı?** ([analiz §9](senkron-kalici-cozum-analizi.md#9-yedek-ayarları-d4--firebase-console--gcloud-kod-dışı))
   Console → Firestore → Disaster recovery: point-in-time recovery **açık**, günlük yedek planı **var**.
   PITR son 7 günün herhangi bir dakikasına döner. Pilot hesap için asıl güvence budur.
3. **Bütün açık cihazları yenile.** Telefonda ve bilgisayarda uygulamayı kapatıp aç (service worker yeni sürümü
   alsın).
4. **Sürüm kapısı.** Console → Firestore → `config/sync` belgesi (yoksa oluştur):

   | Alan | Tür | Değer |
   |---|---|---|
   | `minClient` | number | `4` |

   Bundan sonra eski sürümde kalmış bir sekme **yazmaz**: ekran salt okunur olur ve "uygulamayı yenile" der.
   Yeni bayraklardan habersiz bir sürüm, yeni biçimdeki veriyi böylece bozamaz.
   Kontrol: yenilenmemiş eski bir sekme varsa sarı "yenile" uyarısını göstermeli.
5. **Bayraklar: bir şey yapman gerekmiyor.** Aşağıdaki on bayrak kodda **varsayılan açık** gelir (`447` →
   `SYNC_DEFAULT_ON`); `config/sync` belgesinde `flags` yazmana gerek yok. **Yalnızca yeni yapıdaki hesapları**
   etkilerler (hepsi `468` içindeki yeni senkron yolunda). Eski senkrondaki hesaplar için hiçbir şey değişmez.

   | Bayrak | Varsayılan | Ne yapar (kısa) |
   |---|---|---|
   | `scopeWrite` | açık | Yalnızca değişen parçanın belgeleri kurulur ve yazılır (S2) |
   | `delGuard` | açık | 10+ kaydı birden silen gönderim tutulur, sana sorulur (K2 sigortası) |
   | `normLocal` | açık | Okurken yapılan düzeltme buluta kendiliğinden yazılmaz (S3b) |
   | `incRead` | açık | Gelen değişiklikte yalnızca değişen dal kurulur (S3) |
   | `softDel` | açık | Silinen kayıt çöpe gider, 30 gün geri alınabilir (S4) |
   | `metaSkip`, `echoSkip`, `staleEcho`, `incMap`, `pipeWrite` | açık | Hız: gereksiz yeniden çizim ve bekleme yok (hız planı R2) |
   | `srvImport` | **kapalı** | §3'teki 3. günde Console'dan açılır (`flags.srvImport: true`) |

   N istemcili test (S6) bu bayrakların hepsi açıkken, kapalıyken ve karışıkken kayıpsız; pilot da gerçek
   kullanımda aynı seti sınar. Bayrağın durumu tanı penceresinde (**Senkron bayrakları** satırı) görünür.

   **Kapatma anahtarı:** bir bayrakla ilgili sorun görürsen uygulamayı yeniden yüklemeden, saniyeler içinde
   kapatırsın: `kill` (map) → `{ <bayrak>: true }`. Hepsini birden kapatmak: `off: true`. Kapatma her şeyi yener.
   İnternetsiz açılan bir cihaz ayarı duyana kadar bayrakları açmaz; daha önce duyduğu kapatma internetsiz de sürer.

**Devam ölçütü:** iki iş akışı yeşil, yedekler açık, `minClient = 4`, bayraklar tanı penceresinde
"AÇIK (varsayılan)" görünüyor.

---

## 2. Test hesabıyla prova (1. gün, ~30 dk)

Gerçek veriye dokunmadan bütün yolu bir kez dene.

1. Ayrı bir Google hesabıyla gir (ya da yeni bir e-posta hesabı aç). Bir takım, 3–4 sporcu, birkaç seans ve
   test gir. Senkron göstergesi yeşil ("Senkronize") olsun.
2. Adresin sonuna `?v2pilot=1` ekleyip aç → senkron çipine (üst çubuktaki hesap kutusu) dokun → tanı penceresi →
   **"Yeni senkrona geç (pilot)"**. Cihaza bir yedek dosyası iner; sonuç satırı **TAMAMLANDI** demeli.
3. Bu hesapla ikinci bir cihazda (telefon) aç. Kısa süre içinde kendiliğinden yeni yapıya geçer; adres
   parametresi gerekmez (taşınmış hesap her cihazda yeni yapıda açılır).
4. §4'teki deneme listesinden 1, 2 ve 5'i dene.
5. **Geri dönüşü dene:** ilk cihazda bir düzenleme yap, gösterge yeşil olunca tanı penceresi →
   **"Eski senkrona dön (pilot)"** → onayla. Yedek iner, sayfa kendiliğinden yenilenir. Düzenleme yerinde
   olmalı, telefon da onu görmeli (eski senkronla).
6. Yeniden **"Yeni senkrona geç (pilot)"** → TAMAMLANDI. Hesap yeniden yeni yapıda.

**Devam ölçütü:** taşıma, iki cihaz, geri dönüş ve yeniden taşıma sorunsuz; tanı penceresinde
"bayrak kendiliğinden kapandı", "gölge uyuşmazlığı" ya da "v2: hata" satırı yok.

---

## 3. Kendi hesabın (1 hafta)

1. **Taşımadan hemen önce:** **Yedekleme** sekmesi → **Tam Yedeği İndir** ile bir JSON yedeği al ve sakla (taşıma
   düğmesi de bir tane indirir; ikincisi ayrı bir yerde dursun). Aynı sekmede **Bugünün yedeğini şimdi al** buluttaki
   günlük yedeği de tazeler. Taşıma saatini not et: PITR gerekirse o dakikaya döner.
2. Öbür cihazlarda düzenleme yapma (kapatman en iyisi). Bir cihazda `?v2pilot=1` → **"Yeni senkrona geç (pilot)"**.
   Sonuç TAMAMLANDI değilse yazan adımı (`lock`, `busy`, `precheck` …) not et; `lock` ve `busy` için birkaç
   saniye sonra yeniden dene, öbürlerinde dur ve günlüğü paylaş. Taşıma yarıda kalırsa hesap eski senkronda
   kalır, hiçbir şey kaybolmaz.
3. **1.–2. gün:** her zamanki gibi kullan; günde bir kez tanı penceresine bak (§5).
4. **3. gün — sunucu tarafı içe aktarım:** `config/sync.flags.srvImport = true`. Bundan sonra sporcuların
   check-in ve lift gönderimlerini sporcunun kaydına sunucu yazar (yalnızca yeni yapıdaki hesaplar için).
   §4'teki 6. maddeyi dene. Sorun olursa `kill.srvImport = true`: uygulamanın gelen kutusu hemen geri döner.
5. **Hafta boyunca:** §4'teki listenin tamamını en az bir kez yap (iki cihaz: telefon + bilgisayar).

**Devam ölçütü (S7'nin çıkış ölçütü):** 1 hafta boyunca **kaybolan bir düzenleme yok** ve **takılan senkron
göstergesi yok**; §4 listesi tamam.

---

## 4. Elle deneme listesi (geçiş planı §8.3)

Telefon + bilgisayar, aynı takım açık. Her maddenin sonunda iki ekranı karşılaştır.

| # | Dene | Beklenen |
|---|---|---|
| 1 | Telefonda seans ekle, aynı anda bilgisayarda test gir | İkisi de iki cihazda kalıyor |
| 2 | Aynı seansın adını bir cihazda, süresini öbüründe değiştir | İkisi de kalıyor |
| 3 | Telefonu uçak moduna al, 3 değişiklik yap; bilgisayarda 2 değişiklik yap; telefonu bağla | 5'i de iki cihazda |
| 4 | Telefonu 10 dk kilitli bırak, aç, düzenle | Gösterge takılmadan yeşile dönüyor |
| 5 | Bir cihazda sezon değiştir | Öbür cihazda hiçbir şey değişmiyor (sezon seçimi kişiye ait) |
| 6 | İki koç cihazı açıkken bir sporcu check-in (sRPE) göndersin | Kayıt bir kez görünüyor |
| 7 | İkinci kişi kendi hesabıyla davetle girsin, düzenlesin; izleyici rolündeki biri düzenlemeyi denesin | Koç düzenleyebiliyor, izleyici düzenleyemiyor |
| + | Bir sporcuyu sil, öbür cihazda o sporcuda düzenleme yap; Ayarlar → Çöp kutusu → Geri al | Sporcu düzenlemesiyle birlikte dönüyor |

7. madde §7'deki ikinci kullanıcı adımıdır; haftanın sonunda yapılır.

---

## 5. İzleme: neye bakılır

Senkron çipi → tanı penceresi:

- **Son olaylar** (senkron günlüğü). Sorun belirtileri: `bayrak kendiliğinden kapandı: <ad>` (onarım ağı bir
  tutarsızlık gördü ve o bayrağı bu oturumda kapattı; veri tam hesaptan gelir, kayıp yok ama bildir),
  `gölge uyuşmazlığı`, `v2: hata`, art arda `reddedildi` / `permission-denied`.
- **Önceki oturum** bölümü (sarıysa) bir önceki açılışta temiz kapanmayan bir şey olduğunu söyler.
- **Kopyala** düğmesi günlüğün tamamını panoya alır: sorun bildirirken bunu yapıştır. Günlük kişisel veri
  taşımaz (kimlikler gizlenir).
- Üst çubukta sarı **"Kayıt yavaşlatıldı"** ya da kırmızı hata kutusu görünürse ekran görüntüsü al ve günlüğü kopyala.

Firebase Console tarafında (isteğe bağlı): Firestore → Usage (okuma/yazma sayısı beklenmedik sıçrıyor mu),
Functions → Logs (`processCheckins`, `importLift` hatası var mı).

---

## 6. Geri dönüş

### 6.1 Uygulamadan (önerilen)
Taşınmış hesabın **sahibi**, `?v2pilot=1` ile açılan tanı penceresinde **"Eski senkrona dön (pilot)"**:

1. Cihaza tam yedek iner.
2. Çalışma alanına `rollbackAt` işareti konur (kurallar eski yapıya yazmaya yalnızca bu işaret varken izin verir).
3. Yeni yapıdaki **güncel** veri eski yapıya yazılır (parçalar + manifest, `migratedTo` olmadan).
4. Sunucudan geri okunup birebir doğrulanır.
5. Bu arada başka cihazdan düzenleme gelmediyse tek bir yazımla `migrated: false`, işaret kaldırılır
   (`rolledBackAt` kalır). Sayfa yenilenir; bütün cihazlar eski senkrona döner.

3–5 arasında bir şey tutmazsa (yazım reddi, doğrulama, araya giren düzenleme) **yeni yapı açık kalır, veri
orada**; düğme yeniden denenebilir. Öbür cihazları kapatmak araya giren düzenleme ihtimalini sıfırlar.
Geri dönülen hesap daha sonra aynı düğmeyle yeniden taşınabilir.

### 6.2 Uygulama açılmıyorsa (Console)
1. Önce elinde güncel bir JSON yedeği olsun (taşınmadan önce aldığın, ya da PITR).
2. Firestore → `workspaces/<uid>`: `rollbackAt` alanı ekle (timestamp, şimdi).
3. `kullanici_verileri/<uid>` manifestinden `migratedTo` alanını sil.
4. `workspaces/<uid>`: `migrated` → `false`, `rollbackAt` alanını sil.
5. Uygulamayı aç: eski yapıdaki veri **taşıma anındaki** hâlidir; yeni yapıda yapılan düzenlemeler orada yok.
   **Yedekleme** sekmesi → **Yedek Yükle** ile son JSON yedeğini geri yükle (o anki verinin yerine geçer).

### 6.3 Veri bozulduysa
Point-in-time recovery: Console → Firestore → Disaster recovery → sorundan önceki dakikayı seç, yeni bir
veritabanına geri yükle ve oradan ilgili belgeleri dışa aktar. Bütün veritabanını geri almak öbür hesapları da
geri alır; tek hesap için JSON yedeği daha kolaydır.

---

## 7. İkinci kullanıcı (1 haftanın sonunda)

1. Ayarlar → **Ekip ve erişim** → davet linki oluştur (rol: antrenör; gerekirse takımlar). Link 7 gün geçerli,
   tek kullanımlık.
2. İkinci kişi linki kendi hesabıyla açar ve katılır; kulüp seçicide senin kulübünü görür.
3. §4'teki 7. madde; ayrıca bir de izleyici davet edip düzenleyemediğini gör.
4. Bir hafta daha birlikte kullanın. Kayıp ya da takılma yoksa pilot tamam → S8 (herkese açılış).

---

## 8. Pilot bitince bildir

- Taşıma ve geri dönüş sonuç satırları (TAMAMLANDI / tamamlanmadı + adım),
- §4 listesinde tutmayan madde varsa hangisi ve ne oldu,
- tanı penceresinden **Kopyala** ile alınmış günlük (sorun olduysa),
- kapatmak zorunda kaldığın bayrak (`kill`) varsa hangisi.
