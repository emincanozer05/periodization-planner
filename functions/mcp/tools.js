/* ═══════════════════════════════════════════════════════════════════════════
   CLAUDE DUET BAĞLANTISI — araçlar (MCP tools)

   Az sayıda, GENEL araç. Her biri koçun verisini uygulamanın kurduğu biçimde
   (data.js) okur ve olduğu gibi döndürür; alan listesi tutulmaz. Uygulamaya yeni bir
   alan eklenince (wellness formuna yeni soru, sporcuya yeni bilgi) araçların
   yanıtında kendiliğinden görünür. Bütünüyle yeni bir modül de get_overview'un
   alan listesinde çıkar ve get_record ile okunur; ona özel araç yazmak isteğe bağlı.

   Yük Panosu'nun sayıları (7 günlük yük, ACWR, bölge, monotoni, risk) uygulamanın
   KENDİ fonksiyonlarıyla hesaplanır (applib.js, src/app/080'den üretiliyor):
   Claude'un söylediği ACWR ile ekrandaki aynı.

   Hepsi salt okunur. Yazan araç yok.
   ═══════════════════════════════════════════════════════════════════════════ */
const lib = require('../import/applib');

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const LOG_KEYS = { srpe: 'srpeLog', wellness: 'wellness', night: 'nightLog', lift: 'liftLog' };
const LOG_FIELDS = Object.values(LOG_KEYS);
const MAX_TEXT = 180000;
const DAY = 86400000;

class ToolError extends Error {}

/* ── yardımcılar ──────────────────────────────────────────────────────────── */
const istDate = ms => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
const shift = (iso, n) => new Date(Date.parse(iso + 'T12:00:00Z') + n * DAY).toISOString().slice(0, 10);
const r2 = v => (typeof v === 'number' && isFinite(v) ? Math.round(v * 100) / 100 : v);

/* Gömülü medya (fotoğraf, PDF) ve çok uzun yazılar yanıtı şişirmesin. */
function slim(v, depth) {
  const d = depth || 0;
  if (typeof v === 'string') {
    if (/^data:[a-z]+\/[a-z0-9.+-]+;base64,/i.test(v)) return '[gömülü medya]';
    return v.length > 4000 ? v.slice(0, 4000) + '…[kısaltıldı]' : v;
  }
  if (!v || typeof v !== 'object') return v;
  if (d > 12) return '[çok derin]';
  if (Array.isArray(v)) return v.map(x => slim(x, d + 1));
  const o = {};
  for (const k in v) o[k] = slim(v[k], d + 1);
  return o;
}

function shapeOf(v) {
  if (Array.isArray(v)) return 'liste(' + v.length + ')';
  if (v && typeof v === 'object') return 'nesne(' + Object.keys(v).length + ' alan)';
  return v === null ? 'boş' : typeof v;
}

const teamName = t => t.name || (t.setup && t.setup.teamName) || t.teamName || t.id;
const teamsOf = data => (Array.isArray(data.teams) ? data.teams : []).filter(t => t && typeof t === 'object');

function pickTeams(data, teamId) {
  const all = teamsOf(data);
  if (teamId == null || teamId === '') return all;
  const want = lib.NORM(String(teamId));
  const t = all.find(x => String(x.id) === String(teamId)) || all.find(x => lib.NORM(String(teamName(x))) === want);
  if (!t) throw new ToolError('Takım bulunamadı: ' + teamId + '. Takımlar: ' + all.map(x => x.id + ' (' + teamName(x) + ')').join(', '));
  return [t];
}

/* Sporcu: kimlik ya da ad (büyük-küçük harf ve Türkçe harf farkı gözetmeden). */
function findAthlete(data, athlete, teamId) {
  const teams = pickTeams(data, teamId);
  const key = String(athlete || '');
  const want = lib.NORM(key);
  const hits = [];
  teams.forEach(t => (t.athletes || []).forEach(a => {
    if (String(a.id) === key) hits.unshift({ team: t, a, exact: true });
    else if (want && lib.NORM(String(a.name || '')) === want) hits.push({ team: t, a });
  }));
  if (!hits.length) {
    const near = [];
    teams.forEach(t => (t.athletes || []).forEach(a => { if (want && lib.NORM(String(a.name || '')).includes(want)) near.push(a.name + ' (' + a.id + ')'); }));
    throw new ToolError('Sporcu bulunamadı: ' + athlete + (near.length ? '. Benzer: ' + near.slice(0, 8).join(', ') : '. list_athletes ile kimlikleri görebilirsin.'));
  }
  if (!hits[0].exact && hits.length > 1) throw new ToolError('Bu adla birden çok sporcu var; kimlikle sor: ' + hits.map(h => h.a.id + ' / ' + teamName(h.team)).join(', '));
  return hits[0];
}

function range(args, today, back, fwd) {
  let from = ISO.test(String(args.from || '')) ? args.from : shift(today, -back);
  let to = ISO.test(String(args.to || '')) ? args.to : shift(today, fwd || 0);
  if (from > to) [from, to] = [to, from];
  const span = (Date.parse(to) - Date.parse(from)) / DAY;
  if (span > 366) throw new ToolError('Aralık en fazla 366 gün olabilir.');
  return { from, to };
}

const inRange = (d, r) => typeof d === 'string' && d.slice(0, 10) >= r.from && d.slice(0, 10) <= r.to;

function scalars(a) {
  const o = {};
  for (const k in a) {
    const v = a[k];
    if (v == null || typeof v === 'object') continue;
    if (k === 'photo' || (typeof v === 'string' && v.startsWith('data:'))) continue;
    o[k] = typeof v === 'string' && v.length > 300 ? v.slice(0, 300) + '…' : v;
  }
  return o;
}

/* Wellness satırına uygulamanın kendi hesabı eklenir: readiness (uyku, yorgunluk, ağrı ortalaması), yorgunluk, ağrı bölgeleri. */
function wellRow(w) {
  const pain = w && w.painMap && typeof w.painMap === 'object' ? lib.painEntries(w.painMap) : null;
  return Object.assign({}, slim(w), {
    _hesap: { readiness: lib.wellReadiness(w), yorgunluk: lib.wellFatigue(w), agri: pain && pain.length ? pain : undefined },
  });
}

function loadRow(a, ref, mctx) {
  const w = lib.athLoadWindows(a, ref);
  const has = w.ch > 0;
  const acwr = lib.athACWR(a, ref);
  const daily7 = lib.athTrend(a, ref, 7);
  /* Uygulamanın kayan 7 günlük monotonisi: son TAMAMLANMIŞ yedi gün, sporcunun kendi 12 haftalık referansı.
     Yükü bilinmeyen gün varsa null döner; eksik gün 0 sayılmaz. */
  const m = lib.monoRolling(mctx, a, ref), mr = m.ref.mono;
  const lastWell = (a.wellness || []).filter(x => x && x.date && x.date <= ref).sort((x, y) => x.date.localeCompare(y.date)).pop() || null;
  return {
    id: a.id, name: a.name || '', position: a.position || null,
    load7: lib.athLoadSum(a, shift(ref, -6), ref),
    daily7: daily7,
    weekly4: [3, 2, 1, 0].map(i => lib.athLoadSum(a, shift(ref, -i * 7 - 6), shift(ref, -i * 7))),
    acwr: has ? r2(acwr) : null,
    zone: lib.acwrZoneOf(acwr, has).t,
    monotony7: r2(m.monotony), strain7: m.strain == null ? null : Math.round(m.strain),
    monotonyStatus: m.status, monotonyMissingDays: m.missingDays, monotonyZ: m.cls.mono.key === 'none' ? null : r2(m.cls.mono.z), monotonyClass: m.cls.mono.key,
    monotonyReference: { validWeeks: mr.n, of: lib.MONO_CFG.refWeeks, mean: r2(mr.mean), low: r2(mr.lo), high: r2(mr.hi) },
    lastReadiness: lib.athWellnessVal(a, 'readiness', ref),
    lastWellness: lastWell ? wellRow(lastWell) : null,
  };
}

/* ── araç tanımları ───────────────────────────────────────────────────────── */
const teamArg = { team_id: { type: 'string', description: 'Takım kimliği ya da adı. Boş bırakılırsa bütün takımlar.' } };
const athArg = { athlete: { type: 'string', description: 'Sporcu kimliği ya da tam adı.' } };
const dateArgs = {
  from: { type: 'string', description: 'Başlangıç günü, YYYY-MM-DD (İstanbul saati).' },
  to: { type: 'string', description: 'Bitiş günü, YYYY-MM-DD (dahil).' },
};

const TOOLS = [
  {
    name: 'get_overview',
    title: 'Atletron özeti',
    description: 'Start here. Returns today\'s date (Europe/Istanbul), the coach\'s teams with their athlete counts, and every field name that currently exists in the data (workspace, team, athlete and log-entry level) with its shape. Atletron changes often: use this list to discover new fields or modules, then read them with get_record.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    run(ctx) {
      const { data } = ctx;
      const teams = teamsOf(data);
      const fieldsOf = list => {
        const m = {};
        list.forEach(o => { if (o && typeof o === 'object') for (const k in o) if (!(k in m)) m[k] = shapeOf(o[k]); });
        return m;
      };
      const aths = [].concat(...teams.map(t => t.athletes || []));
      const logFields = {};
      LOG_FIELDS.forEach(f => { logFields[f] = Object.keys(fieldsOf([].concat(...aths.map(a => (a[f] || []).slice(-50))))); });
      const ws = {};
      for (const k in data) if (k !== 'teams') ws[k] = shapeOf(data[k]);
      return {
        today: ctx.today, source: ctx.source, readAt: ctx.readAt,
        teams: teams.map(t => ({ id: t.id, name: teamName(t), athletes: (t.athletes || []).length, activeSeasonId: t.activeSeasonId || null, seasons: (t.seasons || []).map(s => ({ id: s.id, name: s.name || s.label || null })) })),
        fields: { workspace: ws, team: fieldsOf(teams), athlete: fieldsOf(aths), logEntry: logFields },
      };
    },
  },
  {
    name: 'list_athletes',
    title: 'Sporcular',
    description: 'Roster of one team (or all teams): each athlete\'s id, name and every simple profile field (position, birth date, height, notes…), plus the names and sizes of their larger records (tests, injuries, logs, programs).',
    inputSchema: { type: 'object', properties: Object.assign({}, teamArg), additionalProperties: false },
    run(ctx, args) {
      return pickTeams(ctx.data, args.team_id).map(t => ({
        team: { id: t.id, name: teamName(t) },
        athletes: (t.athletes || []).map(a => {
          const big = {};
          for (const k in a) if (a[k] && typeof a[k] === 'object') big[k] = shapeOf(a[k]);
          return Object.assign(scalars(a), { _records: big });
        }),
      }));
    },
  },
  {
    name: 'get_athlete',
    title: 'Sporcu kaydı',
    description: 'One athlete\'s full record: profile, tests, measurements, injuries, programs and any other field Atletron stores, plus their sRPE, wellness, night and lift logs for the last `log_days` days (wellness rows carry `_hesap`: readiness, fatigue and pain regions computed the same way the app does). The day-by-day calendar is left out; use get_calendar for it. Pass `fields` to return only some fields.',
    inputSchema: {
      type: 'object',
      properties: Object.assign({}, athArg, teamArg, {
        fields: { type: 'array', items: { type: 'string' }, description: 'Yalnızca bu alanlar (ör. ["tests","injuries"]).' },
        log_days: { type: 'integer', minimum: 0, maximum: 366, description: 'Günlüklerin kaç günü (varsayılan 28; 0 = günlükler hariç).' },
      }),
      required: ['athlete'], additionalProperties: false,
    },
    run(ctx, args) {
      const { team, a } = findAthlete(ctx.data, args.athlete, args.team_id);
      const n = args.log_days == null ? 28 : Math.max(0, Math.min(366, Number(args.log_days) || 0));
      const r = { from: shift(ctx.today, -(n - 1)), to: ctx.today };
      const out = { team: { id: team.id, name: teamName(team) } };
      const want = Array.isArray(args.fields) && args.fields.length ? new Set(args.fields) : null;
      for (const k in a) {
        if (k === 'days') continue;
        if (want && !want.has(k) && k !== 'id' && k !== 'name') continue;
        if (LOG_FIELDS.includes(k)) {
          if (!n) continue;
          const rows = (Array.isArray(a[k]) ? a[k] : []).filter(e => e && inRange(e.date, r));
          out[k] = k === 'wellness' ? rows.map(wellRow) : rows.map(x => slim(x));
          continue;
        }
        out[k] = slim(a[k]);
      }
      return out;
    },
  },
  {
    name: 'get_monitoring',
    title: 'İzleme verisi',
    description: 'Daily monitoring entries for a date range: sRPE (session RPE × minutes), wellness check-ins (sleep, fatigue, soreness, mood, pain map… with `_hesap.readiness` computed by the app\'s formula), night/sleep logs and lift logs. Defaults to the last 7 days, the whole team. Use it to see who filled in the forms, who reports pain and how readiness moves.',
    inputSchema: {
      type: 'object',
      properties: Object.assign({}, teamArg, athArg, dateArgs, {
        kinds: { type: 'array', items: { type: 'string', enum: Object.keys(LOG_KEYS) }, description: 'Varsayılan: hepsi.' },
      }),
      additionalProperties: false,
    },
    run(ctx, args) {
      const r = range(args, ctx.today, 6);
      const kinds = Array.isArray(args.kinds) && args.kinds.length ? args.kinds.filter(k => LOG_KEYS[k]) : Object.keys(LOG_KEYS);
      const list = args.athlete ? [findAthlete(ctx.data, args.athlete, args.team_id)] :
        [].concat(...pickTeams(ctx.data, args.team_id).map(t => (t.athletes || []).map(a => ({ team: t, a }))));
      return {
        from: r.from, to: r.to,
        athletes: list.map(({ team, a }) => {
          const o = { id: a.id, name: a.name || '', team: team.id };
          kinds.forEach(k => {
            const rows = (Array.isArray(a[LOG_KEYS[k]]) ? a[LOG_KEYS[k]] : []).filter(e => e && inRange(e.date, r));
            o[k] = k === 'wellness' ? rows.map(wellRow) : rows.map(x => slim(x));
          });
          return o;
        }),
      };
    },
  },
  {
    name: 'get_load_board',
    title: 'Yük Panosu',
    description: 'The Athlete Load Board for a reference day (default today), computed with the app\'s own code: 7-day load (AU), the 7 daily loads, the last 4 weekly loads, ACWR (last 7 days ÷ weekly mean of the last 28 days, rest days count as 0, shortened only at a true cold start), its zone (Low <0.8, Optimal 0.8–1.3, Caution 1.3–1.5, High risk >1.5, "No data"), monotony and strain of the last 7 completed days (null when any day\'s load is unknown; missing days are never counted as 0) with the athlete\'s own 12-week reference, Z-score and class, latest readiness and latest wellness row. `risks` lists the app\'s automatic flags (ACWR >1.5, monotony at least 1 SD above the athlete\'s own reference with 8+ valid weeks, readiness ≤2). Monotony has no fixed threshold and is not an injury-risk score.',
    inputSchema: {
      type: 'object',
      properties: Object.assign({}, teamArg, { date: { type: 'string', description: 'Referans gün, YYYY-MM-DD. Varsayılan bugün.' } }),
      additionalProperties: false,
    },
    run(ctx, args) {
      const ref = ISO.test(String(args.date || '')) ? args.date : ctx.today;
      return pickTeams(ctx.data, args.team_id).map(t => ({
        team: { id: t.id, name: teamName(t) }, date: ref,
        athletes: (t.athletes || []).map(a => loadRow(a, ref, lib.monoCtx(t.days, t.athletes, ctx.today))),
        risks: lib.getAthleteRisks(t, ref, ctx.today).map(x => Object.assign({}, x, { value: r2(x.value), mono: x.mono && { value: r2(x.mono.value), z: r2(x.mono.z), action: x.mono.action } })),
      }));
    },
  },
  {
    name: 'get_calendar',
    title: 'Takvim ve seanslar',
    description: 'Planned and completed sessions in a date range (default today and the next 7 days): the team calendar, or one athlete\'s own calendar when `athlete` is given. Each day carries its sessions with every field the app stores (type, focus, blocks, exercises, duration, sRPE/AU, assigned athletes…).',
    inputSchema: { type: 'object', properties: Object.assign({}, teamArg, athArg, dateArgs), additionalProperties: false },
    run(ctx, args) {
      const r = range(args, ctx.today, 0, 7);
      if ((Date.parse(r.to) - Date.parse(r.from)) / DAY > 62) throw new ToolError('Takvim için aralık en fazla 62 gün.');
      const pickDays = days => {
        const o = {};
        Object.keys(days || {}).filter(k => inRange(k, r)).sort().forEach(k => { o[k] = slim(days[k]); });
        return o;
      };
      if (args.athlete) {
        const { team, a } = findAthlete(ctx.data, args.athlete, args.team_id);
        return { from: r.from, to: r.to, team: team.id, athlete: { id: a.id, name: a.name }, days: pickDays(a.days) };
      }
      return { from: r.from, to: r.to, teams: pickTeams(ctx.data, args.team_id).map(t => ({ id: t.id, name: teamName(t), days: pickDays(t.days) })) };
    },
  },
  {
    name: 'get_polar_data',
    title: 'Polar verisi',
    description: 'Polar data of a team\'s connected athletes (or one athlete): sleep, Nightly Recharge (HRV, ANS charge), daily activity, training sessions with HR zones and cardio load, and daily HR (lowest HR of the day = resting HR). Default: the last 14 days.',
    inputSchema: {
      type: 'object',
      properties: Object.assign({}, teamArg, athArg, dateArgs, {
        kinds: { type: 'array', items: { type: 'string', enum: ['sleep', 'recharge', 'activity', 'exercises', 'hr'] } },
      }),
      additionalProperties: false,
    },
    async run(ctx, args) {
      if (!ctx.polar) throw new ToolError('Polar verisi bu kurulumda okunamıyor.');
      const r = range(args, ctx.today, 13);
      if ((Date.parse(r.to) - Date.parse(r.from)) / DAY > 92) throw new ToolError('Polar için aralık en fazla 92 gün.');
      let teams, athleteId = null;
      if (args.athlete) { const h = findAthlete(ctx.data, args.athlete, args.team_id); teams = [h.team]; athleteId = h.a.id; }
      else teams = pickTeams(ctx.data, args.team_id);
      const out = [];
      for (const t of teams) {
        const d = await ctx.polar({ teamId: t.id, athleteId, from: r.from, to: r.to, kinds: args.kinds });
        out.push({ team: { id: t.id, name: teamName(t) }, from: d.from, to: d.to, athletes: d.athletes });
      }
      return out;
    },
  },
  {
    name: 'get_record',
    title: 'Herhangi bir kayıt',
    description: 'Reads any part of the coach\'s Atletron data by path, so new modules are reachable without a new tool. Each path step is an object key, or — inside a list — an item\'s id (or its 0-based index). Examples: [] (top level), ["exercises"], ["teams", "<teamId>", "athletes", "<athleteId>", "tests"], ["teams", "<teamId>", "setup"]. A value too large to return whole comes back as a list of its keys/items with their shapes; go one step deeper.',
    inputSchema: {
      type: 'object',
      properties: { path: { type: 'array', items: { type: 'string' }, description: 'Yol adımları.' } },
      required: ['path'], additionalProperties: false,
    },
    run(ctx, args) {
      let cur = ctx.data;
      const steps = Array.isArray(args.path) ? args.path.map(String) : [];
      steps.forEach((s, i) => {
        let next;
        if (Array.isArray(cur)) {
          next = cur.find(x => x && typeof x === 'object' && String(x.id) === s);
          if (next === undefined && /^\d+$/.test(s)) next = cur[Number(s)];
        } else if (cur && typeof cur === 'object' && Object.prototype.hasOwnProperty.call(cur, s)) next = cur[s];
        if (next === undefined) throw new ToolError('Yol bulunamadı: ' + steps.slice(0, i + 1).join(' / '));
        cur = next;
      });
      const value = slim(cur);
      if (JSON.stringify(value === undefined ? null : value).length <= MAX_TEXT - 2000) return { path: steps, value };
      const items = Array.isArray(cur)
        ? cur.map((x, i) => ({ step: x && typeof x === 'object' && x.id != null ? String(x.id) : String(i), name: x && x.name, shape: shapeOf(x) }))
        : Object.keys(cur).map(k => ({ step: k, shape: shapeOf(cur[k]) }));
      return { path: steps, tooLarge: true, note: 'Değer tek seferde dönmek için çok büyük; bir adım daha in.', items };
    },
  },
];

const BY_NAME = new Map(TOOLS.map(t => [t.name, t]));

function listTools() {
  return TOOLS.map(t => ({ name: t.name, title: t.title, description: t.description, inputSchema: t.inputSchema, annotations: { readOnlyHint: true, openWorldHint: false } }));
}

/* ctx: { data, source, readAt, today, polar? }. Döner: MCP CallToolResult. Hata da bir sonuçtur (isError). */
async function callTool(name, args, ctx) {
  const t = BY_NAME.get(name);
  if (!t) return { isError: true, content: [{ type: 'text', text: 'Bilinmeyen araç: ' + name }] };
  try {
    const res = await t.run(ctx, args && typeof args === 'object' ? args : {});
    let text = JSON.stringify(res);
    if (text.length > MAX_TEXT) text = text.slice(0, MAX_TEXT) + '\n…[yanıt kısaltıldı: aralığı daralt, tek takım ya da tek sporcu iste]';
    return { content: [{ type: 'text', text }] };
  } catch (e) {
    if (e instanceof ToolError) return { isError: true, content: [{ type: 'text', text: e.message }] };
    throw e;
  }
}

module.exports = { TOOLS, listTools, callTool, ToolError, istDate, slim };
