# Wellness Uyarıları ve Push Bildirimi — kurulum

Bir sporcu sabah wellness formunu gönderdiğinde sistem o gönderim için bir kayıt
oluşturur; gönderim uyarı kriterlerini karşılıyorsa kaydı **uyarı** olarak
işaretler ve o sporcuyla ilgili ekip üyelerinin telefonlarına **push bildirimi**
gönderir.

**Kayıt her gönderim için yazılıyor, bildirim yalnızca uyarı için gidiyor.**
Kayıt önceden yalnızca kriteri aşan gönderimler için yazılıyordu: 17 sporcunun
formu doldurduğu bir sabah uyarı ekranında 6 kişi duruyordu ve kalan 11'in forma
dokunup dokunmadığı hiçbir ekrandan okunamıyordu. Artık uyarı sayfası günün
tamamını gösteriyor — uyarı verenler renkli şeritleriyle en üstte, kalanlar
"uyarı yok" satırıyla altında — telefon ise yalnızca uyarı verenler için çalıyor.

Kontrol günlük toplu değil, **gönderim başına** yapılır: sporcu formu gönderdiği
anda, saniyeler içinde.

---

## Uyarı kuralı

İki bağımsız sebep var; **biri yetiyor**, ikisinin bir arada olması gerekmiyor:

```
Overall Wellness < 3.5
    VEYA
en az bir bölgede orta ya da yüksek ağrı
```

| Overall Wellness | Ağrı | Sonuç |
|---|---|---|
| 3.5 – 5.0 | yok | uyarı yok |
| 3.5 – 5.0 | orta / yüksek | **uyarı** |
| 3.5’in altı | yok | **uyarı** |
| 3.5’in altı | orta / yüksek | **uyarı** |

**3.5 uyarı değildir.** Eşik kesin küçük: 3.5 geçer, 3.49 uyarı verir.

Kriteri karşılamayan gönderim de kaydediliyor; kaydında `flagged: false` duruyor,
`reasons` boş kalıyor ve `notificationStatus` alanı `not_flagged` oluyor. Tablodaki
"uyarı yok" satırları artık "kayıt yok" demek değil: ekranda görünüyorlar,
telefonu çaldırmıyorlar.

Hafif (1) ağrı uyarı sebebi sayılmaz — sporcuların çoğunda her sabah bir yerde
hafif bir şey oluyor ve onu bildirmek listeyi okunmaz hale getiriyor.

**Overall Wellness** uygulamanın kendi formülü: uyku, zihinsel yorgunluk, fiziksel
yorgunluk ve kas ağrısı skorlarının ortalaması. Kas ağrısı boş bırakılmışsa ortalamaya
girmiyor. Yorgunluk ikiye ayrılmadan önceki formdan gelen gönderimde (tek `fatigue`
alanı) ortalama eskisi gibi uyku + yorgunluk + kas ağrısı. Ekranda
gösterilen sayı tek ondalığa yuvarlanıyor; kararı veren sayı yuvarlanmamış hâli.

Kural `functions/wellness-alert.js` içinde tek bir yerde duruyor ve
`functions/test/` altındaki testlerle kilitli. `cd functions && npm test`.

---

## Kim bildirim alır?

Bildirim **yalnızca o sporcuyla ilgili** ekip üyelerine gider, sistemdeki herkese
değil. Kadrodaki beş rol:

| Rol | Kapsamı |
|---|---|
| Baş Antrenör | takımın tamamı |
| Yardımcı Antrenör | takımın tamamı |
| Performans Antrenörü | takımın tamamı |
| Fizyoterapist | takımın tamamı |
| **Bireysel Antrenör** | **yalnızca kendisine atanmış sporcular** |

Bireysel antrenörün hangi sporculara baktığı, kadro ekranındaki kartından
seçiliyor. Sporcu seçilmemişse o kişiye hiçbir uyarı gitmez ve kartı bunu yazar.

Hesabın sahibi (koç) baktığı **tüm takımların** uyarılarını alır.

Cihazı eşleştirilmemiş kişi sessizce atlanır; uyarı geri kalan herkese gitmeye
devam eder ve hata üretmez. Takımda o rolden kimse yoksa da aynı şey geçerli.

---

## Ekip üyelerinin hesabı yok — nasıl bildirim alıyorlar?

Atletron'da giriş yapan tek kişi koç. Ekip üyeleri kadroda birer **kayıt**: isim,
telefon, fotoğraf. Şifreleri, hesapları, e-postaları yok.

Telefonlarını uyarılara bağlamanın yolu, uygulamanın check-in formlarında zaten
kullandığı desen: **kişiye özel, tahmin edilemez bir adres**.

```
Koç → Kadro → Teknik Ekip → kişinin kartı → "+ Bildirim linki oluştur"
   → linki WhatsApp'tan O KİŞİYE gönderir
Ekip üyesi → linki telefonunda açar
   → "Bildirimleri aç" → izin verir
   → o telefon artık uyarıları alıyor
```

Aynı sayfa, kişiye takımının günlük verisini de gösterir (salt okunur), **iki sekmede**:

| Sekme | Kaynak | Ne gösterir |
|---|---|---|
| **Wellness** | `wellness_alerts` | sabah formu: skor, uyarı sebebi, ağrı bölgeleri, uyku · zihinsel · fiziksel yorgunluk · kas ağrısı · KAH |
| **RPE** | `rpe_reports` | antrenman sonrası formu: günün en yüksek RPE'si, günün yükü (AU) ve her bölümün RPE / süre / yükü |

Tek link ikisini de açar. Bildirim yalnızca wellness uyarısında gelir; RPE bir
uyarı değil, günün kaydı.

**Dil:** sayfanın sağ üstündeki **TR / EN** seçimi telefonda saklanır — sayfa her
açılışta (ana ekrandan ya da bildirime dokunarak) o dilde açılır. Seçim cihaz
kaydına da yazıldığı için bildirim metni de o dilde gelir.

**Linki gruba atma.** Linki açan herkes o takımın uyarılarını görür — check-in
linkleriyle aynı güven modeli. Kişi ekipten ayrılırsa kartından **Geçersiz kıl**
denir, ya da kadrodan silinir; link kendiliğinden geçersiz olur.

---

## Form hatırlatması — "Hatırlatma Bildirimi Gönder"

Formu unutan sporculara, koç ya da ekip üyesi **istediği an** hatırlatma gönderir.
Otomatik değil, bilerek: formun WhatsApp'tan ne zaman atıldığını sistem bilemiyor,
dinlenme gününü ve izinli sporcuyu da koç biliyor.

```
Uyarı sayfası (alerts.html) → Wellness ya da RPE sekmesi → "Kim doldurdu" kartı
   → "Hatırlatma Bildirimi Gönder" → onay
   → yalnızca BUGÜN o formu doldurmamış sporcuların telefonuna bildirim
```

| | |
|---|---|
| Kime | Kadrodaki (`alert_roster.athletes`) sporculardan o gün formu göndermemiş olanlar. Liste **sunucuda** kayıtlardan (`wellness_alerts` / `rpe_reports` + işlenmemiş `checkins`) yeniden kuruluyor; ekrandaki listeye güvenilmiyor |
| Ne yazıyor | "Ali, bugünkü wellness formunu doldurmayı unutma." / "…antrenman sonrası formunu…" — yalnızca ilk ad ve formun adı; skor, ağrı yok (kadroda reşit olmayan sporcular var) |
| Dokununca | Formun kendisi açılıyor (`checkin.html#k=<takım linki>&f=…`) |
| Sıklık | Aynı takım + gün + form için **30 dakikada bir**. Ekipten iki kişi aynı anda bassa da telefon bir kez çalıyor. Wellness ve RPE sayaçları ayrı |
| Kim basabilir | Eşleşmiş ekip üyesi (yalnızca kendi takımı; linki geçersiz kılınmışsa hiç) ve hesabın sahibi |
| Ekranda | "Bildirimi açık: 3/5 doldurmayan", gönderimden sonra kime gittiği ve kimin bildiriminin kapalı olduğu, bir sonraki gönderim saati. Bildirimi kapalı sporcunun adı "Doldurmayan" listesinde soluk |

### Sporcu bildirimi nasıl açıyor

Bir kez, formu gönderdikten sonra: teşekkür ekranındaki **Hatırlatmalar** kutusu →
**Hatırlatmaları aç** → telefonun izin sorusuna **İzin ver**. İzin telefona ve sporcuya
bağlı, forma değil: wellness ve RPE için tek izin yeter. Aynı kutudan **Kapat** da var.

- **iPhone:** Apple web bildirimini yalnızca ana ekrana eklenmiş sayfada çalıştırıyor.
  Kutu bunu görüp adımları yazıyor: Safari'de Paylaş → Ana Ekrana Ekle → formu ana
  ekrandaki **Atletron Form** simgesinden aç → gönder → Hatırlatmaları aç. Formun
  manifesti linki (token) kısayolun içine gömüyor; simge her açılışta takımın formunu açıyor.
- **Instagram / Facebook içindeki tarayıcı** bildirim izni vermiyor; kutu "Chrome'da aç" diyor.
- **Koç linkleri yenilerse** eski linkle açılmış kayıtlar sayılmıyor (link yanlış kişiye
  gitmişse o kişinin telefonu da çalmayı bırakıyor). Sporcunun kendi telefonu yeni linki
  açtığı an kaydını sessizce tazeliyor.

### Veri

| Koleksiyon | Yazan | Okuyan |
|---|---|---|
| `athlete_push/<fcmToken>__<sporcuId>` | sporcunun telefonu (geçerli check-in linkiyle, kendi oturumu adına) | **yalnızca Cloud Function** |
| `checkin_reminders/<koç>__<takım>__<gün>__<form>` | **yalnızca Cloud Function** (30 dk sayacı, son 10 gönderimin sayıları) | **yalnızca Cloud Function** |

Function: `checkinReminder` (callable; `{action:'status'|'send', kind:'wellness'|'srpe', date}`).
Mantık `functions/reminder.js`, testler `functions/test/reminder.test.js`. `main`'e girince
`functions.yml` diğerleriyle birlikte deploy ediyor. Log: `firebase functions:log --only checkinReminder`
(yalnızca sayılar; isim ve sağlık verisi yok).

---

## Kurulum

### 1. Web Push anahtarı üret

```
Firebase Console → periodization-planner
→ ⚙ Project settings → Cloud Messaging sekmesi
→ "Web configuration" → Web Push certificates → Generate key pair
```

Çıkan anahtarı (`B…` ile başlar) `push-config.js` dosyasındaki `vapidKey`
alanına yapıştır:

```js
var COACHOS_FCM = {
  vapidKey: 'BURAYA',
  ...
```

Gizli bir değer değil — tarayıcıya zaten iniyor ve tek başına hiçbir yetki
vermiyor. Bildirim **gönderme** yetkisi yalnızca Cloud Function'da.

Bu bölümde "Cloud Messaging API (V1) disabled" uyarısı görürsen yanındaki linkten
etkinleştir.

> Anahtar doldurulmadığı sürece uygulama bugünkü gibi çalışır: uyarılar oluşur,
> koç uyarı bildirimine tıklayınca sporcunun Wellness ekranına düşer — sadece
> telefona bildirim gitmez.

> **Koçun kendi cihazı.** Bildirimi bu cihazda açan düğme **Kurulum → Bildirimler**
> bölümünde. (Eskiden ayrı bir "Wellness Uyarıları" sekmesindeydi; o sekme kaldırıldı,
> uyarı listesi ekip üyelerinin `alerts.html` sayfasında durmaya devam ediyor.)

### 2. Anonim girişin açık olduğunu doğrula

```
Authentication → Sign-in method → Anonymous → Enabled
```

Ekip üyesinin sayfası, check-in formuyla aynı anonim oturum desenini kullanıyor.
Check-in formların çalışıyorsa bu zaten açıktır.

### 3. Firestore kurallarını yayınla

```
Firebase Console → Firestore Database → Rules
→ mevcut metnin tamamını sil → yenisini yapıştır → Publish
```

Yapıştırılacak metin `firestore.rules` dosyasında; uygulamanın **Check-in
Formları** sayfasındaki kurulum yardımı da aynı metni kopyalanmaya hazır tutuyor.

CLI ile: `firebase deploy --only firestore:rules --project periodization-planner`

**Bu adım atlanırsa** cihaz kaydı ve uyarı okuma "izin yok" ile döner.

### 4. (İsteğe bağlı) Indeksler

```
firebase deploy --only firestore:indexes --project periodization-planner
```

Zorunlu değil: indeks yokken listeler yine çalışıyor, uygulama sıralı sorgu
reddedilirse sırasız sorguya düşüp sıralamayı kendi yapıyor. İndeks yalnızca
listeyi büyük veride hızlı ve az okumalı tutuyor.

### 5. Cloud Function'ı deploy et

`FIREBASE_SERVICE_ACCOUNT` secret'ı tanımlıysa `main`'e merge yeterli
(`.github/workflows/functions.yml`). Elle:

```bash
cd functions && npm ci && npm test
firebase deploy --only functions --project periodization-planner
```

`npm test` yeşil değilse deploy etme.

**Faturalandırma olmadan ne çalışır:** Cloud Functions Google'ın Blaze planını (kart
tanımlı faturalandırma hesabı) istiyor. Ekip üyesinin telefon sayfası günün Wellness/RPE
listesini ve "kim doldurdu" şeridini artık doğrudan sporcunun formundan (`checkins`)
kuruyor; bu kısım ücretsiz Spark planında da çalışıyor. Functions yoksa ya da deploy
edilemiyorsa yalnızca **push bildirimleri** gitmez (iş akışı bunu uyarı olarak yazar).
Gönderimler 14 gün `checkins`'te tutuluyor (koçun uygulaması daha eskisini siliyor).

İki function gönderimleri işliyor: `wellnessAlert` (Firestore tetikleyicisi, hızlı yol)
ve `processCheckins` (HTTPS, tetikleyiciden bağımsız ikinci kapı). Form gönderimi yazınca,
ekip üyesinin sayfası ve koçun uygulaması açılınca `processCheckins`'i çağırıyor; tetikleyici
olay almayı bıraksa bile (8 Ekim'de bir deploy sonrası olan buydu) gönderimler işleniyor.
**Teşhis:** `checkins` koleksiyonunda `alertClaimedAt`/`alertSent` (wellness) ya da
`rpeRecordedAt` (RPE) damgası olmayan, birkaç dakikadan eski doküman varsa tetikleyici
çalışmıyor demektir; function loglarında "tetikleyicinin işlemediği gönderimler HTTPS ile
işlendi" uyarısı da bunu söyler. Çaresi function'ı yeniden deploy etmek.

### 6. Statik dosyaları yayınla

`index.html`, `alerts.html`, `push-config.js`, `firebase-messaging-sw.js`,
`manifest.webmanifest`, `alerts.webmanifest` ve simgeler (`icon-192.png`,
`icon-512.png`, `icon-maskable-512.png`) sitenin **kök dizininde** olmalı.
Simgeler eksikse sayfa açılır ama "uygulama olarak yükle" seçeneği hiç çıkmaz. Service worker yalnızca
kendi dizininin kapsamını alabildiği için `firebase-messaging-sw.js` kökte
duruyor; adı da sabit — Firebase SDK tam olarak o adresi arıyor.

> Service worker tarayıcıda agresif önbelleğe alınıyor: deploy sonrası bir kez
> hard refresh (Ctrl+Shift+R) yap.

---

## iPhone / iPad

Apple, web push'u **yalnızca ana ekrana eklenmiş** sayfalarda çalıştırıyor. iOS
kullanan herkesin (koç dahil) bir kerelik yapması gereken:

1. Safari'de sayfayı aç
2. Alttaki **Paylaş** → **Ana Ekrana Ekle**
3. Uygulamayı **ana ekrandan** aç
4. Bildirim iznini orada ver

Uygulama bunu algılayıp adımları ekranda gösteriyor. Android ve masaüstünde bu
adım gerekmiyor.

Her iki sayfanın da kendi manifesti var: uygulama `manifest.webmanifest`, ekip
üyesinin uyarı sayfası `alerts.webmanifest`. Ayrı olmaları zorunlu — ana ekrana
eklenen sayfa manifestteki `start_url`'den açılıyor ve ortak bir manifest, "Ana
Ekrana Ekle" diyen ekip üyesini koçun giriş ekranına düşürürdü.

### Android / masaüstünde "uygulama olarak yükle"

Uyarı sayfası artık Chrome'un kurulabilir saydığı bir sayfa: `beforeinstallprompt`
olayı yakalanıp sayfadaki **"Ana ekrana ekle"** düğmesine bağlanıyor (tarayıcının
kendi ipucu adres çubuğunun içinde kalıyor ve sahada kimse görmüyordu).

Bunun çalışması için iki şey düzeltildi; ikisi de kurulumun ön koşuluydu:

- **Simge ölçüleri.** Manifestler `logo-mark.png`'yi 192×192, `logo.png`'yi
  512×512 diye bildiriyordu; dosyalar gerçekte 512×512 ve 2400×603'tü. Tarayıcı
  bildirilen ölçüyü indirdiği görselle karşılaştırıyor ve tutmayanı hiç saymıyor —
  yani manifestin geçerli tek bir simgesi yoktu ve sayfa kurulabilir sayılmıyordu.
  Yerlerini `icon-192.png`, `icon-512.png` ve maskeli `icon-maskable-512.png`
  aldı.
- **`fetch` dinleyicisi.** Tarayıcı, kapsamda `fetch` olayını dinleyen etkin bir
  service worker arıyor. `firebase-messaging-sw.js` yalnızca bildirim
  dinliyordu; artık bir `fetch` dinleyicisi de var. Kapsamı bilerek dar:
  `index.html` dâhil her istek dokunulmadan ağa gidiyor, yalnızca uyarı sayfası ve
  süsleri **önce ağ** kuralıyla bir kopya bırakıyor (ağ yokken uygulama bembeyaz
  açılmasın diye). Uygulamanın güncellenmesi bundan etkilenmiyor.

---

## Kontrol listesi (deploy sonrası)

| Test | Girdi | Beklenen |
|---|---|---|
| 1 | Uyku 4 · Zihinsel 4 · Fiziksel 4 · Kas ağrısı 4 · ağrı yok | bildirim **yok** (skor 4.0) |
| 2 | Uyku 4 · Zihinsel 4 · Fiziksel 3 · Kas ağrısı 3 · ağrı yok | bildirim **yok** (skor tam 3.5) |
| 3 | Uyku 4 · Zihinsel 4 · Fiziksel 3 · Kas ağrısı 3 · **orta ağrı** | **bildirim** (ağrı tek başına yeter) |
| 4 | Uyku 4 · Zihinsel 3 · Fiziksel 3 · Kas ağrısı 3 · ağrı yok | **bildirim** (skor 3.25) |
| 5 | Uyku 5 · Zihinsel 5 · Fiziksel 5 · Kas ağrısı 5 · **yüksek ağrı** | **bildirim** (skor 5.0 ama ağrı var) |
| 6 | bildirime tıkla (uygulama kapalı) | **`alerts.html`** — uyarı listesi açılır |
| 7 | aynı sporcu aynı gün ikinci kez gönderir | telefonda **tek** satır (uyarı güncellenir) |
| 8 | bildirime tıkla (uyarı sayfası **açık** bir sekmede) | o sekme öne gelir, yeni sekme açılmaz — **başka** bir Atletron sayfası (ör. check-in formu) açıksa ona dokunulmaz |
| 9 | Atletron **ekranda açıkken** uyarı oluşsun | bildirim yine görünür (sayfa kendisi gösteriyor), **iki kopya çıkmaz** |
| 10 | koç ya da ekip üyesi bildirime tıklar | herkeste aynı yer: **`alerts.html`** — en ağır durumdaki sporcu en üstte |
| 11 | koç ikinci bir takıma hiç geçmemişken o takımdan uyarı | o takımın ekibi de bildirim alır |
| 12 | aynı sporcu aynı gün 09:00 kötü, 14:00 iyi gönderir | Kadro ekranında **14:00** değerleri görünür |

2 numaralı test en kritiği: tam 3.5 uyarı **vermemeli**.

9 ve 12 numaralı testler yeni: ikisi de sahada "bildirim bazen gelmiyor" /
"düzeltmem geri alındı" olarak görülen hatalardı.

---

## Sık karşılaşılanlar

| Belirti | Sebep / çözüm |
|---|---|
| "Bildirim kurulumu tamamlanmamış" | `push-config.js` içindeki `vapidKey` boş → 1. adım |
| Uyarı listesi "izin yok" diyor | Kurallar yayınlanmamış → 3. adım |
| Cihaz kaydedilemiyor | Kurallar yayınlanmamış, ya da ekip üyesinin linki geçersiz kılınmış |
| iPhone'da izin düğmesi hiç çıkmıyor | Ana ekrana eklenmemiş → iOS bölümü |
| "Bildirimler bu tarayıcıda engellenmiş" | Daha önce "Engelle" denmiş → adres çubuğundaki kilit → Bildirimler → izin ver → sayfayı yenile |
| Uyarı oluşuyor ama kimseye gitmiyor | Uyarı satırının **altındaki teslim raporuna** bak: kimin cihazı eşleşmemiş, kimde hangi hata var, kadro yayımlanmış mı — hepsi orada yazıyor |
| Bildirim geldi ama tıklayınca yanlış yere gidiyor | Kadro özeti eski bir adresle yayımlanmış; uygulamayı bir kez aç, kendini tazeler |
| Bir telefon hem koç hem ekip üyesi olarak açıldı | İkisi birlikte yaşıyor: iki sayfa ayrı Firebase uygulaması adı kullandığı için ayrı birer cihaz kaydı oluşuyor. Aynı uyarı iki kez gönderilebilir ama telefon ikisini aynı etiketle tek bildirimde birleştiriyor |
| Aynı telefonda **iki farklı ekip linki** açıldı | Bunlar çakışıyor: ekip üyesi sayfası tek bir eşleşme kaydı tutuyor, en son açılan link geçerli olur. İki takıma bakan kişiye iki ayrı cihaz gerekiyor |
| Bir gün çalıştı, sonra herkeste tamamen kesildi | Eski bir hataydı: bozuk bir mesaj (`invalid-argument`) bütün cihaz kayıtlarını silebiliyordu. Düzeltildi — artık yalnızca gerçekten dönmüş token'lar siliniyor |
| Uygulama açıkken bildirim gelmiyordu | Eski bir hataydı: Firebase'in worker'ı görünür bir sekme varsa bildirimi göstermiyor. Düzeltildi — sayfa artık bildirimi kendisi gösteriyor |

Function logları: `firebase functions:log --only wellnessAlert`

Log satırları boru hattının her adımını adıyla söylüyor: kriter karşılanmadı ·
gönderim zaten işlenmiş · kadro dokümanı yok · bildirilecek cihaz yok · uygulama
adresi bilinmiyor · uyarı gönderildi (kaç cihaz, hangi hatalar). Sporcunun
skorları ve ağrı bölgeleri **loglara yazılmıyor**; bir bildirimin neden
ulaşmadığını anlamak için gerekmiyorlar.

---

## Veri modeli

| Koleksiyon | Yazan | Okuyan |
|---|---|---|
| `wellness_alerts` | **yalnızca Cloud Function** | koç (tüm takımları) · ekip üyesi (yalnızca kendi takımı) |
| `push_tokens` | cihazın sahibi (kendi kaydı) | **yalnızca Cloud Function** |
| `staff_links` | koç | adresi bilen |
| `staff_members` | ekip üyesi (kendi kaydı, linkiyle doğrulanır) | kendisi |
| `alert_roster` | koç | **yalnızca Cloud Function** |
| `rpe_reports` | **yalnızca Cloud Function** | koç (tüm takımları) · ekip üyesi (yalnızca kendi takımı) |
| `athlete_push` | sporcunun telefonu (form hatırlatması) | **yalnızca Cloud Function** |
| `checkin_reminders` | **yalnızca Cloud Function** | **yalnızca Cloud Function** |

**1 sporcu = 1 kayıt.** Aynı sabah on yedi sporcu form doldurursa on yedi ayrı
kayıt oluşur; birleştirilmezler. Bunların kriteri aşanları `flagged: true`. Uyarı kaydının adı sporcu + tarihten türediği için
aynı sporcunun aynı günkü ikinci gönderimi yeni kayıt açmaz, mevcut kaydı
günceller.

Uyarı kaydı şunları taşır: sporcu, takım, tarih, Overall Wellness, bileşen
skorları (uyku / zihinsel yorgunluk / fiziksel yorgunluk / kas ağrısı / dinlenik nabız;
eski formdan gelen gönderimde tek `fatigue`), orta ve yüksek ağrı
bölgeleri, uyarı sebepleri, bildirim gönderilen kişiler ve teslim durumu.

Teslim tarafında üç alan daha var ve hepsi tek bir soruyu cevaplıyor — **"bu
bildirim neden gelmedi?"**:

| Alan | Anlamı |
|---|---|
| `recipients[]` | kime gitti: `staffId`, ad, rol, **cihaz türü** (`android` / `ios-pwa` / `desktop`), `sent` \| `failed` ve hata kodu |
| `unreachable[]` | kapsamda olduğu hâlde **hiç cihaz eşleştirmemiş** ekip üyeleri |
| `rosterPublished` | takımın kadro özeti o an bulutta var mıydı |
| `flagged` | gönderim uyarı kriterini aştı mı — `false` ise bildirim hiç denenmedi |

Koçun uyarı listesi bu üçünü, ulaşmayan biri varsa satırın altında yazıyor.
Cihaz token'ları buraya **girmiyor**: bir cihaz adresi, uyarı geçmişinde durmasına
gerek olmayan bir sırdır; kim olduğu `staffId` ve isimle zaten belli.

Ekip üyesinin uyarı sayfası (`alerts.html`) **yalnızca bugünü** gösteriyor: sorgu
`date == <cihazın yerel günü>` ile sınırlı ve sayfa her öne geldiğinde gün yeniden
kontrol ediliyor (gece yarısını geçen açık sekme ertesi sabah dünü dinliyor
kalmasın). Geçmiş günler uygulamanın kendi sporcu ekranında duruyor.

Uyarılar `checkins` koleksiyonundan **bağımsız** yaşıyor: koçun tarayıcısı
check-in dokümanını işledikten ~10 dakika sonra siliyor, uyarı kaydı kalıcı.

### Güvenlik

- Uyarıyı **yalnızca sunucu** üretiyor; tarayıcıya yazma izni verilmiyor. Bir
  istemcinin uyarı üretebilmesi, o istemcinin başka kullanıcıların telefonuna
  bildirim gönderebilmesi demek olurdu.
- Cihaz token'ları hiçbir istemciye okutulmuyor; yalnızca gönderimi yapan
  function okuyor.
- Bir ekip üyesi yalnızca kendi takımının uyarılarını görebiliyor — kurallar bunu
  eşleşme kaydındaki `teamId` üzerinden sunucuda uyguluyor, istemci filtresine
  güvenilmiyor.
- Bildirim gönderimi için saklanan bir sır yok: function, projenin varsayılan
  servis hesabıyla FCM'e gidiyor.

### Kulüp bağımsızlığı

Kodda hiçbir kulüp, takım, sporcu ya da kişi kimliği gömülü değil. Uygulamanın
yayınlandığı adres bile sabit değil — koçun tarayıcısı onu kadro özetine yazıyor,
bildirimin derin linki oradan kuruluyor. Yeni bir kulüp ya da takım için yeniden
kodlama gerekmiyor.

### Bundan sonrası

Uyarı kaydı, bildirim kanalından bağımsız duruyor: sebepler cümle olarak değil
kod olarak (`low_score`, `pain`) saklanıyor ve alıcılar kayıtta listeleniyor. SMS
ya da e-posta kanalı eklemek, aynı kaydı okuyan ikinci bir gönderici yazmak
demek — uyarı mantığına dokunmadan.
