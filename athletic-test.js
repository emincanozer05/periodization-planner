// No browser, credentials or store. Run the same pure functions as the dashboard.
const assert = require('node:assert/strict'),
  fs = require('node:fs');
const source = fs
  .readdirSync('src/app')
  .filter((x) => /^40[23]-/.test(x))
  .sort()
  .map((x) => fs.readFileSync('src/app/' + x, 'utf8'))
  .join('\n');
const check = (code) =>
  Function(
    'assert',
    'expandBattery',
    'phvAgeAt',
    source + '\n' + code
  )(
    assert,
    (b) => b,
    () => 14
  );
check(`
assert.equal(new Set(AP_CAPS.map(x=>x.id)).size,29);
const m={test:'cmj',id:'cmj',get:t=>t.cmj,direction:AP_HI};
const t={date:'2026-02-01',cmj:32,protocol:'A',protocolVersion:'1',device:'D',conditions:'C'};
const a={sex:'F',ageCategory:'U15',tests:[t,{...t,date:'2026-02-02',cmj:36},{...t,valid:false},{...t,battery:['ohs']},{...t,date:'2026-02-30'}]};
const before=JSON.stringify(a), records=apRecords(a,'2026-03-01'), s=apSeries(records,m);
assert.equal(s.good.length,2);assert.equal(s.bad.length,1);
const peer={a:{id:'a'},records},f={from:'',to:'2026-03-01'};
const group=apSample([peer,peer],s.good[0],m,f);
assert.equal(group.length,1);assert.equal(group[0].v,36);
for(const patch of [{key:'different'},{category:'U16'},{sex:'M'}])assert.equal(apSample([peer],{...s.good[0],...patch},m,f).length,0);
assert.equal(apSample([peer],s.good[0],m,f,3).length,0);
assert.equal(JSON.stringify(a),before);
`);
console.log('OK • catalog, dates, battery, eligibility, deduplication, immutability');
check(`
for(const x of [null,undefined,'',' ',false,Infinity,NaN])assert.equal(apNumber(x),null);
for(const n of [0,1,4])assert.equal(apRank(1,Array(n).fill(1),AP_HI),null);
assert.equal(apRank(1,[1,1,1,1,1],AP_HI),50);
for(const [d,p] of [[AP_HI,20],[AP_LO,80],[AP_DESC,null],[AP_RANGE,null]])assert.equal(apRank(2,[2,2,3,4,5],d),p);
assert.deepEqual([9,10,25,75,90].map(apClass),['Çok düşük','Düşük','Orta','Yüksek','Çok yüksek']);
assert.equal(apStats([1,2,3,4,5])['P50 (medyan)'],3);
assert.equal(apChange(2,0,AP_HI),null);
assert.equal(apChange(8,10,AP_LO),20);
assert.equal(apChange(8,10,AP_HI),-20);
assert.equal(apChange(8,10,AP_DESC),-2);
assert.equal(apReliability(-3,{sem:1,swc:4},AP_HI).reliable,-1);
assert.equal(apReliability(-3,{sem:1,swc:4},AP_LO).important,false);
assert.equal(apReliability(2,{mdc:2,swc:1},AP_HI).reliable,0);
assert.equal(apReliability(2,{},AP_HI).reliable,null);
for(const [v,p] of [[38,60],[30,-20],[44,120]])assert.equal(apProgress(v,{start:32,target:42},AP_HI).pct,p);
assert.equal(apProgress(8,{start:10,target:6},AP_LO).pct,50);
assert.equal(apProgress(8,{start:10,target:6},AP_HI).pct,undefined);
assert.equal(apProgress(8,{start:6,target:6},AP_LO).pct,undefined);
assert.equal(apProgress(8,{mode:'hold',target:6,upper:9},AP_RANGE).inside,true);
`);
console.log('OK • ranks, direction, boundaries, reliability, progress');
check(`
const t={date:'2026-01-01'},cur={t,date:t.date},r={id:'cmj',cur,v:30,p:15,usable:true,rel:{reliable:null},direction:AP_HI};
const c={id:'vertical',metrics:['cmj'],r};
const e=apEvidence([c],[r,{...r,id:'sj',p:75}],[],t.date);
assert.equal(e.signals.length,1);assert.equal(e.pairs[0].gap,-60);
const missing=apEvidence([{...c,r:null}],[],[],t.date);
assert.equal(missing.signals.length,0);assert.equal(missing.missing.length,1);
assert.equal(apEvidence([{...c,r:{...r,p:null}}],[],[],t.date).signals.length,0);
assert.equal(apEvidence([c],[r,{...r,id:'sj',cur:{...cur,t:{}}}],[],t.date).pairs.length,0);
`);
console.log('OK • evidence, missing data, same-session pairs');
check(`
const ATP_QUALITIES=[{id:'mobility'}],ATP_HIGH_MAX=5,ATP_LEGACY_ALIAS={},atpRead=a=>({qualities:a.trainingProfile?.qualities||{}});
const a={id:'x',tests:[{cmj:30}],trainingProfile:{untouched:'yes',qualities:{mobility:{priority:'medium'}}}};
const before=JSON.stringify(a),change={cap:'mobility',level:'high',status:'active'};
const b={...a,...apRevise(a,[change],'2026-01-02')};
assert.equal(b.trainingProfile.qualities.mobility.priority,'high');
assert.equal(b.athletic.history[0].level,'medium');
const c={...b,...apRevise(b,[{...change,status:'archive'}],'2026-01-04')};
assert.equal(apDecisions(c)[0].status,'archive');
assert.equal(c.trainingProfile.untouched,'yes');
assert.equal(JSON.stringify(a),before);
assert.deepEqual(apRevise(a,Array.from({length:6},(_,i)=>({...change,cap:'z'+i})),'2026-01-02'),{});
`);
console.log('OK • approved changes, archive, high limit, source integrity');
check(`
const m={test:'cmj',id:'cmj',get:t=>t.cmj,direction:AP_HI};
const team={id:'A',athletes:Array.from({length:8},(_,i)=>({id:String(i),sex:'M',ageCategory:'U18',tests:[1,2,3].map(j=>({id:i+'-'+j,date:'2026-03-0'+j,cmj:i+j}))}))};
const ath=team.athletes[1],original=JSON.stringify(team);
const f={end:'2026-03-04',from:'2026-03-01',to:'2026-03-04',group:'team',season:'2026-03-02',day:'2026-03-01',start:'2026-03-01',until:'2026-03-02',members:[]};
const view=(p={},a=ath)=>apBuild(a,[team],'A',[m],{...f,...p})[0];
assert.equal(view().p,null);assert.equal(view().change,null);
assert.equal(view({verified:true}).p,18.75);
assert.equal(view({verified:true,group:'custom'}).sample.length,1);
assert.equal(view({verified:true,group:'past',to:'2026-03-02'}).sample.length,7);
for(const [base,value] of Object.entries({prev:3,first:2,season:3,day:2,mean:2.5,best:4}))assert.equal(view({verified:true,base}).base,value);
assert.equal(view({verified:true,end:'2026-04-01'},{...ath,athletic:{settings:{cmj:{days:'5'}}}}).usable,false);
assert.equal(view({verified:true},{...ath,tests:[]}).v,undefined);
assert.equal(JSON.stringify(team),original);
`);
console.log('OK • six baselines, custom/historical cohorts, protocol and expiry');
const map = fs.readFileSync('src/app/468-store-map.jsx', 'utf8');
const { smToDocs, smFromDocs, smCheckDocs } = Function(
  map.slice(map.indexOf('/* <store-map>'), map.indexOf('/* </store-map> */')) +
    ';return {smToDocs,smFromDocs,smCheckDocs}'
)();
const athlete = {
  id: 'a',
  tests: [{ id: 't', cmj: 31 }],
  trainingProfile: { qualities: { mobility: { priority: 'low' } } },
  athletic: {
    method: '1.0',
    priorities: [{ cap: 'mobility', level: 'low', status: 'active' }],
    reports: [{ id: 'r', results: [{ id: 'cmj', stats: { N: 8 }, p: 20 }] }],
  },
};
const sample = { teams: [{ id: 'T', athletes: [athlete] }] };
const docs = smToDocs(sample);
assert.deepEqual(smCheckDocs(docs).issues, []);
assert.deepEqual(smFromDocs(docs).teams[0].athletes[0], athlete);
console.log('OK • CoachOS store round trip');
