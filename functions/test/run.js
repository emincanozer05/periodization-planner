/* Bütün test dosyalarını yükleyip kuyruğu sırayla boşaltır, tek bir özet basar.
   Bir testin kalması işi (ve CI'daki deploy'u) durdurur — uyarı kuralının sahada
   sessizce yanlış çalışması, burada yüksek sesle patlamasından çok daha pahalı. */
const { run } = require('./harness');

require('./wellness-alert.test.js');   // Test 1-10 · eşik, formül, bildirim metni
require('./recipients.test.js');       // Test 11-13 · kim alıyor, kim almıyor
require('./idempotency.test.js');      // Test 14-15 · çift gönderim, ayrı kayıtlar
require('./push.test.js');             // Madde 14-15 · gönderim ve teslim durumu
require('./rpe-report.test.js');       // RPE · telefonun RPE sekmesinin kaydı
require('./pending.test.js');          // HTTPS kapısı · tetikleyicinin kaçırdığı gönderimler
require('./alerts-parity.test.js');    // Telefon sayfası · formdan kurulan kayıt sunucununkiyle aynı
require('./ai-router.test.js');        // AI · model zinciri, bütçe, retry, fallback, doğrulama
require('./ai-proxy.test.js');       // AI · oturum, abonelik ve kota kapısı
require('./ai-job.test.js');           // AI · arka plan işi, çift üretim, kilit, takvim güvenliği
require('./polar.test.js');            // Polar · davet, OAuth, token saklama, bağlantı kesme
require('./polar-sync.test.js');       // Polar · veri senkronu, commit sırası, tekrar önleme
require('./billing.test.js');          // Abonelik · erişim kuralı, deneme, uygulamayla aynı sonuç
require('./account-delete.test.js');   // KVKK · hesabı sil: her kayıt gider, başkasınınki kalır
require('./trash.test.js');            // Çöp kutusu · 30 günü geçen kayıtlar kalıcı silinir
require('./import.test.js');          // Senkron S5 · sunucu içe aktarımı: bayrak, süpürme, üretilmiş ortak kod
require('./mcp.test.js');             // Claude Duet · OAuth, izinli hesap, MCP araçları salt okunur
require('./reminder.test.js');        // Form hatırlatması · yalnızca doldurmayanlara, 30 dk koruma, kapsam

require('./sprint.test.js');
run();
