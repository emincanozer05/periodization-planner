# CLAUDE.md

## İş akışı: PR ve merge

- Bir değişiklik bittiğinde onay beklemeden PR aç ve CI (GitHub kontrolleri) yeşil olunca **kendin merge et**. Kullanıcıdan ayrıca "merge et" demesini bekleme.
- Merge'den önce yerelde çalıştır:
  - `node check-syntax.js`
  - `node validator-test.js`
- Bir kontrol kırmızıysa merge etme: sebebini bul, düzelt, tekrar push'la. Düzeltemiyorsan kullanıcıya neyin bloke ettiğini söyle.
- Merge'den sonra PR takibini kapat ve kısaca ne değiştiğini bildir.
- Yanıtlar Türkçe.

## Kaynak yapısı

- `index.html` **üretilmiş** bir dosya: kaynak `src/` altında (bkz. `src/README.md`). Değişikliği `src/` altındaki ilgili parçada yap, sonra `node assemble.js` çalıştırıp `index.html`'i birlikte commit'le. `index.html`'i elle düzenleme; CI (`node assemble.js --check`) yakalar.


## Tasarım dili: "Akış"

Kullanıcı "aynı tasarım", "bu tasarım" dediğinde kastettiği budur. Eski "Kutucuk" dili (köşesiz, bitişik, limon seçim, mor hover) kaldırıldı; geri getirme. Kaynak: `src/19zzzz-akis.css`.

- **Palet:** siyah zemin (`#000`), kömür kart `--srf` (`#1e1e1e`), gri çizgi ve ikinci renk `--sec` (`#4a4a4a`), vurgu logonun altını (`#d5af6f`); üzerine gelince `--srf-h`, çizgi `--srf-line`, sekme yuvası `--seg`. Yeni bir yerde vurgu rengini onaltılık yazma, değişkeni kullan.
- **Tema Seç:** antrenör Ayarlar'da üç renk seçer (`data.theme` = `{a,g,s}`: ana, zemin, ikinci). Bütün renkler `theme.js`'te bu üçünden türetilir; varsayılan değerler `src/19zzzz-akis.css` ile aynı olmalı (`node theme-test.js`). Canvas/JSX'te sabit renk gerekiyorsa `thc('#d5af6f')`, yazdırılan belge `thDoc(html)` üzerinden geçer: çıktı renklerini varsayılan paletin onaltılık değerleriyle yaz, tema kendiliğinden işler. Durum renkleri (yeşil, sarı, kırmızı) temayla değişmez.
- **Hafif kırık, keskin köşe, aralıklı:** panel ve pencere 6px, kart 5px, düğme, alan ve etiket 3px, hücre 3px. Daha yuvarlak yapma, tam köşeli (0) da yapma; tam yuvarlak yalnız portre, nokta, anahtar ve ince çubuklarda. Kartlar arasında nefes payı var. Renk şeridi kartın kenarına yapışmaz, içeride duran küçük bir hap olur.
- **Sekme başlığı:** her sekmede aynı, büyük ve kalın (36px/800), altında altın + gri kısa çizgi.
- **Seçili:** `--sel`, yazısı `--sel-ink`. Seçim, sekme gruplarında eski yerinden yenisine **kayar** (`src/app/105-akis-motion.jsx`).
- **Hareket:** kartlar sırayla yükselerek gelir, çubuklar dolar, hover'da kart hafif yükselir ve üstünden eğik ışık bir kez geçer. Eğri `--mo-ease`; yalnız `transform`/`opacity`. Giriş animasyonları `backwards` doldurur, `<main>`'e transform verilmez. İmleci izleyen ışık ve arka plan animasyonu yok; büyük paneller ve Test kartları hover'da oynamaz. Hepsi `prefers-reduced-motion`'da kapanır.
- **Seans rengi** ay hücresini doldurmaz, yalnız sol çubukta durur.
- **Çıktılar (yazdırma/PDF):** ortak stil `RPT_FLOW_CSS` / `RPT_FLOW_CAL_CSS` (110, 120) ve `RPT_SOFT_CSS` (010); kömür başlık `#1e1e1e`, altın çizgi, 5px köşe. Pencere açılış hareketi `rptEnter(w)` ile verilir, belgenin CSS'ine yazılmaz (görsel çıktı aynı HTML'i yakalıyor).
- **Ayrı sayfalar** (`alerts`, `weightroom`, `checkin`, `lift`, `wellness`, `rpe`): aynı dil, her dosyanın kendi "AKIŞ" katmanında.
- **Yazı stili değişmez:** font, boyut, kalınlık olduğu gibi kalır (Saira Expanded yalnız zaten olan yerlerde).
- Yeni bölümün kurallarını `src/19zzzz-akis.css`'e kendi başlığıyla ekle; grafik çubukları JSX'te `borderRadius:4`.

## Egzersiz kütüphanesi

- Boş alanlar egzersizin adından dolar (`src/app/472-exercise-content.jsx`); koçun yazdığının üstüne yazılmaz. Yeni egzersiz ailesi eklenirse kuralı oraya ekle (`node exercise-content-test.js`).
- Uygulama sahibinin kütüphanesi bütün hesaplara açık: `src/app/474-shared-library.jsx` → Firestore `shared_library`.
