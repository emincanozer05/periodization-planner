/* Kopan bağlantı ve işlenemeyen yazım (docs/telefon-ve-senkron-plani.md A1, A2): dinleyicilerin yeniden kurulması, cihaz
   deposuna (IndexedDB) işlenemeyen yazımın kaybolmaması, eksik önbelleğin veri sayılmaması. Gerçek Firestore emulator'ü,
   gerçek kurallar. Bekçinin zamanlaması: sync-guard-test.js. Tarayıcıda donmuş bağlantı: tools/v2-wake-test.js. */
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');
const { setDoc, deleteDoc, doc } = require('firebase/firestore');
const { getEnv, seed } = require('./env');
const { WS, device, clone, D, sample, same, start, deviceCtl, A0 } = require('./sm-harness');

before(getEnv);
/* Emulator, az önce kapanan dinleyiciler ve yazımlar sürerken temizliğe 500 dönebiliyor: kısa ara verip bir kez daha. */
const wipe = async () => { const env = await getEnv(); try { await env.clearFirestore(); } catch (e) { await new Promise(r => setTimeout(r, 500)); await env.clearFirestore(); } };
beforeEach(async () => {
  await wipe();
  await seed(async s => {
    await setDoc(doc(s, 'workspaces/alice'), { name: 'Kulüp', ownerUid: 'alice', schemaVersion: 2 });
    await setDoc(doc(s, 'workspaces/alice/members/alice'), { uid: 'alice', role: 'owner', teams: ['*'] });
    await setDoc(doc(s, 'workspaces/alice/members/dan'), { uid: 'dan', role: 'coach', teams: ['*'] });
  });
});
/* Son test 900 kayıt yazıyor: temizlenmeden çıkılırsa sıradaki dosyanın (migrate) ilk temizliği 500 ile düşüyordu. */
after(async () => { await wipe(); await (await getEnv()).cleanup(); });

const ALL = { metaSkip: true, echoSkip: true, pipeWrite: true, staleEcho: true, incMap: true, scopeWrite: true, delGuard: true, normLocal: true, incRead: true, softDel: true };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const wait = async (f, ms = 12000, what = 'koşul') => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await f()) return; } catch (e) { /* henüz */ } await sleep(40); } throw new Error('bekleme doldu: ' + what); };
/* Depoya işlenemeyen yazım: commit, Firestore'un verdiği hatayla düşer; yazım sunucuya hiç gitmez. fail() → bu yazım düşsün mü. */
const flaky = (fs, fail) => new Proxy(fs, { get(t, k) {
  if (k === 'batch') return () => { const b = t.batch(); return { set: (...a) => b.set(...a), update: (...a) => b.update(...a), delete: (...a) => b.delete(...a),
    commit: () => fail() ? Promise.reject(Object.assign(new Error('Failed to persist write: IndexedDbTransactionError'), { code: 'unavailable' })) : b.commit() }; };
  const v = t[k]; return typeof v === 'function' ? v.bind(t) : v;
} });
const boxOf = () => { const b = { v: null, sets: 0 }; b.get = () => (b.v ? JSON.parse(b.v) : null); b.set = x => { b.sets++; b.v = x && x.length ? JSON.stringify(x) : null; }; return b; };
const synced = c => wait(() => c.screen.status === 'synced', 12000, 'eşitlenme (' + c.screen.status + ')');

for (const [name, flags] of [['bayraklar kapalı', {}], ['bütün bayraklar açık', ALL]]) {
  test(`dinleyiciler yeniden kurulur: arada düzenlenen ve SİLİNEN kayıtlar gelir, kendi düzenlemesi kalır (${name})`, async () => {
    const data = sample(); await start(data);
    const a = await deviceCtl('alice', ['*'], flags), b = await deviceCtl('alice', ['*'], flags);
    try {
      await a.until(d => same(d.teams, data.teams)); await b.until(d => same(d.teams, data.teams));
      await synced(a); await synced(b);
      b.ctl.stop();                                             // B'nin dinleyicileri ölü
      a.edit(d => { A0(d).name = 'A yazdı'; d.teams[0].athletes = d.teams[0].athletes.filter(x => x.id !== 'a2'); d.teams[0].days[D(1)].sessions = []; });
      await a.ctl.idle(); await synced(a);
      b.edit(d => { d.teams[0].athletes.find(x => x.id === 'a1').position = 'C'; });   // B o arada düzenliyor
      b.ctl.restart();
      const fin = d => A0(d).name === 'A yazdı' && !d.teams[0].athletes.some(x => x.id === 'a2') && !d.teams[0].days[D(1)].sessions.length && d.teams[0].athletes.find(x => x.id === 'a1').position === 'C';
      await b.until(fin); await a.until(fin); await synced(a); await synced(b);
      assert.ok(same(a.screen.data.teams, b.screen.data.teams), 'iki ekran aynı');
      a.edit(d => { A0(d).name = 'sonra'; });                   // yeni dinleyiciler çalışıyor
      await b.until(d => A0(d).name === 'sonra');
      assert.deepStrictEqual([a.screen.trips, b.screen.trips, a.screen.errors, b.screen.errors], [[], [], [], []]);
    } finally { a.ctl.dispose(); b.ctl.dispose(); }
  });

  test(`cihaz deposuna işlenemeyen yazım kaybolmaz: ekranda kalır, gelen veri silmez, sonunda gider (${name})`, async () => {
    const data = sample(); await start(data);
    let bad = false; const box = boxOf();
    const a = await deviceCtl('alice', ['*'], flags, false, { fs: flaky(await device(), () => bad), extra: { outbox: box } });
    const b = await deviceCtl('alice', ['*'], flags);
    try {
      await a.until(d => same(d.teams, data.teams)); await b.until(d => same(d.teams, data.teams)); await synced(a);
      bad = true;
      a.edit(d => { A0(d).name = 'kaybolmasın'; d.exercises.push({ id: 'e9', name: 'Yeni' }); });
      await wait(() => box.v, 3000, 'yedek');
      a.edit(d => { A0(d).name = 'kaybolmasın 2'; });           // sırada bekleyenin üstüne ikinci düzenleme
      b.edit(d => { d.teams[0].athletes.find(x => x.id === 'a1').name = 'B yazdı'; });
      await a.until(d => d.teams[0].athletes.find(x => x.id === 'a1').name === 'B yazdı');
      assert.strictEqual(A0(a.screen.data).name, 'kaybolmasın 2', 'gelen veri düzenlemeyi silmedi');
      assert.ok(a.screen.data.exercises.some(e => e.id === 'e9'));
      assert.strictEqual(a.screen.status, 'syncing'); assert.ok(a.ctl.pending()); assert.ok(a.ctl.health().unsent > 0);
      bad = false;
      await b.until(d => A0(d).name === 'kaybolmasın 2' && d.exercises.some(e => e.id === 'e9'), 15000);
      await synced(a); assert.ok(!a.ctl.pending());
      assert.deepStrictEqual([a.screen.errors, a.screen.trips, a.screen.notes], [[], [], 0]);
      await wait(() => !box.v, 6000, 'yedeğin silinmesi');
      await wait(() => same(a.screen.data.teams, b.screen.data.teams));
    } finally { a.ctl.dispose(); b.ctl.dispose(); }
  });

  test(`işlenemeyen yazım sayfa kapansa da sürer: bir sonraki açılışta ekrana konur ve gider (${name})`, async () => {
    const data = sample(); await start(data);
    let bad = false; const box = boxOf();
    const a = await deviceCtl('alice', ['*'], flags, false, { fs: flaky(await device(), () => bad), extra: { outbox: box } });
    await a.until(d => same(d.teams, data.teams)); await synced(a);
    bad = true;
    a.edit(d => { A0(d).name = 'yarına kalan'; d.teams[0].athletes = d.teams[0].athletes.filter(x => x.id !== 'a2'); });
    await wait(() => box.v, 3000, 'yedek');
    a.ctl.dispose();
    const c = await deviceCtl('alice', ['*'], flags, false, { extra: { outbox: box } }), b = await deviceCtl('alice', ['*'], flags);
    try {
      const fin = d => A0(d).name === 'yarına kalan' && !d.teams[0].athletes.some(x => x.id === 'a2');
      await c.until(fin); await b.until(fin); await synced(c);
      await wait(() => !box.v, 6000, 'yedeğin silinmesi');
      assert.ok(same(c.screen.data.teams, b.screen.data.teams));
      assert.deepStrictEqual([c.screen.errors, c.screen.trips], [[], []]);
    } finally { b.ctl.dispose(); c.ctl.dispose(); }
  });
}

test('ölen dinleyici: hata kalıcı sayılmaz, gösterge yeşil kalmaz; restart sonrası çalışır', async () => {
  const data = sample(); await start(data);
  const errs = [];
  const a = await deviceCtl('alice', ['*'], ALL), b = await deviceCtl('dan', ['*'], ALL, false, { extra: { listenError: (e, n) => errs.push([e.code, n]) } });
  try {
    await b.until(d => same(d.teams, data.teams)); await synced(b);
    await seed(s => deleteDoc(doc(s, 'workspaces/alice/members/dan')));
    b.ctl.restart();                                            // yetki yokken yeniden kurulan dinleyici reddedilir
    await wait(() => errs.length, 12000, 'dinleyici hatası');
    assert.deepStrictEqual(errs[0], ['permission-denied', 1]);
    assert.strictEqual(b.screen.status, 'syncing'); assert.ok(b.ctl.health().dead > 0);
    assert.ok(same(b.screen.data.teams, data.teams), 'ekran yerinde');
    await seed(s => setDoc(doc(s, 'workspaces/alice/members/dan'), { uid: 'dan', role: 'coach', teams: ['*'] }));
    b.ctl.restart(); await synced(b);
    assert.strictEqual(b.ctl.health().dead, 0); assert.strictEqual(b.ctl.health().deadN, 0);
    await a.until(d => same(d.teams, data.teams));
    a.edit(d => { A0(d).name = 'yeniden'; });
    await b.until(d => A0(d).name === 'yeniden');
    assert.deepStrictEqual(b.screen.errors, []);
  } finally { a.ctl.dispose(); b.ctl.dispose(); }
});

test('ilk açılışta sunucuya ulaşılamıyorsa hesap BOŞ gösterilmez; ağ gelince veri gelir', async () => {
  const data = sample(); await start(data);
  const fs = await device(); await fs.disableNetwork();
  const a = await deviceCtl('alice', ['*'], ALL, false, { fs });
  try {
    await sleep(1500);
    assert.strictEqual(a.screen.data, null, 'boş hesap ekrana konmadı');
    assert.ok(!a.ctl.health().ready); assert.strictEqual(a.screen.status, 'syncing');
    await fs.enableNetwork();
    await a.until(d => same(d.teams, data.teams)); await synced(a);
  } finally { a.ctl.dispose(); }
});

test('ağ yokken yeniden kurulan dinleyici ekranı boşaltmaz', async () => {
  const data = sample(); await start(data);
  const fs = await device();
  const a = await deviceCtl('alice', ['*'], ALL, false, { fs });
  try {
    await a.until(d => same(d.teams, data.teams)); await synced(a);
    await fs.disableNetwork(); a.ctl.restart(); await sleep(1500);
    assert.ok(same(a.screen.data.teams, data.teams), 'ekran yerinde');
    assert.notStrictEqual(a.screen.status, 'synced');
    await fs.enableNetwork(); await synced(a);
    assert.ok(same(a.screen.data.teams, data.teams));
  } finally { a.ctl.dispose(); }
});

test('çevrimdışı büyük değişiklik (900 kayıt): paketlerin hepsi hemen Firestore\'a verilir, bağlanınca hepsi gider', async () => {
  const data = sample(); await start(data);
  const raw = await device(); let commits = 0;
  const a = await deviceCtl('alice', ['*'], ALL, false, { fs: flaky(raw, () => { commits++; return false; }) }), b = await deviceCtl('alice', ['*'], ALL);
  try {
    await a.until(d => same(d.teams, data.teams)); await synced(a); await b.until(d => same(d.teams, data.teams));
    await raw.disableNetwork(); commits = 0;
    a.edit(d => { for (let i = 0; i < 900; i++) d.exercises.push({ id: 'x' + i, name: 'E' + i }); });
    await sleep(300);
    assert.strictEqual(commits, 3, 'üç paket birden');
    await raw.enableNetwork();
    await b.until(d => d.exercises.length === 902, 25000); await synced(a);
  } finally { a.ctl.dispose(); b.ctl.dispose(); }
});
