/* ÜRETİLMİŞ DOSYA — elle düzenleme. Kaynak: src/app (app/030-dates-language-factories.jsx, app/080-periods-weeks-load-monotony.jsx, app/090-rhr-team-sync-picker.jsx, app/350-athlete-detail-snapshot.jsx, app/430-staff-roster-backup.jsx, app/468-store-map.jsx, app/520-exercise-library-export.jsx, app/670-checkin-wellness-alerts-client.jsx, app/675-lift-log.jsx).
   Yeniden üret: node tools/applib.js (bkz. orada). CI: node tools/applib.js --check. */
/* eslint-disable */

// app/030-dates-language-factories.jsx
const pad=n=>String(n).padStart(2,'0');

// app/030-dates-language-factories.jsx
const fmt=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;

// app/030-dates-language-factories.jsx
const parseD=s=>{const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};

// app/030-dates-language-factories.jsx
const addD=(d,n)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x};

// app/030-dates-language-factories.jsx
const today=new Date();

// app/080-periods-weeks-load-monotony.jsx
function weekMono(loads){const a=loads.map(l=>l.load);const m=a.reduce((s,v)=>s+v,0)/a.length;if(m===0)return{mean:0,sd:0,monotony:0,strain:0,total:0};
  const sd=Math.sqrt(a.reduce((s,v)=>s+(v-m)**2,0)/a.length);const mono=sd===0?0:m/sd;const total=a.reduce((s,v)=>s+v,0);
  /* Strain = toplam × monotoni, monotoni ekranda yazıldığı gibi (iki ondalık): takvimin
     "3595 AU × 1.46 = 5249" kartı, Yük Takibi'nin Zorlanma kutusu, raporlar hep aynı sayı. */
  return{mean:m,sd,monotony:mono,strain:total*(Math.round(mono*100)/100),total};}

// app/080-periods-weeks-load-monotony.jsx
function loadWindows(loadAt,ref,first){const r=parseD(ref);let ac=0,ch=0,inWin=0;
  for(let i=0;i<28;i++){const v=loadAt(fmt(addD(r,-i)))||0;ch+=v;if(v>0)inWin=i+1;if(i<7)ac+=v;}
  /* Days of record up to ref, capped at the window. Without a known first day, the
     oldest load inside the window stands in for it. */
  const since=first&&first<=ref?Math.round((r-parseD(first))/864e5)+1:inWin;
  const hist=Math.min(28,Math.max(since,inWin));
  return{ac,ch,hist,weeks:Math.min(4,Math.max(1,hist/7))};}

// app/080-periods-weeks-load-monotony.jsx
function acwrFrom(loadAt,ref,first){const w=loadWindows(loadAt,ref,first);const c=w.ch/w.weeks;return c===0?0:w.ac/c;}

// app/080-periods-weeks-load-monotony.jsx
const _slotLoad=(e,k)=>Number(e[k+'Load'])||((Number(e[k+'RPE'])||0)*(Number(e[k+'Duration'])||0));

// app/080-periods-weeks-load-monotony.jsx
function athDayLoad(a,dk){let v=0;(a.srpeLog||[]).forEach(e=>{if(e.date!==dk)return;
  v+=Number(e.totalLoad)||(_slotLoad(e,'tp')+_slotLoad(e,'sc')+_slotLoad(e,'game'));});
  if(v===0){const ss=(((a.days||{})[dk]||{}).sessions)||[];
    ss.forEach(s=>{v+=Number(s.au)||((s.sRPE!==''&&s.sRPE!=null)?Number(s.sRPE)*Number(s.duration||0):0);});}
  return Math.round(v);}

// app/080-periods-weeks-load-monotony.jsx
function athLoadSum(a,from,to){let s=0,c=parseD(from);const e=parseD(to);while(c<=e){s+=athDayLoad(a,fmt(c));c=addD(c,1);}return s;}

// app/080-periods-weeks-load-monotony.jsx
function athTrend(a,ref,n){const r=parseD(ref),out=[];for(let i=n-1;i>=0;i--)out.push(athDayLoad(a,fmt(addD(r,-i))));return out;}

// app/080-periods-weeks-load-monotony.jsx
function athFirstLoad(a){let m=null;const see=k=>{if(k&&(m==null||k<m))m=k;};
  (a.srpeLog||[]).forEach(e=>{if(e.date&&(Number(e.totalLoad)||(_slotLoad(e,'tp')+_slotLoad(e,'sc')+_slotLoad(e,'game')))>0)see(e.date);});
  Object.entries(a.days||{}).forEach(([k,d])=>{if(((d&&d.sessions)||[]).some(s=>(Number(s.au)||((s.sRPE!==''&&s.sRPE!=null)?Number(s.sRPE)*Number(s.duration||0):0))>0))see(k);});
  return m;}

// app/080-periods-weeks-load-monotony.jsx
function athLoadWindows(a,ref){return loadWindows(k=>athDayLoad(a,k),ref,athFirstLoad(a));}

// app/080-periods-weeks-load-monotony.jsx
function athACWR(a,ref){return acwrFrom(k=>athDayLoad(a,k),ref,athFirstLoad(a));}

// app/080-periods-weeks-load-monotony.jsx
function athWellnessVal(a,field,ref){const ws=(a.wellness||[]).filter(w=>w.date&&w[field]!==''&&w[field]!=null&&(!ref||w.date<=ref))
  .sort((x,y)=>x.date.localeCompare(y.date));return ws.length?Number(ws[ws.length-1][field]):null;}

// app/080-periods-weeks-load-monotony.jsx
function acwrZoneOf(v,has=v!==0){return !has?{t:'No data',c:'var(--dim)',dot:'#5c626c'}
  :v>1.5?{t:'High risk',c:'#f43f5e',dot:'#f43f5e'}
  :(v>=0.8&&v<=1.3)?{t:'Optimal',c:'#2dd4a7',dot:'#2dd4a7'}
  :v<0.8?{t:'Low',c:'#f59e0b',dot:'#f59e0b'}
  :{t:'Caution',c:'#f59e0b',dot:'#f59e0b'};}

// app/080-periods-weeks-load-monotony.jsx
function getAthleteRisks(team,ref=fmt(today)){
  const out=[];
  (team.athletes||[]).forEach(a=>{
    const acwr=athACWR(a,ref);
    const mono=weekMono(athTrend(a,ref,7).map(v=>({load:v}))).monotony;
    const rd=athWellnessVal(a,'readiness',ref);
    const cand=[];
    if(acwr>1.5)cand.push({reason:'Yüksek ACWR',value:acwr,metric:'acwr',severity:acwr>1.8?'high':'medium'});
    if(mono>2)cand.push({reason:'Yüksek monotoni',value:mono,metric:'mono',severity:mono>2.5?'high':'medium'});
    if(rd!=null&&rd<=2)cand.push({reason:'Düşük readiness',value:rd,metric:'readiness',severity:'medium'});
    if(!cand.length)return;
    cand.sort((x,y)=>(x.severity==='high'?0:1)-(y.severity==='high'?0:1));
    out.push({athleteId:a.id,name:a.name||'—',...cand[0]});
  });
  return out.sort((x,y)=>(x.severity==='high'?0:1)-(y.severity==='high'?0:1));
}

// app/080-periods-weeks-load-monotony.jsx
function painEntries(map){
  return Object.entries(map||{}).map(([region,sev])=>({region,sev:Number(sev)||0}))
    // Severity 0 stays: the region was reported, only its grading was never asked. It
    // sorts last, after everything that carries one.
    .sort((a,b)=>b.sev-a.sev||a.region.localeCompare(b.region));
}

// app/080-periods-weeks-load-monotony.jsx
function painTagsFromMap(map){
  const out={};
  painEntries(map).forEach(({region,sev})=>{
    const t=(region+' ').toLowerCase();
    CONSTRAINT_TAGS.forEach(tag=>{
      if(tag.kw.some(k=>t.includes(k)))out[tag.id]=Math.max(out[tag.id]||0,sev);
    });
  });
  return Object.keys(out).length?out:null;
}

// app/090-rhr-team-sync-picker.jsx
function wellFatigue(w){
  const v=[recNum(w&&w.mentalFatigue),recNum(w&&w.physicalFatigue)].filter(x=>x!=null);
  if(v.length)return +(v.reduce((a,b)=>a+b,0)/v.length).toFixed(1);
  return recNum(w&&w.fatigue);
}

// app/090-rhr-team-sync-picker.jsx
function wellReadiness(w){
  if(!w)return null;
  const split=recNum(w.mentalFatigue)!=null||recNum(w.physicalFatigue)!=null;
  const keys=split?['sleep','mentalFatigue','physicalFatigue','soreness']:['sleep','fatigue','soreness'];
  const v=keys.map(k=>recNum(w[k])).filter(x=>x!=null);
  return v.length?+(v.reduce((a,b)=>a+b,0)/v.length).toFixed(1):null;
}

// app/350-athlete-detail-snapshot.jsx
function recNum(v){return v!==''&&v!=null&&!isNaN(Number(v))?Number(v):null;}

// app/430-staff-roster-backup.jsx
const NORM=s=>(s||'').toString()
  .replace(/[İIı]/g,'i').replace(/Ş/g,'ş').replace(/Ğ/g,'ğ')
  .replace(/Ü/g,'ü').replace(/Ö/g,'ö').replace(/Ç/g,'ç')
  .toLowerCase()
  .replace(/ş/g,'s').replace(/ğ/g,'g').replace(/ü/g,'u')
  .replace(/ö/g,'o').replace(/ç/g,'c').replace(/â/g,'a').replace(/î/g,'i').replace(/û/g,'u')
  .normalize('NFD').replace(/[\u0300-\u036f]/g,'')
  .trim().replace(/\s+/g,' ').toUpperCase();

// app/468-store-map.jsx
var SM_WS_COLS=['exercises','templates','customTests','tryouts','researches'];

// app/468-store-map.jsx
var SM_ATH_SUBS=['tests','injuries','measurements'];

// app/468-store-map.jsx
var SM_ATH_LOGS={srpeLog:'srpe',wellness:'wellness',nightLog:'night',liftLog:'lift'};

// app/468-store-map.jsx
var SM_GAP=1024;

// app/468-store-map.jsx
function smValidId(id){
  return typeof id==='string'&&id.length>0&&id.length<=200&&id.indexOf('/')<0
    &&id!=='.'&&id!=='..'&&!/^__.*__$/.test(id);
}

// app/468-store-map.jsx
function smIsObj(x){return !!x&&typeof x==='object'&&!Array.isArray(x);}

// app/468-store-map.jsx
function smOmit(o,keys){
  var r={};for(var k in o){if(Object.prototype.hasOwnProperty.call(o,k)&&keys.indexOf(k)<0)r[k]=o[k];}
  return r;
}

// app/468-store-map.jsx
function smListKeys(arr){
  var keys=[],seen={},objs=arr.length&&smIsObj(arr[0]);
  for(var i=0;i<arr.length;i++){
    var x=arr[i],k;
    if(objs){if(!smIsObj(x)||!smValidId(x.id))return null;k='k_'+x.id;}
    else{if(typeof x!=='string')return null;k='s_'+smHash(x);}
    if(seen[k])return null;
    seen[k]=1;keys.push(k);
  }
  return keys;
}

// app/468-store-map.jsx
function smIsKl(v){return smIsObj(v)&&Object.keys(v).length===1&&smIsObj(v._kl);}

// app/468-store-map.jsx
function smKlEntryOk(k,e){
  if(!smIsObj(e)||typeof e._o!=='number')return false;
  return k.slice(0,2)==='k_'?smIsObj(e.v)&&'k_'+e.v.id===k:typeof e.v==='string'&&'s_'+smHash(e.v)===k;
}

// app/468-store-map.jsx
function smLogEntryOk(k,e){
  if(!smIsObj(e)||typeof e._o!=='number'||!('v'in e))return false;
  return k.slice(0,2)!=='k_'||(smIsObj(e.v)&&'k_'+e.v.id===k);
}

// app/468-store-map.jsx
function smEncArr(a){return a.map(function(x){return x===undefined?null:Array.isArray(x)?{_arr:smEncArr(x)}:smEnc(x);});}

// app/468-store-map.jsx
function smEnc(v,p){
  if(Array.isArray(v)){
    var keys=smListKeys(v);
    if(!keys)return smEncArr(v);
    var pk=smIsKl(p)?p._kl:null,prevO={};
    if(pk)keys.forEach(function(k){var e=pk[k];if(smIsObj(e)&&typeof e._o==='number')prevO[k]=e._o;});
    var o=smOrder(keys,prevO),m={};
    v.forEach(function(x,i){var e=pk&&pk[keys[i]];m[keys[i]]={v:smEnc(x,smIsObj(e)?e.v:undefined),_o:o[i]};});
    return{_kl:m};
  }
  if(v&&typeof v==='object'){
    var r={},pp=smIsObj(p)?p:null;
    for(var k in v)if(v[k]!==undefined)r[k]=smEnc(v[k],pp?pp[k]:undefined);
    return r;
  }
  return v;
}

// app/468-store-map.jsx
function smDec(v){
  if(Array.isArray(v))return v.map(function(x){
    return smIsObj(x)&&Object.keys(x).length===1&&Array.isArray(x._arr)?smDec(x._arr):smDec(x);});
  if(smIsKl(v)){
    var rows=[];
    for(var key in v._kl){var e=v._kl[key];if(smKlEntryOk(key,e))rows.push({o:e._o,k:key,v:e.v});}
    return rows.sort(smByOrder).map(function(r){return smDec(r.v);});
  }
  if(v&&typeof v==='object'){var r={};for(var k in v)r[k]=smDec(v[k]);return r;}
  return v;
}

// app/468-store-map.jsx
function smMonth(date){return typeof date==='string'&&/^\d{4}-\d{2}/.test(date)?date.slice(0,7):'nodate';}

// app/468-store-map.jsx
function smCanon(v){
  if(Array.isArray(v))return '['+v.map(function(x){return x===undefined?'null':smCanon(x);}).join(',')+']';
  if(v&&typeof v==='object')return '{'+Object.keys(v).filter(function(k){return v[k]!==undefined;}).sort().map(function(k){return JSON.stringify(k)+':'+smCanon(v[k]);}).join(',')+'}';
  return JSON.stringify(v);
}

// app/468-store-map.jsx
function smHash(s){
  var h1=0x811c9dc5,h2=0x01000193;
  for(var i=0;i<s.length;i++){var c=s.charCodeAt(i);h1=Math.imul(h1^c,16777619)>>>0;h2=Math.imul(h2^c,2246822507)>>>0;}
  return ('0000000'+h1.toString(16)).slice(-8)+('0000000'+h2.toString(16)).slice(-8);
}

// app/468-store-map.jsx
function smOrder(keys,prevO){
  var n=keys.length,o=new Array(n),p=keys.map(function(k){var v=prevO&&prevO[k];return typeof v==='number'&&isFinite(v)?v:undefined;});
  // artan en uzun alt dizi (yalnızca önceki değeri olanlar)
  var tails=[],tailIdx=[],par=new Array(n);
  for(var i=0;i<n;i++){
    if(p[i]===undefined)continue;
    var lo=0,hi=tails.length;
    while(lo<hi){var mid=(lo+hi)>>1;if(tails[mid]<p[i])lo=mid+1;else hi=mid;}
    tails[lo]=p[i];tailIdx[lo]=i;par[i]=lo>0?tailIdx[lo-1]:-1;
  }
  var keep={};
  if(tails.length){var j=tailIdx[tails.length-1];while(j>=0&&j!==undefined){keep[j]=1;j=par[j];}}
  for(i=0;i<n;i++)if(keep[i])o[i]=p[i];
  // boşlukları doldur
  var ok=true;
  for(i=0;i<n;){
    if(keep[i]){i++;continue;}
    var s=i;while(i<n&&!keep[i])i++;
    var left=s>0?o[s-1]:undefined,right=i<n?o[i]:undefined,cnt=i-s;
    for(var k=0;k<cnt;k++){
      var v=left===undefined&&right===undefined?(s+k)*SM_GAP
        :left===undefined?right-(cnt-k)*SM_GAP
        :right===undefined?left+(k+1)*SM_GAP
        :left+(right-left)*(k+1)/(cnt+1);
      o[s+k]=v;
    }
    if(left!==undefined&&right!==undefined&&(right-left)/(cnt+1)<1e-6)ok=false;
  }
  if(!ok)for(i=0;i<n;i++)o[i]=i*SM_GAP;   // sıkıştı: baştan numarala
  return o;
}

// app/468-store-map.jsx
function smLogKeys(arr){
  var ids={},keyed=arr.every(function(x){if(!smIsObj(x)||!smValidId(x.id)||ids[x.id])return false;ids[x.id]=1;return true;});
  var seen={};
  return arr.map(function(x){
    if(keyed)return 'k_'+x.id;
    var h='h_'+smHash(smCanon(x));
    seen[h]=(seen[h]||0)+1;
    return seen[h]>1?h+'_'+seen[h]:h;
  });
}

// app/468-store-map.jsx
function smByOrder(a,b){return (a.o-b.o)||(a.k<b.k?-1:a.k>b.k?1:0);}

// app/468-store-map.jsx
function smFromDocs(docs){
  var D={};for(var p in docs)D[p]=smDec(docs[p]);
  // koleksiyon → [ {id, doc} ] (doğrudan çocuklar)
  var cols={};
  for(var path in D){
    if(path==='')continue;
    var i=path.lastIndexOf('/');
    (cols[path.slice(0,i)]||(cols[path.slice(0,i)]=[])).push({id:path.slice(i+1),doc:D[path]});
  }
  var col=function(c){return cols[c]||[];};
  var sorted=function(list){return list.map(function(e){return{o:e.doc._o||0,k:e.id,e:e};}).sort(smByOrder).map(function(x){return x.e;});};
  var ws=D['']||{};
  var data=smOmit(ws,['schemaVersion','_fmt','_split','_hasTeams']);
  (ws._split||[]).forEach(function(c){data[c]=sorted(col(c)).map(function(e){return smOmit(e.doc,['_o']);});});
  if(ws._hasTeams)data.teams=sorted(col('teams')).map(function(e){return smTeamFromDocs(e.id,'teams/'+e.id,e.doc,col,sorted);});
  return data;
}

// app/468-store-map.jsx
function smDaysFromDocs(col,sorted,base,season,owner){
  var dayCol=owner==null?'days':'athleteDays',sesCol=owner==null?'sessions':'athleteSessions';
  var match=function(d){return owner==null?d._season===season:d._a===owner;};
  return smDaysBuild(col(base+'/'+dayCol).filter(function(e){return match(e.doc);}),
    sorted(col(base+'/'+sesCol).filter(function(e){return match(e.doc);})));
}

// app/468-store-map.jsx
function smDaysBuild(dayDocs,sesSorted){
  var days={},bySes={};
  sesSorted.forEach(function(e){(bySes[e.doc._date]||(bySes[e.doc._date]=[])).push(e.doc);});
  dayDocs.forEach(function(e){var d=e.doc;days[d._key]=smDayBuild(d,bySes[d._key]||[]);});
  return days;
}

// app/468-store-map.jsx
function smDayBuild(d,ses){
  var day=smOmit(d,['_key','_season','_sessions','_a']);
  if(d._sessions)day.sessions=ses.map(function(x){return smOmit(x,['_date','_season','_o','_a']);});
  return day;
}

// app/468-store-map.jsx
function smTeamFromDocs(id,base,td,col,sorted){
  return smTeamBuild(td,col(base+'/seasons'),function(sid){return smDaysFromDocs(col,sorted,base,sid,null);},function(){
    var subs={};
    SM_ATH_SUBS.forEach(function(c){
      sorted(col(base+'/'+c)).forEach(function(e){(subs[c+'|'+e.doc._a]||(subs[c+'|'+e.doc._a]=[])).push(e);});
    });
    var logs={};col(base+'/logs').forEach(function(e){(logs[e.doc._a]||(logs[e.doc._a]=[])).push(e);});
    return sorted(col(base+'/athletes')).map(function(e){
      var aid=e.id;
      return smAthBuild(e.doc,function(c){return subs[c+'|'+aid]||[];},logs[aid]||[],function(){return smDaysFromDocs(col,sorted,base,null,aid);});
    });
  });
}

// app/468-store-map.jsx
function smTeamBuild(td,seasons,daysOf,aths){
  var t=smOmit(td,['_o','_hasSeasonData','_seasonDataRaw','_hasAthletes']);
  var restore=function(s,sid){
    var o=smOmit(s,['_active','_hasDays']);
    if(s._hasDays)o.days=daysOf(sid);
    return o;
  };
  seasons.forEach(function(e){if(e.doc._active){var o=restore(e.doc,e.id);for(var k in o)t[k]=o[k];}});
  if(td._hasSeasonData){
    t.seasonData={};
    seasons.forEach(function(e){if(!e.doc._active)t.seasonData[e.id]=restore(e.doc,e.id);});
    if(td._seasonDataRaw)for(var k in td._seasonDataRaw)t.seasonData[k]=td._seasonDataRaw[k];
  }
  if(td._hasAthletes)t.athletes=aths();
  return t;
}

// app/468-store-map.jsx
function smAthBuild(ad,subs,logs,days){
  var a=smOmit(ad,['_o','_split','_logs','_hasDays']);
  (ad._split||[]).forEach(function(c){a[c]=subs(c).map(function(e){return smOmit(e.doc,['_a','_o']);});});
  if((ad._logs||[]).length){
    var bs=logs.slice().sort(function(x,y){return x.id<y.id?-1:x.id>y.id?1:0;});
    ad._logs.forEach(function(c){
      var f=SM_ATH_LOGS[c],rows=[];
      bs.forEach(function(e){var m=e.doc[f];if(m)for(var k in m)if(smLogEntryOk(k,m[k]))rows.push({o:m[k]._o,k:k,v:m[k].v});});
      a[c]=rows.sort(smByOrder).map(function(r){return r.v;});
    });
  }
  if(ad._hasDays)a.days=days();
  return a;
}

// app/468-store-map.jsx
function smIsDel(d){return !!(d&&d._delG!=null);}

// app/520-exercise-library-export.jsx
const CONSTRAINT_TAGS=[
  {id:'knee',     label:'Knee',            kw:['diz','knee','patell','menisk','çapraz bağ','acl','pcl','jumper','quadriceps','ön uyluk','dış uyluk','quad']},
  {id:'back',     label:'Back / Lower back',kw:['sırt','bel ','bel,','beli','lomber','lumbar','disk','omurga','back pain','spine','fıtık','sakrum','kuyruk sokumu','sacrum','tailbone']},
  {id:'shoulder', label:'Shoulder',        kw:['omuz','shoulder','rotator','sıkışma','impingement','supraspinatus']},
  {id:'ankle',    label:'Ankle',           kw:['ayak bileği','ankle','burkulma','sprain','aşil','achilles','baldır','calf','tibialis','kaval','shin','topuk','heel','ayak tabanı','plantar','ayak üstü','ayak parmak']},
  {id:'hip',      label:'Hip / Groin',     kw:['kalça','hip','kasık','groin','adduktor','adductor']},
  {id:'hamstring',label:'Hamstring',       kw:['hamstring','arka bacak','biceps femoris']},
  {id:'neck',     label:'Head / Neck',     kw:['baş ','çene','boyun','ense ','head','jaw','neck','whiplash']},
  {id:'trunk',    label:'Chest / Ribs / Abdomen',kw:['göğüs','kaburga','yan gövde','karın','chest','ribs','rib ','abdom','oblik','oblique']},
  {id:'wrist',    label:'Wrist / Elbow',   kw:['el bileği','wrist','dirsek','elbow','üst kol','ön kol','upper arm','forearm','sağ el ','sol el ','sağ parmaklar ','sol parmaklar ']},
];

// app/670-checkin-wellness-alerts-client.jsx
function checkinSrcId(kind,athleteId,date){
  return `ci-${kind==='wellness'?'w':'srpe'}-${athleteId}-${date}`;
}

// app/670-checkin-wellness-alerts-client.jsx
function checkinAt(d){
  const t=d&&d.at&&d.at.toDate?d.at.toDate().getTime():(d&&d.atIso?Date.parse(d.atIso):NaN);
  return isNaN(t)?Infinity:t;
}

// app/670-checkin-wellness-alerts-client.jsx
function checkinWins(incomingAt,prev){
  const a=Date.parse(incomingAt||'');
  const b=Date.parse((prev&&prev.submittedAt)||'');
  if(isNaN(a)||isNaN(b))return true;
  return a>=b;
}

// app/670-checkin-wellness-alerts-client.jsx
function mergeCheckins(team,docs){
  if(!docs.length)return null;
  // Eskiden yeniye: zamanı bilinmeyen (damgasız, yani yeni yazılmış) en sonda.
  docs=docs.slice().sort((a,b)=>checkinAt(a)-checkinAt(b));
  const byId=new Map((team.athletes||[]).map((a,i)=>[a.id,i]));
  const byName=new Map((team.athletes||[]).map((a,i)=>[NORM(a.name),i]));
  let athletes=null,touched=0,unknown=0;
  const clone=i=>{
    if(!athletes)athletes=(team.athletes||[]).map(a=>({...a}));
    const a=athletes[i];
    if(!a._ciCloned){athletes[i]={...a,srpeLog:[...(a.srpeLog||[])],wellness:[...(a.wellness||[])],_ciCloned:1};}
    return athletes[i];
  };
  /* Gönderimler açık bir uçtan geliyor: link'i bilen herkes yazabilir. Kurallar
     dokümanın şeklini kontrol eder ama içindeki sayıların makul olduğunu kontrol edemez,
     bu yüzden sınırlar burada uygulanır — koçun grafiklerine 10.000'lik bir RPE ya da
     kilometrelerce uzunlukta bir bölge adı girmesin. */
  const clamp=(v,lo,hi)=>{
    if(v==null||v===''||isNaN(Number(v)))return null;
    const n=Number(v);
    return n<lo?lo:(n>hi?hi:n);
  };
  for(const d of docs){
    if(d.teamId!==team.id)continue;
    /* Kimlik önce: sporcu formda kendi adını seçtiği için kimlik zaten elimizde.
       Ad, yalnızca kadro kimliği değiştiyse (dışa/içe aktarma) devreye giren yedek yol. */
    let i=byId.has(d.athleteId)?byId.get(d.athleteId):(byName.has(NORM(d.athleteName))?byName.get(NORM(d.athleteName)):-1);
    if(i<0){unknown++;continue;}
    const p=d.payload||{},date=d.date;
    const at=d.at&&d.at.toDate?d.at.toDate().toISOString():(d.atIso||null);
    if(d.kind==='srpe'){
      const nid=checkinSrcId('srpe',d.athleteId,date);
      const ath=clone(i);
      // Koç bu check-in'i silmişse geri getirme — mezar taşı Tally yolundakiyle aynı.
      if((ath.deletedSrpeSrcIds||[]).includes(nid))continue;
      const tpRPE=clamp(p.tpRPE,0,10),tpDur=clamp(p.tpDuration,0,400);
      const scRPE=clamp(p.scRPE,0,10),scDur=clamp(p.scDuration,0,400);
      const gmRPE=clamp(p.gameRPE,0,10),gmDur=clamp(p.gameDuration,0,400);
      const tpLoad=tpRPE&&tpDur?tpRPE*tpDur:null;
      const scLoad=scRPE&&scDur?scRPE*scDur:null;
      const gmLoad=gmRPE&&gmDur?gmRPE*gmDur:null;
      const total=((tpLoad||0)+(scLoad||0)+(gmLoad||0))||null;
      const entry={id:nid,srcId:nid,date,submittedAt:at,
        tpRPE,tpDuration:tpDur,tpLoad:tpLoad?Math.round(tpLoad):null,
        scRPE,scDuration:scDur,scLoad:scLoad?Math.round(scLoad):null,
        gameRPE:gmRPE,gameDuration:gmDur,gameLoad:gmLoad?Math.round(gmLoad):null,
        totalLoad:total?Math.round(total):null};
      /* Antrenman günlüğü (formun 2. bölümü): üç açık uçlu cevap, kayda `journal` olarak. */
      const jt=v=>typeof v==='string'?v.trim().slice(0,1000):'';
      const journal={good:jt(p.jGood),hard:jt(p.jHard),next:jt(p.jNext)};
      if(journal.good||journal.hard||journal.next)entry.journal=journal;
      const k=ath.srpeLog.findIndex(e=>(e.srcId||e.notionId)===nid);
      if(k>=0){
        // Aynı günün daha ESKİ bir gönderimi, duran kaydın üstüne yazmıyor.
        if(!checkinWins(at,ath.srpeLog[k]))continue;
        // Bu gönderim zaten işlenmiş (gönderim 14 gün duruyor, her açılışta yeniden gelir).
        if(at&&ath.srpeLog[k].submittedAt===at)continue;
        entry.id=ath.srpeLog[k].id;ath.srpeLog[k]=entry;
      }else ath.srpeLog.push(entry);
      touched++;
    }else if(d.kind==='wellness'){
      const nid=checkinSrcId('wellness',d.athleteId,date);
      const ath=clone(i);
      // Koç bu satırı silmişse geri getirme — RPE'deki mezar taşının aynısı.
      if((ath.deletedWellnessSrcIds||[]).includes(nid))continue;
      const sleep=clamp(p.sleep,1,5),sor=clamp(p.soreness,1,5),rhr=clamp(p.RHR,20,250);
      const mental=clamp(p.mentalFatigue,1,5),physical=clamp(p.physicalFatigue,1,5);
      /* Yorgunluk formda iki soru. `fatigue` ikisinin ortalaması olarak kayda yine
         yazılıyor: bireyselleştirme, AI dışa aktarımı ve eski grafikler o alanı
         okuyor. Eski formdan (tek yorgunluk sorusu) gelen gönderimde doğrudan o. */
      const fat=wellFatigue({mentalFatigue:mental,physicalFatigue:physical,fatigue:clamp(p.fatigue,1,5)});
      // Bölge → şiddet. Sporcu şiddeti kendi işaretlediği için tahmine gerek yok.
      let painMap=null;
      const pm=(p.painMap&&typeof p.painMap==='object')?p.painMap:{};
      Object.keys(pm).slice(0,40).forEach(raw=>{
        const rg=String(raw||'').trim().slice(0,40);
        const sev=clamp(pm[raw],1,3);
        if(!rg||!sev)return;
        (painMap||(painMap={}))[rg]=Math.round(sev);
      });
      const entry={id:nid,srcId:nid,date,submittedAt:at,
        RHR:rhr,sleep,mentalFatigue:mental,physicalFatigue:physical,fatigue:fat,soreness:sor,
        areaOfPain:'',painMap,pain:painTagsFromMap(painMap),readiness:null};
      entry.readiness=wellReadiness(entry);
      const k=ath.wellness.findIndex(w=>(w.srcId||w.notionId)===nid);
      if(k>=0){
        /* AYNI GÜNÜN SON GÖNDERİMİ geçerli: daha eski bir gönderim (rastgele sırada
           gelmiş olabilir) sporcunun sonradan yaptığı düzeltmeyi geri almıyor. */
        if(!checkinWins(at,ath.wellness[k]))continue;
        if(at&&ath.wellness[k].submittedAt===at)continue;   // zaten işlenmiş
        /* Koçun elle düzelttiği alanlar yeniden gönderimde de korunur — Tally yolundaki
           kuralın aynısı, yoksa koçun düzeltmesi sessizce geri alınırdı. */
        const prev=ath.wellness[k],kept=prev.manualEdits||[];
        if(kept.length){
          kept.forEach(f=>{entry[f]=prev[f];});
          entry.manualEdits=kept;
          if(!kept.includes('fatigue'))entry.fatigue=wellFatigue(entry);
          if(!kept.includes('readiness'))entry.readiness=wellReadiness(entry);
        }
        entry.id=prev.id;ath.wellness[k]=entry;
      }else ath.wellness.push(entry);
      touched++;
    }
  }
  if(!athletes)return null;
  athletes=athletes.map(a=>{const{_ciCloned,...rest}=a;return rest;});
  return{athletes,touched,unknown};
}

// app/675-lift-log.jsx
const liftClamp=(v,lo,hi)=>{if(v===''||v==null||typeof v==='boolean')return null;const n=Number(v);return isFinite(n)&&n>=lo&&n<=hi?n:null;};

// app/675-lift-log.jsx
function liftAtIso(d){
  const t=d&&d.at;
  if(t&&typeof t.toDate==='function'){try{return t.toDate().toISOString();}catch(e){return'';}}
  return typeof t==='string'?t:'';
}

// app/675-lift-log.jsx
function liftEntryFromDoc(d){
  const ex=[];
  (Array.isArray(d.ex)?d.ex:[]).slice(0,40).forEach(x=>{
    if(!x||typeof x!=='object')return;
    const n=String(x.n||'').trim().slice(0,80);
    const s=[];
    (Array.isArray(x.s)?x.s:[]).slice(0,20).forEach(r=>{
      if(!r||typeof r!=='object')return;
      const reps=liftClamp(r.r,1,1000),kg=liftClamp(r.kg==null?0:r.kg,0,1000);
      if(reps==null||kg==null)return;
      const p=r.p==null?null:liftClamp(r.p,1,10);
      s.push([Math.round(kg*100)/100,Math.round(reps),p==null?null:p]);
    });
    if(!n||!s.length)return;
    const pl=x.pl&&typeof x.pl==='object'?x.pl:{};
    const u=pl.u===1||pl.u===2?pl.u:0,m=pl.m===1||pl.m===2?pl.m:0;
    ex.push({k:String(x.k||'').slice(0,24),n,
      pl:{s:String(pl.s||'').slice(0,12),r:String(pl.r||'').slice(0,16),l:String(pl.l||'').slice(0,24),kg:liftClamp(pl.kg,0,1000),...(u?{u}:{}),...(m?{m}:{})},s});
  });
  return{id:String(d._docId||''),date:String(d.date||''),at:liftAtIso(d),pid:String(d.planId||''),
    note:String(d.note||'').slice(0,500),ex};
}

// app/675-lift-log.jsx
function liftMerge(team,docs){
  if(!docs||!docs.length)return null;
  const byId=new Map((team.athletes||[]).map((a,i)=>[a.id,i]));
  const sorted=docs.slice().sort((a,b)=>String(liftAtIso(a)).localeCompare(String(liftAtIso(b))));
  let athletes=null,touched=0;
  sorted.forEach(d=>{
    const i=byId.get(d.athleteId);
    if(i==null||!/^\d{4}-\d{2}-\d{2}$/.test(String(d.date||'')))return;
    const entry=liftEntryFromDoc(d);
    if(!entry.ex.length)return;
    const a=(athletes||team.athletes)[i];
    const log=a.liftLog||[];
    const k=log.findIndex(e=>e.date===entry.date&&(e.pid||'')===entry.pid);
    if(k>=0){
      if(log[k].id===entry.id)return;                                  // zaten işlendi
      if(entry.at&&log[k].at&&entry.at<log[k].at)return;                // eskisi yenisini ezmesin
    }
    if(!athletes)athletes=team.athletes.slice();
    const nl=k>=0?log.map((e,j)=>j===k?entry:e):[...log,entry];
    athletes[i]={...a,liftLog:nl.sort((x,y)=>x.date.localeCompare(y.date))};
    touched++;
  });
  return touched?{athletes,touched}:null;
}

module.exports = { CONSTRAINT_TAGS, NORM, SM_ATH_LOGS, SM_ATH_SUBS, SM_GAP, SM_WS_COLS, _slotLoad, acwrFrom, acwrZoneOf, addD, athACWR, athDayLoad, athFirstLoad, athLoadSum, athLoadWindows, athTrend, athWellnessVal, checkinAt, checkinSrcId, checkinWins, fmt, getAthleteRisks, liftAtIso, liftClamp, liftEntryFromDoc, liftMerge, loadWindows, mergeCheckins, pad, painEntries, painTagsFromMap, parseD, recNum, smAthBuild, smByOrder, smCanon, smDayBuild, smDaysBuild, smDaysFromDocs, smDec, smEnc, smEncArr, smFromDocs, smHash, smIsDel, smIsKl, smIsObj, smKlEntryOk, smListKeys, smLogEntryOk, smLogKeys, smMonth, smOmit, smOrder, smTeamBuild, smTeamFromDocs, smValidId, today, weekMono, wellFatigue, wellReadiness };
