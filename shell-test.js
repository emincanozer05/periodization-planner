/* ═══════════════════════════════════════════════════════════════════════════
   UYGULAMA KABUĞU SINAMASI — yükleme ekranı, klavye odağı, hareketi azalt

   Bunlar yalnızca eklenen, görünmez-ama-önemli parçalar: biri sadeleştirirken
   silerse kimse fark etmez, ta ki telefonda ekran boş kalana ya da klavyeyle
   gezen biri kaybolana kadar. Bu sınama onları yerinde tutuyor.

   Çalıştırma:  node shell-test.js
   ═══════════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const assert = require('assert');

const html = fs.readFileSync(__dirname + '/index.html', 'utf8');
const css = html.split('<style>')[1].split('</style>')[0];
const body = html.slice(html.indexOf('<body>'), html.indexOf('<script type="text/babel"'));

let failed = 0;
const test = (name, fn) => {
  try { fn(); console.log('  ok   ' + name); } catch (e) { failed++; console.error('  HATA ' + name + '\n       ' + e.message); }
};

test('#root içinde yükleme ekranı var (React ilk çizimde bunu değiştirir)', () => {
  const m = /<div id="root">([\s\S]*?)<\/div><\/div>\s*<script>/.exec(body);
  assert.ok(m, '#root ve ardından zaman aşımı betiği bulunamadı');
  assert.ok(/class="boot-splash"/.test(m[1]));
  assert.ok(/boot-ring/.test(m[1]) && /boot-fail/.test(m[1]));
});

test('yükleme ekranı 20 sn sonra "yüklenemedi" durumuna geçiyor ve yenileme düğmesi var', () => {
  assert.ok(/className\+=' failed'[\s\S]{0,40}20000/.test(body), 'zaman aşımı betiği yok');
  assert.ok(/location\.reload\(\)/.test(body));
  assert.ok(/\.boot-splash\.failed \.boot-fail\{display:block\}/.test(css));
});

test('<noscript> mesajı var', () => {
  assert.ok(/<noscript>[\s\S]*JavaScript[\s\S]*<\/noscript>/.test(body));
});

test('klavye odağı: :focus-visible halkası var, metin kutularını ve fare tıklamasını etkilemiyor', () => {
  const m = /:where\(([^{]*)\):focus-visible\{([^}]*)\}/.exec(css);
  assert.ok(m, 'genel :focus-visible kuralı yok');
  assert.ok(/button/.test(m[1]) && /a\[href\]/.test(m[1]) && /\[role="tab"\]/.test(m[1]));
  assert.ok(/outline:2px solid/.test(m[2]));
  // fare kullanıcısının metin kutularında halka görmemesi için bunlar kapsamda OLMAMALI
  assert.ok(!/\binput\b(?!\[type)/.test(m[1].replace(/input\[type="[a-z]+"\]/g, '')), 'genel input seçicisi var');
  assert.ok(!/textarea|select/.test(m[1]));
});

test('hareketi azalt: işletim sistemi tercihinde animasyon ve geçişler kısalıyor', () => {
  assert.ok(/@media \(prefers-reduced-motion:reduce\)\{\s*\*,\*::before,\*::after\{[^}]*animation-duration:\.01ms!important[^}]*transition-duration:\.01ms!important/.test(css));
});

test('aşağı çekerek yenileme kapalı: sayfa kendisi kayıyor, kökte overscroll-behavior-y yok olursa uzun formlar (FMS) tabletle doldurulurken sayfa yenilenir', () => {
  assert.ok(/html,body\{overscroll-behavior-y:none\}/.test(css));
});

test('sync gözcüsü taşıma değişikliği yenilemesini koç bir alandayken yapmıyor ve sebebini bırakıyor', () => {
  const src = fs.readFileSync(__dirname + '/src/app/450-use-cloud-sync.jsx', 'utf8');
  // editing() kontrolü, oturum başına tek hakkı harcayan __fsSwitchTransport() çağrısından ÖNCE gelmeli
  assert.ok(/&&!editing\(\)[^\n]*\n\s*&&window\.__fsSwitchTransport\(\)/.test(src), 'editing() __fsSwitchTransport()\'ten önce değil');
  assert.ok(/coachos_reload_why/.test(src) && /coachos_reload_why/.test(fs.readFileSync(__dirname + '/src/app/440-sync-infra-chunking-merge.jsx', 'utf8')));
});

/* Safari 26.4+ akış yanıtının sonunu ~30 sn tutuyor (firebase-js-sdk #9789): WebKit'te otomatik taşıma
   seçilirse iPad'de senkron tamamlanmıyor. Sayfadaki Firebase kurulum betiği sahte tarayıcılarla çalıştırılır. */
test('Firestore taşıması: WebKit\'te (iPad/iPhone/Mac Safari) long-polling, diğerlerinde otomatik', () => {
  const src = html.split('<script>').map(x => x.split('</script>')[0]).find(x => x.includes('firebase.initializeApp('));
  assert.ok(src, 'Firebase kurulum betiği bulunamadı');
  const boot = (userAgent, ls = {}) => {
    let used = null;
    const fs_ = { settings: x => { used = x; }, enablePersistence: () => Promise.resolve() };
    const window = {};
    new Function('window', 'navigator', 'localStorage', 'firebase', 'console', src)(window, { userAgent },
      { getItem: k => (k in ls ? ls[k] : null), setItem: (k, v) => { ls[k] = String(v); } },
      { initializeApp() {}, firestore: () => fs_ }, { warn(...a) { throw new Error(a.join(' ')); } });
    return { window, ls, mode: used.experimentalForceLongPolling ? 'long' : used.experimentalAutoDetectLongPolling ? 'auto' : '?' };
  };
  const K = 'coachos_fs_transport', AT = K + '_switched_at', WK = 'AppleWebKit/605.1.15 (KHTML, like Gecko) ';
  const webkit = {
    'iPad Safari': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ' + WK + 'Version/26.4 Safari/605.1.15',
    'iPad ana ekran': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ' + WK.trim(),
    'iPhone Safari': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) ' + WK + 'Version/26.4 Mobile/15E148 Safari/604.1',
    'iOS Chrome': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) ' + WK + 'CriOS/140.0.0.0 Mobile/15E148 Safari/604.1',
  };
  const others = {
    'Windows Chrome': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
    'Android Chrome': 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36',
    'Firefox': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0',
  };
  for (const [n, ua] of Object.entries(webkit)) {
    assert.strictEqual(boot(ua).mode, 'long', n);
    assert.strictEqual(boot(ua, { [K]: 'auto' }).mode, 'long', n + ': önceden saklanmış auto geçersiz olmalı');
    // gözcü long'dan kaçarsa auto denenir, ama on dakika sonra yine long
    const r = boot(ua); assert.strictEqual(r.window.__fsSwitchTransport(), true);
    assert.strictEqual(boot(ua, { ...r.ls }).mode, 'auto', n + ': gözcünün geçişi');
    assert.strictEqual(boot(ua, { ...r.ls, [AT]: String(Date.now() - 11 * 60000) }).mode, 'long', n + ': geçiş kalıcı olmamalı');
  }
  for (const [n, ua] of Object.entries(others)) {
    assert.strictEqual(boot(ua).mode, 'auto', n);
    assert.strictEqual(boot(ua, { [K]: 'long' }).mode, 'long', n + ': saklı seçim');
  }
});

console.log(failed ? `\n${failed} kaldı` : '\nhepsi geçti');
process.exit(failed ? 1 : 0);
