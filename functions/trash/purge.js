/* ═══════════════════════════════════════════════════════════════════════════
   ÇÖP KUTUSU — 30 günü geçen kayıtları kalıcı siler (senkron analizi S4 §5.4, D3)

   Uygulama (softDel açıkken) silinen kaydı kaldırmaz: `_del` (sunucu zamanı), `_delBy`, `_delG` (silme grubu)
   yazar; okuyan her cihaz böyle bir belgeyi yokmuş gibi okur, Ayarlar → Çöp kutusu'ndan geri alınabilir.
   Bu iş günde bir kez çalışır: `_del`'i kesim anından eski VE `_delG` taşıyan belgeleri siler.

   Neden çalışma alanı ve takım listesi üzerinden, collection group sorgusuyla değil: koleksiyon başına tek
   alanlı eşitsizlik sorgusu Firestore'un kendiliğinden kurduğu indeksle çalışır; collection group kapsamındaki
   tek alan indeksi ise elle açılmalı (açılmazsa sorgu FAILED_PRECONDITION ile düşer). Takım listesi
   listDocuments ile alınır: belgesi kalıcı silinmiş ama altında çöp kalmış takımlar da gezilir.

   Saf modül: Firestore dışarıdan verilir (index.js → admin.firestore()), testte sahtesi.
   ═══════════════════════════════════════════════════════════════════════════ */
const TRASH_DAYS = 30;
const WS_COLS = ['exercises', 'templates', 'customTests', 'tryouts', 'researches'];   // 468 → SM_WS_COLS
const TEAM_COLS = ['seasons', 'days', 'sessions', 'athletes', 'tests', 'injuries', 'measurements', 'athleteDays', 'athleteSessions', 'logs'];   // SM_TEAM_COLS
const PAGE = 300;

/* deps: { db, now(), days?, maxDeletes?, log?(level, event, fields) }
   Döner: { workspaces, queries, deleted, capped } */
async function purgeTrash(deps) {
  const db = deps.db, log = deps.log || (() => {});
  const days = deps.days || TRASH_DAYS, max = deps.maxDeletes || 20000;
  const cutoff = new Date(deps.now() - days * 864e5);
  const st = { workspaces: 0, queries: 0, deleted: 0, capped: false };
  const sweep = async path => {
    for (;;) {
      if (st.deleted >= max) { st.capped = true; return; }
      st.queries++;
      const snap = await db.collection(path).where('_del', '<', cutoff).limit(PAGE).get();
      const old = snap.docs.filter(d => { const v = d.data(); return v && v._delG != null; });
      if (old.length) {
        const b = db.batch();
        old.forEach(d => b.delete(d.ref));
        await b.commit();
        st.deleted += old.length;
      }
      if (snap.docs.length < PAGE) return;
      if (!old.length) return;   // sayfa dolu ama hiçbiri işaretli değil: ilerleyemeyiz (sonraki gün yine denenir)
    }
  };
  const wss = await db.collection('workspaces').listDocuments();
  for (const w of wss) {
    if (st.capped) break;
    st.workspaces++;
    const base = 'workspaces/' + w.id;
    try {
      const teams = await db.collection(base + '/teams').listDocuments();
      for (const t of teams) for (const c of TEAM_COLS) await sweep(base + '/teams/' + t.id + '/' + c);
      await sweep(base + '/teams');   // takım belgeleri koleksiyonlarından sonra
      for (const c of WS_COLS) await sweep(base + '/' + c);
    } catch (e) {
      log('error', 'workspace failed', { ws: w.id, error: String((e && e.message) || e).slice(0, 200) });
    }
  }
  log('info', 'done', st);
  return st;
}

module.exports = { purgeTrash, TRASH_DAYS, WS_COLS, TEAM_COLS };
