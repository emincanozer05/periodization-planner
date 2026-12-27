# CoachOS · Sprint Analizi

Atletik Profil içinde, Tüm test sonuçları satırının hemen üstünde açılır. Kaynaklar `src/app/409-sprint*.jsx`, `src/19zzzz-sprint.css` ve `sprint-worker.js` dosyalarındadır. Sporcu, takım ve seçili çalışma alanı 690 → 430 → 420 → 410 bileşenlerinden gelir. Kaynakları birleştirmek için `node assemble.js` çalıştırılır.

## Kullanım ve ölçüm sınırları

- Yan görüntü zorunlu. Ön görüntü varsayılan olarak ayrı bir koşudur. Aynı sprintte iki oynatıcıda ortak olayı seçip eşleşmeyi doğrulayın. İki zaman ölçeği de biliniyorsa kare ve olay düğmeleri diğer açının karşılık gelen zamanına gider.
- En fazla 15 saniye seçin. İlk kullanımda MediaPipe Tasks Vision ve Mediabunny jsDelivr üzerinden, Pose Landmarker Heavy modeli (yaklaşık 31 MB) Google Storage üzerinden alınır. Worker kareleri sunum zamanıyla sırayla çözer. İlk yüklemede internet gerekir. MediaPipe 1.x çalışma zamanı Google'a kullanım istatistiği (işletim sistemi, sürüm, kare sayısı, gecikme) göndermek ister, `sprint-worker.js` bu isteği keser. WebCodecs veya model çalışmazsa görüntü oynatılabildiği ölçüde elle işaretleme kullanılabilir.
- Zaman ölçeğini ("Videonun yavaşlatma oranı") yalnızca biliniyorsa seçin. Seçilmezse temas süresi ve adım/sn hiç gösterilmez. Sabit 240 → 30 dönüşümünde 8× seçilir. Değişken ağır çekimde bilinmiyor seçilmelidir. Yinelenen görüntü ve zaman aralığı denetimi her hız değişimini saptayamaz. İlk temas ve ayrılma adayları için topuk, ön ayak, ayak bileği, kalça ve zemin kullanılır. Yatay zemin tahminini iki noktayla düzeltmek olayları yeniden bulur. Olaylar ve taraflar gözle doğrulanmalıdır.
- Tüm sonuçlar 2B tahmindir. Klinik yorum veya teknik puan üretilmez. Kinematik Tablo'daki yorum ve müdahale kurala bağlı antrenman önerisidir. Ön görüntüde adım genişliği verilmez. Yan mesafeler yalnız sabit kamera ve koşu düzlemindeki bilinen metre/piksel oranıyla anlamlıdır.
- Düzenleme kayıttan önce yapılır. Arşivde yalnızca olaylar, düzeltmeler ve seyrek ön görünüm örnekleri için iskelet vardır. Arşiv kopyasından yeniden analiz yapılmaz.

## Kinematik Tablo

Yandan video analiz edilince oynatıcının altında açılır, olay ya da nokta düzeltildikçe yenilenir. Hesap `SprintMath.kinematics`, durum kararı `SprintMath.judge`, metinler `sprintKinGroups` içindedir. Ölçülen açıya tıklamak videoyu o kareye götürür. Değerler `report.kin` ile arşive yazılır. Bu alanı olmayan eski kayıtlarda tablo görünmez.

| Parametre | An | Ölçüm | Referans |
|---|---|---|---|
| Gövde açısı | Her ayağın ilk teması | Kalça → omuz, dikeyden | 56° ¹ |
| Tibia açısı | Her ayağın ilk teması | Bilek → diz, dikeyden | 41° ¹ |
| Uyluklar arası açı | İlk temasın ayrılması | İki uyluk arası, taraf iten bacak | yok |
| KM–ayak açısı | Temas | Kütle merkezi → ayağın ortası, dikeyden | 16–18° ² |
| Serbest diz açısı | Karşı temas | Kalça–diz–bilek iç açısı, taraf havadaki bacak | 62–68° ² |
| Maks. uyluk fleksiyonu | Salınım | Uyluğun dikeyden öne en büyük açısı | 63–65° ² |

- ¹ Antrenörün verdiği örnek rapordan alındı (5 elit sprinter, atalet sensörü). Özgün yayının tablosuna erişilemedi, **iki sayı kaynağından doğrulanmadı**. Aday kaynak Donaldson, Bayne ve Bezodis 2020, ISBS Proceedings 38(1), 188.
- ² Clark ve ark. 2025, Tablo 1, üç takım sporu alt grubunun ortalamaları (n = 70, 30–40 m, 2B video), [doi:10.3389/fspor.2025.1535798](https://doi.org/10.3389/fspor.2025.1535798). Kütle merkezi aynı yedi parçalı modelle (ayak, baldır, uyluk, baş-kol-gövde) hesaplanır. Yayın ayaktaki noktayı metinde belirtmediği için topuk ile ön ayağın ortası kullanıldı.
- Maksimum hız satırları her tarafın son 3 ölçümünün ortancasıdır. Bu evre 20 m altındaki denemelerde kapalı gelir, antrenör "Videoda var / yok" düğmesiyle değiştirir. Uçan sprint videolarında ivmelenme evresi aynı düğmeyle kapatılmalıdır. Seçim `phases` alanında saklanır.
- Durum: sağ–sol farkı 5°'yi aşarsa ya da bir taraf referanstan geliştirilmesi gereken yönde 5°'den fazla saparsa İzle, ikisi birden varsa Öncelik. 5° payı, 2B poz tahmininin yürüyüşte kalça ve diz için bildirilen ortalama hatasına dayanır (< 5,2°, [doi:10.1016/j.gaitpost.2025.04.016](https://doi.org/10.1016/j.gaitpost.2025.04.016)). Sprintte hata daha büyük olabilir.
- Birden çok kişi veya taraf karışması olan kareler ölçülmez. Salınımın tepesi görünmüyorsa uyluk fleksiyonu boş kalır.

## Analiz sonrası görünüm

Açık gelenler: özet, oynatıcı, açı okuması, Kinematik Tablo, antrenör notları. Kapalı gelenler: "Elle düzelt" (nokta, zemin, eşik, olay listesi, metre/piksel), "Kaynak ve ölçüm notları", "Adım tablosu". Adım tablosunda değeri olmayan sütun çizilmez. Arşiv alanları yalnız `videoAllowed` açıksa, orijinal seçeneği yalnız `originalAllowed` açıksa görünür.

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

`node tools/sprint-test.js` hesaplamaları sınar. `functions` içinde `npm ci` ve `npm test` sunucu denetimlerini çalıştırır. Tarayıcı testi için Chromium ve ffmpeg bulunan Linux ortamında depo kökünden aşağıdaki komutlar kullanılabilir.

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
