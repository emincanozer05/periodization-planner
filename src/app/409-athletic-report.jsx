/* ATLETİK PROFİL — test sonuçlarının sade özeti (salt okunur).
   Üstte üç cümlelik özet, altında her test için tek satır: sonuç · gruba göre · önceki teste göre.
   Ayrıntı (geçmiş, sağ–sol, ne ölçtüğü) satıra tıklayınca açılır. Egzersiz önermez, kayıt yazmaz. */
const ARP_CFG={
  minPeers:5,   // gruba göre karşılaştırma için en az bu kadar başka sporcu
  z:.5,         // grup ortalamasından bu kadar standart sapma uzaklık "güçlü" / "zayıf"
  stale:180,    // gün: bundan eski sonuç soluk görünür ve özete girmez
};
const arpMin=(...v)=>{const a=v.filter(x=>x!=null);return a.length?Math.min(...a):null;};
const arpScore=v=>{const n=v===''||v==null?NaN:Number(v);return Number.isFinite(n)?n:null;};
/* Bir satır = bir ölçüm. lo: düşük iyi · side: [sağ, sol] · pips: 0–3 puan · lim: grupla değil sınırla okunur.
   noise: bundan küçük (ya da eşit) değişime hüküm verilmez. CMJ'ninki yayımlanmış ölçüm hatasıdır (ergen erkek
   basketbolcu, kuvvet platformu, doi 10.1186/s12887-026-07523-w); 5–20 m sprintinki
   SPRINT_CFG.reportNoise, Sprint Analizi kendi eşiğini ayrıca hesaplar; ötekiler uygulamanın çalışma varsayımıdır. */
const ARP_GROUPS=[
  {id:'power',tr:'Sıçrama ve Kuvvet',en:'Jump and Strength',items:[
    {id:'cmj',tr:'CMJ',en:'CMJ',u:'cm',info:'cmj',noise:3.66,get:t=>cmpN(t.cmj)},
    {id:'sj',tr:'Squat jump',en:'Squat jump',u:'cm',info:'squatJump',get:t=>cmpN(t.squatJump)},
    {id:'rsi',tr:'Drop jump RSI',en:'Drop jump RSI',u:'',info:'dropJump',get:t=>cmpN(t.dropJump)},
    {id:'broad',tr:'Durarak uzun atlama',en:'Broad jump',u:'cm',info:'horizontalJump',get:t=>cmpN(t.horizontalJump)},
    {id:'asym',tr:'Yana sıçrama sağ–sol farkı',en:'Lateral jump side gap',u:'%',lo:1,lim:10,noise:5,info:'lateralCmj',
      get:t=>asymPct(t.lateralCmj?.right,t.lateralCmj?.left,'hi'),side:t=>[cmpN(t.lateralCmj?.right),cmpN(t.lateralCmj?.left)],sideU:'cm'},
    {id:'squat',tr:'Squat (tahmini 1TM)',en:'Squat (est. 1RM)',u:'kg',info:'backSquat',get:t=>strCalc(t,'backSquat').e1}]},
  {id:'move',tr:'Hareket Kalitesi',en:'Movement Quality',items:[
    {id:'ankle',tr:'Ayak bileği (kısıtlı taraf)',en:'Ankle (limited side)',u:'°',lim:35,noise:3,info:'ankleDF',
      get:t=>arpMin(cmpN(t.ankleDF?.right),cmpN(t.ankleDF?.left)),side:t=>[cmpN(t.ankleDF?.right),cmpN(t.ankleDF?.left)]},
    {id:'ohs',tr:'Baş üstü squat',en:'Overhead squat',u:'/3',pips:1,noise:0,info:'ohs',get:t=>arpScore(t.ohs?.score)},
    {id:'aslr',tr:'Düz bacak kaldırma',en:'Straight leg raise',u:'/3',pips:1,noise:0,info:'aslr',
      get:t=>arpMin(arpScore(t.aslr?.right),arpScore(t.aslr?.left)),side:t=>[arpScore(t.aslr?.right),arpScore(t.aslr?.left)]},
    {id:'ybal',tr:'Y Balance sağ–sol farkı',en:'Y Balance side gap',u:'cm',lo:1,lim:4,noise:2,info:'yBalance',
      get:t=>{const y=ybCalc(t.yBalance),d=[y.dAnt,y.dPm,y.dPl].filter(x=>x!=null);return d.length?Math.max(...d):null;}},
    {id:'fms',tr:'FMS toplam',en:'FMS total',u:'/21',noise:1,info:'fms',
      get:t=>{const f=fmsCalc(t.fms);return f.items.every(i=>i.filled&&(!i.bi||(i.right!=null&&i.left!=null)))?f.total:null;}}]},
  {id:'speed',tr:'Hız ve Çeviklik',en:'Speed and Agility',items:[
    {id:'five',tr:'5 m sprint',en:'5 m sprint',u:'s',lo:1,noise:SprintRules.timeMDC,info:'sprint',get:t=>sprintGates(t)[0].t},
    {id:'ten',tr:'10 m sprint',en:'10 m sprint',u:'s',lo:1,noise:SprintRules.timeMDC,info:'sprint',get:t=>sprintGates(t)[1].t},
    {id:'twenty',tr:'20 m sprint',en:'20 m sprint',u:'s',lo:1,noise:SprintRules.timeMDC,info:'sprint',get:t=>sprintGates(t)[2].t},
    {id:'cod',tr:'505 yön değiştirme',en:'505 change of direction',u:'s',lo:1,info:'fiveZeroFive',get:t=>cod505Calc(t).best,
      side:t=>{const c=cod505Calc(t);return[c.r,c.l];}},
    {id:'ttest',tr:'T-test',en:'T-test',u:'s',lo:1,info:'tTest',get:t=>cmpN(t.tTest)},
    {id:'lane',tr:'Lane agility',en:'Lane agility',u:'s',lo:1,info:'laneAgility',get:t=>cmpN(t.laneAgility)},
    {id:'curve',tr:'Kavisli koşu',en:'Curved run',u:'s',lo:1,info:'curvedRun',get:t=>curvedRunCalc(t).best,
      side:t=>[cmpN(t.curvedRun?.right),cmpN(t.curvedRun?.left)]}]},
  {id:'aerobic',tr:'Dayanıklılık',en:'Endurance',items:[
    {id:'vift',tr:'30-15 son hız',en:'30-15 final speed',u:'km/h',info:'ift3015',get:t=>cmpN(t.ift3015?.vift)}]},
];
const ARP_TIME_NOISE=.05; // s
const arpNum=(v,u)=>!Number.isFinite(v)?'—':v.toLocaleString(REPORT_LANG==='tr'?'tr-TR':'en-US',u==='s'?{minimumFractionDigits:2,maximumFractionDigits:2}:{maximumFractionDigits:2});
const arpUnit=u=>u==='km/h'?L('km/sa','km/h'):u;
const arpFmt=(v,u)=>u==='%'?L('%'+arpNum(v),arpNum(v)+'%'):arpNum(v,u)+(!u?'':u==='°'||u[0]==='/'?u:' '+arpUnit(u));
const arpDay=d=>parseD(d).toLocaleDateString(REPORT_LANG==='tr'?'tr-TR':'en-GB',{day:'numeric',month:'short',year:'2-digit'});
/* Her ölçümün tarih sıralı geçmişi; aynı günün son kaydı geçerlidir, gelecekteki kayıt okunmaz. */
function arpHistory(a,ref){
  const out={};
  (a.tests||[]).filter(t=>t&&t.date&&t.date<=ref).sort((x,y)=>x.date.localeCompare(y.date)).forEach(t=>
    ARP_GROUPS.forEach(g=>g.items.forEach(m=>{
      const v=m.get(t);
      if(v==null||!Number.isFinite(v))return;
      const s=out[m.id]||(out[m.id]=[]);
      if(s.at(-1)?.date===t.date)s.pop();
      s.push({date:t.date,v,side:m.side?m.side(t):null});
    })));
  return out;
}
/* Bir ölçümün satırı. peers: gruptaki ÖTEKİ sporcuların son değerleri. z > 0 her zaman "daha iyi". */
function arpRow(m,series,peers,ref){
  const last=series.at(-1),prev=series.at(-2)||null;
  const n=peers.length,mean=n?peers.reduce((a,b)=>a+b,0)/n:null;
  const sd=n>=ARP_CFG.minPeers?Math.sqrt(peers.reduce((s,v)=>s+(v-mean)**2,0)/(n-1)):0;
  const ranked=!m.lim&&!m.pips,z=ranked&&sd>1e-8?(last.v-mean)/sd*(m.lo?-1:1):null;
  const old=Math.round((parseD(ref)-parseD(last.date))/864e5)>ARP_CFG.stale;
  const status=m.pips?(last.v>=3?['good',L('İyi','Good')]:last.v>=2?['',L('Yeterli','Adequate')]:['low',L('Düşük','Low')])
    :m.lim?((m.lo?last.v<m.lim:last.v>=m.lim)?['',L('Yeterli','Adequate')]:['low',m.lo?L('Belirgin fark','Clear gap'):L('Kısıtlı','Limited')])
    :z==null?['',L('Karşılaştırma yok','No comparison')]
    :z>=ARP_CFG.z?['good',L('Güçlü','Strong')]:z<=-ARP_CFG.z?['low',L('Zayıf','Weak')]:['',L('Ortalama','Average')];
  let change=null;
  if(prev){
    const d=+(last.v-prev.v).toFixed(2),good=m.lo?d<0:d>0;
    const noise=m.noise!=null?m.noise:sd>1e-8?Math.max(sd*.2,m.u==='s'?ARP_TIME_NOISE:0):null;
    const clear=d!==0&&noise!=null&&Math.abs(d)>noise+1e-9;
    change={d,clear,good:clear?good:null,size:clear&&sd>1e-8?Math.abs(d)/sd:0,
      text:(d>0?'+':'−')+(m.u&&m.u[0]==='/'?arpNum(Math.abs(d)):arpFmt(Math.abs(d),m.u)),
      word:d===0?L('Değişmedi','No change'):!clear?L('belirsiz','unclear')
        :m.u==='s'?(good?L('daha hızlı','faster'):L('daha yavaş','slower')):good?L('daha iyi','better'):L('daha kötü','worse')};
  }
  return{m,series,last,prev,n,mean,z,old,tone:status[0],status:status[1],change};
}
/* Üç cümlelik özet: yalnız güncel sonuçlardan; eşiği geçen yoksa öyle söylenir. */
function arpSummary(rows){
  const now=rows.filter(r=>!r.old),byZ=now.filter(r=>r.z!=null).sort((a,b)=>b.z-a.z);
  const best=byZ[0],worst=byZ.at(-1);
  return{compared:byZ.length>0,
    best:best&&best.z>=ARP_CFG.z?best:null,
    worst:worst&&worst.z<=-ARP_CFG.z?worst:null,
    moved:now.filter(r=>r.change&&r.change.size>0).sort((a,b)=>b.change.size-a.change.size)[0]||null};
}
function ArpChart({r}){
  const W=480,H=128,P={x:36,t:28,b:24},u=r.m.u,s=r.series.slice(-6);
  const mean=!r.m.lim&&!r.m.pips&&r.n>=ARP_CFG.minPeers?r.mean:null;
  const vals=[...s.map(p=>p.v),...(mean!=null?[mean]:[])],lo=Math.min(...vals),span=Math.max(...vals)-lo;
  const t0=+parseD(s[0].date),t1=+parseD(s.at(-1).date);
  /* Tarihe göre yerleşir, ama etiketler binmesin diye komşular arasında en az bir aralık kalır. */
  const gap=(W-2*P.x)/Math.max(1,s.length-1);
  const xs=s.map((p,i)=>s.length<2?W/2:s.length>4?P.x+gap*i:P.x+(W-2*P.x)*((+parseD(p.date)-t0)/(t1-t0)*.6+i/(s.length-1)*.4));
  const y=v=>span?H-P.b-8-(H-P.t-P.b-8)*(v-lo)/span:(H-P.b+P.t)/2;
  return <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={L(r.m.tr,r.m.en)+': '+s.map(p=>arpDay(p.date)+' '+arpFmt(p.v,u)).join(', ')}>
    {mean!=null&&<line x1="14" x2={W-14} y1={y(mean)} y2={y(mean)} stroke="var(--tile-lbl)" strokeDasharray="4 4"/>}
    <polyline fill="none" stroke="var(--arp-blue)" strokeWidth="2" points={s.map((p,i)=>xs[i]+','+y(p.v)).join(' ')}/>
    {s.map((p,i)=><g key={p.date}>
      <rect x={xs[i]-4} y={y(p.v)-4} width="8" height="8" fill="var(--arp-blue)"/>
      <text x={xs[i]} y={y(p.v)-10} textAnchor="middle" fontSize="12" fontWeight="650" fill="var(--text)">{arpNum(p.v,u)}</text>
      <text x={xs[i]} y={H-6} textAnchor="middle" fontSize="11" fill="var(--muted)">{arpDay(p.date)}</text>
      <title>{arpDay(p.date)+': '+arpFmt(p.v,u)}</title></g>)}
  </svg>;
}
function ArpRow({r,open,onToggle}){
  const m=r.m,info=TEST_INFO[m.info],side=r.last.side,su=m.sideU||m.u;
  return <div>
    <button type="button" className={'arp-row '+r.tone+(r.old?' old':'')} aria-expanded={open} onClick={onToggle}>
      <span className="n">{L(m.tr,m.en)}</span>
      <span className="v">{arpFmt(r.last.v,m.u)}</span>
      <span className="s"><span><i/>{r.old?L('6 aydan eski','Over 6 months old'):r.status}</span>
        {m.pips?<span className="arp-pips">{[1,2,3].map(k=><b key={k} className={r.last.v>=k?'on':''}/>)}</span>
          :r.z!=null&&<span className="arp-bar"><b style={{left:Math.max(2,Math.min(98,50+r.z*25))+'%'}}/></span>}</span>
      <span className="d">{!r.change?<small>{L('ilk ölçüm','first test')}</small>:r.change.d===0?r.change.word:<>{r.change.text}<small>{r.change.word}</small></>}</span>
    </button>
    {open&&<div className="arp-det">
      <ArpChart r={r}/>
      <div className="arp-facts">
        {m.lim?<span>{m.lo?L('Sınır: altında olmalı','Cut-off: should be under'):L('Yeterli sınırı','Adequate from')} <b>{arpFmt(m.lim,m.u)}</b></span>
          :!m.pips&&(r.n>=ARP_CFG.minPeers?<span>{L('Grup ortalaması (kesikli çizgi)','Group average (dashed line)')} <b>{arpFmt(+r.mean.toFixed(2),m.u)}</b>, {L(`${r.n} sporcu`,`${r.n} athletes`)}</span>
            :<span>{L(`Karşılaştırma için bu testi yapmış en az ${ARP_CFG.minPeers} sporcu daha gerekiyor (şu an ${r.n}).`,`Comparison needs at least ${ARP_CFG.minPeers} other athletes with this test (now ${r.n}).`)}</span>)}
        {side&&side.some(x=>x!=null)&&<span>{L('Sağ','Right')} <b>{side[0]==null?'—':arpFmt(side[0],su)}</b> · {L('Sol','Left')} <b>{side[1]==null?'—':arpFmt(side[1],su)}</b></span>}
      </div>
      {info&&<p>{L(info.tr,info.en).p}</p>}
    </div>}
  </div>;
}
function AthleticReport({ath,athletes}){
  const ref=fmt(today),[group,setGroup]=useState('team'),[open,setOpen]=useState('');
  const own=useMemo(()=>arpHistory(ath,ref),[ath.tests,ref]);
  const phv=phvLabel(ath);
  const mates=useMemo(()=>(athletes||[]).filter(a=>a.id!==ath.id).map(a=>({position:a.position,maturity:phvLabel(a)?.status.id,h:arpHistory(a,ref)})),[athletes,ath.id,ref]);
  const mine={position:ath.position,maturity:phv?.status.id};
  const active=group!=='team'&&!mine[group]?'team':group;
  const peers=mates.filter(a=>active==='team'||a[active]===mine[active]);
  const groups=ARP_GROUPS.map(g=>({...g,rows:g.items.filter(m=>own[m.id]).map(m=>
    arpRow(m,own[m.id],peers.map(p=>p.h[m.id]?.at(-1)?.v).filter(Number.isFinite),ref))}));
  const rows=groups.flatMap(g=>g.rows),sum=arpSummary(rows);
  const missing=ARP_GROUPS.flatMap(g=>g.items).filter(m=>!own[m.id]).map(m=>L(m.tr,m.en));
  const lastDate=rows.map(r=>r.last.date).sort().at(-1);
  const tr=REPORT_LANG==='tr',{w,ws,h:height}=athProfileBasics(ath),note=athPainNote(ath,ref);
  const basics=[height&&L('Boy ','Height ')+arpNum(height.v)+' cm',w&&L('Kilo ','Weight ')+arpNum(w.v)+' kg',
    ws&&L('Kanat açıklığı ','Wingspan ')+arpNum(ws.v)+' cm',phv&&L(phv.status.tr,phv.status.en)].filter(Boolean);
  const pains=[...new Set(athPainReports(ath,ref).map(p=>ctLabelIn(p.tag,tr)))];
  const alerts=[
    (pains.length||note?.text)&&L('Ağrı bildirimi: ','Pain report: ')+(pains.join(', ')||note.text),
    diInjury(ath,ref).any_active&&L('Etkin sakatlık: ','Active injury: ')+diInjury(ath,ref).active.map(i=>i.region||i.type||L('bölge yazılmamış','no region given')).join(', '),
    (ath.constraintTags||[]).length>0&&L('Koç kısıtı: ','Coach restriction: ')+ath.constraintTags.map(id=>ctLabelIn(id,tr)).join(', ')].filter(Boolean);
  const tabs=[['team',L('Takım','Team')],['position',L('Pozisyon','Position')],['maturity',L('Olgunlaşma','Maturity')]];
  const vs={team:L('Takıma göre','Versus team'),position:L('Pozisyona göre','Versus position'),maturity:L('Olgunluğa göre','Versus maturity')}[active];
  const none=L('Karşılaştırma için yeterli sporcu yok','Not enough athletes to compare');
  const box=(tone,title,r,sub,empty)=><div className={'arp-box '+tone}><small><i/>{title}</small><strong>{r?L(r.m.tr,r.m.en):empty}</strong>{r&&<span>{sub(r)}</span>}</div>;
  const avg=r=>arpFmt(r.last.v,r.m.u)+L(', grup ortalaması ',', group average ')+arpFmt(+r.mean.toFixed(2),r.m.u);
  const section=g=>g.rows.length>0&&<section key={g.id}>
    <div className="arp-gh"><h3>{L(g.tr,g.en)}</h3><span>{L('Sonuç','Result')}</span><span>{g.id==='move'?L('Durum','Status'):vs}</span><span>{L('Önceki teste göre','Since previous')}</span></div>
    <div className="arp-rows">{g.rows.map(r=><ArpRow key={r.m.id} r={r} open={open===r.m.id} onToggle={()=>setOpen(open===r.m.id?'':r.m.id)}/>)}</div>
  </section>;
  return <div className="arp">
    <div className="arp-top">
      <div><b>{L('Atletik Profil','Athletic Profile')}</b><small>{lastDate?L('Son test ','Last test ')+fdL(lastDate):L('Test kaydı yok','No tests')}</small></div>
      <div className="arp-tabs">{tabs.map(([id,label])=><button key={id} type="button" aria-pressed={id===active} disabled={id!=='team'&&!mine[id]} onClick={()=>setGroup(id)}>{label}</button>)}</div>
    </div>
    {basics.length>0&&<div className="arp-meta">{basics.join(' · ')}</div>}
    {alerts.map(a=><div className="arp-alert" key={a}>{a}</div>)}
    {rows.length>0?<>
      <div className="arp-sum">
        {box('good',L('En güçlü yanı','Strongest'),sum.best,avg,sum.compared?L('Öne çıkan yok','Nothing stands out'):none)}
        {box('low',L('En zayıf yanı','Weakest'),sum.worst,avg,sum.compared?L('Belirgin zayıflık yok','No clear weakness'):none)}
        {box('move',L('En belirgin değişim','Biggest change'),sum.moved,r=>r.change.text+', '+r.change.word,L('Belirgin değişim yok','No clear change'))}
      </div>
      <div className="arp-grid"><div>{groups.slice(0,2).map(section)}</div><div>{groups.slice(2).map(section)}</div></div>
      <div className="arp-foot">
        {missing.length>0&&<span>{L('Yapılmamış testler: ','Tests not taken: ')}{missing.join(', ')}</span>}
        <span>{L('Bir teste tıklayınca geçmişi ve ne ölçtüğü açılır. "Belirsiz", farkın gerçek değişim denemeyecek kadar küçük olduğunu gösterir.','Tap a test for its history and what it measures. "Unclear" means the difference is too small to call a real change.')}</span>
      </div></>
      :<div className="arp-foot"><span>{L('Testler Test ve Değerlendirme ekranından girilir; ilk testten sonra sonuçlar burada görünür.','Tests are entered on the Testing & Assessment screen; results appear here after the first test.')}</span></div>}
  </div>;
}
