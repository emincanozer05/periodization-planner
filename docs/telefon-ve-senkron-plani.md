# Telefon Uyumu ve Cihazlar Arası Senkron — Plan

> **Durum:** plan (2026-12-31) · **İstek:** her sekme, grafik ve görsel telefona uysun; Android ve Apple cihazlarda
> senkron sorunu yaşanmasın; site uygulama olarak başka kullanıcılara açılacak. En yüksek öncelik senkron.
> **İlgili belgeler:** [`senkron-kalici-cozum-analizi.md`](senkron-kalici-cozum-analizi.md) (yeni yapının tasarımı,
> S0–S9), [`pilot-yonergesi.md`](pilot-yonergesi.md) (S7), [`yayina-hazirlik-plani.md`](yayina-hazirlik-plani.md).

---

## 1. Bugünkü durum (ölçülen)

### 1.1 Senkron

Depoda iki senkron var:

| | Eski (v1) | Yeni (v2) |
|---|---|---|
| Biçim | Bütün hesap tek veri paketi | Her kayıt (sporcu, gün, seans, test…) ayrı belge |
| Bir düzenlemede giden | Değişen parçalar + manifest | Yalnızca değişen alan |
| İki cihaz aynı anda yazınca | Uygulama üç yönlü birleştirir | Sunucu alan bazında birleştirir |
| Kim kullanıyor | Belgelere göre bütün hesaplar | Pilot bekliyor (S7) |

"Kusursuz senkron" hedefini taşıyan yapı v2'dir; v1 yamalarla ayakta duruyor ve veri büyüdükçe yavaşlıyor. v2'nin
veri katmanı emulator'de 4 cihazlı rastgele senaryolarla sınandı. **Ama telefon için eksikleri var** (kodda okundu):

| # | Bulgu | Telefondaki sonucu |
|---|---|---|
| B1 | v1'in bağlantı bekçileri (uykudan dönüş sınavı, sessizlik sınavı, bağlantıyı yeniden açma, taşıma değiştirme) v2 etkinken **tamamen kapalı** (`450`, `legacyOff`) | Telefon cepten çıkınca eski veriyi gösterir ya da sarıda kalır |
| B2 | v2'de bir dinleyici hatası sayfa yenilenene kadar kalıcı (`468 → failedSync`); üyelik/işaret dinleyicisi hata alırsa v2 kapanıyor (`455`) | Kısa bir sunucu hatası o oturumu bozar |
| B3 | Yazım cihazın deposuna (IndexedDB) işlenemezse düzenleme yeniden denenmiyor. iOS arka plandaki sayfanın depo bağlantısını kesebiliyor | Düzenleme ekranda görünür, buluta hiç gitmez |
| B4 | Çok paketli yazımda (400+ kayıt) sonraki paket öncekinin sunucu onayını bekliyor | Çevrimdışıyken kapanan uygulamada kalan paketler kaybolur |
| B5 | Çıkış yaparken v2'nin bekleyen yazımları beklenmiyor | Gönderilmemiş düzenleme o cihazda kalır |
| B6 | Yeni hesaplar v1'de başlıyor; v2 için Firebase Console'da elle ayar gerekiyor | Yeni kullanıcı eski yapıya girer, sonra taşınması gerekir |

### 1.2 Telefon

`tools/mobile-test.js` ile 390 px genişlikte 14 sekme tarandı: yana taşma ve sayfa hatası yok. Kusurlar:

| # | Bulgu |
|---|---|
| T1 | Giriş alanlarının çoğu 16 px'ten küçük: iPhone dokununca sayfayı yakınlaştırıyor |
| T2 | Çentik ve alt çubuk payı yok (`viewport-fit=cover` tanımlı değil); alt gezinme yok; üst çubukta senkron durumu görünmüyor |
| T3 | Sekme başlığındaki sayılar ve düğmeler düzensiz satırlara bölünüyor, ilk ekranı kaplıyor |
| T4 | Araç çubukları (filtre, sıralama, görünüm) dağınık; klavye ipuçları ("Ctrl K") telefonda da görünüyor |
| T5 | Bazı tablolar ve sekme grupları kenarda kesiliyor, kaydığı belli olmuyor |
| T6 | Bazı paneller yanındakilerden ~10 px geniş; bildirimler yazının üstüne yarı saydam biniyor |
| T7 | 32 px'ten küçük düğmeler; takvim haftası telefonda çok uzun |

---

## 2. Kurallar

1. **Mevcut veriye dokunulmaz.** v1'in bulut biçimi ve davranışı değişmez. Hiçbir hesap kendiliğinden taşınmaz; taşıma
   yedek alır, doğrular, geri dönüşü vardır ve düğmeye hesabın sahibi basar.
2. **Her adım ayrı PR.** Kontroller yeşil olmadan birleşmez; test atlanmaz.
3. **Önce kanıt.** Senkron adımları gerçek Firestore emulator'ünde, donmuş bağlantı taklidiyle sınanır.
4. **Masaüstü değişmez.** Telefon kuralları yalnız dar ekranda ya da dokunmatik cihazda çalışır. Tasarım dili "Akış".
   Tek bilinçli istisna: telefonda giriş alanlarının yazısı 16 px (T1; iPhone'un yakınlaştırmasını önlemenin yolu bu).

---

## 3. Adımlar

### Bölüm A — Senkron (önce)

| Adım | İş | Çıkış ölçütü |
|---|---|---|
| **A1** | v2'ye **bağlantı bekçisi**: uykudan dönünce sunucu yoklanır, cevap yoksa bağlantı yeniden açılır; açık ekranda sessizlik ve onay bekleyen yazım izlenir; ölen dinleyici artan aralıkla yeniden kurulur; gerekirse taşıma değişir (B1, B2) | Bağlantısı dondurulan cihaz, öbür cihazın değişikliğini bağlantı dönünce kendiliğinden alır; kendi yazımı da gider |
| **A2** | **Kaybolmayan yazım**: cihaz deposuna işlenemeyen yazım saklanır, yeniden denenir, sayfa yenilense de sürer; çok paketli yazım bir kerede kuyruğa girer (B3, B4) | Depo hatası taklidinde hiçbir düzenleme kaybolmaz |
| **A3** | **Çıkış**: bekleyen yazım beklenir, gitmediyse kişiye söylenir (B5) | Çevrimdışı çıkışta uyarı çıkar |
| **A4** | **Kolay geçiş**: sınanmış v2 bayrakları Console ayarı olmadan açık gelir (kapatma anahtarı çalışmaya devam eder) (B6) | Uçtan uca test, ayar belgesi olmadan geçer |
| **A5** | **Yeni hesaplar doğrudan v2'de** açılır; ardından mevcut hesaplar tek dokunuşla geçer. **Sahibin onayı ve pilot sonucu gerekir** | Pilot ölçütleri (pilot-yonergesi §4) |

### Bölüm B — Telefon

| Adım | İş | Çıkış ölçütü |
|---|---|---|
| **B1** | **Kabuk**: güvenli alan, alt gezinme, üst çubukta senkron durumu, 16 px girişler, dokunma boyları, pencereler ve bildirimler | 4 cihaz boyunda (360, 390, 412, 820) temiz tarama |
| **B2** | **Ortak düzen**: sekme başlığı, sayılar, araç çubukları, kayan tablolar ve sekme grupları | T3–T6 kapanır |
| **B3** | **Sekme sekme**: her sekme, alt ekran, grafik ve pencere tek tek görüntülenip düzeltilir | Her ekranın telefondaki görüntüsü elden geçer |
| **B4** | **Ayrı sayfalar**: check-in, lift, wellness, RPE, ağırlık odası, uyarılar, seyahat | Aynı tarama |
| **B5** | Tarama CI'a eklenir | Yeni bir taşma ya da küçük giriş alanı PR'da yakalanır |

---

## 4. Sahibin kararı gereken yerler

1. **Pilot başladı mı?** Belgelerde kaydı yok. A1–A4 birleştikten sonra başlaması daha güvenli.
2. **Mevcut hesapların taşınması** (A5): ne zaman ve hangi sırayla. Kod hazır olsa da düğmeye sahibi basar.
3. **Gerçek cihaz denemesi**: bir iPhone ve bir Android telefonda uyku, uçak modu ve ağ değişimi. Emulator bunun yerini
   tutmaz: Safari'nin kendi davranışı ancak gerçek cihazda görülür.

---

## 5. İlerleme

| Tarih | Adım | Ne yapıldı | PR |
|---|---|---|---|
| 2026-12-31 | — | Ölçüm, plan, telefon tarama aracı (`tools/mobile-test.js`) | #953 |
| 2026-12-31 | A1 | **Bağlantı bekçisi** (`468 → smGuard`, `455`): uykudan dönüşte 2,5 sn'lik yoklama, açık ekranda 20 sn sessizlik sınavı, onay almayan yazım, ölen dinleyicinin 2–60 sn aralıkla yeniden kurulması (`smController.restart`), taşıma değiştirme, çöken istemcide yenileme. İşaret ve üyelik dinleyicileri de kendini yeniler. Eksik önbellek boş hesap sayılmaz. Ölçüm (`tools/v2-wake-test.js`, donmuş bağlantı): cepten çıkan telefonda değişikliğin görünmesi 21,3 → 2,8 sn; açık ekranda 43,3 → 23,5 sn | #953 |
| 2026-12-31 | A2 | **Kaybolmayan yazım**: cihaz deposuna işlenemeyen gönderim (`unavailable`) tutulur, en güncel hâlden yeniden verilir, `localStorage` yedeğiyle sayfa kapansa da sürer; 400+ kayıtlık gönderimin paketleri bir kerede kuyruğa girer. Testler: `rules-test/test/guard.test.js`, `sync-guard-test.js` | #953 |
| 2026-12-31 | A3 | **Çıkış**: yeni yapıda onay bekleyen yazım 6 sn beklenir, gitmediyse kişiye sorulur. Kalıcı depolama izni zaten açılışta isteniyor (`700 → lmPersist`) | #953 |
| 2026-12-31 | B1 | **Kabuk** (`688-mobile-shell.jsx`): altta gezinme (Takvim, Kadro, Wellness, Yük, Menü), üst çubukta takım seçici ve senkron durumu, çentik ve alt çubuk payı, 16px girişler. İnternet yokken "değişiklikler bu cihazda saklanıyor" notu. Senkron teşhisi `<body>`'de açılır, alt çubuğun altında kalmaz | #954 |
| 2026-12-31 | B2, B3 | **Bütün sekmeler ve alt ekranlar**: sayılar ve düğmeler düzenli ızgarada, tablolarda ad sütunu sabit, takvim haftası ve seans düzenleyici kısaldı (egzersiz satırı 609 → 368 px), faz tarihleri iki satır. Dokunmatikte düğmeler en az 36px. Masaüstü piksel karşılaştırması aynı; tek fark Test sekmesinde okunmayan adım numarasının düzelmesi | #954 |
| 2026-12-31 | B5 | **Tarama CI'da** (`mobile.yml`): 38 ekran × 4 cihaz; taşma, kesik içerik, küçük giriş alanı ya da sayfa hatası PR'ı kırmızı yapar | #954 |
| 2026-12-31 | B4 | **Ayrı sayfalar** (rpe, wellness, lift, alerts, weightroom): günlük alanı ve ağrı bölgesi seçimi 16px (iPhone yakınlaştırmasın), dil düğmesi büyüdü. Yeni tarama `tools/pages-mobile-test.js`: 15 adım × 4 cihaz, belgeleri uygulamanın kendi yayın işlevleri yazar; CI'da. Senkron teşhis penceresi Esc ile kapanır | #955 |
| 2026-12-31 | A4 | **Sınanmış bayraklar varsayılan açık** (`447` → `SYNC_DEFAULT_ON`, on bayrak; `srvImport` değil): pilot için Console'da bayrak yazmak gerekmez. Kapatma yolları aynı (`off`, `kill`, `flags: false`, `?syncflag=-ad`, onarım ağı). İnternetsiz açılışta önbellekten gelen "ayar yok" duyulmuş sayılmaz. Yalnız yeni yapıdaki hesapları etkiler. Uçtan uca test iki turda (karışık ve `E2E_DEFAULTS=1`), uyku testi ayar belgesi olmadan geçiyor. Test dosyaları yayın çıktısından çıktı | #956 |
| 2026-12-31 | Hata | **"Senkron olmuyor" (telefon, eski yapı).** Bulutta güncel kaydın bir parçası yoktu, hesabı hiçbir cihaz açamıyordu. Sebep: internetsiz yapılan kayıt eski parçaların silinmesini kuyruğa koyuyor, kuyruk sonradan gidip başka cihazın kaydının kullandığı parçayı siliyordu. Ayrıca olmayan parçanın okunması "izin yok" döndüğü için onarım hiç başlayamıyordu. **Düzeltme:** kural kullanılan parçanın silinmesini reddeder (`chunkUnused`; eski sürümleri ve bekleyen eski kuyrukları da kapsar); silme yalnız bağlantı varken, işlemle yapılır (`gcOldChunks`); onarım önce eksik parçanın aynısını arar (bellek, tarayıcı kopyası, günlük yedekler → `healGaps`), bulamazsa yalnız o bölümü tamamlar (`patchGaps`), çoğu eksikse koça yedek seçtirir. Kayıt dayandığı önceki kaydın listesini taşır (`bd`): sayfası kapanıp açılan telefon başka cihazın düzenlemesini ezmez | `sync-test` 215, `tools/v1-offline-test.js`, kurallar 131, v2 uçtan uca 170 ×2 | #957 |
| 2026-12-31 | Karar | **İnternetsiz kullanım kapalı** (sahibin kararı; `688` → `OfflineGate`): bağlantı yokken ekran kilitlenir, gelince kendiliğinden açılır, ekrandaki iş durur. Yoklama sitenin kendisine yapılır, yalnız şüphede. Sporcu sayfaları (check-in, kaldırma) kilitlenmez: yalnız yeni kayıt eklerler | `tools/v1-offline-test.js` 5. bölüm | #957 |
| 2026-12-31 | Hata | **Onarılamayan kayıtta sağlam parçalar artık silinemez.** Telefonda onarım yetmedi (eksik fazla). O durumda eski adımlar tarayıcıdaki eski kopyayı ya da boş ekrana eklenen bir sporcuyu buluta yazabilir, ardından sağlam parçalar temizlenirdi. Artık önce sağlam parçalar `users/<uid>/rescue` altına kopyalanır; kopya alınamazsa yazılmaz; seçimi koç yapar (`688` → `HealGate`: birleştir, cihazdaki kopya, günlük yedek, dosya) | `sync-test` (Rescue*), `tools/v1-offline-test.js` 4. ve 6. bölüm | bu PR |
