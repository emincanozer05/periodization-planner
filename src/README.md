# src/ — Atletron kaynağı

`index.html` **üretilmiş bir dosya**. Bu klasördeki parçalar `manifest.json`'daki sırayla
birleşiyor. `assemble.js` içindeki `readPart` yalnızca `.ts` parçalarının tiplerini depodaki
Babel ile kaldırıyor. Diğer parçalar aynen ekleniyor. Tarayıcıya giden kod tek betik,
tek genel kapsam (parçalar arası `import` yok): bir parça başka parçadaki adı doğrudan kullanır.

## Nasıl çalışılır
1. Değişikliği **`src/` altındaki ilgili parçada** yap (`index.html`'de değil).
2. `node assemble.js` çalıştır; `index.html` yeniden yazılır. İkisini birlikte commit'le.
3. `node check-syntax.js`, `node validator-test.js`, `node monitor-test.js`, `node monotony-test.js`, `node deps.js --check`.

CI üç şeyi denetler: `node assemble.js --check` (`index.html` `src/`'den üretilenle aynı mı),
her parçanın tek başına derlenmesi (`check-syntax.js`) ve `node deps.js --check`.

Sunucu da uygulamanın bazı işlevlerini çalıştırır (senkron S5, sunucu tarafı içe aktarım): `functions/import/applib.js`
`mergeCheckins` / `liftMerge` ve yeni yapının eşleme yardımcılarından (`468-store-map.jsx`) **üretilir**. Bunlara ya da
kullandıkları adlara dokunduysan `node tools/applib.js` çalıştır ve üretilen dosyayı birlikte commit'le; CI
`node tools/applib.js --check` ile yakalar.

## Gerçek tarayıcıda duman sınaması
`node build.js && node tools/smoke-test.js`: dist/ altındaki GERÇEK siteyi Chromium'da açar
(kütüphaneler npm'den, Firebase ağı kapalı, sahte oturum), kenar çubuğundaki her sekmeyi gezer
ve hata/boş sekme varsa kırmızı verir. Kod yapısını değiştiren işlerde önce/sonra karşılaştırması
için: `--save onceki.json`, değişiklikten sonra `--compare onceki.json` (aynı gün içinde).
CI'da çalışmaz (Chromium ve npm erişimi ister); yapıyı değiştiren her PR'dan önce elle çalıştır.
Senkronu ya da veriyi kendiliğinden güncelleyen bir özelliği (bir `useEffect` içinden `setData` / `updateTeam`)
değiştiren işlerde ayrıca `node tools/sync-loop-test.js`: gerçekçi veriyle her sekmeyi boşta bekletir, belleği ölçer ve
iki cihazı canlandırıp (durum sayfalar arasında karşılıklı aktarılır) birinin yazdığına öbürünün kendiliğinden yeniden
yazdığı döngüleri sekme adıyla yakalar (#701'in faz bankası döngüsü gibi). Böyle bir döngü yine de yayına çıkarsa
senkrondaki sigorta (`450-use-cloud-sync.jsx`, `AUTO_*`) yazımı seyreltir ve değişen yolu senkron günlüğüne yazar.
Senkronun yeni yapısına (`455-store-v2.jsx`, `468-store-map.jsx`) dokunan işlerde ayrıca uçtan uca test:
`node build.js && cd rules-test && npx firebase emulators:exec --config ../firebase.json --only firestore --project periodization-planner "node ../tools/v2-e2e-test.js"`
— gerçek uygulama emulator'e bağlanır, bir hesabı eski düzenden taşır, iki cihazı yeni yapıda aynı anda çalıştırır ve geri dönüşü (yeni yapıdan eski senkrona, bölüm 19) sınar.
N istemcili rastgele senaryo testi (`rules-test/test/nclient.test.js`, CI'da `npm test` içinde 3 tohum × 80 adım): 4 koç
cihazı + izleyici rastgele düzenler, ekler, siler, çöpten geri alır, ağı keser; sonunda G1, G2, G5, G6 sınanır. Uzun koşu:
`NCLIENT_SEEDS=1,2,…,20 NCLIENT_STEPS=150`; kalan hatayı izlemek için `NCLIENT_TRACE=<yol parçası>` (o yola yapılan
her yazım adımıyla döker).
Senkronun hesap yüküne dokunan işlerde (`468-store-map.jsx`, `455-store-v2.jsx`) önce/sonra ölçümü:
`node tools/sync-bench.js --save once.json`, değişiklikten sonra `--compare once.json` (aynı makinede; iş sayısı
makineden bağımsız). Düzenleme zinciri ve eşdeğerlik testi CI'da: `node store-map-equiv-test.js` (uzun koşu:
`--steps 20000 --size large`). Belge başına okuma (artımlı okuma ≡ tam kurulum, gerçek `migrate` ile) ve
`070`'teki `migrate` parçaları da CI'da: `node store-read-test.js` (`--size large` büyük hesap ve süre ölçümü); aynı
test normalleştirmenin yazıma dönüşmediğini de sınar (W: yalnızca değişen birimler yazılır, okununca ekranla aynı).
Service worker'a dokunan işlerde ayrıca `node tools/sw-browser-test.js`: gerçek Chromium'da gerçek worker'ı,
CORS göndermeyen sahte bir Storage sunucusuna karşı sınar (medya önbelleği, çevrimdışı görsel).

## Parça sırası neden önemli
Betik tek parça gibi çalıştığı için bir parça, yükleme sırasında (bir işlevin DIŞINDA) yalnızca
kendinden ÖNCEKİ parçalardaki adları kullanabilir; işlevlerin içinde ise sonraki parçalardaki
adlara da başvurabilir (işlev sonradan çağrılır). `deps.js --check` bunu ve "hiçbir üst düzey ad
iki parçada tanımlı değil" kuralını denetler. Yeni parça eklerken `manifest.json`'a da yaz;
numaralar yalnızca okunabilirlik içindir, sırayı manifest belirler.

Bağımlılık haritası (hangi parça hangisine bağlı, çekirdek parçalar, döngüler):
[`DEPENDENCIES.md`](DEPENDENCIES.md), `node deps.js --write` ile yeniden üretilir.

## Parçalar
| Dosya | İçerik (bölüm başlıkları) |
|---|---|
| `00-head.html` | `<head>`: meta, CDN etiketleri, Firebase başlatma, service worker kaydı |
| `10-styles.css` | Tüm CSS |
| `15-theme-light.css` | Açık tema: elle yazılmış değişkenler + `tools/gen-light-theme.js`'in ürettiği bölüm (10-styles.css'te sabit koyu renk değişince yeniden çalıştır) |
| `17-motion-polish.css` | Hareket + cila katmanı: hareket değişkenleri (`--ease-*`, `--dur-*`), kenar çubuğu seçili göstergesi, sayfa başlığı girişleri, koyu zemin, az-hareket koruması |
| `18-elements.css` | Sekme içi elemanlar: tek ölçüde panel başlıkları (16px + aksan çubuğu), koyu `color-scheme` ve form alanı hover/disabled, boş durum kutusu (`.empty-st`), tablo rakam hizası |
| `19-profile-tests-load.css` | Sporcu Profili (Joint by Joint, Atletik Profil), Test ve Değerlendirme ve Sporcu Yük Panosu: düz/opak yüzeyler (gradyan ve yarı saydam katman yok), renk yalnızca küçük işaretlerde, seçim ve gelişte kısa hareketler. `:is(:root,:root[data-theme])` öneki açık temanın otomatik kurallarını aynı özgüllükte geçer |
| `19b-notebook.css` | "Açık Defter" tasarımı, son stil katmanı: açık tema renkleri (varsayılan), masaüstü üst çubuğu + yalnız menüden oluşan kenar çubuğu, kutusuz sayfa başlığı, tek ana/ikincil düğme stili, tek panelli takvim haftası. Cam ve gradyan yok |
| `19c-athlete-profile.css` | Sporcu detayı: başlık + "Profil Çıktısı", altı kutu sekme, Sporcu Profili (S&C deneyimi, hedefler, açılır Baş Antrenör Gözlemleri, teknik-taktik radarı), Atletik Profil (son test kutuları, manken fotoğraflı Joint by Joint), takvimin sporcu özeti ve yatay yük dağılımı, Antropometri, açılır sakatlık satırları, gece verisi formu, Profili Düzenle penceresi (`ep-*` / `ep2-*`: ekranın neredeyse tamamı, solda her ekranda kare fotoğraf (`flex:none`) + özet, sağda Kişisel Bilgiler, Okul, Veli / Acil Durum, Kulüp ve Takım, Sağlık ve İzinler, Polar, Notlar kartları). Düz yüzey, gradyan yok |
| `19d-plan-table.css` | Hareket paterni tablosu (`pt-*`): her egzersiz bir kart (satır "Egzersiz Ekle" ile açılır, kategorisi Kategori kutusundan) — solda kütüphaneden gelen görsel, sağda dört satır: Kategori ✕ Tür + Egzersiz Adedi; etiket kutusu + egzersiz; başlıkları üstte set / tekrar / süre / tempo / RPE / yük (kg) / dinlenme (s); link, Alternatif Ekle ve not |
| `19e-program-bank.css` | Program bankası: kayıtlı program seçici penceresi (`pbk-*`) ve Sporcu Profili → Antrenman Programları paneli; önizleme satırları 19d'nin `ph-*` biçimini kullanır |
| `19f-wellness.css` | Wellness sekmesi (`wv-*`): sade koyu başlık bandı (yavaş ışıklar, silik nokta deseni), halka göstergeler, sporcu kutuları, sporcunun ay takvimi ve gün ayrıntısı; az-hareket koruması |
| `19g-motion-tabs.css` | Joint by Joint, Test ve Değerlendirme ve Yük Takibi: düz tonlu rozetler, seçim vurguları, kategori/metrik renk şeritleri, eklem değerlendirme çubuğu ve yumuşak geçişler: sekme/bölüm gelişi, seçimde renk-kenar geçişi, monotoni işaretinin kayması, Higgsfield ile netleştirilmiş manken görselinin sabit oranı; az-hareket koruması |
| `19h-team-data.css` | Takım Verileri (`td-*`): başlık bandı (dört gösterge), kategori kartları (sekme; gelişen / aynı / gerileyen payı), gelişim haritası (sporcu × metrik ısı tablosu: yeşil gelişme, kırmızı gerileme, ton büyüklük), metrik odağı (özet kutuları, ortak eksende ilk → son test sıralaması, takım eğrisi + dönem tablosu); düz yüzey, gradyan yok; az-hareket korumalı |
| `19i-tests-v3.css` | Test ve Değerlendirme kartları v3: kompakt ızgara (2-4 sütun), alçak değer kutuları, sağ/sol tablosu (`mk-lr`), okuma kutuları (`mk-stat`), FMS hareket kartı (`fmsc-*`, sol üstte FMS logosu), kapı şeritli 20 m sprint (`spr-*`), Thomas testi (`th-*`); düz yüzey, gradyan yok |
| `19j-tests-v4.css` | Test ve Değerlendirme v4: simgesiz ve emojisiz (yazı sekmeler, Kart/Liste anahtarı, yazılı fotoğraf kutuları), onay işareti yerine dolan seçim kutusu, tarih sütunu ayrılmış kayıt satırları, mono sıra numaralı (`01`) kart başlıkları, düz (eğik olmayan) seçici başlıkları |
| `19k-dev-report.css` | Atletik Gelişim Raporu sayfası (`dr-*`): koyu ışıklı başlık bandı (fotoğraf, gelişim halkası, dört sayı), test yolculuğu, gelişen/geriye düşen ölçümler, kategori trend kartları ve tabloları, önce/sonra fotoğraf kaydırıcısı; az-hareket korumalı |
| `19z-studio.css` | Studio · Saffron tasarımı, sekmelerin son stil katmanı: Geist + Geist Mono yazı tipleri (`fonts/`, OFL); #0a0a0a kabuk içinde 18px yuvarlak #111 içerik tuvali, #161616 paneller, ince #232323 çizgiler. Tek vurgu mavi `--accent` #3b82f6 (üstündeki yazı `--on-accent`); ana düğme beyaz hap (açık temada siyah), segmentler ve menü öğeleri hap biçiminde, seçili öğe kenarlıklı yükseltilmiş hap. Panel başlıkları mono büyük harf; başlıktaki rakamlar ayrı istatistik kartları (mono etiket + büyük değer). Köşeler `--r-xs`…`--r-xl` (6–18px). Açık tema açık gri + aynı dil, başlık bantları koyu kalır. `--k-*` değişkenleri 19l–19p için tanımlı. Hareket: başlığın bulanıklıktan netleşerek gelişi, kartların sırayla yükselmesi, modallerin açılışı, tema geçişi; `prefers-reduced-motion`'da kapalı. |
| `19l-monitoring.css` | Sporcu İzleme (`mon-*`): nötr renkler (risk anlamlı yeşil-sarı-kırmızı yok), tek vurgu: kişisel aralık dışı değer (mavi aksan) ve Kategori A işareti (menekşe); 19z'den sonra yüklenir |
| `19m-session-kinds.css` | Takım Antrenmanı / Müsabaka / Test kartı (`sk-*`, 235): kutusuz seans adı + saat aralığı ve oyuncu sayısı, tek panelli ölçü şeridi (Saat · Süre · Hedef Yoğunluk · Ort. HR Zone; üst kenar rengi, Süre için doğrudan dakika girişi, 10 adımlı RPE ölçeği, Polar bölge şeridi), sönük / dolgulu oyuncu çipleri; aynı şerit ve çipler S&C / top bloğunun Antrenman Özellikleri'nde (önce iki şerit — Saat · Süre · Hedef Yoğunluk, Seans Odağı · Hedef Bölge · Antrenman Metodu — altında Katılan Sporcular) ve takvimin seans çekmecesinde; blok başlığı ve çekmece başlığındaki ad kutusu kutusuz; blok başlık bandı düz #0e3dc6, sağdaki düğmeler beyaz zemin + siyah yazı; seans türü seçicisi (`ses-type-sel`); 19l'den sonra yüklenir |
| `19n-season-planning.css` | Sezon Planlaması paneli (`sp-*`, 180): beş alt sekme (Haftalık Plan, Aylık Takvim, Mikrosikluslar, Faz Tarihleri, Periyotlama Modeli); hafta kartı (dönem renkli üst çizgi, Antrenman Fazı / Haftanın Odağı / Haftanın Yükü açılır listeleri — listenin altında seçeneğin açıklaması —, Hedeflenen / Gerçekleşen yük, hedef çubuğu); aylık kaba taslak takvimi (`rp-*`: günün + menüsü, tür adı/rengi düzenleyici, solda haftanın planı; yerleştirilen kutucuk Takvim'in seans kartı `calw-ses` biçiminde, sağ tıkla açılan düzenleyici `rpbx-*` (adı Takvim kartındaki `.rpe` RPE rozetiyle çakışmasın): isim, renk, saat, lokasyon); 19m'den sonra yüklenir |
| `19o-programs.css` | Programlar sekmesi (`pg-*`, 270): kütüphane (Programlarım / Şablonlar, arama, tür süzgeci, sol çizgisi tür renginde kartlar), düzenleyici başlığı (ad, tür çipleri, not, işlem çubuğu, özet şeridi), sağdan açılan atama paneli (`pg-asg`), şablon penceresi (`pg-dlg`) ve geri alınabilir bildirim (`pg-toast`); renk yalnızca türün işaretinde, gradyan yok; 19n'den sonra yüklenir |
| `19zz-studio-final.css` | Studio · Saffron son dokunuşları (en son stil katmanı, 19p'den sonra): sekme değişiminde içeriğin, panellerin ve tablo satırlarının bulanıklıktan netleşerek sırayla gelişi (`stView`, `stRow`; main'in kendisine transform verilmez), yan panellerin süzülmesi, grafik tuvalinin solarak açılışı, 19l–19p'deki eski izlerin (alt çizgili sekmeler, blok bandı, müsabaka kartı, asistan düğmesi) Saffron diline çevrilmesi; az-hareket koruması |
| `19zzzz-akis.css` | **Akış** tasarım dili (kurallar CLAUDE.md'de): jetonlar (`--srf*`, `--seg`, `--sel*`, `--mo-*`), kartların ortak yuvarlak biçimi, kayan sekme hapları, giriş/hover/basış hareketi ve "az hareket" ayarı. (`mt-*`, `wt-*`, `rt-*`): Takvim ay görünümü — üstte ay şeridi, yuvarlak hücreler; seansın rengi yalnız sol çubukta (saat · süre, geniş büyük harfli ad — Saira Expanded, `fonts/`, OFL —, tür, sağ altta büyük gün numarası), üzerine gelince hafif yükselir; hafta görünümünde günün seans alanı aynı kartlar (tek seans alanı kaplar, yeni seans `wt-new` ile alanı doldurarak gelir, öncekini daraltır; editör açıkken `wt-pend` ile bekler); Kadro sporcu kartları (forma numarası sağ altta, hover'da hafif yükselir, üstünden eğik ışık geçer). Ayrıca Zindelik takım ortalaması / trend (428) ve Sezon yük dalgası, plan kontrolü, MD etiketleri (180) |
| `19zzzz-ui-scale.css` | Sayfa ölçeği: fareli, ≥1100px ekranlarda `html{zoom:.9}` (tarayıcıda %90 gibi); kabuğun vh yükseklikleri `/ .9` ile düzeltilir. Fare/konum çevirisi 010'daki `uiZoom` / `unZ` / `zRect` / `vpW` / `vpH`, Chart.js için 100'deki `uiZoomFix` eklentisi |
| `20-app-open.html` | `</head><body>`, `#root` ve JSX betiğinin açılışı |
| `app/010-prelude.jsx` | — |
| `app/020-constants-session-focus.jsx` | CONSTANTS · SESSION FOCUS — two stages, asked in the order a coach actually decides. Fikstür ↔ takvim (`syncCompetitions`); her müsabaka satırı `id` taşır (`compIds`: takvim satırı `m_<seans>`, elle yazılan satır içeriğin özeti — iki cihaz aynı satıra aynı kimliği verir). |
| `app/030-dates-language-factories.jsx` | DATE HELPERS · output). Persisted to localStorage and reactive: any component that calls · FACTORIES |
| `app/040-test-metadata-fms.jsx` | Test metadata for the picker: which drawer a test lives in, · FMS — Functional Movement Screen · TEST INFO — what each test is, and why it is taken · COMPARE ATHLETES — the metric model behind the comparison table. · CURRENT TEAM AVERAGE — for the plain single-score tests |
| `app/041-fms-measure.ts` | FMS görsel ölçümleri: açı, eğim, mesafe, kayıt ve karşılaştırma (`FmsMeasure`, `tools/fms-measure-test.js`) |
| `app/045-test-thumbs.jsx` | TEST THUMBNAILS — test görsellerinin küçük siyah-beyaz kopyaları data URL olarak (`TEST_THUMB`); `node tools/gen-test-thumbs.js` üretir, elle düzenlenmez |
| `app/050-athlete-boxes.jsx` | ATHLETES BOXES — main / secondary need classification |
| `app/060-session-load-clipboard.jsx` | LOAD CALC — AU is the source of truth |
| `app/070-team-data-migration.jsx` | DEFAULT DATA & MIGRATION · SEASONS |
| `app/080-periods-weeks-load-monotony.jsx` | PERIODS & WEEKS · MONOTONY / ACWR |
| `app/085-monotony-engine.jsx` | Monotoni ve zorlanma motoru: planlanan / gerçekleşen günlük yük (`monoPlannedDay`, `monoActualDay`), haftalık ve kayan 7 gün (`monoWin`), kişisel / takım dinamik referansı (`monoRef`, `monoClass`, `monoEval`), günün durumu (`dayStatus`) — bütün ekran ve raporların tek hesap yolu |
| `app/086-monotony-text.jsx` | Monotoninin yazı, renk ve ölçeği: `monoZoneOf`, `monoVerdict`, `monoScale`, `MonoBar`, durum ve açıklama metinleri |
| `app/090-rhr-team-sync-picker.jsx` | GECE NABZI TAKİBİ (eski RHR Takibi; `NightHrMonitor`: Polar gece nabzının haftalık ortalaması, yalnızca Polar verisi) · TEAM → ATHLETE SESSION SYNC · ATHLETE PICKER (checkbox grid for session participants) |
| `app/100-chart-wrapper.jsx` | CHART WRAPPER |
| `app/105-akis-motion.jsx` | Akış hareketi: sekme gruplarında (`AK_SEG`) seçili hapın eski yerinden yenisine kayması (FLIP, `::before` üstünde Web Animations); "az hareket" açıkken çalışmaz |
| `app/110-print-session-html.jsx` | PRINT — A4 portrait (single day) & landscape (week) |
| `app/120-print-week.jsx` | — |
| `app/130-crest-week-image.jsx` | — |
| `app/140-print-month.jsx` | — |
| `app/150-pdf-share-coach-report.jsx` | UNICODE FONT LOADER (Roboto via CDN) · PDF BLOB BUILDER (for Share button) · GENERIC SHARE (cross-platform) · COACH REPORT (PDF) |
| `app/160-photo-local-media-store.jsx` | PHOTO RESIZE · LOCAL MEDIA STORE (device-only, IndexedDB) |
| `app/170-setup-all-teams-calendar.jsx` | DD/MM/YYYY DATE FIELD · SETUP · ALL-TEAMS CALENDAR — one week, every squad |
| `app/180-season-plan.jsx` | SEZON: başlık, Sezon Planlaması paneli (`SeasonPlanning`: Haftalık Plan `WeeklyPlanTab` + `wltRows` ("Bu dönem" süzgeciyle açılır) — faz (Temel Hazırlık / Özel Hazırlık / Performans / Geçiş), birincil + ikincil odak, yük seçimi, hedef yük (elle ya da "normal hafta yükü" × yük düzeyi), gerçekleşen yük `spActualMap`'ten (önce sporcu sRPE kayıtları; kaydı olmayan geçmiş günde seansa elle yazılan yük, bugün ve sonrası için plan sayılmaz); faz alanı kartta yalnız elle değiştirilmişse; Aylık Takvim `RoughCalendar` — `setup.roughPlan` (gün başına kutucuk listesi `{id,t,name?,color?,time?,loc?}`; eski kayıtlardaki yalın tür id'si ve kimliksiz kutucuk, gün ilk yazıldığında `rpIds` ile kimlik alır), sağ tık düzenleyicisi `RpBoxEditor` (lokasyon alanı `setup.roughPlan.locs`'taki kayıtlı lokasyonları açılır listede sunar, × ile listeden silinir); Mikrosikluslar `MicrocycleChart` (önce aylık); Faz Tarihleri (faz adının ipucunda `PHASE_INFO`); Periyotlama Modeli), Müsabaka Tarihleri. Haftalık planda yük dalgası grafiği + hazır dalgalar (`SP_WAVES`, 3:1 / 2:1; yalnız gelecekteki, elle seçilmemiş haftalar), plan kontrolü (`spReview` / `SP_RULES`, kaynaklar `SP_REFS`) ve kartta günlük yük + MD şeridi; aylık takvimde MD etiketleri, güne göre önerilen türler (`RP_MD_GUIDE`), maça yakın ağır yük uyarısı (`rpClash`), önceki haftayı kopyalama |
| `app/185-move-taxonomy.jsx` | HAREKET TAKSONOMİSİ — Kategori · Tür · Yön: patern tablosu, egzersiz seçici, kütüphane ve yük dağılımının ortak listesi |
| `app/190-session-analysis-muscle-model.jsx` | SESSION ANALYSIS HELPERS · INTERACTIVE MUSCLE / MOVEMENT MODEL  (manual, session-scoped) |
| `app/200-team-insights-helpers.jsx` | TEAM INSIGHTS — the widget board under the week calendar · TEAM INSIGHTS REPORT — the board as one A4 landscape sheet. |
| `app/210-team-insights-report.jsx` | — |
| `app/220-team-insights-board.jsx` | — |
| `app/230-calendar.jsx` | CALENDAR (reusable for team & athlete); tek seans penceresi (`dwx-*`, stili 19zzzz): günün seans sekmeleri, seans ekleme, bilgiler, sporcular ve egzersiz programı aynı yerde |
| `app/235-session-kinds.jsx` | TRAINING BLOCK BAR · TEAM PRACTICE / MATCH / TEST WINDOWS · Boş Kutu (`kind:'blank'`): yalnız ad, saat ve süre; yük, devam ve maruziyet hesaplarına girmez (`isBlankSes`, 020) · Takım antrenmanının Ort. HR Zone'u katılan oyuncuların Polar antrenmanlarından (`skPolarHr`, `SkHrZone`) · seans türü sonradan değiştirilebilir (`sesTypeOf`, `sesConvert`, `SesTypeSelect`) |
| `app/240-block-editor-session-details.jsx` | BLOCK EDITOR (now with exercise description row) · SESSION DETAILS — carried by every block |
| `app/242-pattern-plan-table.jsx` | THE PATTERN TABLE — antrenmanın elle yazıldığı tablo (`PlanTable`); takvim bloğu adaptörü `CalPlanGrid`, bireyselleştirmedeki karşılığı `DiPatternPlan` (610) |
| `app/250-ball-practice.jsx` | BALL PRACTICE — the court, and the drills drawn on it |
| `app/260-session-editor-planner.jsx` | SESSION EDITOR · PLANNER (week view + day detail; reusable for team/athlete) |
| `app/270-programs.jsx` | PROGRAMLAR — kenar çubuğundaki "Programlar" sekmesi (eski Interval Zamanlayıcı'nın yeri, `ProgramsView`): program yazma (takvimin seans düzenleyicisi `SessEd`, şablon kipinde), antrenman türüne göre (`PG_TYPES`) şablon olarak saklama ve süzme, çoğaltma / panoya kopyalama, "Sporculara Ata" paneli (`PgAssign`: iki haftalık gün şeridi + başka tarih, haftalık tekrar, saat, arama ve pozisyona göre toplu seçim; seçilen sporcuların kişisel takvimine bağımsız kopya yazar, son atama geri alınabilir). Kayıtlar `data.templates` koleksiyonunda (`kind:'prog'|'tpl'`, `type`, `session`, `asg`) |
| `app/280-reports-photo-cell.jsx` | GENERIC REPORTS RENDERER (used by team & athletes) · TEAM REPORTS · PHOTO CELL — small reusable photo uploader (auto-resize) |
| `app/290-test-pdf.jsx` | TEST PDF GENERATOR — A4 portrait single-test report |
| `app/295-athletic-dev-report.jsx` | ATLETİK GELİŞİM RAPORU — sporcunun ilk testinden bugüne karşılaştırmalı raporu (özet, grafikler, tablolar, tarih tarih görsel karşılaştırma), A4 çıktısı (`printDevReport`) ve sayfa ile çıktının ortak verisi (`devReportData`) |
| `app/296-dev-report-page.jsx` | ATLETİK GELİŞİM RAPORU — SAYFA (`DevReportPage`): sporcu kartındaki düğmeyle Test ve Değerlendirme'nin yerine açılır; "Çıktı Al" düğmesi bu sayfada |
| `app/298-athletic-card.jsx` | ATLETİK KART — test sonuçlarının takıma ve pozisyona göre 100 üzerinden puanı ve altın/gümüş/bronz oyuncu kartı (`acSvg`: ekranda ve test çıktısında aynı çizim); sporcunun testlerinde `AcPanel`, Takım Verileri'nde `AcGallery` (`node athletic-card-test.js`) |
| `app/300-athlete-vs-squad.jsx` | ATHLETE vs SQUAD — the comparison report |
| `app/310-drive-embed-body-model.jsx` | GOOGLE DRIVE EMBED HELPERS · 2D BODY CIRCUMFERENCE MODEL |
| `app/320-testing-session.jsx` | TESTING SESSION — every test renders its own purpose-built, |
| `app/330-test-progression-compare.jsx` | TEST PROGRESSION CHARTS · COMPARE ATHLETES — the printout. Landscape A4, and the same table the screen |
| `app/335-fv-profile.jsx` | KUVVET-HIZ (F-V) PROFİLİ — Samozino dikey (yüklü SJ + hpo) ve sprint (ara zamanlar); Squat Jump / Sprint kartı içi girdi, Atletik Profil özeti |
| `app/337-team-data.jsx` | TAKIM VERİLERİ — Test ve Değerlendirme → "Takım Verileri": başlık göstergeleri (gelişen ölçüm oranı, en güçlü alan, gelişim alanı, en çok gelişen sporcu), kategori kartları, seçili kategorinin gelişim haritası (sporcu × metrik, ilk → son test % değişim, yön düzeltilmiş), metrik odağı (sporcu sıralaması: ilk → son test, takım ortalaması çizgisi; takım eğrisi: dönem ortalaması + en düşük–en yüksek bandı + seçili sporcu); altında açılır karşılaştırma tablosu |
| `app/340-evaluation-tryouts.jsx` | TESTING & ASSESSMENT — dedicated section · TRYOUTS (Seçmeler) — the pool of players who are not on the roster; seçme testleri kulübün kataloğundan (tek sayıyla girilemeyenler `TRYOUT_SKIP` hariç), sağ/sol ve parçalı testler (`TRYOUT_PARTS`), "Kadroya Aktar" seçme ölçümlerini sporcunun ilk test kaydına çevirir (`tryoutTestRecord`) |
| `app/345-tryout-print.jsx` | SEÇMELER ÇIKTISI — adayın A4 dikey seçme formu (`printTryoutSheet`: durum/puan/tarih/değerlendiren şeridi, kişisel + aile bilgileri, fiziksel ölçümler, katalog gruplarına göre test tabloları — sağ/sol ayrı sütunda, asimetri / tahmini 1RM / 5–10 m okumasıyla —, güçlü yönler, gelişim alanları, notlar, imza) ve ekranda süzülen havuzun A4 yatay listesi (`printTryoutList`) |
| `app/350-athlete-detail-snapshot.jsx` | ATHLETE DETAIL (Profile · Calendar · Week · Reports · Tests) · ATHLETE SNAPSHOT — compact text summary of an athlete's body |
| `app/360-program-design-assistant.jsx` | PROGRAM DESIGN ASSISTANT — analyses the athlete's profile |
| `app/370-program-writer.jsx` | PROGRAM WRITER — writes a microcycle from scratch for ONE athlete. |
| `app/380-test-reports-recommends.jsx` | — |
| `app/390-scouting-notes.jsx` | ATHLETE PROFILE TAB — identity & anthropometrics (auto-pulled), |
| `app/400-profile-tab.jsx` | — |
| `app/409-athletic-report.jsx` | ATLETİK PROFİL — test sonuçlarının sade özeti: satır başına sonuç, gruba göre durum, önceki teste göre değişim (`athletic-report-test.js`) |
| `app/409-sprint-config.jsx`, `app/409-sprint-rules.jsx`, `app/409-sprint-decision.jsx` | SPRİNT ANALİZİ, sonuç ekranı — bütün sınırlar ve kaynakları (`SPRINT_CFG`), eşik, etiket ve yorum kuralları (`SprintRules`), sonuç tablosu, fotosel ve protokol girişi, takım görünümü, ilk 3 adım onayı, metinler (`spd-*`, stili 19zzzz; `sprint-rules-test.js`) |
| `app/409-sprint-math.jsx`, `app/409-sprint-draft.jsx`, `app/409-sprint-results.jsx`, `app/409-sprint.jsx` | SPRİNT ANALİZİ — cihazda video analizi, videonun yanındaki sonuç tabloları ve ölçüm araçları (`sp-res`, `sp-tools`), ayrıntılı açılar (`sp-kin*`, stili 19zzzz), adım tablosu, cihazdaki taslaklar (`SprintDrafts`), video arşivi (`docs/sprint.md`, `tools/sprint-test.js`) |
| `app/409-sprint-timing.ts`, `app/409-sprint-acceleration.jsx` | 0–10 m ivmelenme, ilk 4 adımın elle işaretlenmesi ve süreler. Video okuyucu kökte `sprint-frames.js`, testler `tools/sprint-timing-test.js` ve `tools/sprint-acceleration-browser.cjs`. |
| `app/409-sprint-detection.ts`, `app/409-sprint-validation.jsx` | Heavy ile ilk dört adımın tespiti, kalite kontrolleri, güven puanları ve takımın 240 fps doğrulama ekranı. `tools/sprint-detection-test.js` ve `docs/sprint.md`. |
| `app/409-sprint-analysis.ts`, `app/409-sprint-stage.jsx`, `app/409-sprint-video.jsx` | SPRİNT VİDEO ANALİZİ — analiz listesi, ölçüm kontrolü, sonuç tabloları (`sv-*`). Hesap ve kayıt `SprintAnalysis`, testler `tools/sprint-analysis-test.js` ve `tools/sprint-video-browser.cjs` |
| `app/410-atp-profile-ui.jsx` | — |
| `app/411-fms-analysis.jsx`, `app/411-fms-results.jsx` | FMS görselleri, elle ölçüm alanı, karşılaştırma tablosu (`fma-*`) ve profildeki FMS sonuçları (`docs/fms-gorsel-analiz.md`, `tools/fms-browser.cjs`) |
| `app/420-athlete-detail.jsx` | Sporcu detayı: başlık, beş sekme, Profili Düzenle penceresi (`AthEditProfile`), Sakatlıklar, Antropometri |
| `app/421-athlete-phv.jsx` | PHV — Mirwald 2002 maturity offset (Antropometri sekmesindeki kart) |
| `app/422-injury-surveillance.jsx` | SAKATLIK SÜRVEYANSI — maruziyet, insidans/1000 sa, burden, şiddet, nüks; Yük Takibi altında ve sporcunun Sakatlıklar sekmesinde |
| `app/423-monitor-config.jsx` | SPORCU İZLEME — YAPILANDIRMA (`MON_CFG`, dondurulmuş): revizyon talimatı v1.4'ün bütün mühendislik/gösterim parametreleri ve açıklamaları (`MON_CFG_DOC`); hiçbiri sakatlık riski eşiği değil |
| `app/424-monitor-engine.jsx` | SPORCU İZLEME — HESAP MOTORU (saf işlevler): gün durumları + Sınıf G, kişisel referans / n_eff / z-skor, yetersiz referans modu, olumsuz eğilim, sRPE yükü / monotoni / haftalık değişim, Standart ve Uyarlanmış EWMA + ACWR + yöntem geçişi, ağrı durumları, büyüme, üç ayrı durum, pilot referans yeterlilik raporu. Sınaması `monitor-test.js` |
| `app/425-night-sleep-helpers.jsx` | GECE / UYKU YARDIMCILARI — elle gece kaydının okunması (`nightSleepMin`, `fmtSleep`), `useElW`; eski Uyku ve HRV bölümü kaldırıldı |
| `app/426-athlete-info-report.jsx` | PROFİL ÇIKTISI (eski "Bilgileri Al") — sporcunun A4 dikey bilgi formu (Sporcu Profili, Baş Antrenör Gözlemleri, Atletik Profil, Antropometri, Sakatlıklar, Polar Loop) |
| `app/427-athlete-polar.jsx` | POLAR — sporcunun bağlantı bloğu (`PolarConnect`): sporcu detayındaki "Profili Düzenle" (✎) penceresinde durur — durum rozeti, canlı bağlantı durumu (`polar_links`), davet linki, "Verileri Senkronize Et", bağlantıyı kesme. Sunucu tarafı `functions/polar/` (bkz. `POLAR_SETUP.md`) |
| `app/428-wellness-view.jsx` | WELLNESS — kenar çubuğundaki sekme: takımın o günkü ortalaması (gece nabzı: Polar Nightly Recharge, uyanılan sabahın tarihiyle), haftalık Takım Hazır Oluş Trendi (hafta şeridi + seçili haftanın günleri çubuk grafik), fotoğraflı sporcu kutuları ve altında günün değerleri; sporcuya tıklayınca başlıkta sporcunun haftalık / aylık çıktı düğmeleri (428c), hafta (varsayılan) / ay takvimi + hafta görünümünde gün kutusunda ağrı bölgeleri, gün paneli (Polar HR bölgeleri: haftanın ortalaması, spor başına ve o günün her antrenmanı), hafta / ay seçilen Wellness Eğrisi (beş puan + Polar gece nabzı) ve altında dönemin kayıtları (`WvRecords`: okuma + düzenleme, + Elle), Polar'ın 14/28 günlük grafikleri; Gece Nabzı Takibi ve Veri yeterliliği panelleri; takımın haftalık / aylık wellness çıktısı (`printWellnessReport`). Takım ortalaması dolu puan kutusu (`wv-r5`) ve önceki 7 güne göre fark (`wvDiff`) |
| `app/428b-athlete-monitoring.jsx` | SPORCU İZLEME — `AthMonitoring` bileşeni (üç kategori + bağlam kartı, ACWR-EWMA grafiği, ağrı zaman çizelgesi, gece verisi formu, veri durumu) artık Wellness sporcu sayfasında gösterilmiyor (bölüm kaldırıldı; bileşen ve 424 motoru duruyor); takım görünümünde Veri yeterliliği raporu (`MonAdequacyPanel`, .md indirme) kullanımda |
| `app/428c-athlete-wellness-report.jsx` | SPORCU WELLNESS ÇIKTISI — tek sporcunun haftalık / aylık raporu (A4 dikey): sekiz gösterge, günlük hazır oluş (takım ortalamasıyla) + öne çıkanlar, check-in puanları (dönem, önceki dönem, fark, takım), Polar Loop uyku ve toparlanma, antrenman yükü (sRPE + Polar, kalp atım bölgeleri), ağrı bildirimleri; `openAthleteWellnessReport` Polar verisini çıktı açılırken ister |
| `app/429-polar-wellness.jsx` | POLAR GÖRÜNÜMLERİ — Wellness: "Verileri al" (takımın bağlı sporcularını `/sync` ile günceller) ve seçili günün günlük tablosu (uyku, skor, HRV, gece nabzı, ANS, adım, antrenman, yük); `usePolarTeamRange` (aralık + tür süzgeçli takım verisi), `pwNightHrMap` / `pwTeamNightHr` (gece nabzı = Nightly Recharge ortalaması, uyanılan sabahın tarihiyle; Gece Nabzı Takibi, takım ortalaması ve çıktılar bunu kullanır), HR bölgeleri (`PwZoneRow`, `WvHrZones`; Takım Yük Trendi grafiğine eklenen bölge çubukları `useTeamHrZones` / `pwZoneDatasets`); `PolarAthleteCharts`: Wellness sporcu sayfasında sol üstte Polar Loop logolu, bugünle biten 14/28 günlük kutucuklar + 4 grafik (HRV, uyku süresi, gece nabzı, antrenman yükü); `pwSheetSection`: Profil Çıktısı'nın 6. bölümü "Polar Loop" — sezonun her ayı için uyku (süre, skor, dalış/uyanma saati, düzenlilik, verimlilik, derin uyku) ve toparlanma (gece nabzı, HRV, ANS, Nightly Recharge dağılımı) |
| `app/430-staff-roster-backup.jsx` | STAFF — the other half of the roster · ATHLETES ROSTER · ROSTER NAME MATCHING · BACKUP |
| `app/432-squad-court.jsx` | KADRO SAHASI — basketbol kadrosu yarı sahada (`SquadCourt`): pozisyon bölgeleri (`courtZones`), kartları sürükleyerek yer ve pozisyon değiştirme (`courtDrop`), yerleşim `team.court`'ta (`node squad-court-test.js`) |
| `app/440-sync-infra-chunking-merge.jsx` | ROOT · CLOUD SYNC — Firestore parçalı, İÇERİK ADRESLİ (Storage YOK) · ÜÇ YÖNLÜ BİRLEŞTİRME (3-way merge): kimlikli listeler kimliğe göre, tekrarsız yazı listeleri (lokasyonlar, seansın sporcuları) küme olarak birleşir |
| `app/445-data-store.jsx` | UYGULAMA VERİSİNİN DEPOSU (`createDataStore`): hesabın verisi React durumunda değil burada; `690` `useSyncExternalStore` ile okur, `setData(fn)` değişikliği o anda uygular. Senkron (`450`, `455`) her zaman deponun son hâlini okur: çizilmemiş bir düzenleme gelen bulut verisiyle silinemez (senkron analizi S1). Araçlar `window.__COACHOS_STORE` ile okur/yazar |
| `app/447-sync-flags.jsx` | SENKRON BAYRAKLARI, UZAKTAN KAPATMA ANAHTARI VE SÜRÜM KAPISI (`SYNC_CLIENT` / `config/sync.minClient`: eski sürüm yazmaz): senkronu hızlandıran her yeni davranış kendi bayrağının arkasında, varsayılan kapalı (`syncFlag`). `config/sync` (yalnızca Console'dan yazılır) `off` / `kill` ile canlı kapatır, `flags` ile herkese açar; ayar okunamazsa hepsi kapalı. Bu cihazda deneme: `?syncflag=ad` / `?syncflag=-ad`. Onarım ağı `syncFlagTrip` ile kapatır. Bkz. `docs/senkron-hiz-plani.md` |
| `app/450-use-cloud-sync.jsx` | — |
| `app/460-auth-ui-cloud-bar.jsx` | — |
| `app/465-privacy-notice.jsx` | KVKK aydınlatma metni (taslak), PrivacyNotice / PrivacyLink |
| `app/470-exercise-taxonomy-text.jsx` | EXERCISES LIBRARY |
| `app/480-exercise-video-picker.jsx` | — |
| `app/490-exercise-modal-cards.jsx` | Egzersiz penceresi ve kütüphane kartı (`ExerciseCard`: ad + zorluk, görselsiz) |
| `app/500-exercises-view.jsx` | Egzersiz Kütüphanesi: kategori kutucukları (görselsiz), kategori içi liste ve süzgeçler |
| `app/510-researches.jsx` | RESEARCHES — article-summary blog (auto APA via CrossRef) · Daily research feed — pulls fresh training-science RCTs from |
| `app/520-exercise-library-export.jsx` | PROGRAM INDIVIDUALIZATION — one source session, one editable sheet per athlete. |
| `app/525-program-history.jsx` | PROGRAM GEÇMİŞİ — Bireyselleştirme → Program geçmişi: arama, kopyala (taslak), şablon |
| `app/527-program-bank.jsx` | PROGRAM BANKASI — sporcunun kayıtlı programları (`ath.programs`) + takvimde yazılanlar; her yazım yerinden yapıştıran seçici (`ProgramPicker` / `ProgramPickBtn`), sporcunun Takvim sekmesindeki panel (`AthPrograms`), bloktan Bireyselleştirme tablosuna çeviri |
| `app/530-athlete-context-readiness.jsx` | — |
| `app/540-indiv-plan-descriptions.jsx` | — |
| `app/550-coach-assistant.jsx` | — |
| `app/560-di-engine-baseline.jsx` | DAILY INDIVIDUALIZATION ENGINE — V1 |
| `app/570-atp-athlete-training-profile.jsx` | — |
| `app/580-sport-context-equipment.jsx` | — |
| `app/590-di-adjust-tier-bundle.jsx` | — |
| `app/600-ai-layer.jsx` | AI LAYER — the coach briefs it, it writes the session. |
| `app/605-strength-recommend.jsx` | ÖNERİLEN EGZERSİZLER — hesap motoru (yalnız kuvvet): güvenlik kapısı, geçmişin kanıt düzeyi, boş paternler, yön, egzersiz, doz. Kod döndürür; `srPut` / `srTake` tablonun yeni hâlini verir, yazan 630'dur. Test: `node strength-recommend-test.js` |
| `app/606-strength-recommend-ui.jsx` | Önerilen Egzersizler: kodların cümleleri ve Haftalık Yük Dağılımı penceresindeki liste (`StrengthRecs`) |
| `app/607-strength-targets-ui.jsx` | Önerilen Egzersizler: yön başına haftalık set hedefi ve üst sınırı (`team.weekTargets`, sporcuda `weekTargets`); kuralları 605'te |
| `app/610-di-forms-program-view.jsx` | — |
| `app/630-daily-indiv-panel.jsx` | — |
| `app/640-individualization-view.jsx` | — |
| `app/650-language-selector-nav-icons.jsx` | — |
| `app/660-ai-coach.jsx` | AI COACH ASSISTANT — talks to the Claude Messages API directly |
| `app/670-checkin-wellness-alerts-client.jsx` | CHECK-IN FORMLARI — uygulamanın kendi anketleri (Tally'siz yol) · WELLNESS UYARILARI — istemci tarafı |
| `app/675-lift-log.jsx` | ANTRENMAN GÜNLÜĞÜ — lift.html planı yayını, gelen günlüğün işlenmesi, 1RM / e1RM / PR, Check-in bölümü |
| `app/677-plyo-load.jsx` | PLİOMETRİK YÜK — temas sayısı: hedef (set × tekrar × taraf), gerçekleşen (`plyoLog` / `liftLog`), tür / düzlem / yön dağılımı, Takım Yük panosu |
| `app/680-wellness-alerts-coach.jsx` | WELLNESS ALERTS — the coach's side |
| `app/690-app.jsx` | — |
| `app/700-boot.jsx` | — |
| `99-app-close.html` | Betiğin ve sayfanın kapanışı |

Bölme, `@babel/parser` ile bulunan **üst düzey ifade sınırlarından** yapıldı; her parça tek başına
da derlenir. Başlıklar parçanın içindeki bölüm yorumlarından alındı; bazı parçaların adı
ilk bölümünü yansıtır.
