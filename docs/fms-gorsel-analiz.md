# FMS görsel analizi

Yedi FMS hareketinin fotoğrafları ve üzerlerindeki elle ölçümler. Hepsi sporcu profilinde, **Atletik Profil › FMS Sonuçları** bölümündedir: test seçilir, hareket seçilir, görsel yüklenir, üzerinde ölçülür, altındaki tablo önceki testle karşılaştırır. FMS kaydı olmayan bir gün için tarih seçip **Bu tarihe görsel ekle** kullanılır, test kaydı ilk görselle birlikte oluşur. Test ve Değerlendirme ekranındaki iki Deep Squat fotoğrafı aynı görselleri gösterir. Resmî FMS puanından bağımsızdır: ölçüm puanı, puan ölçümü değiştirmez. Risk sınıfı üretilmez.

## Görseller

Her hareketin üç alanı vardır (ön, yan, arka), hiçbiri zorunlu değil. Çekim yönü ve taraf yüklemeden önce ya da sonra değiştirilebilir. Dosya olduğu gibi yüklenir (`src`), ekran ve çıktılar için yanına küçük bir kopya konur (`sm`). Buluta yazılamazsa yalnız küçük kopya kaydedilir ve alanda yazar. Çizgiler fotoğrafa işlenmez.

## Araçlar

| Araç | Değer |
|---|---|
| Açı | Üç nokta, ikincisi eklem merkezi. İç açı, 0–180° |
| Yatay eğim, dikey eğim | Çizginin eksenle açısı, 0–90°, yönüyle birlikte. Yön görüntüye göredir |
| İki çizgi arası | Küçük olan açı, 0–90° |
| Mesafe | cm, yalnız kalibrasyon varsa. Kalibrasyon cismiyle aynı düzlemde geçerli |
| Referans çizgisi, anatomik nokta | Değer vermez |

Noktalar sürüklenir, değer o anda yenilenir. Koordinatlar fotoğrafın 0–1 kesri olarak saklanır, hesap fotoğrafın kendi piksel oranıyla yapılır. Ekran boyutu ve yakınlaştırma değeri değiştirmez. Değişiklikler yapıldıkça kaydedilir.

## Kayıt

`test.fms.shots[]`: `id, move, view, side, pos, src, sm, w, h, cal {pts, cm}`.
`test.fms.measures[]`: `id, shot, tool, region, name, side, pts, value, unit, note, hidden`.

Sporcu ve tarih testin kendisinden, hareket ve çekim yönü görselden gelir. `value` başka okuyucular içindir, ekranlar değeri noktalardan yeniden hesaplar. İki liste de kimliklidir, yani iki cihazın aynı listeye eklediği ölçümler birleşir. Eski `fms.photos` fotoğrafları yerinde görünür ve ilk değişiklikte `shots` listesine geçer.

## Karşılaştırma

Her etiketli ölçüm, hareketi, çekim yönü, pozisyonu, görsel tarafı, bölgesi, aracı, adı ve tarafı aynı olan en yakın önceki ölçümle yan yana gelir. Bölge etiketi olmayan ölçüm karşılaştırılmaz. Değişim güncel eksi öncekidir. Eğim yön değiştirdiyse iki büyüklük toplanır ve "yön değişti" yazar. Sağ-sol farkı sağ eksi soldur, eğimlerde büyüklükler karşılaştırılır.

Kod: `041-fms-measure.ts` (hesap ve kayıt), `411-fms-analysis.jsx` (ekranlar), stil `19zzzz-akis.css` `fma-*`. Testler: `tools/fms-measure-test.js`, `tools/fms-browser.cjs` (`FMS_WIDTH=390|820|1360`), senkron için `store-map-test.js`.
