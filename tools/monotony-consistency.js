/* Ekran ↔ rapor tutarlılığı, senkron ve başarım: monotony-test.js'in ikinci yarısı.
   Raporlar kendi "bugün"üyle çalışır; bu yüzden haftalar gerçek bugüne göre kurulur. */
module.exports = ({ A, ath, fill, ses, add, pat, check, group, near }) => {
  const TK = A.fmt(A.today), CUR = A.fmt(A.sow(A.today)), W = add(CUR, -7);       // W: son tamamlanan hafta
  const load = (v, k) => v.map(x => x ? x + (k * 17) % 60 : 0);
  const mkTeam = n => {
    const athletes = Array.from({ length: n }, (_, k) => {
      const a = ath('S' + k); for (let i = 0; i <= 13; i++) fill(a, add(W, -7 * i), load(pat(i), k)); return a; });
    let days = {};
    for (let i = 0; i <= 13; i++) [0, 2, 3, 5].forEach(d => { const k = add(W, -7 * i + d); days[k] = { date: k, sessions: [ses({ rpeTarget: 6, duration: 60 + d * 10 })] }; });
    return { id: 'T', setup: { teamName: 'T' }, athletes, days };
  };
  const rep = (t, kind, from, to) => A.buildLoadReport({ team: t, kind, from, to, label: '', dayLoad: () => 0, teamFirst: null });
  const wk = (t, src, who, ws) => A.monoWeek(A.monoCtx(t.days, t.athletes, TK), src, who, ws || W);
  const same = (r, m) => near(r.mono, m.monotony) && near(r.strain, m.strain) && near(r.load, m.total);

  group('Ekran ↔ rapor: aynı ölçü her yerde aynı');
  const t = mkTeam(6), m = wk(t, 'act', null);
  const R = rep(t, 'week', W, add(W, 6));
  check('haftalık rapor = panel/takvim (monotoni, zorlanma, yük)', m.monotony != null && same(R.kpi, m) && same(R.weeks[3], m), { k: R.kpi.mono, m: m.monotony });
  check('rapordaki her sporcu = sporcu tablosu', R.rows.every(r => { const e = wk(t, 'act', t.athletes.find(a => a.name === r.name)); return near(r.mono, e.monotony) && near(r.total, e.total); }));
  const first = add(W, -21), M = rep(t, 'month', first, add(W, 6)), ws4 = [-21, -14, -7, 0].map(o => wk(t, 'act', null, add(W, o)));
  check('aylık ortalama yalnız geçerli tamamlanmış haftalardan', M.kpi.monoN === 4 && M.kpi.monoOf === 4 && near(M.kpi.mono, ws4.reduce((s, x) => s + x.monotony, 0) / 4, 1e-9));
  const g = { ...t, athletes: t.athletes.map(a => ({ ...a, srpeLog: a.srpeLog.filter(e => e.date !== add(W, -21)) })) };
  const Mg = rep(g, 'month', first, add(W, 6));
  check('eksik hafta aylık ortalamaya girmez, sayısı görünür', Mg.kpi.monoN === 3 && Mg.kpi.monoOf === 4 && near(Mg.kpi.mono, ws4.slice(1).reduce((s, x) => s + x.monotony, 0) / 3));
  const cur = rep(t, 'month', first, add(CUR, 6));
  check('devam eden hafta aylık ortalamaya girmez', cur.kpi.monoN === 4 && near(cur.kpi.mono, M.kpi.mono));
  const plan = wk(t, 'plan', null);
  check('hafta çıktısı ve paylaşım: gerçekleşen', A.buildWeekHTMLDoc('T', W, t.days, t.athletes, { src: 'act' }).includes(A.monoF2(m.monotony)) && A.weekShareText('T', W, t.days, t.athletes, { src: 'act' }).includes(A.monoF2(m.monotony)));
  check('hafta çıktısı ve paylaşım: planlanan', plan.monotony !== m.monotony && A.weekShareText('T', W, t.days, t.athletes, { src: 'plan' }).includes(A.monoF2(plan.monotony)) && A.buildWeekHTMLDoc('T', W, t.days, t.athletes, { src: 'plan' }).includes(A.monoF2(plan.monotony)));
  const one = t.athletes[0], e1 = wk(t, 'act', one);
  check('sporcu takvimi çıktısı = sporcu tablosu', A.weekShareText('S0', W, one.days, [], { src: 'act', who: one, teamDays: t.days }).includes(A.monoF2(e1.monotony)));
  /* Profil kutusu kayan 7 gündür; hafta dün bittiyse takvim haftasıyla birebir aynıdır. */
  const roll = A.monoRolling(A.monoCtx(t.days, t.athletes, CUR), one);
  check('profil (kayan 7 gün), hafta biter bitmez tabloyla aynı', near(roll.monotony, A.monoWeek(A.monoCtx(t.days, t.athletes, CUR), 'act', one, W).monotony));

  group('Senkron ve düzenleme');
  const D = add(W, 0), doc = (rpe, at) => ({ teamId: 'T', athleteId: 'X', athleteName: 'X', kind: 'srpe', date: D, atIso: at, payload: { tpRPE: rpe, tpDuration: 60 } });
  const x = ath('X'); fill(x, W, [null, 300, 0, 500, 400, 200, 0]);
  const s0 = { id: 'T', athletes: [x], days: {} };
  const day0 = q => A.monoWeek(A.monoCtx(q.days, q.athletes, TK), 'act', q.athletes[0], W);
  const s1 = { ...s0, ...A.mergeCheckins(s0, [doc(6, add(W, 0) + 'T18:00:00.000Z')]) };
  check('gelen sRPE hesabı kendiliğinden günceller', !day0(s0).isComplete && day0(s1).isComplete && day0(s1).days[0].v === 360);
  const again = A.mergeCheckins(s1, [doc(6, add(W, 0) + 'T18:00:00.000Z')]);
  check('aynı gönderim yeniden gelince çift sayılmaz', !again || day0({ ...s1, ...again }).days[0].v === 360);
  const s2 = { ...s1, ...A.mergeCheckins(s1, [doc(8, add(W, 0) + 'T20:00:00.000Z')]) };
  check('düzeltilmiş gönderim eskisinin yerine geçer', day0(s2).days[0].v === 480 && s2.athletes[0].srpeLog.length === s1.athletes[0].srpeLog.length);
  const c0 = A.monoCtx(t.days, t.athletes, TK); A.monoWeek(c0, 'act', null, W);
  const ed = t.athletes.map((a, i) => i ? a : { ...a, srpeLog: a.srpeLog.map(e => e.date === D ? { ...e, totalLoad: e.totalLoad + 300 } : e) });
  check('geçmiş kaydın düzenlenmesi önbelleğe takılmaz', near(A.monoWeek(A.monoCtx(t.days, ed, TK), 'act', null, W).days[0].v, m.days[0].v + 50));
  const enc = { [D]: { date: D, dayStatus: 'rest', sessions: [] }, [add(D, 1)]: { date: add(D, 1), sessions: [ses({ kind: 'match', planAU: 700 })] } };
  check('dinlenme onayı ve planlanan AU bulut biçiminde kaybolmaz', JSON.stringify(A.smDec(JSON.parse(JSON.stringify(A.smEnc(enc))))) === JSON.stringify(enc));
  const before = JSON.stringify(t); wk(t, 'plan', null); wk(t, 'act', one); rep(t, 'week', W, add(W, 6));
  check('hesaplar veriyi değiştirmez', JSON.stringify(t) === before);
  const other = mkTeam(2); other.athletes.forEach(a => { a.srpeLog = a.srpeLog.map(e => ({ ...e, totalLoad: e.totalLoad * 2 })); });
  const o1 = wk(other, 'act', null); check('takım değişince değerler karışmaz', !near(o1.total, m.total) && near(wk(t, 'act', null).total, m.total));

  group('Dil');
  A.setLang('en');
  const en = [A.monoF2(1.234), A.monoStatusText('incomplete')]; A.setLang('tr');
  check('TR/EN biçim ve metin', en[0] === '1.23' && A.monoF2(1.234) === '1,23' && en[1] !== A.monoStatusText('incomplete'), en);

  group('Başarım');
  const big = mkTeam(60); let t0 = process.hrtime.bigint();
  const bc = A.monoCtx(big.days, big.athletes, TK); for (let i = 0; i < 12; i++) A.monoWeek(bc, 'act', null, add(W, -7 * i)); big.athletes.forEach(a => A.monoWeek(bc, 'act', a, W));
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  check(`60 sporcu, 12 hafta + sporcu tablosu: ${ms.toFixed(0)} ms (< 1500)`, ms < 1500);
};
