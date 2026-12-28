# CoachOS · Sprint Analizi

Atletik Profil içinde, Tüm test sonuçları satırının hemen üstünde açılır. Kaynaklar `src/app/409-sprint*.jsx`, `src/19zzzz-sprint.css` ve `sprint-worker.js` dosyalarındadır. Sporcu, takım ve seçili çalışma alanı 690 → 430 → 420 → 410 bileşenlerinden gelir. Kaynakları birleştirmek için `node assemble.js` çalıştırılır.

## Kullanım ve ölçüm sınırları

- Yan görüntü zorunlu. Ön görüntü varsayılan olarak ayrı bir koşudur. Aynı sprintte iki oynatıcıda ortak olayı seçip eşleşmeyi doğrulayın. İki zaman ölçeği de biliniyorsa kare ve olay düğmeleri diğer açının karşılık gelen zamanına gider.
- En fazla 15 saniye seçin. İlk kullanımda MediaPipe Tasks Vision ve Mediabunny jsDelivr üzerinden, Pose Landmarker Heavy modeli (yaklaşık 31 MB) Google Storage üzerinden alınır. Worker kareleri sunum zamanıyla sırayla çözer. İlk yüklemede internet gerekir. MediaPipe 1.x çalışma zamanı Google'a kullanım istatistiği (işletim sistemi, sürüm, kare sayısı, gecikme) göndermek ister, `sprint-worker.js` bu isteği keser. WebCodecs veya model çalışmazsa görüntü oynatılabildiği ölçüde elle işaretleme kullanılabilir.
- Zaman ölçeğini ("Videonun yavaşlatma oranı") yalnızca biliniyorsa seçin. Seçilmezse temas süresi ve adım/sn hiç gösterilmez. Sabit 240 → 30 dönüşümünde 8× seçilir. Değişken ağır çekimde bilinmiyor seçilmelidir. Yinelenen görüntü ve zaman aralığı denetimi her hız değişimini saptayamaz. İlk temas ve ayrılma adayları için topuk, ön ayak, ayak bileği, kalça ve zemin kullanılır. Yatay zemin tahminini iki noktayla düzeltmek olayları yeniden bulur. Olaylar ve taraflar gözle doğrulanmalıdır.
- Tüm sonuçlar 2B tahmindir. Klinik yorum veya teknik puan üretilmez. Karar ekranındaki öneriler kurala bağlı hipotezlerdir, karar antrenörün. Ön görüntüde adım genişliği verilmez. Yan mesafeler yalnız sabit kamera ve koşu düzlemindeki bilinen metre/piksel oranıyla anlamlıdır.
- Düzenleme kayıttan önce yapılır. Arşivde yalnızca olaylar, düzeltmeler ve seyrek ön görünüm örnekleri için iskelet vardır. Arşiv kopyasından yeniden analiz yapılmaz.

## Karar ekranı

Panel açılınca ilk görünen bölüm (`SprintDecision`, `409-sprint-decision.jsx`). Bütün etiketleri `SprintRules` (`409-sprint-rules.jsx`) koyar, ekranda ve yapay zekâda karar yoktur. "Sporcu / Takım" düğmesi takım tablosunu (`SprintTeam`) açar.

| Ölçüm | Kaynak | Geçici eşik (MDC95) |
|---|---|---|
| 0–5 m, 0–10 m, 10–20 m (t20 − t10) | `tests[]` içindeki fotosel süreleri, günün en iyisi | 0,094 sn |
| İlk 3 adım temas süresi | onaylı video | deneme başına CV %10, iki denemede değerin %19,6'sı |
| İlk 3 adım frekansı, 2 / (t₃ − t₁) | onaylı video | temasın değeri **varsayıldı**, güven bu yüzden düşük |
| Gövde açısı, 1. ve 3. adımın ayrılmasında, dikeyden | onaylı video | 5° |
| Kaval açısı, 1. ve 2. adımın temasında, yataydan | onaylı video | 5° |

- Süre eşiği genç sprinterlerin 20 m MDC95 değeridir (Applied Sciences 2026). 5 m, 10 m ve 10–20 m için aynı değer varsayıldı. Temas CV'si üst sınırdır (JSSM 2017). Açı eşiği 2B video için bildirilen ±3–5° aralığının üst ucudur. Kaynaklar antrenörün "Kanıta Dayalı Yeniden Tasarım Planı" belgesinden alındı, özgün yayınlardan ayrıca doğrulanmadı.
- Takımda 15 veya daha fazla sporcu 2–3 gün arayla iki kez ölçülünce TE = SD(fark) / √2 kendiliğinden hesaplanır ve geçici eşiğin yerini alır. Eşik = en büyük (MDC95, SWC). SWC = 0,2 × grup SD, en az 5 sporcu ister.
- Etiket: eşiğin altı DEĞİŞİM YOK, üstü GELİŞTİ veya GERİLEDİ. BELİRSİZ yalnız veri kalitesinde çıkar: tek deneme, kamera dikliği onaysız, temas ve frekansta 120 fps altı, farklı başlangıç duruşu. Test günü hazırlık 2,5 altındaysa ya da bacak veya bel ağrısı 2 ve üstündeyse gerileme BAĞLAM olur.
- ÖNCELİK: iki test üst üste gerileme **ya da** 0–5 / 0–10 m'de olgunlaşma grubunun en yavaş %20'si ile birlikte kişisel aralığın dışına çıkan bir video ölçümü. İZLE: tek gerileme, iki testte birikip eşiği aşan düşüş, sağ–sol farkında üç koşuldan ikisi. İYİ: gelişme ya da grup ortancasının üstünde ve sabit.
- Sıra: |Δ| / eşik × kanıt ağırlığı (süre 3, video 2) × değiştirilebilirlik (süre 1, video 1,5 — çalışma varsayımı). Aynı öneriye çıkanlar birleşir, en fazla 3 gösterilir.
- Sağ–sol yalnız temas süresinde okunur. 1. ve 3. adım aynı ayak olduğundan ortalamaları 2. adımla kıyaslanır. Koşullar: fark %10'dan büyük, iki ardışık testte denemelerin en az üçte ikisinde aynı taraf, performans düşüşü, ağrı veya yana sıçrama farkıyla destek.
- Olgunlaşma: oturma boyu varsa Mirwald (PHV kartı), yoksa Moore 2015 (yaş × boy). Cinsiyet, doğum tarihi veya boy eksikse tahmin edilmez, eksik alan yazılır ve grup kıyası yapılmaz.
- F0, V0, Pmax, uyluklar arası açı, temas mesafesi, grup ortancası ve dış veri yalnız "Detayı aç" altındadır.

### Videodan kayda

Analizden sonra "İlk 3 adımı onayla" bölümü altı olay karesini listeler. Antrenör her kareye gider, gerekirse kaydırır ve onaylar. Altısı da onaylanmadan kayda ekleme açılmaz. Yalnız sayılar `ath.sprintRuns[]` dizisine yazılır, video cihazda kalır. Kayıtta tarih, deneme, duruş, önde basan ayak, fps, kamera dikliği, isteğe bağlı 0–10 m süresi ve işaretleyenin kullanıcı kimliği bulunur. Aynı gün ikiden fazla deneme varsa ve hepsinin süresi girilmişse en iyi ikisinin, yoksa tümünün ortalaması alınır.

### Metinler

Antrenör özeti ve aile metni hazır cümlelerden gelir. "Yapay zekâyla yaz" isteğe bağlıdır: `SprintRules.findings` çıktısı (sayılar, yaş, etiketler; ad, ağrı, video yok) gider, yanıt `SprintRules.check` ile denetlenir. Veride olmayan sayı, yasak ifade, değişen öncelik ya da ters yön varsa hazır metne dönülür. Onay `ath.sprintText` alanında o günkü sonuca bağlı saklanır, ölçüm değişince düşer. Metin kendiliğinden kimseye gönderilmez.

### İzinler

Profili Düzenle › Sağlık ve İzinler: `mediaConsent` tanıtım, `videoConsent` sprint videosunun analizi içindir. Analiz izni "verilmedi" ise yeni video analizi başlatılamaz, boşsa panel uyarır.

## Ayrıntılı açılar

Oynatıcının altında kapalı gelir (`SprintKinematics`, hesap `SprintMath.kinematics`). Referans, sağ–sol hükmü ve öneri içermez. Ölçülen açıya tıklamak videoyu o kareye götürür. Değerler `report.kin` ile arşive yazılır.

- İvmelenme: gövde ve kaval açısı her ayağın ilk temasında, uyluklar arası açı ayrılmada.
- Uçan bölge: KM–ayak açısı, serbest diz açısı, en büyük uyluk fleksiyonu, her tarafın son 3 ölçümünün ortancası. 30 m altındaki denemelerde kapalı gelir, antrenör "Videoda var / yok" ile değiştirir. Seçim `phases` alanında saklanır.
- Kadrajda başka kişiler olabilir. Worker karede bulduğu en çok 3 kişiyi döndürür, `SprintMath.track` her birini kareler boyunca izler ve en çok yol alanı sporcu sayar. Yanlış kişi seçildiyse "İskelet yanlış kişide, değiştir" sıradakine geçer. Yalnız başka biri sporcuyla üst üste geldiğinde ya da taraf karıştığında kare ölçülmez.

## Analiz sonrası görünüm

Oynatıcı ekran yüksekliğinin %46'sını ve 380 pikseli geçmez, 2× ve 4× yakınlaştırma sporcuya ortalanır. Açık gelenler: özet, oynatıcı, açı okuması, ilk 3 adımın onayı, antrenör notları. Kapalı gelenler: "Ayrıntılı açılar", "Elle düzelt" (nokta, zemin, eşik, olay listesi, metre/piksel), "Adım tablosu". Adım tablosunda değeri olmayan sütun çizilmez. Arşiv alanları yalnız `videoAllowed` açıksa, orijinal seçeneği yalnız `originalAllowed` açıksa görünür.

## Taslaklar

Video seçildiği andan itibaren taslak kendiliğinden bu tarayıcıya kaydedilir (`SprintDrafts`, IndexedDB `coachos-sprint`). Orijinal video, izleme kopyası, iskelet, olaylar, geri alma geçmişi ve notlar saklanır. Panelde "Bu cihazdaki taslaklar" listesinden açılınca video yeniden seçilmez, analiz yeniden çalışmaz. "Yeniden analiz et" aynı videoyla aralık seçimine döner.

- Taslak yalnız o cihaz ve tarayıcıdadır, senkrona veya sunucuya gitmez. Liste oturum, çalışma alanı, takım ve sporcuya göre ayrılır.
- Taslak arşive kaydedilince, elle silinince veya hesap silinince kaldırılır. Çıkış yapmak silmez, aynı hesapla yeniden girince görünür. Sporcuyu kadrodan silmek taslağı kaldırmaz.
- Boş alan yetmezse veya gizli pencerede kayıt yapılamazsa panel uyarır. Tarayıcı verisini temizlemek taslakları da siler. Safari, site 7 gün kullanılmazsa kendisi silebilir.

## Özel arşiv

Bu dal üretime dağıtılmadı. Mevcut Firebase Auth, Firestore, Cloud Functions ve Storage kullanılır. Yeni kullanıcı, herkese açık bağlantı veya istemcide servis anahtarı gerekmez.

- `functions/sprint.js` ve `functions/index.js` içinde `sprintArchive` ile `sprintCleanup` tanımlı. Bölge europe-west1. Bunların, hesap silme fonksiyonu güncellemesinin ve `firestore.indexes.json` içindeki sprintRecords dizininin ayrıca yayımlanması gerekir. Cloud Scheduler ve depolama maliyetlerini etkinleştirmeden önce kontrol edin. Projenin mevcut deploy listesi yeni fonksiyonları otomatik kapsamıyor.
- Yeni alanlara doğrudan istemci erişimi mevcut kurallarda varsayılan olarak kapalı. Canlı kurallar ve bucket IAM ayrıca doğrulanmalı. Taşınmış hesaplarda workspace üyeliği, takım kapsamı, sporcu belgesi ve rol, eski hesaplarda sahip ve kayıtlı kadro denetlenir.
- Yetkili yönetici, belgelenmiş izin varsa `sprintVault/{ws}/teams/{team}/athletes/{athlete}` belgesinde `videoAllowed: true` tanımlar. Orijinal için ayrıca `originalAllowed: true` gerekir. Varsayılan kapalıdır. Uygulama kendisine izin veremez. Listede sadece izin durumu ve 12 özet döner. Aynı yolun altındaki `sprintRecords/{id}` özet, `details/report` küçük JSON raporudur. Mevcut profil şeması değişmez.
- Videoların tek kalıcı konumu özel `sprint-private/{çalışma alanı özeti}/{rastgele kimlik}` alanıdır. Her oynatmada kimlik yeniden doğrulanır ve seçili video tarayıcıya alınır. Yerel oynatıcı ileri geri sarabilir. HTTP Range kullanılmaz. Kaynak zamanı eksi saklanan başlangıç ofseti izleme zamanıdır. Sonradan seçilen eş hızdaki kopyada ofset sıfırdır.
- Sunucu dosya başına 28 MiB ve 90 sn sınırı uygular. İsteğe bağlı `SPRINT_BYTES` ve `SPRINT_FILES` çalışma alanı başına toplam kotayı belirler. Varsayılanlar 1 GiB ve 500 dosyadır. İşlem içinde ayrılan kota, yarım dosyaları da kapsar. Tamamlanmamış yüklemeler 24 saatten sonra günlük temizlik kapsamına girer. Tamamlanmış analizlere otomatik süreli silme uygulanmaz.
- Geri dönüş için önce yeni yazımları durdurun. Arşivi ve izin kayıtlarını koruyarak önceki web sürümüne dönülebilir. Başlamış aktarımların temizlenmesinden sonra yeni işlevler ve dizin devre dışı bırakılabilir.

## Tekrarlanabilir yerel doğrulama

`node tools/sprint-test.js` hesaplamaları, `node sprint-rules-test.js` karar kurallarını sınar. `functions` içinde `npm ci` ve `npm test` sunucu denetimlerini çalıştırır. Tarayıcı testi için Chromium ve ffmpeg bulunan Linux ortamında depo kökünden aşağıdaki komutlar kullanılabilir.

```sh
export SPRINT_TEST_DIR="$(mktemp -d)"
export NODE_PATH="$SPRINT_TEST_DIR/node_modules"
npm install --prefix "$SPRINT_TEST_DIR" react@18 react-dom@18 playwright mediabunny@1.66.8 @mediapipe/tasks-vision@1.5.0
curl -fLsS https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_heavy/float16/1/pose_landmarker_heavy.task -o "$SPRINT_TEST_DIR/heavy.task"
ffmpeg -loglevel error -f lavfi -i testsrc2=size=320x240:rate=30 -t 1 -c:v libx264 "$SPRINT_TEST_DIR/test.mp4"
node tools/sprint-browser.cjs
TWO_VIEWS=1 node tools/sprint-browser.cjs
```

Test, paneli Chromium'da gerçek worker ve sunucu işleyicisiyle açar. Firebase için `functions/test/sprint-local.js` içindeki bellek adaptörünü kullanır. Son tek açılı denemede 1 saniyelik sentetik görüntü için özet JSON 515 bayt, sessiz kopya 141.567 bayttı. Bu ölçümler gerçek koşuya genellenemez. Taslağın yenilemeden sonra açılması, ağ kesintisi, eksik açıyı yeniden yükleme, yenileme, isteğe bağlı izleme ve iki silme işlemi yerel olarak sınandı.

Canlı Firebase izinleri, eşzamanlı kota yarışı, zamanlanmış temizlik, iki fiziksel cihaz, iOS ve Android ile gerçek 120–240 FPS sprint videolarında saha doğrulaması bekliyor. Antrenör işaretleriyle olay bazında hata ölçümü yapılmadı.
