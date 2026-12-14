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


## Tasarım dili: "Kutucuk"

Kullanıcı "aynı tasarım", "bu tasarım", "kutucuk tasarımı" dediğinde kastettiği budur. Kaynak: `src/19zzzz-tiles.css`.

- **Köşesiz:** `border-radius:0`, yuvarlak köşe yok (noktalar, etiketler, düğmeler dahil).
- **Birleşik:** kutucuklar arasında 2px aralık (`--tile-gap`), ayrı kart gölgeleri/kenarlıkları yok.
- **Zemin:** `--tile-bg`, üzerine gelince `--tile-bg-h`; renkler `--tile-*` değişkenlerinden.
- **Seçili:** limon `--tile-lime` (#d4ff1a), koyu yazı.
- **Hover:** hafif büyüme + öne çıkma. Mor (`--tile-violet`) yalnız Kadro kartlarında; Test kartlarında hover efekti yok.
- **Yazı stili değişmez:** font, boyut, kalınlık olduğu gibi kalır (geniş Saira Expanded yalnız takvim/kadro başlıklarında, zaten olan yerlerde).
- Yeni bir bölümü bu dile geçirirken kuralları `src/19zzzz-tiles.css`'e kendi başlığıyla ekle; grafik çubukları JSX'te `borderRadius:0`.
