# Atletron · Sprint Analizi

## Video analizi

Sporcunun Atletik Profil sekmesindeki **Sprint analizi** yalnız kayıtlı analizleri listeler (ad, tarih, **Sil**). Karta dokununca sonuç açılır, silmeden önce onay istenir. İlk dört adım kartı, fotosel ve video arşivi, eşikler ve model doğrulaması **⋯** menüsündedir. Listede "İlk dört adım" adıyla duran eski denemeler o günün kartını açar.

**Yeni analiz** üç ekrandır:

1. **Video.** Yandan çekilmiş bütün bir koşu. Ad, tarih, sprint fazı ve gerekirse gerçek çekim hızı girilir. **Analiz Et** MediaPipe Pose Landmarker Heavy'yi cihazda çalıştırır.
2. **Ölçüm kontrolü.** İskelet ve açılar videoyla aynı karede çizilir, ayrı ayrı kapatılabilir. Videonun üstündeki düğmelerle yalnız istenen eklemler seçilir (başlangıçta diz, kalça, gövde). Seçim video, bu karedeki açılar ve sonuç tablosu için ortaktır, cihazda hatırlanır, kayda girmez. Video 0,25x, 0,5x ve 1x hızda ya da kare kare izlenir. Video 1x ile, yani dosyanın kendi hızında açılır. 0,25x ve 0,5x bu hızı yavaşlatır. Çekim hızı yalnız ölçümlerde kullanılır, oynatmayı değiştirmez. Ekranın yetişemediği kareler atlanır ama gösterilen her kare kendi iskeletiyle gelir. **Nokta düzelt** ile eklem sürüklenir, görünmeyen eklem kaldırılır, bulunamayan eklem yerine dokunularak eklenir. **Adım ve zemin temasları** listesinde her adım **Sil** ile basışı ve kalkışıyla birlikte kalkar, tek an da silinebilir, adım diğer ayağa çevrilebilir. Kare numarası yazılarak istenen kareye gidilir ve oraya basış ya da kalkış eklenir. **Bütün adımları sil** ile sıfırdan işaretlenir, **Son değişikliği geri al** hepsini geri getirir. Adım sayısı ve frekansı listenin üstünde anında yenilenir. Dar ekranda video düzenleme sırasında üstte kalır. Görünürlüğü 0,7'nin altındaki noktalar sarı kesik halkalı, onlara dayanan açılar soru işaretlidir. Bulunamayan nokta ve açı boş kalır.
3. **Sonuç.** **Sonuçları Getir** ile açılır: video, **Vücut açıları** ve **Spatiotemporal sprint parametreleri** tabloları. Bir değere dokununca video o kareye gider. **Kaydet** ile saklanır, **Düzenle** ile kontrole dönülür.

| Ölçüm | Tanım |
|---|---|
| Ayak bileği, diz, kalça, omuz, dirsek | Üç eklemin iç açısı (kaval–ayak ucu, kalça–diz–bilek, omuz–kalça–diz, kalça–omuz–dirsek, omuz–dirsek–bilek) |
| Gövde, tibia eğimi | Dikeyden, koşu yönüne pozitif. Gövde omuz ortası ile kalça ortası arasında |
| Zemin teması, uçuş | Basıştan kalkışa, kalkıştan karşı ayağın basışına. 120 fps ve üzerinde |
| Adım süresi, frekans | Basıştan karşı ayağın basışına, frekans 1000 / ortalama süre. 49 fps ve üzerinde |
| Adım uzunluğu | Ardışık iki basışın ayak uçları arası. Yalnız sabit kamerada, üç işaretli mesafe kalibrasyonuyla ve işaretlerin arasında |
| Sağ-sol asimetri | İki taraf ortalamasının farkı / iki tarafın ortalaması, % |

Süreler dosyanın kendi zaman damgalarından hesaplanır, kareler eşit aralıklı varsayılmaz. Atlanan karenin üstünden geçen süre boş kalır.

Kayıt o günün testinde `sprintVideo: {v: 1, list: [...]}` içindedir: olaylar, düzeltmeler, kalibrasyon, kare zamanları ve 16 eklemin sıkıştırılmış konumları. Ölçüm değerleri saklanmaz, her açılışta bunlardan hesaplanır, böylece düzeltme ile tablo ayrışamaz. Video yalnız bu cihazın tarayıcısında kalır (`SprintDrafts`, kapsam `analysis`). Başka cihazda tablolar açılır, videoyu görmek ve düzenlemek için aynı dosya seçilir, başka dosya reddedilir.

### Hesap sürümü ve ham kayıt

Hesap değiştiğinde `SprintDetection.version` bir artar. Sürüm 2 eğik zemini ve koşarak girişi ekledi, `SprintDetection.fixes` bunları tezgâhta tek tek kapatabilir. Her sonuç hangi sürümle ölçüldüğünü taşır (`algo`), alan yoksa sürüm 1'dir. Kayıtlı sonuç yeni sürümle kendiliğinden değişmez: `tools/sprint-old-record.json` sürümsüz bir kayıttır ve bugünkü sayılarla açılması test edilir. Hesabı değiştiren bir iş bu testi bozuyorsa, değişikliği `algo` alanına bağla.

Üç bilgi ayrı durur, biri diğerinin üzerine yazılmaz:

| Bilgi | Yeri |
| --- | --- |
| Modelin gördüğü ham iskelet, kare zamanları | Yalnız bu cihazda, `SprintDrafts` içinde `video.raw`. İlk kayıtta bir kez yazılır, değişmez. Senkrona gitmez. |
| Otomatik sonuç | Video: `poses`, `auto` (ilk olaylar). Kart: `samples`, `auto`. |
| Elle düzeltme | Video: `fixes`, `flips`, puanı `-1` olan olaylar. Kart: `geometry.fixes`, `geometry.flips`, `marks`. |

Sonuç eski sürümdense ekranda **Yeniden hesapla** çıkar. Yalnız basılınca çalışır, elle düzeltmeler korunur. Videoda yeni sonuç ayrı bir analiz olarak açılır. Kartta eski sonuç denemenin `before` listesinde kalır ve **Ayrıntılar** altında görünür. Yeniden hesaplanan deneme model doğrulamasında sayılmaz. Ham veri cihazda yoksa videonun yeniden analiz edilmesi gerektiği yazılır. Kartta karşılaştırılan testlerin sürümleri farklıysa uyarı çıkar.

Kod: `409-sprint-analysis.ts` (hesap ve kayıt), `409-sprint-stage.jsx` (oynatıcı ve çizim), `409-sprint-video.jsx` (ekranlar), `sprint-frames.js` (kare okuyucu). Testler: `tools/sprint-analysis-test.js`, `tools/sprint-video-browser.cjs` (`SPRINT_WIDTH=390|820|1360`).

## İvmelenme · İlk dört adım

Sporcunun Atletik Profil sekmesinde **Sprint analizi → ⋯ → İlk dört adım kartı → Yeni deneme** yolunu kullan. Çekim rehberi kamera yerini, çıkışı ve dinlenmeyi açıklar. Her gün için üç ayrı deneme girilebilir.

Video okununca **Otomatik | Elle** seçimi görünür, Otomatik seçili gelir. İkisi de aynı dokuz kareyi, aynı hesabı ve aynı sporcu kartını kullanır. **Elle** seçilince kareleri sen işaretlersin ve temas, uçuş ve frekansla kaydedebilirsin. İlk dört adım tamamlanınca **Açıları da hesapla** modeli çalıştırır, istersen öncesinde bantları da işaretlersin. Model yalnız iskeleti bulur, işaretlediğin kareler ve ayak değişmez, `auto` alanı yazılmaz. Analiz durursa **Açısız devam et** ile kaydedebilirsin.

1. **Video** adımında dosyayı seç. Bugünün tarihi ve ilk boş deneme otomatik gelir. Gerekirse başlığın altındaki **değiştir** ile düzelt. **Ölçüm** adımında bacak boyunu (cm) gir. **Mesafe** isteğe bağlıdır: 5, 10, 20, 30 m ya da **Başka** ile istediğin metre, bir veya birkaç tane. Seçtiğin her mesafe için fotosel süresi alanı açılır, ölçmediysen boş bırak. Aynı günün sonraki denemelerinde son denemenin mesafeleri seçili gelir. Mesafe video ölçümlerini değiştirmez, onlar her zaman ilk dört adımdandır. Aynı gün ve denemedeki kaydı değiştirmeden önce onay istenir.
2. Yandan çekilen MP4/MOV dosyasını seç. Çekim hızını girmek zorunlu değildir: dosyadan okunur (Android kameranın yazdığı `com.android.capture.fps` notu varsa o, yoksa dosyanın kendi hızı). Yalnız ağır çekim videosu 30 fps gibi görünüyorsa **Değiştir** ile kameradaki değeri yazarsın. Adım frekansı 2,6–6,2 Hz dışında çıkarsa ekran, adımlara uyan hızı tek dokunuşla önerir, kendiliğinden değiştirmez. Tarayıcı HEVC çözemiyorsa tüm kareleri koruyan H.264 MP4 kopyası kullan.
3. Telefonu yatay, kalça yüksekliğinde, yaklaşık 2,5 m hizasında sabitle. −1 ile 6 m arası, tüm vücut ve ilk beş basış görünsün. **Analiz et** düğmesine bas. Adım uzunluğu ve basış mesafesi de istiyorsan önce **Bantları işaretle** ile koşu hattındaki üç düz bandı ilk karede sırayla seç. Orta ve son bandın metresini sen yazarsın (başlangıçta 3 ve 6). Orta bant toplam mesafenin %20–80'i arasında olmalı. Bantsız denemede yalnız bu iki ölçüm boş kalır. Web Worker yalnız MediaPipe Pose Landmarker Heavy kullanır. İlk açılışta model ve web kitaplığı yüklenir. İlerleme çubuğu işlenen kareleri gösterir. **Durdur** elle girdiğin karelere dokunmadan analizi durdurur.
4. İlk basan ayağı ve modelin önerilerini kontrol et. Basış ayağın yere değdiği, kalkış yerden ayrıldığı ilk karedir. **Kontrol** adımında sırayla her an açılır. Oklarla ilerle, altın çerçeveli tek düğmeyle kareyi kabul et, sonraki an kendiliğinden açılır. Düzeltilen bir anda **Öneriyi göster** ilk kareyi açar. Sarı anların güveni düşüktür ve her biri açılıp bakılmadan deneme kaydedilmez. Sonuçlar hemen yenilenir. Beşinci basış görünüyorsa onu da işaretle. Otomatik öneri yoksa **Elle** seçeneğini kullan.
5. İlk basan ayak, bantlar, iskelet görünümü ve sağ-sol düzeltmesi **Düzeltme araçları** içindedir. İskeletin tarafları karışırsa oradaki değiştirme o kareden itibaren geçerlidir, aynı karede bir daha basınca geri alınır. **Kontrol ettim, kaydet** hem onaylar hem kaydeder.
6. Seçili anın açıları adının altında kutularda, bütün adımların açıları hemen altındaki açık **Vücut açıları** tablosunda görünür. Tablo ilk basan ayak seçilince gelir, dokuz karenin tamamını beklemez. Eklem bulunamadıysa değer — kalır. Kaydedilen kartta yedi açı kendi **Vücut açıları** tablosundadır, PDF'te de yer alır. Kare doğru ama bir eklem yanlış yerdeyse **Noktaları düzelt** ile görüntü sporcuya yaklaşır. Halkalı noktayı tutup sürükle, açılar modelin değeriyle birlikte anında yenilenir. Nokta parmağın kadar hareket eder, yani parmağı tam üstüne koymak gerekmez. Modelin bulamadığı eklem **Bulunamayan** satırından seçilip videoda yerine dokunularak eklenir. **Geri al** son hareketi, **Modelin noktalarına dön** o karedeki bütün düzeltmeleri siler. Yalnız o anın hesabına giren eklemler gösterilir. Ayak ucu mesafe içindir, bant yoksa çıkmaz. Gövde iki omuzun ve iki kalçanın ortasından ölçüldüğü için gerekirse iki tarafı da taşı. Kare değişirse düzeltme eski karede kalır ve hesaba girmez. Kaydedilmiş denemenin noktaları sonradan değiştirilemez, videoyu yeniden analiz et.

Kalça hareketinden bulunan koşu yönü işaretlerin yönüyle eşleşmeli. Üç nokta koşu çizgisindeki piksel konumunu metreye dönüştürür. İlk ve son bandın dışında mesafe verilmez. Adım uzunluğu iki ardışık basışın ayak uçları arasındadır. Basış mesafesi ayak ucundan kalça ortasının yatay konumunu çıkarır. Önde pozitif, geride negatiftir. İki ölçüm de bacak boyuna oranlanır. Gövde ve kaval için dikeyden öne eğim pozitiftir. Kalça ortası kütle merkezinin yaklaşık göstergesidir. Açılar iki boyutludur. 120 fps altında yalnız düşük güvenli açılar gösterilir.

### Tespit ve güven

Otomatik olay tespiti 50 fps ve üzerinde çalışır. 120 fps altında bulunan her karenin puanı en çok 55'tir, yani hepsi sarı gelir ve tek tek bakılır. 50 fps altında kareler elle işaretlenir. Kare aralıklarının düzensiz olması analizi durdurmaz, atlanan karenin yanındaki olay da en çok 55 puan alır. Sabit kamera kontrolü görüntünün kenarlarındaki ayrıntıları karşılaştırır. Kadraj kontrolü baş, omuz, kalça ve ayak görünürlüğüne bakar. Yan açı kontrolü yatay ilerlemeyi ve omuz ile kalçanın görüntüdeki genişliğini kullanır. Bunlar yaklaşık kontrollerdir. Belirsiz çekimde otomatik işlem durur ve nedeni gösterilir.

Her ayakta topuk ve ayak ucu yüksekliği ayrı temizlenir. Tek karelik sıçramalar elenir, iki yanı görünen kısa boşluklar (240 fps'de en fazla 3 kare) doldurulur ve simetrik filtre uygulanır. Dikey hız ve zemine yakınlıkla basış ve kalkış adayları bulunur. Başlangıç desteği adım sayılmaz. Koşarak kadraja giren sporcuda ilk basıştan önceki kalkış da gösterilir, adım sayısı yine ilk basıştan başlar. Görünürlük kaybı, örtüşme ve kısa boşluklar puanı düşürür. 70/100 altı sarı uyarı alır. Bu eşik bir inceleme yardımıdır. Puanın doğruluk olasılığı olduğu veya eşiklerin saha çalışmasıyla doğrulandığı varsayılmamalı.

Zemin görüntüde düz bir çizgi sayılır, yatay olması gerekmez (`SprintDetection.ground`). Ayak ucunun en az 40 ms durduğu yerler bulunur, iki ayağın noktalarından ortak bir eğim çıkarılır ve yükseklik bu eğime göre ölçülür. Bu eğim kameranın yatık, zeminin eğimli ya da kameranın koşuya dik olmamasından gelebilir, burada ayırt edilmez ve açılar düzeltilmez. Üçten az çift varsa veya noktalar bir çizgiye uymuyorsa zemin düz sayılır, olayların hepsi sarı gelir ve nedeni yazılır. Sınırlar geçicidir, yapay koşularla seçildi.

### Takımın doğrulama ekranı

**⋯ → Model doğrulaması → Referans ekle** ile açılan 240 fps denemede ilk ayak ve dokuz kare model önerileri gösterilmeden önce işaretlenip onaylanır. Ardından **Analiz et** çalışır. Düzeltme ve kayıt ilk referansı değiştirmez. **Model doğrulaması** ekranında her videonun ayrıntıları ile basış (TD), kalkış (TO) ve toplam için üç ölçü bulunur.

- Ortalama fark otomatik kare eksi referans karedir. Mutlak hata farkların mutlak değerlerinin ortalamasıdır. İkisi de yalnızca eşleşen olaylardan hesaplanır.
- ±2 kare oranının paydası her videoda 9'dur. Eksik ve yanlış ayaklı olaylar başarısız sayılır. 5. basış dahildir. Eski sekiz olaylık kayıtlar korunur ve bu hesaba katılmaz.
- Yalnız aynı tespit sürümüyle, 240 fps'de ve model gösterilmeden işaretlenmiş ayrı dosyalar sayılır. Aynı dosya adı değişse de bir kez sayılır. Tekrar kodlanan kopyaları aynı koşunun yerine tekrar ekleme.

En az 15 videoda en az %90 sağlanana kadar kare onayı zorunludur. Hedef sağlansa da düşük güven, düzeltme, bağımsız referans, elle işaretleme veya farklı fps durumunda yine onay gerekir. Otomatik testler saha hedefine dahil edilmez.

### Sayı dosyası

Aynı ekrandaki **Sayı dosyası** kör işaretlenmiş videoları video olmadan yeniden denemek içindir. Hangi videoların gireceği seçilir, ayar videoları ile doğrulama videoları ayrı dosyalarda indirilir. Ham verisi bu cihazda olmayan ve görüntü izni verilmeyen sporcunun videosu girmez. Aynı dosya iki ayrı denemede kör işaretlendiyse tek videodur, iki işaret de yazılır.

`{v: 1, videos: [{fps, w, h, times, people, marks}]}`: `times` ilk kareden beri saniye, `people` her karede en çok 3 adsız kişinin 33 × (x, y, görünürlük) sayıları, `marks` kör işaretler (`foot`, dokuz `frames`). Başka alan eklenmez (`tools/sprint-field-test.js`).

`node tools/sprint-field.js dosya.json` bugünkü kodu, `--base main` ile ayrıca başka bir dalı veya commit'i bu dosyada ölçer: ±2 kare oranı ve %95 aralığı, kare ve milisaniye farkı, eksik, fazla ve uyarısız yanlış olaylar, iki kör işaretin farkı. Aralık olay ve video bazında hesaplananların genişidir. Dosyada gerçek sporcunun iskeleti vardır, depoya konmaz (`.gitignore`).

Her adımda temas süresi `1000 × (TO − TD) / fps`, uçuş süresi `1000 × (sonraki TD − TO) / fps`, frekans `fps / (sonraki TD − TD)` olarak hesaplanır. Ortalama yalnız ölçülebilen adımları içerir. Beşinci basış yoksa son uçuş ve frekans boş kalır. 120 fps altında videodan zaman veya frekans çıkmaz. Kare farkı atlanmış kareleri de sayar: iki kare arası uzunsa kaç kare eksik olduğu dosyanın zaman damgasından bulunur (`clip.clock`). Art arda dört veya daha çok aralık düzensizse videonun hızı sonradan değiştirilmiştir (telefonun ağır çekim efekti) ve 120 fps üzerinde kayıt durur. Zaman damgaları tekrarlıysa video açılmaz. Düzenli zaman damgalı, görüntüleri çoğaltılarak oluşturulmuş bir kopyayı bu kontrol ayırt edemez. Orijinal çekimi kullan.

### Veri ve video

`sprint-frames.js` yerel dosyanın dizinini mp4box.js ile okur. Sabit sürümlü okuyucu ve MediaPipe jsDelivr'dan, Heavy model dosyası Google Storage'dan alınır. WebCodecs anahtar kareden başlayarak bağımlı kareleri çözer. Analiz her kareyi sunum sırasına göre işler. Ekrandaki kare numarası 1'den, kaydedilen indis 0'dan başlar. Model Cache API ile önbelleğe alınır. Görüntüler, dosya adı ve video tarayıcı dışına çıkmaz. Bu bölüm video arşivi veya dil servisi kullanmaz. Sayfadan çıkınca kaydedilmemiş işaretler kaybolur.

Otomatik denemelerde sayısal dosya özeti `clip`, teknik ölçümler `geometry`, ilk ve son işaret arasındaki görüntüye ait 16 eklemin sayısal konumları `samples` içinde saklanır. En fazla 600 kare ve ek olarak tüm işaretler tutulur. Örneklerin her biri tek bir düz dizide kare indisi (şüpheli karede ayrıca 2^17'nin katı olarak nedeni) ve 16 adet x × 2048 + y değeridir. Görünmeyen noktalar −1 olarak işaretlenir. Elle taşınan eklemler `geometry.fixes` içinde düz `kare, eklem, x, y` dörtlüleridir (modelin eklem numarası, görüntü pikseli) ve yalnız işaretli karelerdekiler saklanır. Açılar düzeltilmiş konumu kullanır. `samples` otomatik konumu tutar, tekrar gösterilirken düzeltme üzerine uygulanır (`algo` alanı olmayan eski denemelerde düzeltme `samples` içindedir). `auto` modelin ilk hesabını korur. Bu anların açıları güven sütununda **Elle** yazar, başka bir nokta ya da kare düşük güvenliyse **Düşük** kalır. Süreler etkilenmez. `auto` alanı ilk kareleri, ayak bilgisini, güven puanlarını ve eksiksizse ilk hesapları saklar. Son onaylı değerler denemenin kendi alanlarındadır. Bağımsız doğrulamada `reference`, ilk dokuz elle işaretlenmiş kareyi, ilk ayağı ve aynı dosyayı ayırt etmek için tarayıcıda üretilen dört sayılık dosya özetini saklar.

Ölçüm aynı günün testine `sprintAccel: {v: 1, trials: {1: …, 2: …, 3: …}}` olarak yazılır. Deneme alanları `fps, fileFps, foot` (0 sol, 1 sağ), `legCm, gates` (seçilen mesafeler, `{m, s}`: metre ve saniye, süre yoksa `null`, mesafe seçilmediyse boş dizi), `marks` (dört TD/TO çifti ve varsa beşinci TD), `steps, mean` (contact ve flight ms, hz). Eksik değer `null` kalır. Önceki kayıtlarda `gates` yerine `t5` ve `t10` vardır, `SprintInsights.times` ikisini de okur. Bant işaretlendiyse `geometry.tape` orta ve son bandın metresidir. Mevcut senkronizasyon test belgesini sporcuya bağlar. Eski `sprintRuns`, `sprintLab` ve `sprintSplits` değerleri korunur ve dört adım ölçümlerine katılmaz.

### Sporcu kartı ve eşikler

Kayıttan sonra sporcu kartı görünür. Test tarihini seçerek eski kartları aç. Ekranda tek ana düğme **Yeni deneme**dir. PDF, eşikler ve model doğrulaması sağ üstteki **⋯** menüsündedir. Denemeler, ek ölçümler, sağ-sol, hareket ve hazır oluş bilgileri kartın altındaki **Ayrıntılar** bölümünde kapalı gelir. **PDF / Yazdır** yalnızca kartı yazdırır. İskeletli tekrar yeni ölçümde aynı dosya üzerinden çalışır. Sonradan **İskeletli tekrar** altında orijinal dosyayı seç. Sayısal özet eşleşmeden kareler gösterilmez. Eski, koordinatsız kayıtlar ölçüm olarak okunabilir.

- Her denemenin ölçülebilen adımlarının ortalaması alınır. Günlük kart, o gün var olan deneme ortalamalarına eşit ağırlık verir. Fotosellerde de mevcut denemelerin ortalaması kullanılır. Kartta yalnız o gün seçilen mesafeler görünür ve her mesafe yalnız kendisiyle karşılaştırılır. Ayrıntılar için **Ayrıntılar** bölümünü aç.
- Önceki tarih ile fark her zaman sayısal olarak gösterilir. Değişim kararı için iki testte de ilgili metrikte üç deneme gerekir. Fark, iki örneklem standart sapmasının büyüğünü aşmalıdır. Sürelerde ayrıca en düşük çekim hızında bir kare, frekansta aynı dönem bir kare kısaldığında oluşacak değişim aşılmalıdır. Eşitlik değişim sayılmaz.
- Karşılaştırılan iki günden biri modelle, diğeri elle işaretlendiyse (ya da bir günün denemeleri karışıksa) kartta **Ölçüm yöntemi farklı** uyarısı çıkar. Yöntemler arasında sabit bir kare farkı gelişme gibi görünebilir. Sayılar ve durum yine gösterilir. Modelin önerisini düzelttiğin deneme otomatik sayılır.
- Takım kıyası test günü itibarıyla her sporcunun en son testiyle, yalnızca kayıtlı yaş kategorisine göre yapılır. Altyapı ve A takımı ayrıdır. En az sekiz sporcunun ölçümü gerekir. Grubun en az üçte ikisinin gerisinde kalan değer öncelik alır. Sınırdaki eşit değerler bölünmez.
- **Eşikler** her sporcu için sayısal olarak kaydedilir. Dorsifleksiyonda zayıf taraf için varsayılan sınır 35°’dir. Süre ve frekans kuralları ile göreli adım uzunluğu için koç eşiği yoksa takım dilimi kullanılır. Hedef aralığı olmayan açılar ve basış mesafesi nötr kalır. Erken dikleşme ilk iki basışa göre değerlendirilir.
- Sağ-sol için üç denemenin her birinde iki taraf da ölçülmüş olmalıdır. Yüzde farkı sağ eksi sol değerinin mutlak değeri daha büyük tarafa oranıdır. Açılarda derece farkı kullanılır. Aynı yönde iki deneme koç eşiğine ulaşırsa tutarlı sayılır. Eşik yoksa yalnızca sayılar gösterilir.
- En fazla iki bulgu gösterilir. OHS, ASLR ve ayak bileği için test tarihine kadar son ölçüm kullanılır. Test gününde veya bugün ağrı bildirimi varsa egzersiz yerine **Önce değerlendir** uyarısı çıkar. Bu kartta dil modeli kullanılmaz.

### Yerel doğrulama

`node tools/sprint-test.js` eski ölçümlerle birlikte yeni TypeScript hesaplarını ve Firestore belge dönüşümünü sınar. Tarayıcı testi için H.264 destekli Chromium, libx264 ve libx265 içeren ffmpeg ve aşağıdaki test bağımlılıkları gerekir. Test sentetik videolar üretir, ağ isteklerini yerel dosyalarla karşılar. Saha doğrulamasının yerini tutmaz.

```sh
export SPRINT_TEST_DIR="$(mktemp -d)"
export NODE_PATH="$SPRINT_TEST_DIR/node_modules"
export CHROMIUM=/usr/bin/chromium
npm install --prefix "$SPRINT_TEST_DIR" react@18 react-dom@18 playwright mp4box@2.3.0 typescript@5.9.3
node "$NODE_PATH/typescript/bin/tsc" --noEmit --strict --target es2021 tools/sprint-globals.d.ts src/app/409-sprint-{timing,detection,geometry,run,numbers,insights,analysis}.ts src/app/041-fms-measure.ts
node tools/sprint-acceleration-browser.cjs
node tools/sprint-video-browser.cjs
npm install --prefix "$SPRINT_TEST_DIR" @mediapipe/tasks-vision@1.5.0
curl -fLsS https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_heavy/float16/1/pose_landmarker_heavy.task -o "$SPRINT_TEST_DIR/heavy.task"
SPRINT_HEAVY=1 node tools/sprint-acceleration-browser.cjs
```

İlk tarayıcı testi bilinen yapay eklem koordinatlarıyla işaretleme, doğrulama ve kayıt akışını sınar. İkinci test gerçek Heavy çalışma zamanını yükler ve koşucu içermeyen videoda durduğunu denetler.

## Fotosel, takım ve video arşivi

Aşağıdaki bölümler **⋯ → Fotosel, takım ve video arşivi** ile açılan önceki araçları anlatır.

Atletik Profil içinde, FMS Sonuçları kartının hemen üstünde açılır. Kaynaklar `src/app/409-sprint*.jsx`, `src/19zzzz-sprint.css` ve `sprint-worker.js` dosyalarındadır. Sporcu, takım ve seçili çalışma alanı 690 → 430 → 420 → 410 bileşenlerinden gelir. Kaynakları birleştirmek için `node assemble.js` çalıştırılır.

## Kullanım ve ölçüm sınırları

- Yan görüntü zorunlu. Ön görüntü varsayılan olarak ayrı bir koşudur. Aynı sprintte iki oynatıcıda ortak olayı seçip eşleşmeyi doğrulayın. İki zaman ölçeği de biliniyorsa kare ve olay düğmeleri diğer açının karşılık gelen zamanına gider.
- En fazla 15 saniye seçin. İlk kullanımda MediaPipe Tasks Vision ve Mediabunny jsDelivr üzerinden, Pose Landmarker Heavy modeli (yaklaşık 31 MB) Google Storage üzerinden alınır. Worker kareleri sunum zamanıyla sırayla çözer. İlk yüklemede internet gerekir. MediaPipe 1.x çalışma zamanı Google'a kullanım istatistiği (işletim sistemi, sürüm, kare sayısı, gecikme) göndermek ister, `sprint-worker.js` bu isteği keser. WebCodecs veya model çalışmazsa görüntü oynatılabildiği ölçüde elle işaretleme kullanılabilir.
- "Çekim hızı (fps)" kameranın kayıt ayarındaki fps değeridir. Ağır çekim dosyası 30 fps oynasa da 240 fps çekildiyse 240 yazılır. İlk 3 adımın süreleri kare farkı / çekim fps ile hesaplanır, oynatma süresinden değil. 240 altında uyarı çıkar, 120 altında temas ve frekans hesaplanmaz. İlk 3 adımda atlanmış ya da yinelenen kare varsa, dosya hızı çekim hızından yüksekse veya süreler gerçekçi değilse sonuç verilmez. Adım tablosu, dosya hızı ile çekim hızının oranından aynı ölçeği kullanır. İlk temas ve ayrılma adayları için topuk, ön ayak, ayak bileği, kalça ve zemin kullanılır. Yatay zemin tahminini iki noktayla düzeltmek olayları yeniden bulur. Olaylar ve taraflar gözle doğrulanmalıdır.
- Tüm sonuçlar 2B tahmindir. Klinik yorum veya teknik puan üretilmez. Karar ekranındaki öneriler kurala bağlı hipotezlerdir, karar antrenörün. Ön görüntüde adım genişliği verilmez. Yan mesafeler yalnız sabit kamera ve koşu düzlemindeki bilinen metre/piksel oranıyla anlamlıdır.
- Düzenleme kayıttan önce yapılır. Arşivde yalnızca olaylar, düzeltmeler ve seyrek ön görünüm örnekleri için iskelet vardır. Arşiv kopyasından yeniden analiz yapılmaz.

## Sonuç ekranı

Panel açılınca ilk görünen bölüm (`SprintDecision`, `409-sprint-decision.jsx`). Etiketleri ve yorumları `SprintRules` (`409-sprint-rules.jsx`) koyar, ekranda ve yapay zekâda karar yoktur. Bütün sayılar, kaynakları ve "geçici" durumları `SPRINT_CFG` (`409-sprint-config.jsx`) içindedir. Sıra: tek cümle, en fazla 3 öncelik, tablo (Metrik, Bugün, Önceki, Fark, Gerçek değişim mi?, Durum), kapalı "Detay".

| Ölçüm | Tanım | Değer |
|---|---|---|
| 0–5, 0–10, 10–20 m | Fotosel. 10–20 = aynı denemenin 0–20 eksi 0–10 değeri | Günün en iyi geçerli denemesi |
| Temas süresi | (kopuş karesi − temas karesi) / çekim fps × 1000, ilk 3 adımın ortalaması | En az 2 denemenin ortalaması |
| Adım frekansı | 2 / (3. temas − 1. temas) | En az 2 denemenin ortalaması |
| Gövde açısı, 1. ve 3. adım | Kopuş anında omuz–kalça çizgisi, dikeyden. 0 dik, büyüdükçe öne eğik | En az 2 denemenin ortalaması |
| Tibia açısı, 1. ve 2. adım | Temas anında diz–ayak bileği çizgisi, yataydan. 90 dik, küçükse diz önde | En az 2 denemenin ortalaması |

### Eşik

Eşik = MDC95 (1,96 × √2 × TE) ile SWC'nin (0,2 × takım SD, en az 8 sporcu) büyüğü. TE sırasıyla şuradan gelir:

1. Kendi tekrar testimiz: antrenörün "tekrar test" işaretlediği en az 15 sporcu, TE = SD(farklar) / √2. Tarihten tahmin edilmez.
2. Aynı gün denemeleri: en az 10 sporcu, 2'şer deneme, havuzlanmış sporcu içi SD. **Geçici**, günler arası hatayı düşük gösterebilir.
3. Literatür: 0–10 m için değerin %2,1'i, 0–20 m için %1,4'ü. Açılarda doğrudan 5°. **Geçici.** Değerler antrenörün görev metninden alındı, özgün yayınları doğrulanmadı.
4. Hiçbiri yoksa "Eşik yok" yazılır ve değişim hükmü verilmez. Bugün 0–5 m, 10–20 m, temas ve frekans bu durumda.

Atletik Rapor'daki 5, 10 ve 20 m satırları ayrı bir sabit sınır (0,094 sn, `reportNoise`) kullanır. İki bölüm aynı farkı farklı değerlendirebilir.

### Kıyaslama ve etiketler

- Süreler başlangıç mesafesi, fotosel düzeni ve zemin aynıysa; video ölçümleri başlangıç mesafesi, zemin, çekim fps ve başlangıç duruşu aynıysa kıyaslanır. "Önceki", kıyaslanabilir en yeni testtir. Yoksa "Kıyaslanamaz" ve nedeni yazılır. Protokolü olmayan eski testlere "Fotosel süresi gir" bölümünden protokol eklenebilir.
- Fark eşiğe eşit veya büyükse GELİŞTİ / GERİLEDİ, küçükse NET DEĞİŞİM YOK. Eşik yoksa, deneme yetersizse ya da kamera dik değilse (açılar) BELİRSİZ. İlk test BAŞLANGIÇ DEĞERİ. Açılarda iyi–kötü yoktur: DAHA ÖNE EĞİK / DAHA DİK.
- Test günü hazırlık 3,5 altındaysa veya ağrı bildirimi varsa gerilemenin yanına "Yorgunluk/ağrı etkisi olabilir" yazılır, etiket değişmez.
- Durum: önce kendi en iyisi, sonra takım. Aynı protokolle son 180 günde en az 8 sporcu gerekir. En yavaş %25 Zayıf, medyandan hızlı İyi. Video ölçümlerinde iki uçtaki %25 adlandırılır.
- Olgunlaşma: Moore ve ark. 2015, test günündeki yaş ve en yakın boy. Tahmindir, 18 yaş üstünde gösterilmez. Eksik alan tahmin edilmez. Antropometri kartı Mirwald kullanır, değerler farklı çıkabilir.

### Yorum kuralları

| Koşul | Olası neden | Öneri |
|---|---|---|
| 0–5 veya 0–10 zayıf, temas uzun | Yatay itiş kuvveti | Kızak, kuvvet |
| 0–10 zayıf, gövde ve tibia dik | Teknik veya itiş kuvveti (büyüme atağı öncesinde "teknik" yazılmaz) | Duvar drilleri, hafif–orta kızak |
| 0–10 iyi, 10–20 zayıf | Geç ivmelenme | 10–20 m videosu, maksimal sprint |
| 0–10 zayıf, video normal | Kuvvet ya da olgunlaşma | Kuvvet testleri |
| Temas uzun, frekans düşük, CMJ iyi | Reaktif kuvvet | Pliometri |
| Zayıf süre, hiçbir kural uymuyor | Henüz söylenemez | Eksik video ve testleri tamamla |
| Eşiği aşan gerileme | Belirlenemedi | Yeniden test, yük kontrolü |

Süre bulguları önce gelir, tek başına açı bulgusu yalnızca İZLE olur. Nedeni sınayacak test yoksa "Doğrulanmadı, eksik test" yazılır. Yeniden test 6 hafta sonradır.

### Kayıt

Fotosel denemeleri ve protokol o günün test kaydında `sprintLab` alanına, en iyi süreler Test ekranının kendi alanlarına yazılır. Orada farklı bir değer varsa önce sorulur. "İlk 3 adımı onayla" altı kareyi (temas: ayağın değdiği ilk kare, kopuş: ayağın ayrıldığı ilk kare) listeler. Bir ana dokununca video o kareye gider, oklarla kaydırılır ve tek düğmeyle onaylanır. Sıradaki onaysız an kendiliğinden açılır. İki an aynı kareyi alamaz. Öneriler otomatiktir. Altısı onaylanmadan kayıt açılmaz. Yalnız sayılar ve kare numaraları `ath.sprintRuns[]` dizisine yazılır, video cihazda kalır. Poz modeli yüklenmezse kareler yine elle işaretlenebilir, açı ölçülmez.

### Metinler

Antrenör özeti ve aile metni hazır cümlelerden gelir. "Yapay zekâyla yaz" isteğe bağlıdır: `SprintRules.findings` çıktısı (sayılar, yaş, etiketler; ad, ağrı, video yok) gider, yanıt `SprintRules.check` ile denetlenir. Veride olmayan sayı, yasak ifade, değişen öncelik ya da ters yön varsa hazır metne dönülür. Onay `ath.sprintText` alanında o günkü sonuca bağlı saklanır, ölçüm değişince düşer. Metin kendiliğinden kimseye gönderilmez.

### İzinler

Profili Düzenle › Sağlık ve İzinler: `mediaConsent` tanıtım, `videoConsent` sprint videosunun analizi içindir. Analiz izni "verilmedi" ise yeni video analizi başlatılamaz, boşsa panel uyarır.

## Videonun yanındaki sonuç tabloları

Analizden sonra oynatıcının sağında, dar ekranda altında açılır (`SprintResults`, `409-sprint-results.jsx`; hesap `SprintMath.steps`). Her adım ayrı ölçülür, sağ–sol ve faz birlikte yazılır.

| Parametre | Tanım | Initial Contact | Mid-Stance | Toe-Off |
|---|---|---|---|---|
| Gövde eğim açısı | Omuz–kalça doğrusu, dikeyden (öne / arkaya) | ✓ | – | ✓ |
| Tibia eğim açısı | Diz–ayak bileği doğrusu, dikeyden, dikey 0° (öne / arkaya) | ✓ | – | ✓ |
| Kalça açısı | Omuz–kalça–diz iç açısı | ✓ | – | ✓ |
| Diz açısı | Kalça–diz–ayak bileği iç açısı | ✓ | ✓ | ✓ |
| Ayak–kalça yatay mesafesi | Kalça izdüşümü ile ayak ucu arası, cm (önde / arkada) | ✓ | – | – |

- İkinci tabloda temas (ms), uçuş (ms) ve adım uzunluğu (m), altında adım frekansı (ölçülen adım sayısı / geçen süre). Ayak bileği açısı alınmaz.
- Uygulanmayan hücre "Uygulanmaz", ölçülmeyen "—" yazar. Ölçülmeyen değer `null` saklanır, sıfır yazılmaz. Süreler için çekim fps, cm ve m için kalibrasyon gerekir.
- Mid-Stance, temas ile ayrılmanın zamanca ortasındaki karedir. "Ekrandaki kareyi ata" üç konumu da elle değiştirir. "İlk 3 adımı onayla" bölümünde kaydırılan kareler bu tabloya da işler (`SprintMath.marked`).
- Faz: 1–3. adım ilk ivmelenme, sonrası ivmelenmenin devamı. Maksimum süratin başladığı adımı antrenör seçer (`maxFrom`), adım sayısından tahmin edilmez.
- Araçlar: açı ve mesafe ölçümü (bulunduğu kareye bağlı), dikey ve yatay çizgi (bütün karelerde), iki noktayla kalibrasyon, kareyi kaydetme ve JPEG indirme. Poz görünmüyorsa "Elle düzelt" içindeki "Sol / Sağ tarafı yerleştir" altı noktayı sırayla sorar.
- Tablolar `report.steps`, çizimler `draw`, kareler `shots`, kalibrasyon `calib` ve `metresPerPixel` alanlarıyla arşive yazılır. İki arşiv kaydında da `steps` varsa karşılaştırma seçilen adımda bütün parametreleri gösterir. Bu alanı olmayan eski kayıtlar kendi özeti ve adım tablosuyla açılır.
- Mesafe 5, 10, 20 veya 30 m olarak seçilir.

## Ayrıntılı açılar

Oynatıcının altında kapalı gelir (`SprintKinematics`, hesap `SprintMath.kinematics`). Referans, sağ–sol hükmü ve öneri içermez. Ölçülen açıya tıklamak videoyu o kareye götürür. Değerler `report.kin` ile arşive yazılır.

- İvmelenme: gövde ve kaval açısı her ayağın ilk temasında, uyluklar arası açı ayrılmada.
- Uçan bölge: KM–ayak açısı, serbest diz açısı, en büyük uyluk fleksiyonu, her tarafın son 3 ölçümünün ortancası. 30 m altındaki denemelerde kapalı gelir, antrenör "Videoda var" kutusuyla değiştirir. Seçim `phases` alanında saklanır.
- Kadrajda başka kişiler olabilir. Worker karede bulduğu en çok 3 kişiyi döndürür, `SprintMath.track` her birini kareler boyunca izler ve en çok yol alanı sporcu sayar. Yanlış kişi seçildiyse "İskelet yanlış kişide, değiştir" sıradakine geçer. Yalnız başka biri sporcuyla üst üste geldiğinde ya da taraf karıştığında kare ölçülmez.

## Analiz sonrası görünüm

Oynatıcı ekran yüksekliğinin %46'sını ve 380 pikseli geçmez, 2× ve 4× yakınlaştırma sporcuya ortalanır. Açık gelenler: oynatıcı, açı okuması, sonuç tabloları, ilk 3 adımın onayı, antrenör notları. Kapalı gelenler: "Test bilgileri", "Video ayarları", "Ölçüm ve görünüm" (açı, mesafe, çizgi, iskelet, kareyi saklama), "Ayrıntılı açılar", "Elle düzelt" (nokta, zemin, eşik, temas ve ayrılma anları). Arşivde her kayıt tek satırdır, dokununca açılır, silme "Kaydı sil" içindedir. Eski arşiv kayıtlarında ayrıca "Adım tablosu". Arşiv alanları yalnız `videoAllowed` açıksa, orijinal seçeneği yalnız `originalAllowed` açıksa görünür.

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

`node tools/sprint-test.js` hesaplamaları, `node sprint-rules-test.js` karar kurallarını sınar. `node tools/sprint-bench.js` otomatik işaretleri yapay koşularda ölçer ve kayıtlı sonuçla karşılaştırır ([ölçütler](sprint-plan.md), [sonuçlar](sprint-olcum.md)). `functions` içinde `npm ci` ve `npm test` sunucu denetimlerini çalıştırır. Tarayıcı testi için Chromium ve ffmpeg bulunan Linux ortamında depo kökünden aşağıdaki komutlar kullanılabilir.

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
