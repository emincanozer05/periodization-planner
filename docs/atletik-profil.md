# CoachOS Atletik Profil • Yöntem 1.0

## Kullanım

Kadrodan sporcuyu açıp **Atletik Profil** sekmesine geçin. Sporcu Profili sekmesindeki Baş Antrenör Gözlemleri yerinde kalır. Serbest metin gelişim öncelikleri ve tarihli Bireysel Gözlemler, Atletik Profil altında aynı kayıtları kullanır.

1. Değerlendirme tarihini ve referans grubunu seçin. Geçmiş sezon için iki tarihi de girin. Özel grupta karşılaştırılacak sporcuları işaretleyin.
2. Test satırına veya radar eksenine tıklayın. Test geçmişinden bir oturumu açarak protokol, sürüm, cihaz, koşul, kategori, olgunlaşma ve geçerlilik bilgilerini girin. Bu bilgiler oturumdaki tüm testlere uygulanır. Kaynakta geçersiz bir kayıt bu ekrandan geçerli yapılamaz. Kimliksiz eski kayıtların oturum bilgileri düzenlenemez.
3. Eksik bilgiler için yalnızca uygunluğu bağımsız olarak doğrulayabildiğinizde karşılaştırma panelindeki kutuyu işaretleyin. Bilinen farklı protokoller birleşmez. Oturum bilgileri girilmemiş ölçümlerde grafik tek noktayla sınırlı kalabilir.
4. Teste özgü geçerlilik süresini ve varsa kaynaklı ölçüm hatasını girin. Hedef kartı seçilen testi kullanır. Özel testlere birim, yön ve kapasite atamak için test ayrıntısındaki eşleştirmeyi kullanın. Hedef veya test tanımı değiştiğinde önceki hedefin birimini ve protokolünü kontrol edin.
5. **Ekle** öneriyi düzenlenebilir bir taslağa alır. **Kararı kaydet** onaydır. Hızlı seçim tablosundaki doğrudan antrenör seçimi de onaydır. Planlayıcıya yalnızca aktif kararlar gider. Geçmiş kararları ve eski ölçümlere dayanan raporları kendi panellerinde inceleyebilirsiniz.
6. Sonraki test tarihini ve planlanan bataryayı en alttaki panelden kaydedin. Özel plan yoksa son tarihli açık test bataryası kullanılır. Bir testin en az bir geçerli, güncel metriği varsa test kapsamına bir kez girer. Özel planda kapsam başlangıcı boşsa seçilen tarihe kadarki uygun son ölçüm kullanılır.

## Hesaplamalar

- **Yüzdelik sıralama** = 100 × (daha düşük performans sayısı + 0,5 × eşit performans sayısı) / N. Süre testlerinde daha uzun süre daha düşük performanstır. Her sporcu kimliği için dönemdeki uygun son ölçüm kullanılır. Güncel grupta sporcu dahildir. Geçmiş sezonda aynı takımın seçili tarih aralığındaki diğer sporcuları kullanılır.
- **Referans seçimi** mevcut kullanıcının erişebildiği takımlarla sınırlıdır. Yaş kategorisi, cinsiyet, mevcutsa olgunlaşma ve kayıtlı protokol bilgileri eşleştirilir. Kategori yoksa bilinen tamamlanmış test yaşı eşleştirilir. Tarihsel kategori belirtilmediyse profil kategorisi kullanılır. Değişen takım, pozisyon ve sezon bilgileri geçmişe dönük otomatik olarak yeniden oluşturulamaz. Aynı kişiye farklı kimlikler verilmişse bunlar ayrı sporcu sayılır.
- **Örneklem** için AP_SAMPLE değerleri operasyonel sınırlar içerir. 5 altı puansız, 5–9 çok sınırlı, 10–19 sınırlı, 20 ve üzeri grup içi. Bu sayılar temsil güvencesi vermez. Sınıfların alt sınırları sırasıyla P10, P25, P75 ve P90'dır. Sınıflar yuvarlamadan önce belirlenir. Dağılım ham ölçüm biriminde, standart sapma n−1 paydalı, kantiller sıralı dizide (n−1) × p konumunda doğrusal ara değerle hesaplanır.
- **Bireysel değişim** = yön × 100 × (güncel − referans) / referans. Yön yüksek daha iyi ise +1, düşük daha iyi ise −1. Sıfır tabanda oran yoktur. Betimleyici metriklerde fark ham birim veya yüzde puandır. Sezon başlangıcı ilk uygun sezon ölçümüdür. Dönem ortalaması güncel ölçümü hariç tutar. En iyi, güncel dahil aynı koşullardaki en iyi ölçümdür.
- **MDC ve SWC** birbirinden bağımsızdır. Girilmiş MDC önceliklidir. Aksi halde MDC95 = 1,96 × √2 × SEM. Mutlak fark MDC'yi aşarsa ölçüm hatasını aşar, SWC'ye eşit veya üzerindeyse pratik önem işaretlenir. TE ve CV tek başına karar üretmez. Dönem ortalaması için tek ölçüm MDC'sinden güvenilir değişim çıkarılmaz. Kaynak ve uygunluk antrenörün sorumluluğundadır.
- **Hedef** = 100 × (güncel − başlangıç) / (hedef − başlangıç). Eşit ya da ters yöndeki hedef kabul edilmez. Yalnızca çubuk 0–100 aralığına kırpılır. Koruma ve aralık hedefleri kapalı aralığa uzaklığı gösterir.
- **Radar** her kapasite için sabit temsilciyi kullanır. Katalogdaki ilk metrik temsilcidir. Özel eşleştirme açıkça seçilirse öncelik alır. Önceki profil çizgisi, önceki ham sonuçların aynı güncel dağılımdaki konumudur. Üçten az geçerli eksende çubuklar gösterilir. Birleşik performans puanı, tanı ve yaralanma tahmini üretilmez.
- **Sistem önerileri** düşük relatif sonuç, MDC'yi aşan gerileme veya geriye düşmüş / süresi gelen hedefle tetiklenir. Aynı oturumdaki farklı sonuçlar yalnızca ayrı değerler ve varsa yüzdelik farkıyla karşılaştırılır. Hedef geçmişi, egzersiz maruziyeti, antrenör notu ve kısıtlamalar karar bağlamıdır. Bu alanlara bilimsel ağırlık atanmaz.

## Kayıt ve sınırlar

Testin kaynağı sporcunun mevcut `tests` kayıtlarıdır. Ek bilgiler `athletic` altında, mevcut planlayıcıyla ortak nitelikler `trainingProfile.qualities` altında saklanır. Notlar `devPriorities` ve `constraintNotes` alanlarını kullanır. Eski `constraints` okuması korunur. Otomatik veri göçü, yeni koleksiyon veya yeni ağ çağrısı yoktur. Geçmişin korunması, bu arayüzden yapılan karar değişiklikleri ve açıkça kaydedilen değerlendirmelerle başlar.

Raporlar canlı ekranın kullanıcı tarafından kaydedilen sürümleridir. Sporcu belgesine diğer sporcuların ham verileri eklenmez. Ayrıntılı katılımcı kaydı gerekiyorsa yetkili kullanıcı raporu kaydettiği anda **Kaynakları indir** ile canlı veriyi ayrıca saklayabilir. JSON kimlik ve ölçüm içerir. Geçmiş bir rapordan bireysel kaynak listesi geri üretilemez. Büyük geçmişler sporcunun mevcut belge boyutu sınırını paylaşır.

Shuttle Run alanının birimi mevcut giriş ve karşılaştırma ekranlarında tutarlı değildir. Otomatik sıralama yapılmaz. Drop Jump RSI'dan temas süresi veya sıçrama yüksekliği tahmin edilmez. Bunlar ve iniş asimetrisi ayrı özel ölçümler olarak tanımlanabilir. Hangi testin kapasiteyi temsil ettiğini uygulamadan önce yerel protokole göre gözden geçirin.

## Kaynaklar ve testler

| Dosyalar | İşlev |
|---|---|
| `src/app/402-athletic-data.jsx`, `403-athletic-engine.jsx` | Katalog, uygun kayıtlar, hesaplama ve karar geçmişi |
| `src/app/404-athletic-charts.jsx`, `405-athletic-dashboard.jsx` | Grafikler, hedefler, filtreler ve test ayrıntıları |
| `src/app/406-athletic-decisions.jsx`, `407-athletic-analysis.jsx` | Kararlar, analiz, plan ve rapor sürümleri |
| `src/app/400-profile-tab.jsx`, `410-atp-profile-ui.jsx`, `420-athlete-detail.jsx` | Sekmeler ve notlar |
| `src/app/430-staff-roster-backup.jsx`, `690-app.jsx` | Yetkili kadrolar |
| `src/app/570-atp-athlete-training-profile.jsx`, `590-di-adjust-tier-bundle.jsx`, `630-daily-indiv-panel.jsx` | Planlama bağlamı ve antrenör görünümü |
| `src/19zzzz-tiles.css`, `src/manifest.json`, `index.html` | Stil, kaynak sırası ve üretilmiş uygulama |
| `athletic-test.js`, `tools/athletic-browser-test.js` | Hesaplama, veri dönüşümü ve çevrimdışı arayüz senaryoları |

`node athletic-test.js` saf işlevleri ve mevcut kayıt dönüşümünü sınar. `node assemble.js && node build.js && node tools/athletic-browser-test.js` derlenmiş uygulamayı Chromium'da, ağ bağlantıları engellenmiş ve bellekte tutulan test kayıtlarıyla çalıştırır. Tarayıcı gereksinimleri `tools/smoke-test.js` ile aynıdır.
