/* Yeni senkronun bağlantı bekçisi (src/app/468-store-map.jsx → smGuard) sahte saatle sınanır: ne zaman yoklar, ne zaman
   bağlantıyı yeniden açar, ne zaman HİÇBİR ŞEY yapmaz. Gerçek Firestore ile donmuş bağlantı: rules-test/test/guard.test.js.
   Çalıştırma: node sync-guard-test.js */
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, 'src', 'app', '468-store-map.jsx'), 'utf8');
const cut = (a, b) => src.slice(src.indexOf(a), src.indexOf(b));
let clock = 0, timers = [];
const setT = (f, ms) => { const t = { f, at: clock + ms }; timers.push(t); return t; };
const clearT = t => { timers = timers.filter(x => x !== t); };
const { smGuard, SM_GUARD: T } = new Function('setTimeout', 'clearTimeout',
  cut('/* <store-map>', '/* </store-map> */') + cut('/* <store-io>', '/* </store-io> */') + ';return{smGuard,SM_GUARD};')(setT, clearT);

let pass = 0, fail = 0;
const ok = (name, c, d) => { if (c) { pass++; console.log('  ok   ' + name); } else { fail++; console.log('  FAIL ' + name + (d !== undefined ? ' — ' + JSON.stringify(d) : '')); } };
const flush = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };

/* w: dünya. probe: 'ok' | 'hang' | hata kodu */
function world(over) {
  clock = 1000000; timers = [];
  const w = { probe: 'ok', hidden: false, online: true, editing: false, log: [], kicks: [], restarts: 0, probes: 0, okN: 0, switched: 0, reloads: [], h: { ready: true, server: clock, busy: 0, pend: 0, wait: 0, dead: 0, deadN: 0, unsentN: 0 } };
  Object.assign(w, over);
  w.g = smGuard({
    now: () => clock, health: () => w.h, seen: () => { w.h.server = clock; }, restart: () => { w.restarts++; if (w.onRestart) w.onRestart(); else w.h.dead = 0; },
    probe: () => { w.probes++; return w.probe === 'ok' ? Promise.resolve() : w.probe === 'hang' ? new Promise(() => {}) : Promise.reject(Object.assign(new Error(w.probe), { code: w.probe })); },
    kick: why => { w.kicks.push(why); return Promise.resolve(); }, ensure: () => {}, ok: () => { w.okN++; },
    hidden: () => w.hidden, online: () => w.online, editing: () => w.editing,
    switchTransport: () => { w.switched++; return true; }, reload: y => { w.reloads.push(y); return true; }, log: (m, x) => w.log.push(m + ' ' + x),
  });
  /* ms kadar ilerle; bekçi 2 sn'de bir döner. */
  w.run = async ms => { const end = clock + ms; while (clock < end) { clock += 500;
    timers.filter(t => t.at <= clock).forEach(t => { clearT(t); t.f(); }); await flush();
    if (clock % 2000 === 0) { w.g.tick(); await flush(); } } };
  return w;
}

(async () => {
  let w = world(); await w.run(18000);
  ok('her şey eşit, sessizlik 20 sn dolmadı → hiçbir şey yapılmaz', w.probes === 0 && !w.kicks.length && !w.restarts);
  await w.run(60000);
  ok('sessizlik: 20 sn\'de bir yoklanır, sunucu cevap verince bağlantıya dokunulmaz', w.probes >= 3 && w.probes <= 4 && !w.kicks.length, w.probes);

  w = world({ probe: 'hang' }); await w.run(40000);
  ok('açık ekranda ölü bağlantı: yoklama dönmez → bağlantı yeniden açılır', w.kicks.length >= 1 && /ses yok/.test(w.kicks[0]), w.kicks);

  w = world({ probe: 'permission-denied' }); await w.run(35000);
  ok('yetki reddi de sunucunun cevabıdır → bağlantıya dokunulmaz', w.probes >= 1 && !w.kicks.length);

  w = world({ probe: 'hang', hidden: true }); w.g.hide(); await w.run(300000);
  ok('arka planda hiçbir şey yapılmaz', w.probes === 0 && !w.kicks.length);
  w.hidden = false; w.g.wake(); await w.run(2500);
  ok('uykudan dönüş: 2,5 sn içinde cevap yoksa bağlantı yeniden açılır', w.probes === 1 && w.kicks.length === 1 && /dönüldü/.test(w.kicks[0]), w.kicks);

  w = world(); w.g.hide(); w.hidden = true; await w.run(5000); w.hidden = false;
  ok('kısa sekme değişimi (5 sn) sınanmaz', w.g.wake() === null && w.probes === 0);
  w.g.hide(); w.hidden = true; await w.run(90000); w.hidden = false; w.g.wake(); await flush();
  ok('uykudan dönüş, bağlantı canlı → tek yoklama, bağlantıya dokunulmaz', w.probes === 1 && !w.kicks.length);

  w = world({ online: false, probe: 'hang' }); w.h.busy = clock; await w.run(120000);
  ok('çevrimdışı: bekleyen yazım olsa da bağlantı zorlanmaz', w.probes === 0 && !w.kicks.length);
  w.online = true; w.g.wake(true); await flush();
  ok('ağ geri gelince ara şartı olmadan sınanır', w.probes === 1);

  w = world(); w.h.busy = clock; w.h.wait = clock; await w.run(20000);
  ok('yazım 15 sn onay bekledi, sunucu cevap veriyor → yalnızca yoklanır (yavaş ağda yükleme kesilmez)', w.probes >= 1 && !w.kicks.length);
  await w.run(30000);
  ok('45 sn: yazım akışı ayrı ölmüş olabilir → bağlantı yenilenir', w.kicks.length >= 1 && /onay bekliyor/.test(w.kicks[0]), w.kicks);
  w = world({ probe: 'hang' }); w.h.busy = clock; await w.run(22000);
  ok('yazım onay bekliyor ve sunucu susmuş → 20 sn dolmadan bağlantı yenilenir', w.kicks.length >= 1, w.kicks);

  w = world(); w.h.dead = clock; w.h.deadN = 1; w.onRestart = () => { w.h.dead = clock; w.h.deadN++; };
  await w.run(120000);
  ok('ölen dinleyici artan aralıkla yeniden kurulur (2, 4, 8 … sn)', w.restarts >= 5 && w.restarts <= 7, w.restarts);
  w.onRestart = null; await w.run(70000); const n = w.restarts; await w.run(60000);
  ok('dinleyici dirilince yeniden kurma biter', w.h.dead === 0 && w.restarts === n);

  w = world({ probe: 'hang' }); w.h.server = 0; w.h.wait = clock; await w.run(24000);
  ok('açılışta hiç ses yok: önce bağlantı yenilenir, sayfa yenilenmez', w.kicks.length >= 1 && w.switched === 0);
  w.editing = true; await w.run(20000);
  ok('kişi yazarken taşıma değiştirilmez', w.switched === 0);
  w.editing = false; await w.run(6000);
  ok('25 sn\'den sonra öteki taşıma denenir', w.switched >= 1);

  w = world(); w.h.wait = clock; await w.run(26000);
  ok('sunucu canlı ama 20 sn eşitlenemedi → bağlantı yenilenir', w.kicks.length >= 1 && w.restarts === 0, [w.kicks, w.restarts]);
  await w.run(20000);
  ok('40 sn → dinleyiciler yeniden kurulur, bir dakika içinde bir kez', w.restarts === 1, w.restarts);

  w = world({ probe: 'FIRESTORE INTERNAL ASSERTION FAILED: Unexpected state' }); await w.run(36000);
  ok('Firestore istemcisi çökmüş → sayfa yenilenir', w.reloads.length >= 1 && !w.kicks.length, w.reloads);
  w = world({ editing: true }); w.h.unsentN = 5; w.h.busy = clock; await w.run(6000);
  ok('depo yazımı işlemiyor ama kişi yazıyor → beklenir', w.reloads.length === 0);
  w.editing = false; await w.run(4000);
  ok('kişi elini çekince yenilenir', w.reloads.length >= 1);
  w = world(); w.h.newer = true; w.h.server = 0; w.h.wait = clock; await w.run(90000);
  ok('veri daha yeni biçimde: bekçi karışmaz', !w.kicks.length && !w.restarts && !w.switched);

  console.log('\n' + pass + ' geçti, ' + fail + ' kaldı');
  process.exit(fail ? 1 : 0);
})();
