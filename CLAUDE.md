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

- **Yüzey:** gece mavisi zemin (`#0c1119`), kart `--srf`, üzerine gelince `--srf-h`, çizgi `--srf-line`; sekme yuvası `--seg`.
- **Hafif kırık köşe, aralıklı:** panel ve pencere 10px, kart 7–8px, düğme, alan ve etiket 5px, hücre 4px. Daha yuvarlak yapma, tam köşeli (0) da yapma; tam yuvarlak yalnız portre, nokta, anahtar ve ince çubuklarda. Kartlar arasında nefes payı var. Renk şeridi kartın kenarına yapışmaz, içeride duran küçük bir hap olur.
- **Seçili:** mavi `--sel` (#5bb8ff), yazısı `--sel-ink`. Seçim, sekme gruplarında eski yerinden yenisine **kayar** (`src/app/105-akis-motion.jsx`).
- **Hareket:** kartlar sırayla yükselerek gelir, çubuklar dolar, hover'da kart hafif yükselir ve üstünden eğik ışık bir kez geçer. Eğri `--mo-ease`; yalnız `transform`/`opacity`. Giriş animasyonları `backwards` doldurur, `<main>`'e transform verilmez. İmleci izleyen ışık ve arka plan animasyonu yok; büyük paneller ve Test kartları hover'da oynamaz. Hepsi `prefers-reduced-motion`'da kapanır.
- **Seans rengi** ay hücresini doldurmaz, yalnız sol çubukta durur.
- **Çıktılar (yazdırma/PDF):** ortak stil `RPT_FLOW_CSS` / `RPT_FLOW_CAL_CSS` (110, 120) ve `RPT_SOFT_CSS` (010); lacivert başlık `#0b1626`, 8px köşe. Pencere açılış hareketi `rptEnter(w)` ile verilir, belgenin CSS'ine yazılmaz (görsel çıktı aynı HTML'i yakalıyor).
- **Ayrı sayfalar** (`alerts`, `weightroom`, `checkin`, `lift`, `wellness`, `rpe`): aynı dil, her dosyanın kendi "AKIŞ" katmanında.
- **Yazı stili değişmez:** font, boyut, kalınlık olduğu gibi kalır (Saira Expanded yalnız zaten olan yerlerde).
- Yeni bölümün kurallarını `src/19zzzz-akis.css`'e kendi başlığıyla ekle; grafik çubukları JSX'te `borderRadius:4`.
