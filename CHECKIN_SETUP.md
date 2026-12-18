# Check-in Formları — kurulum

Sporcuların dolduracağı iki form uygulamanın kendi içinde:

| Form | Ne zaman | Ne sorar |
|---|---|---|
| **İçsel Yük (sRPE)** | antrenman/maç sonrası | top antrenmanı, kuvvet & kondisyon ve müsabaka için zorluk (1-10) + süre |
| **Wellness** | sabah | uyku, zihinsel yorgunluk, fiziksel yorgunluk (1-5) ve ağrı bölgesi haritası |

Wellness formunun üç puanlı sorusu (1 kötü · 5 iyi):

1. Uyku kaliten nasıldı? — zorunlu
2. Mental stres/yorgunluk düzeyini nasıl değerlendiriyorsun? (Zihinsel Yorgunluk) — zorunlu
3. Fiziksel olarak ne kadar yorgun hissediyorsun? (Fiziksel Yorgunluk) — zorunlu

Kas ağrısı (1-5) sorusu kaldırıldı; ağrıyı ağrı haritası soruyor. Eski kayıtlardaki
Kas Ağrısı puanı uygulamada görünmeye devam eder, yeni kayıtlarda boş kalır.

**Ağrı haritası (opsiyonel):** sporcu çevirebildiği gerçekçi bir 3D insan modelinde
ağrıyan bölgeye dokunur ve şiddetini seçer (Hafif · Orta · Yüksek). Manken vitrin
mankeni gibi yüzsüz ve tek renk; bölgelerin kendi rengi yok, aralarında ince koyu,
düz bir sınır çizgisi var.
Modelde 72 bölge var — baş, çene, boyun, ense; omuz, üst kol, dirsek, ön kol, el
bileği, el, parmaklar; göğüs, kaburga, üst/orta/alt sırt, yan gövde, karın; kalça,
kasık, sakrum; ön/arka/iç/dış uyluk; diz önü/arkası/içi/dışı; ön bacak, baldır
(iç/dış), ayak bileği (ön/iç/dış), Aşil, topuk, ayak tabanı, ayak üstü, ayak
parmakları — sağ ve sol ayrı. İşaretlenen bölge şiddet rengini alır ve yanında
çizgiyle bağlı bir etiket (bölge + şiddet) çıkar; panelde açık olan bölge mavi
görünür. Modelin altındaki **Yakınlaş** şeridi baş, el, diz ve ayağa yaklaştırır (aynı
düğmeye yeniden basmak ense, öbür el, dizlerin ve ayakların arkasını gösterir) —
parmak, ayak bileği gibi küçük bölgeler böyle kolay işaretlenir. Modelde olmayan bir
yer için **Diğer** satırına yazılır ("Diğer: sol kulak"). Model tam ekrana alınabilir
(iki parmakla yakınlaştırma), bölgeler ayrıca açılır listeden de seçilebilir; 3D'yi
açamayan eski bir telefonda form yalnızca listeyi gösterir. Görüntüleyici
`pain-body.js`'te, manken `pain-body.bin`'de (MakeHuman'ın CC0 lisanslı insan ağı;
~200 KB, `tools/pain-body-mesh/` üretir); ikisi ve Three.js yalnızca Wellness formu
açılınca yüklenir.

**Hazır Oluş** = cevaplanan puanların ortalaması (tek ondalık). Web sitesindeki
**Wellness Isı Haritası** aynı soruları aynı sırayla ve formdaki renklerle gösterir:
Hazır Oluş · Uyku · Zihinsel Yorgunluk · Fiziksel Yorgunluk · Kas Ağrısı · RHR.
Yorgunluk ikiye ayrılmadan önce gelen kayıtlarda tek bir yorgunluk skoru var; onlar
Hazır Oluş'a eskisi gibi girer, iki yeni sütunda boş görünür.

**Dil:** iki formun da sağ üstünde **TR / EN** seçimi var. Seçim sporcunun telefonunda
saklanır; form her açılışta o dilde gelir. Dil yalnızca ekranı değiştirir: gönderilen
veri aynıdır (ağrı bölgeleri her zaman Türkçe adlarıyla kaydedilir, ısı haritası ve
uyarılar o adları kullanır). Form doldurulurken dil değiştirilirse verilen cevaplar
korunur.

Koç uygulamada **Check-in Formları** ekranına girer, iki düğmeden birine basar, link
panoya kopyalanır ve sporculara gönderilir. Sporcu formda kendi adını seçer ve gönderir;
cevap koç uygulamayı açtığında **anında** sporcunun günlüğüne düşer. Tally, Cloudflare
Worker, API anahtarı ya da form ID'si gerekmez.

---

## Bir kerelik kurulum (Firebase panelinde, ~3 dakika)

### 1) Anonim girişi aç
Firebase Console → projeyi seç → **Authentication → Sign-in method** → **Anonymous** → **Enable**.

Sporcu hesap açmaz, şifre girmez; sayfa arka planda isimsiz bir oturum kullanır. Bu
oturum olmadan Firestore yazımı reddedilir.

Bu oturum sporcunun telefonunda saklı kalır. Firebase kullanılmayan anonim hesapları bir
süre sonra silebildiği için saklı kayıt geçersizleşebilir; form her açılışta jetonu
tazeleyerek bunu görür ve gerekirse yeni bir oturum açar. Bu yüzden **Anonymous** satırı
açık kalmalı — sonradan kapatılırsa formu daha önce doldurmuş sporcular da gönderemez.

### 2) Firestore kurallarını yayınla
Firebase Console → **Firestore Database → Rules** → depodaki [`firestore.rules`](firestore.rules)
dosyasının tamamını yapıştır → **Publish**.

Aynı metin uygulamada da duruyor: **Check-in Formları → Kurulum (bir kerelik) → Göster →
Kuralları kopyala**.

> Kurallar mevcut `kullanici_verileri` ve `users/{uid}` bölümlerini **içerir**, yani
> eksiltmez. Yayınlamadan önce Firebase'in **Rules Playground**'unda denemek iyi olur.

---

## Linkler

```
https://<siten>/rpe.html#k=<token>        → antrenman sonrası
https://<siten>/wellness.html#k=<token>   → sabah
```

- İki adres de aynı formu (`checkin.html`) açar; ayrı dosya olmalarının sebebi
  **WhatsApp önizlemesi**: paylaşınca linkin üstünde "Post-training — Internal Load (RPE)"
  ya da "Morning — Wellness" yazar, sporcu neyi doldurduğunu açmadan görür. (Önizlemeyi
  çeken uygulama JavaScript çalıştırmaz ve adresin `#` kısmını göremez; o yüzden başlık
  dosyanın kendisinde duruyor.)
- Eskiden gönderdiğin `checkin.html#k=<token>&f=…` linkleri **çalışmaya devam eder**,
  yalnız önizlemede eski başlığı gösterir.
- Token **takım başına** üretilir ve `#` işaretinden sonra durur — tarayıcı orayı sunucuya
  göndermez, yani link erişim loglarına düşmez.
- Kadroyu değiştirdiğinde (sporcu ekleme/çıkarma, ad düzeltme) link kaydı kendiliğinden
  güncellenir; linki yeniden göndermene gerek yok.
- Link yanlış birine gittiyse: **Linkleri yenile (eskileri iptal et)**. Eski link o anda
  çalışmayı bırakır, sporculara yeni linki gönderirsin.

---

## Nasıl çalışıyor

1. Sporcu linki açar → anonim oturum → `checkin_links/<token>` okunur (takım adı + kadro).
2. Formu doldurur → `checkins` koleksiyonuna tek bir doküman yazılır.
3. Koçun uygulaması bu koleksiyonu dinler, gönderimi sporcunun `srpeLog` / `wellness`
   kaydına işler ve dokümanı birkaç dakika sonra siler.
4. Cloud Function aynı gönderimden ekip üyelerinin telefon sayfası için kalıcı bir kayıt
   yazar: wellness → `wellness_alerts`, RPE → `rpe_reports`. Telefon sayfası
   (`alerts.html`) ikisini **Wellness** ve **RPE** sekmelerinde, tek linkte gösterir.

Kayıt kimliği `ci-<tür>-<sporcuId>-<tarih>` biçiminde üretilir. Bunun iki sonucu var:

- Aynı gün ikinci kez dolduran sporcunun cevabı **eskisinin üzerine yazılır**, yeni satır
  açmaz.
- Aynı gönderim ikinci kez işlense de sonuç değişmez, yani veri çoğalmaz.

Koçun elle düzelttiği wellness alanları (`manualEdits`) yeni gönderimde korunur;
koçun sildiği bir sRPE check-in'i geri gelmez.

**Hatırlatma:** formu gönderen sporcu teşekkür ekranında **Hatırlatmaları aç** diyebilir;
o telefon artık uyarı sayfasındaki **Hatırlatma Bildirimi Gönder** düğmesiyle, formu o gün
doldurmadıysa "formunu doldurmayı unutma" bildirimi alır. Ayrıntı:
[`NOTIFICATIONS_SETUP.md`](NOTIFICATIONS_SETUP.md) → Form hatırlatması.

Wellness gönderiminde skor 3.5'in altındaysa ya da orta/yüksek şiddette bir ağrı
bölgesi işaretlenmişse, aynı anda o sporcuya ait bir **Wellness Uyarısı** oluşur
ve sporcuyla ilgili ekip üyelerinin telefonlarına push bildirimi gider —
kurulumu [`NOTIFICATIONS_SETUP.md`](NOTIFICATIONS_SETUP.md)'de. Bu isteğe bağlı:
Cloud Function kurulmazsa formlar bugünkü gibi çalışmaya devam eder.

---

## Sık karşılaşılanlar

| Sporcunun gördüğü | Sebep / çözüm |
|---|---|
| "Form henüz açılmamış" | Anonim giriş kapalı → 1. adım. Firebase bunu iki ayrı kodla bildirir: `auth/operation-not-allowed` ve `auth/admin-restricted-operation` — ikisi de aynı şey demek |
| "Form okunamadı" | Kurallar yayınlanmamış → 2. adım |
| "Bu link artık geçerli değil" | Link yenilenmiş; sporcuya güncel linki gönder |
| "Gönderimin yolda" | Şebeke yavaş; cevap cihazda kuyruğa alındı, bağlantı gelince gider |
| "Gönderim reddedildi" (form açılıyor ama gönderilmiyor) | Telefonda kalmış anonim oturum geçersizleşmiş. Form bunu kendi başına onarır: oturumu tazeleyip gönderimi bir kez daha dener. İkinci kez de reddediliyorsa sebep 1. veya 2. adımdır |

Koç tarafında bir gönderim görünmüyorsa: gönderimler koç uygulamayı **açtığında** işlenir.
Uygulama açıkken gelenler saniyeler içinde düşer.

---

## Sınırlar (bilerek böyle)

- Linki bilen herkes o takım için gönderim yapabilir. Bu, paylaşılabilir bir formun doğası;
  karşı önlem token'ı yenilemek. Gönderimler sonradan **değiştirilemez** ve yalnızca koç
  okuyabilir/silebilir.
- Gelen değerler işlenirken sınırlanır (RPE 0-10, süre 0-400 dk, 1-5 skorlar, KAH 20-250,
  en çok 40 ağrı bölgesi) — açık bir uçtan gelen çöp veri grafiklere sızmasın diye.
- Gönderim, koçun tarayıcısında işlenir. Tamamen sunucu tarafında işlensin istenirse
  Cloud Functions gerekir; o da Firebase'in **Blaze** planını gerektirir.

---

## Antrenman günlüğü (kg / tekrar) — `lift.html`

İki form dışında üçüncü bir sporcu sayfası: sporcu, takvimindeki o günkü programa **set set kg ve
tekrar** girer. Koç tarafı **Check-in Formları → Antrenman Günlüğü** bölümünde.

```
https://<siten>/lift.html#k=<token>        (token check-in linkleriyle AYNI)
```

Akış:

1. Koçun uygulaması sporcunun o günkü programını (egzersiz adı + hedef set/tekrar/yük, %1RM ise
   1RM tablosundan kg'a çevrilmiş) `lift_plans/<token>_<sporcu>_<tarih>` dokümanına yayımlar.
   Pencere: dün … +6 gün. **Takvim değişince otomatik yayımla** açıksa değişenler 4 sn sonra
   kendiliğinden yazılır; değişmeyen doküman yeniden yazılmaz.
2. Sporcu linki açar, adını seçer, setleri girer, **Gönder**.
3. Gönderim `lift_logs` koleksiyonuna düşer; uygulama açıkken dinlenir ve sporcunun
   Atletik Profil sekmesindeki **Kuvvet Günlüğü ve 1RM** kartına işlenir. Aynı gün ve plan için
   tekrar gönderim eskisinin üzerine yazar. Doküman 14 gün sonra silinir.

**Kurallar (bir kerelik):** `firestore.rules` iki yeni koleksiyon içeriyor (`lift_plans`,
`lift_logs`). Kurallar `main`'e girişte otomatik yayımlanır (`functions.yml`, servis hesabı
tanımlıysa); değilse dosyanın tamamını Firebase Console → Firestore → Rules'a yapıştırıp
**Publish** et. Yayımlanmadan sporcu gönderimi "izin yok" ile döner, plan okunamaz.

Güven modeli check-in'lerle aynı: anonim oturum + takım token'ı. Plan dokümanını yalnızca adını
(token'ı içeren) bilen okuyabilir, listelenemez; günlüğü yalnızca geçerli token'la yazılır,
değiştirilemez; okuma ve silme yalnızca koçun.

**Veri sınırları:** gönderim en çok 40 egzersiz × 20 set; aralık dışı sayılar (kg > 1000,
tekrar > 1000) koç tarafında reddedilir.
