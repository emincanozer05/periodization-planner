# Sprint Analizi · yanlış işaretlemeleri azaltma planı

Durum: plan ve ölçütler onaylandı. İş 1 ve 2 tamam. İş 3 hazır, kabul kararı bekliyor (bölüm 5).

Ölçüm yapay bir koşucuyla yapıldı, **gerçek doğruluk değildir**. Gerçek videodan çıkarılmış sayı dosyası henüz yok. Yapay koşucunun gürültüsü, ayak hızı ve kadrajı varsayımdır (`tools/sprint-sim.js`, `SIM`), ayar videoları gelince düzeltilir.

| Komut | Ne yapar |
|---|---|
| `node tools/sprint-bench.js` | Bugünkü kodu ölçer, başlangıçla (`tools/sprint-bench.json`, sürüm 1, değişmez) karşılaştırır, ana ölçü kötüleşirse hata verir |
| `node tools/sprint-bench.js --last` | Aynısı, son kaydedilen sonuçla |
| `node tools/sprint-bench.js --save` | Sonucu kaydeder: `tools/sprint-bench-son.json`, tam tablo [sprint-olcum.md](sprint-olcum.md) |
| `node tools/sprint-bench.js --only ground` | Yalnız adı verilen düzeltmeler açıkken ölçer, `none` hepsini kapatır |
| `node tools/sprint-bench.js --same` | Açıları, önceden de bulunan ve yeni bulunan olaylarda ayrı ayrı ölçer |
| `node tools/sprint-bench.js --proof` | Aşağıdaki kanıtları üretir |
| `node tools/sprint-bench.js --tune` | Ayar denemesi (kabul kararındaki koşulara bakmaz) |

## 1. Başlangıç sonucu (sürüm 1)

Video analizi, 240 fps, her satırda 100 ayrı koşu ve gürültü. ± gürültü payıdır. 120 ve 60 fps, ilk dört adım kartı ve bütün kırılımlar tam tabloda.

| Koşul | Uyarısız yanlış veya eksik olay | Uyarısız yanlış açı | ±2 kare isabeti |
|---|---|---|---|
| Temiz, yakın / uzak | %43 ± 4 / %55 ± 3 | %7,7 ± 0,8 / %8,9 ± 0,6 | %30 ± 5 / %24 ± 4 |
| Kamera yatık 1° | %75 ± 3 / %97 ± 1 | %7,9 ± 1,1 / %12,9 ± 1,3 | %14 ± 3 / %2 ± 1 |
| Kamera yatık 3° | %93 ± 2 / %97 ± 1 | %13,6 ± 2,4 / %14,8 ± 1,5 | %2 ± 1 / %2 ± 1 |
| Kamera dik değil 10° | %83 ± 3 / %89 ± 2 | %9,2 ± 1,5 / %9,8 ± 1,2 | %7 ± 2 / %4 ± 1 |
| Zemin eğimli 1° | %74 ± 3 / %97 ± 1 | %7,5 ± 1,1 / %12,8 ± 1,4 | %15 ± 3 / %2 ± 1 |
| Titrek noktalar | %34 ± 3 / %38 ± 3 | %30,2 ± 1,1 / %28,4 ± 1,0 | %38 ± 3 / %37 ± 3 |
| Bacak karışması, kesişmede | %42 ± 3 / %52 ± 2 | %32,2 ± 3,1 / %26,4 ± 2,7 | %24 ± 4 / %19 ± 3 |
| Kayan eklem | %43 ± 4 / %55 ± 3 | %9,3 ± 0,8 / %9,8 ± 0,6 | %30 ± 5 / %25 ± 4 |
| Birleşim | %70 ± 5 / %83 ± 5 | %50,0 ± 2,9 / %43,3 ± 3,8 | %8 ± 2 / %6 ± 2 |

### Listede olmayan bulgu: temiz çekimde de sistematik sapma

Yapay koşuda basış ortalama 2,5 kare erken, kalkış 4,9 kare geç bulunuyor, temas süresi yaklaşık 29 ms uzun çıkıyor. Neden: ayağın zeminden sabit bir yüksekliğe (0,065 gövde boyu, yaklaşık 3 cm) gelmesi temas sayılıyor. Ayak o yükseklikten yavaş geçiyorsa işaret kayıyor.

Sapmanın büyüklüğü ayak hızı varsayımına bağlı. Ayak çok ani iner ve kalkarsa (bugünkü testlerdeki gibi) isabet %99, iniş 3 m/s ve kalkış 200 m/s² ise %44, varsayılan hızlarda %27 (40 ayar koşusu). Gerçekte hangisi olduğunu bilmiyorum, ayar videoları gösterecek. Düşük hızlar doğruysa eğik zemini düzeltmek tek başına %90 hedefine götürmez.

## 2. İşler

Yedi sorunun hepsi kodda ve testle doğrulandı.

### İş 1 · Sürüm ve ham kayıt
- **Kanıt:** Kayıtta algoritma sürümü yok. Ölçümler her açılışta güncel kodla yeniden hesaplanıyor, yani kod değişirse eski sonuç da değişir. Yalnız yumuşatılmış konum saklanıyor (örnekte ham konumdan en çok 56 piksel farklı). Elle taşınan olayın ilk önerisi siliniyor. Bacak değişiminde otomatik ve elle ayrımı yok.
- **Çözüm:** Her düzeltme tek bir sürüm tablosunda aç/kapa anahtarı olur, sürüm 1 bugünkü hesaptır. Kayda sürüm, otomatik olaylar, otomatik düzeltmeler ve elle düzeltmeler ayrı alanlarda yazılır. Sürümsüz kayıt sürüm 1 ile açılır. Ham iskelet bir kez yazılır, videonun yanında cihazda durur (600 karede kişi başına yaklaşık 0,25 MB). "Yeniden hesapla" yalnız istenince çalışır, eski sonuç kalır. Ham veri yoksa videonun yeniden analiz edilmesi gerektiği yazılır. Sürümleri farklı iki test karşılaştırılınca uyarı çıkar.
- **Kazanç:** Doğruluk değişmez. Sonraki işlerin eski sonuçları bozmasını önler.
- **Risk:** Kayıt boyutu ve senkronizasyon. Eski hesabın kodda kalması bakım yükü getirir.

### İş 2 · Sayı dosyası
- **Kanıt:** Model doğrulaması ekranında indirme yok. Aynı videonun ikinci kör işareti de sayılmıyor.
- **Çözüm:** İndirme düğmesi. Dosyada ham iskelet, kare zamanları, çekim hızı, görüntü boyutu ve kör işaretler (ikinci işaretleme dahil) olur. `tools/` altındaki betik bu dosyalarla herhangi bir sürümü dener.
- **Kazanç:** Ayarlar gerçek veriyle yapılır.
- **Risk:** Kör işaret ekranı yalnız ilk dokuz olayı istiyor, uçan koşu bununla sınanmaz. Kameranın sabit olup olmadığı görüntüden anlaşıldığı için dosyadan tekrar denenemez.

### İş 3 · Eğik zeminde basış ve kalkış
- **Kanıt:** Bulunan olay oranı: kamera 0,5° yatıkken yakında %76, uzakta %40. 1°'de %39 ve %23. 3°'de %13 ve %20. Zemin eğiminde de aynı. Kamera koşuya 10° dik değilken yakında koşu başına 8,3 olay eksik.
- **Çözüm:** Ayağın görüntüde durduğu noktalardan dayanıklı bir doğru geçirilir, yükseklik bu doğruya göre ölçülür. Doğru yalnız iskeletten bulunur, böylece sayı dosyalarıyla denenebilir. Yeterli nokta yoksa veya noktalar doğruya uymuyorsa bugünkü yöntem kalır ve olaylar "kontrol et" olur.
- **Kazanç:** Eğik çekimde temiz çekimin düzeyi. Yukarıdaki sistematik sapma kalır.
- **Risk:** Az adımlı videoda yanlış doğru, temiz çekimi bozabilir.

### İş 4 · Sağ-sol bacak karışması
- **Kanıt:** Kesişmede yakında 4008 ters karenin 24'ü, uzakta 4936 karenin hiçbiri uyarı almadı. Olayların %29'u ve %24'ü yanlış ayağa yazıldı. Karşılaştırma yalnız önceki kareyle yapılıyor ve eşik görüntü yüksekliğine bağlı, küçük sporcuda çalışmıyor.
- **Çözüm:** İki olasılık (modelin verdiği, ters çevrilmiş) bütün kareler boyunca izlenir, diz, ayak bileği, topuk ve ayak ucunun hareketine en iyi uyan dizi seçilir. Ölçü gövde boyudur. İki olasılık birbirine yakınsa değiştirilmez, işaretlenir. Düzeltme ayrı kaydedilir ve tek dokunuşla geri alınır. Arşiv panelinin kullandığı takip koduna dokunulmaz.
- **Kazanç:** Ters kalan karelerin en az yarısı düzelir veya işaretlenir.
- **Risk:** Ayakların üst üste bindiği anda yanlış çevirme. Bütün video baştan ters ise yalnız hareketten anlaşılamaz.

### İş 5 · Kayan eklem
- **Kanıt:** 0,15–0,45 gövde boyu kayan ve 12–50 ms süren noktaların yakında %4'ü, uzakta %5'i uyarı aldı.
- **Çözüm:** Uyluk ve kaval boyunun yakın karelere göre ani değişimi ile eklemin kendi yolundan sıçraması birlikte aranır. İkisi birden varsa nokta "kontrol et" olur, yeri değişmez. Bacağın dönmesi boyu yavaş değiştirdiği için uyarı vermez.
- **Kazanç:** Kayan noktaların en az yarısı işaretlenir.
- **Risk:** Titrek çekimde gereksiz uyarı.

### İş 6 · Eğik kamerada gövde ve tibia açısı
- **Kanıt:** Kamera 3° yatıkken iki açı da tam 3,0° kayıyor ve bunu söyleyen uyarı yok. Zemin gerçekten 3° eğimliyken sapma 0,1°, yani düzeltme yapılırsa bozulur. Kamera 20° dik değilken gövde 0,9°, tibia 2,5° kayıyor.
- **Çözüm:** İş 3'teki doğrunun eğimi görünür olunca tek satır uyarı çıkar. Sporcunun boyu kadraj boyunca değişiyorsa "kamera koşuya dik değil" denir ve düzeltme önerilmez. "Zemin düz, kamera yatık" onaylanırsa iki açı o eğim kadar düzeltilir, onay geri alınabilir ve ayrı kaydedilir.
- **Kazanç:** Onayla yatık kamera sapması 0,5°'nin altına iner.
- **Risk:** Yanlış onay açıyı bozar. Eğim ve dik olmama birlikteyse ayırt edilemeyebilir.

### İş 7 · Açılardaki titreme
- **Kanıt:** Aynı filtrenin yarı güç noktası 60 fps'de 11 Hz, 120'de 22 Hz, 240'ta 44 Hz. Diz titremesi 240 fps'de 2,8°'den 1,7°'ye iniyor. 60 fps'de gerçek harekete 1,1° hata ekliyor.
- **Çözüm:** Gücü saniyeye göre tanımlı, gecikmesiz filtre, yalnız açılar için. Olay tespiti ve elle konan noktalar filtrelenmez.
- **Kazanç:** Belirsiz. Yavaş kaymalar filtreyle gitmez, iyileşme gürültü payını aşmayabilir. O durumda eklenmez.
- **Risk:** Hızlı diz ve ayak bileği hareketini düzleştirmek.

## 3. Başarı ölçütleri

### Tanımlar

| Kavram | Tanım | Dayanak |
|---|---|---|
| Yanlış olay | Gerçek andan 2 kareden uzak (240 fps'de 8,3 ms, diğer hızlarda aynı süre), yanlış ayak veya fazla olay | Senin hedefin |
| Eşleşme sınırı | 50 ms'den uzaksa olay fazla, gerçek olan eksik sayılır | Geçici |
| Yanlış açı | Aynı karedeki gerçek açıdan 5°'den fazla farklı | Geçici (`SPRINT_CFG.angle.limit`) |
| Yanlış nokta | Gerçek yerinden 0,075 gövde boyundan uzak | Geçici, kavalda yaklaşık 5° |
| Gereksiz uyarı | Yukarıdakilere göre doğru olduğu hâlde işaretlenen değer | Tanım |
| Gürültü payı | 1,96 × √2 × bugünkü koşular arası standart sapma / √100. Hiçbir şey değişmeden iki sonuç arasında beklenen farkın %95 sınırı | Ölçüldü, her koşul için ayrı |
| Hiç değişmeyen sonuçta pay | 3 / değer sayısı | İstatistik kuralı |
| Bir oran için en az değer | 50, azsa tabloda "—" | Geçici |
| Anlamlı iyileşme | Gürültü payını aşan ve işin kendi hedefine ulaşan iyileşme | Hedefler geçici |

### Ana ölçüler

1. Uyarısız yanlış veya eksik olay (%)
2. Uyarısız yanlış açı (%)
3. ±2 kare isabeti (%)
4. Gereksiz uyarı, olay (%)
5. Gereksiz uyarı, açı (%)
6. Boş açı (%)

Eksik olayı birinci ölçüye kattım. Yoksa eğik çekimde olayların çoğunu kaçırmak "az yanlış" gibi görünüyor, kaçanları bulan düzeltme de kötüleşme sayılıyor. Yalnız uyarısız yanlışların sayısı tam tabloda ayrıca duruyor. Boş açı ölçüsü, değerleri silerek iyileşmiş görünmeyi engeller.

### Her iş için ortak koşul

- **Kabul:** İşin kendi hedefi tutar. Hiçbir koşulda hiçbir ana ölçü gürültü payından fazla kötüleşmez. Arşiv panelinin sonucu birebir aynı kalır. Bütün testler geçer.
- **Ret:** Bunlardan biri tutmazsa eklenmez, nedeni yazılır.
- Her düzeltme önce tek başına, sonra öncekilerle birlikte ölçülür. Ayrıntılı tabloda payı aşan her düşüş ayrıca yazılır.
- Ayarlar yalnız ayar koşularıyla (1–30) yapılır, karar 1001–1100 numaralı koşularla verilir.

### İşin kendi hedefi

| İş | Kabul | Ret |
|---|---|---|
| 1 | Tezgâhın bütün sayıları aynı. Sürümsüz örnek kayıt bugünkü değerlerle açılır. En büyük kayıt 760.000 karakteri geçmez. Ham iskelet sonradan değişmez | Tek bir eski değer değişirse |
| 2 | Dosyada yalnız izinli alanlar var. Dosyadan yeniden hesap uygulamayla aynı olayları verir | Ad, dosya adı veya görüntü çıkarsa |
| 3 | Kamera 1° ve 3° yatık, 10° ve 20° dik değil, zemin 1° ve 3° eğimli koşullarında, yakın ve uzakta: olayların en az %95'i bulunur ve isabet temiz çekimin gürültü payı içinde kalır (yakında en az %25, uzakta en az %20) | Temiz çekim paydan fazla bozulursa |
| 4 | İki karışma koşulunda, yakın ve uzakta: uyarısız ters kare oranı en az yarıya iner (bugün kesişmede %36 ve %25, ani %11 ve %6) | Temiz çekimde ters çevirme olursa |
| 5 | Kayan noktaların en az yarısı işaretlenir (bugün %7 ve %3, tam tablodaki koşullarda) | Gereksiz uyarı paydan fazla artarsa |
| 6 | Onay yokken hiçbir açı değişmez. Onayla 3° yatık kamerada sapma en çok 0,5°. 2° ve üstünde koşuların en az %90'ı, temiz çekimde en çok %5'i uyarılır | Gerçek eğim kendiliğinden düzeltilirse |
| 7 | Titrek koşulda, 240 fps, yakın ve uzakta uyarısız yanlış açı paydan fazla azalır. Filtre gücü 60, 120 ve 240 fps'de aynı. Olay anları değişmez | İyileşme pay içinde kalırsa |

İş 3–6'daki %95, yarı, 0,5°, 2°, %90 ve %5 sınırları **geçicidir**, arkalarında saha verisi yok.

### Gerçek video

- Hedef: 15 ayrı 240 fps videoda basış ve kalkışların en az %90'ı ±2 kare içinde.
- 15 videoda 9'ar olaydan 135 olay olur. Sonuç %90 çıkarsa %95 aralığı yaklaşık %84–94'tür. Aynı videonun olayları birbirine benzediği için gerçek aralık daha geniş olabilir, video bazında da hesaplanacak.
- Yayımlanmış bir karşılaştırma ölçüsü: özel bir işaretsiz sistem temas ve uçuş süresinde ortalama ±1,5 kare içinde kalmış ([Needham ve ark. 2021](https://doi.org/10.1371/journal.pone.0259624)).
- Saha ölçümü bitmeden sistem "doğrulandı" denmez.

## 4. Onay isteyen kararlar

1. **Sistematik sapma.** Öneri: ayar videolarında basışın veya kalkışın ortanca sapması 1 kareyi (geçici) aşarsa, olayı eşik geçişinden ayağın gerçekten durduğu ve ayrıldığı ana taşıyan düzeltme İş 3'e eklensin. Ayar videosu yoksa eklenmez.
2. **Sayı dosyasına iki ek alan.** Öneri: modelin her nokta için verdiği görünürlük puanı ve karedeki diğer iskeletler (en çok 3 kişi, adsız). Uygulama kararlarında bunları kullanıyor, olmazsa yeni sürüm aynı koşullarda denenemez.
3. **Ana ölçüler ve geçici sınırlar.** Özellikle eksik olayın birinci ölçüye katılması ve boş açının ana ölçü olması.

Tespit sürümü değişince eski kör kayıtlar doğrulama sayısına girmez, bugünkü kural budur. Aynı videoların sayı dosyaları yeni sürümü denemek için kullanılabilir, 15 videoluk son ölçüm için kullanılamaz.

## 5. İş sonuçları

### İş 3 · Eğik zemin (sürüm 2)

Yapay ölçüm, 1001–1100. Kamera 1° ve 3° yatık, 10° ve 20° dik değil, zemin 1° ve 3° eğimli koşullarının en düşük ve en yüksek değeri. Sınır, onaylı hedeftir.

| | Sürüm 1 | Sürüm 2 | Sınır |
|---|---|---|---|
| Bulunan olay, video, yakın | %14–39 | en az %99 | %95 |
| Bulunan olay, video, uzak | %20–22 | en az %99 | %95 |
| ±2 kare isabeti, video, yakın | %2–15 | %29–34 | %25 |
| ±2 kare isabeti, video, uzak | %2–4 | %24 | %20 |
| ±2 kare isabeti, ilk dört adım | %0–13 | %30–35 | %25 |

- **Temiz çekim:** bütün ana ölçüler gürültü payı içinde. Düzeltmeler kapalıyken sonuç sürüm 1 ile birebir aynı. Arşiv paneli aynı.
- **Ortak koşul tutmadı:** 13 satırda açı ölçüsü payı aşıyor, olay ölçülerinde kötüleşme yok. Açı hesabı değişmedi. Artış, önceden bulunmayan olayların açıları ilk kez sayıldığı için çıkıyor. Önceden de bulunan olayların açılarında payı aşan fark yok (`--same`).
  - 9 satır "Gereksiz uyarı, açı", yatık kamera ve eğimli zeminde. Yeni değerler temiz çekimin düzeyinde (%11, %22, %38).
  - 4 satır "Uyarısız yanlış açı", kamera dik değilken. 20°'de video %11'den %24'e (yakın) ve %20'ye (uzak), kart %4'ten %15'e çıkıyor. Yalnız yeni bulunan olaylarda oran %25, %26 ve %15. Bu gerçek bir eksik: kadrajın bir ucunda koşucu eğik göründüğü için açı yanlış, uyarı yok. Uyarısı İş 6'nın konusu.
- **Ayrıntıda düşen diğerleri:** birleşim koşulunda fazla olay koşu başına yakında 3,8'den 10,9'a, uzakta 1,6'dan 5,1'e çıkıyor, çünkü olayların çoğu artık bulunuyor (uyarısız yanlış veya eksik olay oranı %70'ten ve %83'ten %42'ye iniyor). 120 fps temiz çekimde 100 koşudan birinde ilk ayak yanlış, ayrı 300 koşuda eski ve yeni sürüm aynı.
- **Kalan:** temiz çekimdeki sistematik sapma duruyor (basış yaklaşık 2,5 kare erken, kalkış 5 kare geç). Ayar videosu gelmediği için düzeltme eklenmedi.
