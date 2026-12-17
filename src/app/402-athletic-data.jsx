/* Read-only adapter. The first metric is the fixed representative, never a weighted score. */
const AP_METHOD = '1.0';
const AP_GROUPS = ['Kuvvet', 'Güç ve Pliometrik Kapasite', 'Çok Yönlü Hız', 'Kondisyon', 'Hareket Kapasitesi'];
const AP_CAPS = [
  [
    ['base', 'Temel kuvvet'],
    ['max', 'Maksimal kuvvet', 'sq bp tbdl'],
    ['relative', 'Relatif kuvvet', 'sqRel bpRel tbdlRel'],
    ['ecc', 'Eksantrik kuvvet'],
    ['iso', 'İzometrik kuvvet'],
    ['endurance', 'Kuvvet dayanıklılığı', 'pu cphR cphL spkR spkL'],
    ['size', 'Hipertrofi'],
  ],
  [
    ['power', 'Patlayıcı kuvvet', 'sj'],
    ['reactive_strength', 'Reaktif kuvvet', 'dj'],
    ['vertical', 'Dikey patlayıcı performans', 'cmj vj'],
    ['horizontal', 'Yatay patlayıcı performans', 'hj'],
    ['single', 'Tek taraflı patlayıcı performans', 'lcjR lcjL'],
  ],
  [
    ['acceleration', 'Akselerasyon', 'acc10 acc5 sp20 spv5 spv10 spv20'],
    ['max_velocity', 'Maksimal hız'],
    ['deceleration', 'Deselerasyon'],
    ['change_of_direction', 'Yön değiştirme', 'tTest f505 f505R f505L lane crun crunL crunR'],
    ['agility', 'Reaktif çeviklik'],
    ['lateral', 'Lateral hız'],
  ],
  [
    ['aerobic_capacity', 'Aerobik kapasite', 'shut'],
    ['anaerobic_capacity', 'Anaerobik kapasite'],
    ['repeat_sprint_ability', 'Tekrarlı sprint kapasitesi'],
    ['intermittent', 'Yüksek yoğunluklu efor dayanıklılığı', 'vift'],
  ],
  [
    ['mobility', 'Mobilite', 'adfR adfL hirR hirL herR herL tspR tspL aslrR aslrL'],
    ['stability', 'Stabilite'],
    ['motor', 'Motor kontrol', 'ohs fms'],
    ['balance', 'Denge', 'ybR ybL'],
    ['coordination', 'Koordinasyon'],
    ['landing', 'İniş mekaniği'],
    ['asym', 'Fonksiyonel asimetri', 'lcjD adfD htD tspD ybD f505D crunD cphD spkD'],
  ],
].flatMap((rows, g) =>
  rows.map(([id, name, keys]) => ({ id, name, group: AP_GROUPS[g], metrics: keys ? keys.split(' ') : [] }))
);
const AP_HI = 'HIGHER_IS_BETTER',
  AP_LO = 'LOWER_IS_BETTER',
  AP_DESC = 'DESCRIPTIVE_ONLY',
  AP_RANGE = 'TARGET_RANGE';
const apSign = (d) => (d === AP_HI ? 1 : d === AP_LO ? -1 : 0);
const apNumber = (x) =>
  typeof x === 'number' || (typeof x === 'string' && x.trim()) ? (Number.isFinite(+x) ? +x : null) : null;
const apDate = (d) =>
  typeof d === 'string' &&
  /^\d{4}-\d\d-\d\d$/.test(d) &&
  Number.isFinite(Date.parse(d)) &&
  new Date(d).toISOString().slice(0, 10) === d;
const apDays = (a, b) => (Date.parse(b) - Date.parse(a)) / 86400000;
const AP_ROLES = { height: 'Drop Jump yüksekliği', contact: 'Yer temas süresi', landing: 'İniş asimetrisi' };
function apMetrics(custom, definitions = {}) {
  const extra = ['sqRel', 'bpRel', 'tbdlRel'].map((id) => ({
    id,
    tr: TEST_CAT_LABEL(CMP_METRIC_TEST[id]) + ' e1RM / kg',
    u: '×',
    dir: 'hi',
    get: (t) => strCalc(t, CMP_METRIC_TEST[id], t.weight).rel,
  }));
  extra.push({
    id: 'fms',
    tr: 'FMS',
    u: '/21',
    get: (t) => {
      const f = fmsCalc(t.fms);
      return f.n === 7 ? f.total : null;
    },
  });
  return [...cmpMetrics(custom), ...extra].map((m) => {
    const cap = AP_CAPS.find((c) => c.metrics.includes(m.id));
    const test = CMP_METRIC_TEST[m.id] || m.id.replace(/^ct_/, '');
    if (m.g === 'cust') {
      const def = definitions[m.id] || {};
      const capacity = AP_CAPS.find((c) => c.id === def.capacity);
      const neutral =
        ['mobility', 'balance', 'motor', 'asym'].includes(capacity?.id) ||
        ['contact', 'landing'].includes(def.role);
      return {
        ...m,
        test,
        cap: capacity,
        role: def.role,
        u: def.unit || '',
        direction: neutral || !def.unit ? AP_DESC : def.direction || AP_DESC,
      };
    }
    // Legacy shuttleRun is labelled both seconds and VO2max. Do not pool or rank.
    const direction =
      m.id === 'bodyFat'
        ? AP_RANGE
        : !cap || ['mobility', 'motor', 'balance', 'asym'].includes(cap.id) || m.id === 'shut'
          ? AP_DESC
          : m.dir === 'hi'
            ? AP_HI
            : m.dir === 'lo'
              ? AP_LO
              : AP_DESC;
    return { ...m, test, cap, direction, u: m.id === 'shut' ? 'birim belirsiz' : m.u || '' };
  });
}
function apRecords(a, end) {
  return (a.tests || [])
    .filter((t) => t && apDate(t.date) && t.date <= end)
    .map((t) => {
      const meta = a.athletic?.sessions?.[t.id] || {};
      const protocol = [
        meta.protocol || t.protocol,
        meta.version || t.protocolVersion,
        meta.device || t.device,
        meta.conditions || t.conditions,
      ].map((x) => String(x || '').trim());
      const age = apDate(a.dateOfBirth) ? phvAgeAt(a.dateOfBirth, t.date) : null;
      const offset =
        age != null &&
        age >= PHV_AGE_MIN &&
        age <= PHV_AGE_MAX &&
        [t.height, t.weight, t.sittingHeight].every((x) => apNumber(x) > 0)
          ? phvOffset(a.sex, age, +t.height, +t.weight, +t.sittingHeight)
          : null;
      return {
        t,
        date: t.date,
        age,
        dob: a.dateOfBirth,
        category: meta.category || t.ageCategory || a.ageCategory,
        sex: a.sex,
        maturity:
          meta.maturity || t.maturity || a.maturity || (Number.isFinite(offset) ? phvStatus(offset).id : null),
        protocol,
        key: JSON.stringify(protocol),
        battery: expandBattery(t.battery),
        valid: t.valid !== false && !t.invalid && meta.valid !== 'no',
      };
    })
    .sort((a, b) => a.date.localeCompare(b.date));
}
function apSeries(records, m) {
  const good = [],
    bad = [];
  for (const r of records) {
    if (
      Array.isArray(r.battery) &&
      !r.battery.includes(m.test) &&
      !(m.id === 'fms' && FMS_PART_IDS.every((k) => r.battery.includes(k)))
    )
      continue;
    let v;
    try {
      v = m.get(r.t);
    } catch {
      bad.push(r);
      continue;
    }
    if (v == null) continue;
    if (m.g === 'cust' && apNumber(r.t.custom?.[m.test]) == null) continue;
    if (
      !r.valid ||
      typeof r.t[m.test] === 'boolean' ||
      (typeof r.t[m.test] === 'string' && !r.t[m.test].trim()) ||
      !Number.isFinite(v) ||
      (apSign(m.direction) && (v < 0 || (v === 0 && m.u === 's'))) ||
      r.t.invalidMetrics?.includes(m.id)
    )
      bad.push(r);
    else good.push({ ...r, v });
  }
  return { good, bad };
}
function apPeers(teams, ath, teamId, filter) {
  return teams.flatMap((team) =>
    (team.athletes || [])
      .filter((a) => {
        if (!a.id || a.id === ath.id) return false;
        switch (filter.group) {
          case 'club':
            return true;
          case 'age':
            return !!ath.ageCategory && a.ageCategory === ath.ageCategory;
          case 'position':
            return !!ath.position && !!a.position && posGroupOf(a.position) === posGroupOf(ath.position);
          case 'custom':
            return filter.members.includes(a.id);
          default:
            return team.id === teamId;
        }
      })
      .map((a) => ({ a, teamId: team.id, records: apRecords(a, filter.to) }))
  );
}
// Include the subject once in a current group. Historical cohorts use only their own dates.
function apSample(peers, own, m, f, days) {
  const map = new Map();
  if (!own || !apSign(m.direction)) return [];
  for (const peer of peers) {
    const peerDef = peer.a.athletic?.definitions?.[m.id];
    if (m.g === 'cust' && (peerDef?.unit !== m.u || peerDef?.direction !== m.direction)) continue;
    const r = apSeries(peer.records, m)
      .good.filter((x) => {
        if (x.date < f.from || x.date > f.to || (days && apDays(x.date, f.to) > days) || x.key !== own.key)
          return false;
        if (!x.protocol.every(Boolean) && !f.verified) return false;
        if (x.sex !== own.sex || (!x.sex && !f.verified) || x.category !== own.category) return false;
        if (x.age != null && own.age != null && !x.category) {
          const ageAt = (r) => +r.date.slice(0, 4) - +r.dob.slice(0, 4) - Number(r.date.slice(5) < r.dob.slice(5));
          if (ageAt(x) !== ageAt(own)) return false;
        }
        if (!x.category && (x.age == null || own.age == null) && !f.verified) return false;
        return !x.maturity || !own.maturity || x.maturity === own.maturity;
      })
      .at(-1);
    if (r && (!map.has(peer.a.id) || map.get(peer.a.id).date < r.date))
      map.set(peer.a.id, { ...r, athlete: peer.a.id, team: peer.teamId });
  }
  return [...map.values()];
}
