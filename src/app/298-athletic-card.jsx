/* =========================================================
   ATLETİK KART — sporcunun test sonuçlarından oyuncu kartı.
   Yedi fiziksel özellik, her biri 100 üzerinden puanlanır; genel puan bunların ortalamasıdır ve
   kartın rengini belirler (altın / gümüş / bronz).

   PUAN. Her ölçüm iki yerden okunur: takım ortalamasına uzaklık ve aynı pozisyondaki sporcuların
   ortalamasına uzaklık (ikisi de takımın standart sapması cinsinden, süre testlerinde yön ters).
   İkisinin ortalaması puana çevrilir: tam ortalama 70, her standart sapma 12 puan, 40–99 arası.
   Pozisyon ortalaması küçük gruplarda da okunabilsin diye yayılım pozisyondan değil takımdan alınır.
   Bir ölçümü takımda 4'ten az sporcu yaptıysa o ölçüm puanlanmaz; pozisyonda 3'ten az sporcu varsa
   yalnız takıma göre okunur. Üçten az özelliği puanlanan sporcuya renk ve genel puan verilmez:
   tek bir iyi sıçrama kartı altın yapmasın.

   ÇİZİM. Kart tek bir SVG dizgisidir (acSvg): ekranda ve test çıktısında aynı çizim basılır.
   Kart renkleri durum rengi gibidir, seçilen temayla değişmez; bu yüzden theme.js'in çevirdiği
   onaltılıkları kullanmaz (athletic-card-test.js denetler).
   ========================================================= */
const AC_CFG={minTeam:4,minPos:3,minQuals:3,days:365,grace:30,mid:70,sd:12,lo:40,hi:99,zMax:2.5};
const AC_TIERS=[
  {id:'gold',  min:75,tr:'Altın',en:'Gold',  main:'#b27a14',light:'#e6ab35',deep:'#7d530a'},
  {id:'silver',min:65,tr:'Gümüş',en:'Silver',main:'#76828e',light:'#b4bec7',deep:'#4f5963'},
  {id:'bronze',min:0, tr:'Bronz',en:'Bronze',main:'#8c4a26',light:'#c57846',deep:'#5f2f16'},
];
/* Genel puanı olmayan kart: renksiz. */
const AC_NONE={id:'none',main:'#3a3a3d',light:'#57575b',deep:'#28282a'};
const AC_QUALS=[
  {id:'jump',  s:['SIÇ','JMP'],tr:'Sıçrama',         en:'Jump'},
  {id:'speed', s:['HIZ','SPD'],tr:'Hız',             en:'Speed'},
  {id:'agil',  s:['ÇEV','AGI'],tr:'Çeviklik',        en:'Agility'},
  {id:'str',   s:['KUV','STR'],tr:'Kuvvet',          en:'Strength'},
  {id:'end',   s:['DAY','END'],tr:'Dayanıklılık',    en:'Endurance'},
  {id:'mob',   s:['MOB','MOB'],tr:'Mobilite',        en:'Mobility'},
  {id:'move',  s:['HAR','MOV'],tr:'Hareket Kalitesi',en:'Movement Quality'},
];
const acMean=(...v)=>{const a=v.filter(x=>x!=null);return a.length?+(a.reduce((s,x)=>s+x,0)/a.length).toFixed(2):null;};
/* q: özellik · test: kaydın bataryasında aranan test(ler) · lo: düşük iyi · zero: 0 geçerli bir sonuç */
const AC_ITEMS=[
  {id:'cmj', q:'jump', test:'cmj',           tr:'CMJ',               en:'CMJ',             u:'cm',get:t=>cmpN(t.cmj)},
  {id:'sj',  q:'jump', test:'squatJump',     tr:'Squat Jump',        en:'Squat Jump',      u:'cm',get:t=>cmpN(t.squatJump)},
  {id:'vj',  q:'jump', test:'verticalJump',  tr:'Dikey Sıçrama',     en:'Vertical Jump',   u:'cm',get:t=>cmpN(t.verticalJump)},
  {id:'hj',  q:'jump', test:'horizontalJump',tr:'Yatay Sıçrama',     en:'Horizontal Jump', u:'cm',get:t=>cmpN(t.horizontalJump)},
  {id:'dj',  q:'jump', test:'dropJump',      tr:'Drop Jump RSI',     en:'Drop Jump RSI',   u:'',  get:t=>cmpN(t.dropJump)},
  {id:'lcj', q:'jump', test:'lateralCmj',    tr:'Lateral CMJ',       en:'Lateral CMJ',     u:'cm',get:t=>acMean(cmpN(t.lateralCmj?.right),cmpN(t.lateralCmj?.left))},
  {id:'t5',  q:'speed',test:['accel','sprint'],tr:'5 m',             en:'5 m',             u:'s',lo:1,get:t=>sprintGates(t)[0].t},
  {id:'t10', q:'speed',test:['accel','sprint'],tr:'10 m',            en:'10 m',            u:'s',lo:1,get:t=>sprintGates(t)[1].t},
  {id:'t20', q:'speed',test:'sprint',        tr:'20 m',              en:'20 m',            u:'s',lo:1,get:t=>sprintGates(t)[2].t},
  {id:'tt',  q:'agil', test:'tTest',         tr:'T-Test',            en:'T-Test',          u:'s',lo:1,get:t=>cmpN(t.tTest)},
  {id:'f505',q:'agil', test:'fiveZeroFive',  tr:'505',               en:'505',             u:'s',lo:1,get:t=>cod505Calc(t).best},
  {id:'lane',q:'agil', test:'laneAgility',   tr:'Lane Agility',      en:'Lane Agility',    u:'s',lo:1,get:t=>cmpN(t.laneAgility)},
  {id:'crun',q:'agil', test:'curvedRun',     tr:'Kavisli Koşu',      en:'Curved Run',      u:'s',lo:1,get:t=>curvedRunCalc(t).best},
  /* Ana kaldırışlar vücut ağırlığına bölünür: kilo kaydı yoksa puanlanmaz. */
  {id:'sq',  q:'str',  test:'backSquat',     tr:'Squat / VA',        en:'Squat / BM',      u:'×',get:(t,a)=>strCalc(t,'backSquat',fvBodyMass(t,a)).rel},
  {id:'tbdl',q:'str',  test:'trapBarDL',     tr:'Trap Bar DL / VA',  en:'Trap Bar DL / BM',u:'×',get:(t,a)=>strCalc(t,'trapBarDL',fvBodyMass(t,a)).rel},
  {id:'bp',  q:'str',  test:'benchPress',    tr:'Bench Press / VA',  en:'Bench Press / BM',u:'×',get:(t,a)=>strCalc(t,'benchPress',fvBodyMass(t,a)).rel},
  {id:'pu',  q:'str',  test:'pullUp',        tr:'Pull-Up',           en:'Pull-Up',         u:'×',zero:1,get:t=>cmpN(t.pullUp?.reps)},
  {id:'cph', q:'str',  test:'copenhagen',    tr:'Copenhagen',        en:'Copenhagen',      u:'s',get:t=>{const h=holdCalc(t,'copenhagen');return acMean(h.r,h.l);}},
  {id:'spk', q:'str',  test:'sidePlank',     tr:'Side Plank',        en:'Side Plank',      u:'s',get:t=>{const h=holdCalc(t,'sidePlank');return acMean(h.r,h.l);}},
  {id:'vift',q:'end',  test:'ift3015',       tr:'30-15 IFT',         en:'30-15 IFT',       u:'km/h',get:t=>cmpN(t.ift3015?.vift)},
  /* Test kartında VO2max olarak giriliyor: yüksek iyi. */
  {id:'shut',q:'end',  test:'shuttleRun',    tr:'Shuttle Run VO2max',en:'Shuttle Run VO2max',u:'',get:t=>cmpN(t.shuttleRun)},
  {id:'adf', q:'mob',  test:'ankleDF',       tr:'Ayak Bileği DF',    en:'Ankle DF',        u:'°',get:t=>acMean(cmpN(t.ankleDF?.right),cmpN(t.ankleDF?.left))},
  {id:'hip', q:'mob',  test:'hipRot',        tr:'Kalça Rotasyonu',   en:'Hip Rotation',    u:'°',get:t=>{const h=hipRotCalc(t);return acMean(h.totR,h.totL);}},
  {id:'tsp', q:'mob',  test:'tSpine',        tr:'T-Spine Rotasyonu', en:'T-Spine Rotation',u:'°',get:t=>{const x=tSpineCalc(t);return acMean(x.r,x.l);}},
  /* FMS hareket hareket seçilebildiği için toplam değil, alınan hareketlerin ortalaması (en az üç). */
  {id:'fms', q:'move',                       tr:'FMS ortalaması',    en:'FMS average',     u:'/3',zero:1,get:t=>{
    const s=fmsCalc(t.fms).items.filter(i=>i.filled&&testTook(t,'fms_'+i.id));return s.length>=3?acMean(...s.map(i=>i.score)):null;}},
  {id:'ohs', q:'move', test:'ohs',           tr:'Overhead Squat',    en:'Overhead Squat',  u:'/3',zero:1,get:t=>cmpN(t.ohs?.score)},
  {id:'yb',  q:'move', test:'yBalance',      tr:'Y Balance',         en:'Y Balance',       u:'%',get:t=>{const y=ybCalc(t.yBalance);return acMean(y.compR,y.compL);}},
];
/* Koçun kendi testlerinden yalnız adı kuvvet testi olduğunu söyleyenler girer (050 ile aynı kural):
   ötekilerde hangi yönün iyi olduğunu uygulama bilemez. */
const acItems=customTests=>[...AC_ITEMS,...abStrengthTests(customTests).map(c=>({id:'ct_'+c.id,q:'str',test:c.id,tr:c.name,en:c.name,u:'×',
  get:(t,a)=>{const v=cmpN(t.custom&&t.custom[c.id]);if(v==null||AB_REL_RE.test(c.name||''))return v;
    const w=fvBodyMass(t,a);return w>0?+(v/w).toFixed(2):null;}}))];

/* Bir sporcunun `ref` gününde geçerli değerleri: son bir yılda, her ölçümün en son dolu kaydı. */
function acValues(a,items,ref,grace){
  const from=fmt(addD(parseD(ref),-AC_CFG.days)),to=fmt(addD(parseD(ref),grace||0)),out={};
  (a.tests||[]).filter(t=>t&&t.date&&t.date>=from&&t.date<=to).sort((x,y)=>x.date.localeCompare(y.date)).forEach(t=>
    items.forEach(it=>{
      if(it.test&&![].concat(it.test).some(id=>testTook(t,id)))return;
      const v=it.get(t,a);
      if(v!=null&&Number.isFinite(v)&&(v>0||(it.zero&&v===0)))out[it.id]=v;
    }));
  return out;
}
const acTier=score=>score==null?null:AC_TIERS.find(t=>score>=t.min);
const acScore=z=>Math.max(AC_CFG.lo,Math.min(AC_CFG.hi,Math.round(AC_CFG.mid+AC_CFG.sd*Math.max(-AC_CFG.zMax,Math.min(AC_CFG.zMax,z)))));
const acStars=score=>score==null?0:score>=85?5:score>=75?4:score>=65?3:score>=55?2:1;

/* Kartların hesabı. rows: [{a, v}] — karşılaştırılan kadro, sporcunun kendisi dahil. */
function acBuild(rows,items,ref){
  const avg=xs=>xs.reduce((s,x)=>s+x,0)/xs.length;
  const stat=new Map(items.map(it=>{
    const has=rows.filter(r=>r.v[it.id]!=null),vals=has.map(r=>r.v[it.id]),n=vals.length;
    const mean=n?avg(vals):null,sd=n>1?Math.sqrt(vals.reduce((s,v)=>s+(v-mean)**2,0)/(n-1)):0;
    const pos={};
    has.forEach(r=>{const p=posOf(r.a.position);if(p)(pos[p]||(pos[p]=[])).push(r.v[it.id]);});
    return[it.id,{n,mean,sd,pos}];
  }));
  return rows.map(({a,v})=>{
    const p=posOf(a.position);
    const read=items.filter(it=>v[it.id]!=null).map(it=>{
      const s=stat.get(it.id),same=s.pos[p]||[],posMean=same.length>=AC_CFG.minPos?avg(same):null;
      let z=null;
      if(s.n>=AC_CFG.minTeam){
        const d=m=>s.sd>1e-9?(v[it.id]-m)/s.sd*(it.lo?-1:1):0;
        z=posMean==null?d(s.mean):(d(s.mean)+d(posMean))/2;
        z=Math.max(-AC_CFG.zMax,Math.min(AC_CFG.zMax,z));
      }
      return{it,v:v[it.id],n:s.n,mean:s.mean,posMean,z,score:z==null?null:acScore(z)};
    });
    const quals=AC_QUALS.map(q=>{
      const ms=read.filter(r=>r.it.q===q.id),ok=ms.filter(r=>r.z!=null);
      return{q,ms,score:ok.length?acScore(avg(ok.map(r=>r.z))):null};
    });
    const done=quals.filter(x=>x.score!=null);
    const score=done.length>=AC_CFG.minQuals?Math.round(avg(done.map(x=>x.score))):null;
    return{a,ref,pos:p,quals,done:done.length,score,tier:acTier(score)};
  });
}
const acLastDate=athletes=>(athletes||[]).flatMap(a=>(a.tests||[]).map(t=>t&&t.date)).filter(d=>d&&d<=fmt(today)).sort().at(-1)||null;
/* Bütün kadronun güncel kartları. */
function acCards(athletes,customTests){
  const ref=acLastDate(athletes);if(!ref)return[];
  const items=acItems(customTests);
  return acBuild(athletes.map(a=>({a,v:acValues(a,items,ref)})),items,ref);
}
/* Bir test kaydının kartı: sporcu o günkü hâliyle, takım o günlerdeki sonuçlarıyla (test haftası
   birkaç güne yayılabildiği için takım arkadaşlarında bir ay pay var). */
function acCardOf(test,ath,athletes,customTests){
  if(!test||!test.date)return null;
  const items=acItems(customTests),ref=test.date;
  const rows=[{a:ath,v:acValues(ath,items,ref)},...(athletes||[]).filter(a=>a.id!==ath.id).map(a=>({a,v:acValues(a,items,ref,AC_CFG.grace)}))];
  return acBuild(rows,items,ref)[0];
}

const acNum=(v,u)=>v==null?'—':(u==='s'||u==='×'||u===''?Number(v).toFixed(2).replace(/\.00$/,''):cmpFmt(v)).replace('.',REPORT_LANG==='tr'?',':'.');
const acVal=(v,u)=>acNum(v,u)+(v==null||!u?'':u==='°'||u==='%'||u==='×'||u[0]==='/'?u:' '+(u==='km/h'?L('km/sa','km/h'):u));
const acPosName=p=>POS_FULL[p]||p||'';
const acTierName=t=>t?L(t.tr,t.en):L('Puan için veri eksik','Not enough data to score');

/* ---- Çizim ---- */
function acSvg(card,setup){
  const{a,quals,score}=card,c=card.tier||AC_NONE,ink='#141416',tr=REPORT_LANG==='tr';
  const esc=s=>String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  const up=s=>String(s||'').toLocaleUpperCase('tr');
  const upL=s=>tr?up(s):String(s||'').toUpperCase();
  const fit=(s,max,w)=>+Math.min(max,w/(Math.max(1,String(s).length)*.68)).toFixed(1);
  const id='ac-'+String(a.id||'x').replace(/[^\w-]/g,'')+'-'+c.id;
  const tx=(x,y,s,o)=>`<text x="${x}" y="${y}" font-size="${o.fs}" font-weight="${o.w||700}" fill="${o.c||'#fff'}"${o.a?` text-anchor="${o.a}"`:''}${o.ls?` letter-spacing="${o.ls}"`:''}>${esc(s)}</text>`;
  /* Sol üstte takımın adı; sığmayan uzun ad iki satıra bölünür. */
  const team=String(setup.teamName||'').trim(),headTx=team?up(team):upL(L('Atletik Kart','Athletic Card'));
  const head=(()=>{
    const ws=headTx.split(/\s+/);
    if(ws.length<2||fit(headTx,19,156)>=14)return tx(18,33,headTx,{fs:fit(headTx,19,156),w:800,ls:.4});
    const cut=ws.slice(1).map((_,i)=>[ws.slice(0,i+1).join(' '),ws.slice(i+1).join(' ')]).sort((x,y)=>Math.max(x[0].length,x[1].length)-Math.max(y[0].length,y[1].length))[0];
    const fs=Math.min(...cut.map(l=>fit(l,16,156)));
    return cut.map((l,i)=>tx(18,23+i*19,l,{fs,w:800,ls:.4})).join('');
  })();
  const sc=v=>v==null?'—':v;
  /* Kayıt eskiyse boy ve kilo da o günün değeri olsun. */
  const old=x=>(x||[]).filter(r=>r&&r.date&&r.date<=card.ref),{h,w,ws}=athProfileBasics({...a,tests:old(a.tests),measurements:old(a.measurements)});
  const age=fmsAgeAt(a.dateOfBirth,card.ref);

  const pills=quals.slice(0,4).map((x,i)=>{const y=76+i*56;
    return`<rect x="16" y="${y}" width="50" height="19" rx="9.5" fill="#fff"/>${tx(41,y+14,L(...x.q.s),{fs:12,w:800,c:ink,a:'middle',ls:.4})}${tx(41,y+43,sc(x.score),{fs:24,w:800,a:'middle'})}`;}).join('');
  const bars=quals.slice(4).map((x,i)=>{const y=456+i*43;
    return tx(152,y,upL(L(x.q.tr,x.q.en)),{fs:10.5,w:800})+tx(292,y,sc(x.score),{fs:12.5,w:800,a:'end'})
      +`<rect x="152" y="${y+8}" width="140" height="8" rx="4" fill="#fff" fill-opacity=".22"/>`
      +(x.score==null?'':`<rect x="152" y="${y+8}" width="${(140*x.score/100).toFixed(1)}" height="8" rx="4" fill="${c.light}"/>`);}).join('');
  const star='M0 -10 L2.9 -3.6 L9.8 -2.9 L4.7 1.8 L6.1 8.6 L0 5.1 L-6.1 8.6 L-4.7 1.8 L-9.8 -2.9 L-2.9 -3.6 Z',on=acStars(score);
  const stars=[0,1,2,3,4].map(i=>`<path d="${star}" transform="translate(${30+i*23} 453)" fill="${i<on?'#ffc83d':'#fff'}"${i<on?'':' fill-opacity=".22"'}/>`).join('');
  const lines=[[age!=null&&L(age+' yaş',age+' yrs')],[h&&cmpFmt(h.v)+' cm',w&&cmpFmt(w.v)+' kg'],[ws&&L('Kulaç ','Wingspan ')+cmpFmt(ws.v)+' cm'],[fdL(card.ref)]]
    .map(l=>l.filter(Boolean).join(' · ')).filter(Boolean);
  const info=lines.map((l,i)=>tx(20,492+i*21,l,{fs:13,w:i?500:700,c:i?'#d9d9dc':'#fff'})).join('');

  /* Ortadaki sporcu: fotoğrafı, yoksa forma numaralı büst. */
  const photo=hasMedia(a.photo)?mediaSrc(a.photo):'';
  const arch='M80 430 V204 A130 130 0 0 1 340 204 V430 Z';
  const num=a.number!=null&&String(a.number).trim()?String(a.number).trim():'';
  const bust=`<path d="M92 430 C88 344 104 306 160 288 L182 278 V238 H238 V278 L260 288 C316 306 332 344 328 430 Z" fill="#b5b5b8"/>
    <path d="M182 246 C194 268 226 268 238 246 V262 C226 282 194 282 182 262 Z" fill="#98989c"/>
    <path d="M122 430 C126 372 132 330 150 291 L176 281 C186 322 234 322 244 281 L270 291 C288 330 294 372 298 430 Z" fill="${ink}"/>
    <path d="M176 281 C186 322 234 322 244 281" fill="none" stroke="${c.light}" stroke-width="7"/>
    <path d="M150 291 C132 330 126 372 122 430 M270 291 C288 330 294 372 298 430" fill="none" stroke="${c.light}" stroke-width="6"/>
    <ellipse cx="164" cy="182" rx="8" ry="14" fill="#a6a6aa"/><ellipse cx="256" cy="182" rx="8" ry="14" fill="#a6a6aa"/>
    <path d="M166 160 C166 112 254 112 254 160 V194 C254 232 230 252 210 252 C190 252 166 232 166 194 Z" fill="#c4c4c7"/>
    <path d="M162 172 C152 108 186 92 214 94 C250 96 268 122 258 172 C254 152 248 142 238 138 C216 144 188 142 176 138 C170 146 166 156 162 172 Z" fill="#2b2b2e"/>
    ${num?tx(210,376,num,{fs:num.length>2?40:54,w:800,a:'middle'}):''}`;
  const parts=String(a.name||L('Adsız Sporcu','Unnamed Athlete')).trim().split(/\s+/),last=parts.length>1?up(parts.pop()):'',first=up(parts.join(' '));
  const nameTx=(first+' '+last).trim();
  const logo=hasMedia(setup.logo)?mediaSrc(setup.logo):'',ini=up(team.split(/\s+/).slice(0,2).map(x=>x[0]||'').join(''));
  const posTx=upL(acPosName(card.pos)),tierTx=card.tier?upL(L(card.tier.tr,card.tier.en)):'';
  const label=[a.name,score==null?acTierName(null):L(`genel puan ${score}, ${acTierName(card.tier)}`,`overall ${score}, ${acTierName(card.tier)}`),
    ...quals.filter(x=>x.score!=null).map(x=>L(x.q.tr,x.q.en)+' '+x.score)].filter(Boolean).join(', ');

  return`<svg class="ac-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 588" role="img" aria-label="${esc(label)}">
  <defs>
    <clipPath id="${id}-r"><rect width="420" height="588" rx="10"/></clipPath>
    <clipPath id="${id}-p"><path d="${arch}"/></clipPath>
    <clipPath id="${id}-b"><circle cx="370" cy="58" r="30"/></clipPath>
    <pattern id="${id}-s" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="3.4" height="9" fill="#fff" fill-opacity=".17"/></pattern>
  </defs>
  <g clip-path="url(#${id}-r)">
    <rect width="420" height="588" fill="${c.main}"/>
    <rect x="210" width="210" height="430" fill="${c.light}"/><rect x="210" width="210" height="430" fill="url(#${id}-s)"/>
    <circle cx="210" cy="204" r="142" fill="#fff"/>
    ${photo?`<path d="${arch}" fill="#dcdcdf"/><image href="${esc(photo)}" x="80" y="74" width="260" height="356" preserveAspectRatio="xMidYMin slice" clip-path="url(#${id}-p)"/>`:bust}
    ${pills}
    <rect width="190" height="52" fill="${ink}"/>${head}
    <circle cx="370" cy="58" r="36" fill="#fff"/><circle cx="370" cy="58" r="33" fill="${ink}"/>
    ${logo?`<image href="${esc(logo)}" x="347" y="35" width="46" height="46" preserveAspectRatio="xMidYMid meet" clip-path="url(#${id}-b)"/>`:tx(370,65,ini,{fs:20,w:800,a:'middle'})}
    ${num?`<rect x="347" y="108" width="46" height="28" fill="#fff"/>${tx(370,128,'#'+num,{fs:num.length>2?14:17,w:800,c:ink,a:'middle'})}`:''}
    ${posTx?tx(370,num?154:122,posTx,{fs:fit(posTx,12,62),w:800,a:'middle',c:card.tier?ink:'#fff'}):''}
    <rect y="424" width="420" height="164" fill="${ink}"/><rect x="310" y="424" width="110" height="164" fill="${c.main}"/>
    <rect x="26" y="383" width="304" height="50" rx="25" fill="#fff" stroke="${ink}" stroke-width="4"/>
    <text x="178" y="415" text-anchor="middle" font-size="${fit(nameTx,22,276)}" fill="${ink}"><tspan font-weight="500">${esc(first)}</tspan>${last?` <tspan font-weight="800">${esc(last)}</tspan>`:''}</text>
    ${stars}${info}${bars}
    ${tx(365,462,L('PUAN','SCORE'),{fs:12.5,w:800,a:'middle',ls:1})}
    ${tx(365,528,sc(score),{fs:62,w:800,a:'middle'})}
    ${tierTx?`<rect x="325" y="545" width="80" height="22" rx="4" fill="${ink}"/>${tx(365,560.5,tierTx,{fs:12.5,w:800,a:'middle',ls:1,c:c.light})}`:tx(365,558,'/ 100',{fs:13,w:700,a:'middle'})}
  </g></svg>`;
}
const AC_HOW=()=>L(`Tam ortalama ${AC_CFG.mid} puandır: her ölçüm hem takımın hem de aynı pozisyondaki sporcuların ortalamasıyla karşılaştırılır. Genel puan, puanlanan özelliklerin ortalamasıdır. Altın ${AC_TIERS[0].min} ve üstü, gümüş ${AC_TIERS[1].min}–${AC_TIERS[0].min-1}, bronz ${AC_TIERS[1].min-1} ve altı.`,
  `Exactly average is ${AC_CFG.mid} points: each reading is compared with both the squad average and the average of athletes in the same position. The overall score is the mean of the scored qualities. Gold ${AC_TIERS[0].min} and up, silver ${AC_TIERS[1].min}–${AC_TIERS[0].min-1}, bronze ${AC_TIERS[1].min-1} and below.`);

/* Test çıktısındaki bölümün gövdesi: solda kart, sağda puanların dayandığı ölçümler. */
const AC_PRINT_CSS=`.ac-pr{display:grid;grid-template-columns:62mm minmax(0,1fr);gap:12px;align-items:stretch;break-inside:avoid;page-break-inside:avoid}
.ac-svg{display:block;width:100%;height:auto}
.ac-pr-r{display:flex;flex-direction:column;justify-content:space-between;gap:6px;min-width:0}
.ac-q{display:grid;grid-template-columns:minmax(0,1fr) 34mm 9mm;gap:3px 9px;align-items:center;padding:4px 0;border-bottom:1px solid var(--ln)}
.ac-q b{font-size:10px}.ac-q b.v{font-size:14px;text-align:right}
.ac-q small{display:block;font-size:8px;line-height:1.4;color:var(--mu)}
.ac-q i{display:block;height:5px;border-radius:3px;background:var(--ln);overflow:hidden}
.ac-q i i{height:100%;border-radius:3px}
.ac-how{font-size:8.2px;line-height:1.45;color:var(--mu)}`;
function acPrintHtml(card,setup){
  const esc=s=>String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  return`<div class="ac-pr"><div>${acSvg(card,setup)}</div><div class="ac-pr-r"><div>${card.quals.map(x=>{
    const ms=x.ms.filter(r=>r.score!=null);
    return`<div class="ac-q"><div><b>${esc(L(x.q.tr,x.q.en))}</b><small>${ms.length?ms.map(r=>esc(L(r.it.tr,r.it.en)+' '+acVal(r.v,r.it.u)+L(' (takım ort. ',' (squad avg ')+acNum(r.mean,r.it.u)+')')).join(' · '):L('puanlanan test yok','no scored test')}</small></div>
      <i>${x.score==null?'':`<i style="width:${x.score}%;background:${card.tier.main}"></i>`}</i><b class="v">${x.score==null?'—':x.score}</b></div>`;}).join('')}</div>
    <div class="ac-how">${esc(AC_HOW())}</div></div></div>`;
}

/* ---- Ekran ---- */
function AcCard({card,setup}){
  const html=useMemo(()=>acSvg(card,setup),[card,setup.logo,setup.teamName,REPORT_LANG]);
  return <div className="ac-card" dangerouslySetInnerHTML={{__html:html}}/>;
}
function AcPanel({ath,athletes,setup,customTests}){
  const card=useMemo(()=>acCards(athletes,customTests).find(c=>c.a.id===ath.id)||null,[athletes,customTests,ath.id]);
  const read=card?card.quals.flatMap(x=>x.ms):[];
  const posName=card&&acPosName(card.pos);
  const missing=card?card.quals.filter(x=>x.score==null).map(x=>L(x.q.tr,x.q.en)):[];
  return(<div className="ev2-step ac-step">
    <div className="ev2-step-hd">
      <div className="ev2-step-n">3</div>
      <div className="ev2-step-tx">
        <div className="ev2-step-t">{L('Atletik Kart','Athletic Card')} — <span className="ev2-step-who">{ath.name}</span></div>
        <div className="ev2-step-s">{L('Test sonuçlarının takıma ve pozisyona göre puanı. Test kaydındaki "Çıktı al" ile raporun başında basılır.','Test results scored against the squad and the position. "Print" on a test record puts it at the top of the report.')}</div>
      </div>
    </div>
    <div className="ev2-step-bd">
      {!read.length?<div className="empty-st">{L('Bu sporcunun son bir yılda puanlanabilecek test sonucu yok. Test girildiğinde kart burada oluşur.','This athlete has no scorable test result in the last year. The card appears here once tests are entered.')}</div>
      :<div className="ac-lay">
        <AcCard card={card} setup={setup}/>
        <div className="ac-side">
          {card.score==null&&<div className="ac-warn">{L(`Renk ve genel puan için en az ${AC_CFG.minQuals} özellik gerekiyor, şu an ${card.done}. Bir ölçümün puanlanması için onu takımda en az ${AC_CFG.minTeam} sporcunun yapmış olması gerekir. Bu hâliyle kart çıktıya eklenmez.`,
            `A colour and an overall score need at least ${AC_CFG.minQuals} qualities; there ${card.done===1?'is':'are'} ${card.done}. A reading is scored once at least ${AC_CFG.minTeam} athletes in the squad have it. The card is left off the printout until then.`)}</div>}
          <div className="ac-rows">{card.quals.map(x=><div key={x.q.id} className={'ac-row'+(x.score==null?' off':'')}>
            <div><b>{L(x.q.tr,x.q.en)}</b><small>{x.ms.length?x.ms.map(r=>L(r.it.tr,r.it.en)+' '+acVal(r.v,r.it.u)).join(' · '):L('test yok','no test')}</small></div>
            <i>{x.score!=null&&<i style={{width:x.score+'%',background:(card.tier||AC_NONE).light}}/>}</i>
            <strong>{x.score==null?'—':x.score}</strong></div>)}</div>
          <p className="ac-how">{AC_HOW()}{card.score!=null&&missing.length>0&&' '+L('Ortalamaya girmeyen: ','Left out of the mean: ')+missing.join(', ')+'.'}</p>
          <details className="ac-det"><summary>{L('Ölçüm ayrıntısı','Reading by reading')}</summary>
            <div className="ac-tw"><table><thead><tr><th>{L('Ölçüm','Reading')}</th><th>{L('Sonuç','Result')}</th><th>{L('Takım ort.','Squad avg')}</th><th>{posName||L('Pozisyon','Position')} {L('ort.','avg')}</th><th>{L('Puan','Score')}</th></tr></thead>
              <tbody>{read.map(r=><tr key={r.it.id}><td>{L(r.it.tr,r.it.en)}</td><td><b>{acVal(r.v,r.it.u)}</b></td><td>{acNum(r.mean,r.it.u)}<small> n={r.n}</small></td>
                <td>{acNum(r.posMean,r.it.u)}</td><td><b>{r.score==null?'—':r.score}</b></td></tr>)}</tbody></table></div>
            <p className="ac-how">{L(`Takımda ${AC_CFG.minTeam}'ten az sporcunun yaptığı ölçüm puanlanmaz; pozisyonda ${AC_CFG.minPos}'ten az sporcu varsa yalnız takıma göre puanlanır. Son bir yılın en güncel sonuçları kullanılır.`,
              `A reading fewer than ${AC_CFG.minTeam} squad members have is not scored; with fewer than ${AC_CFG.minPos} in the position it is scored against the squad alone. The latest results of the past year are used.`)}</p>
          </details>
        </div>
      </div>}
    </div>
  </div>);
}
/* Takım Verileri'nin sonunda bütün kadro, puana göre sıralı. */
function AcGallery({athletes,setup,customTests}){
  const cards=useMemo(()=>acCards(athletes,customTests).filter(c=>c.score!=null).sort((x,y)=>y.score-x.score||byAthleteName(x.a,y.a)),[athletes,customTests]);
  const left=athletes.length-cards.length;
  return(<div className="panel td-panel">
    <div className="td-hd"><div><h2>{L('Atletik kartlar','Athletic cards')}{cards.length>0&&<span className="td-u">{AC_TIERS.map(t=>cards.filter(c=>c.tier===t).length+' '+L(t.tr,t.en).toLocaleLowerCase(REPORT_LANG==='tr'?'tr':'en')).join(' · ')}</span>}</h2>
      <p>{AC_HOW()}</p></div></div>
    {cards.length>0?<div className="ac-grid">{cards.map(c=><AcCard key={c.a.id} card={c} setup={setup}/>)}</div>
      :<div className="td-empty">{L(`Kart için sporcunun en az ${AC_CFG.minQuals} özellikte, takımda en az ${AC_CFG.minTeam} sporcunun yaptığı testleri olmalı.`,`A card needs tests in at least ${AC_CFG.minQuals} qualities, each taken by at least ${AC_CFG.minTeam} athletes in the squad.`)}</div>}
    {cards.length>0&&left>0&&<div className="td-note">{L(`${left} sporcunun kartı için yeterli test yok.`,`${left} ${left===1?'athlete does':'athletes do'} not have enough tests for a card.`)}</div>}
  </div>);
}
