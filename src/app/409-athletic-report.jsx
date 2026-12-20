/* Read-only athletic profile. Ratios and splits use a single battery, never
   a best or latest value from two different dates. */
function arpReadings(a,ref){
  const history={};
  const tests=(a.tests||[]).filter(t=>t?.date&&t.date<=ref).sort((a,b)=>a.date.localeCompare(b.date));
  const weights=phvRecords(a).filter(r=>r.weight).reverse();
  for(const t of tests){
    const put=(id,v)=>{
      if(!Number.isFinite(v))return;
      const series=history[id]||(history[id]=[]);
      if(series.at(-1)?.date===t.date)series.pop();
      series.push({v,date:t.date});
    };
    const [five,ten,twenty]=sprintGates(t).map(g=>g.t);
    const cod=cod505Calc(t),cmj=cmpN(t.cmj),sj=cmpN(t.squatJump);
    const bw=weights.find(r=>r.date<=t.date)?.weight;
    const squat=strCalc(t,'backSquat',bw);
    put('squat',squat.e1);put('relative',squat.rel);
    put('cmj',cmj);put('sj',sj);put('rsi',cmpN(t.dropJump));
    if(cmj>0&&sj>0)put('eur',cmj/sj);
    put('asym',asymPct(t.lateralCmj?.right,t.lateralCmj?.left,'hi'));
    put('five',five);put('ten',ten);put('twenty',twenty);
    if(ten>0&&twenty>ten)put('split',twenty-ten);
    put('left',cod.l);put('right',cod.r);put('best',cod.best);
    if(ten>0&&cod.best>0)put('cod',cod.best-ten);
    put('vift',cmpN(t.ift3015?.vift));
    const f=fmsCalc(t.fms);
    if(f.items.every(i=>i.filled&&(!i.bi||(i.right!=null&&i.left!=null))))put('fms',f.total);
    put('ohs',cmpN(t.ohs?.score));
    for(const side of ['left','right']){
      put('ankle'+side,cmpN(t.ankleDF?.[side]));
      put('aslr'+side,cmpN(t.aslr?.[side]));
    }
  }
  return history;
}
const arpNum=(v,sign=false)=>Number.isFinite(v)?(sign&&v>0?'+':'')+v.toLocaleString(REPORT_LANG==='tr'?'tr-TR':'en-US',{maximumFractionDigits:2}):'—';
function arpCompare(series,peers,lower){
  const last=series.at(-1),prev=series.at(-2);
  const n=peers.length;
  const mean=n?peers.reduce((a,b)=>a+b,0)/n:0;
  const sd=n>=3?Math.sqrt(peers.reduce((s,v)=>s+(v-mean)**2,0)/n):0;
  const z=last&&sd>1e-8?(last.v-mean)/sd*(lower?-1:1):null;
  const delta=prev?last.v-prev.v:null;
  return{series,last,prev,n,z,delta,swc:sd>1e-8?sd*.2:null};
}
function ArpRadar({rows}){
  const pt=(i,r)=>{const a=i*Math.PI/4;return[190+Math.sin(a)*r,140-Math.cos(a)*r];};
  const ring=r=>rows.map((_,i)=>pt(i,r).join(',')).join(' ');
  const points=rows.map(({z},i)=>z==null?null:pt(i,Math.max(0,Math.min(4,z+2))*24));
  return <svg viewBox="0 0 380 280" role="img" aria-label={L('Atletik profil z-skorları','Athletic profile z-scores')}>
    {[24,48,72,96].map(r=><polygon key={r} points={ring(r)} fill="none" stroke={r===48?'var(--tile-lbl)':'var(--tile-line)'} strokeDasharray={r===48?'4 3':undefined}/>)}
    {points.every(Boolean)&&<polygon fill="var(--arp-blue)" opacity=".16" points={points.map(p=>p.join(',')).join(' ')}/>}
    {rows.map((row,i)=>{
      const [x,y]=pt(i,108),end=pt(i,96),p=points[i],q=points[(i+1)%8];
      return <g key={row.id}>
        <line x1="190" y1="140" x2={end[0]} y2={end[1]} stroke="var(--tile-line)"/>
        <text x={x} y={y+4} fill="var(--text2)" fontSize="11" textAnchor={i%4===0?'middle':i<4?'start':'end'}>{row.short}</text>
        {p&&q&&<line x1={p[0]} y1={p[1]} x2={q[0]} y2={q[1]} stroke="var(--arp-blue)" strokeWidth="2"/>}
        {p&&<circle cx={p[0]} cy={p[1]} r="4" fill="var(--arp-blue)"><title>{row.label} {arpNum(row.z,true)}</title></circle>}
      </g>;
    })}
  </svg>;
}
function ArpTrend({series}){
  const a=series.slice(-8).map(p=>p.v);
  if(a.length<2)return null;
  const lo=Math.min(...a),span=Math.max(...a)-lo;
  return <svg viewBox="0 0 104 36" aria-hidden="true"><polyline fill="none" stroke="var(--arp-blue)" strokeWidth="2"
    points={a.map((v,i)=>[2+i*100/(a.length-1),span?32-28*(v-lo)/span:18].join(',')).join(' ')}/></svg>;
}
function AthleticReport({ath,athletes,qualities}){
  const ref=fmt(today),[group,setGroup]=useState('team');
  const phv=phvCompute(ath),pos=ath.position;
  const pool=useMemo(()=>[ath,...(athletes||[]).filter(a=>a.id!==ath.id)].map(a=>({
    position:a.position,maturity:phvLabel(a)?.status.id,h:arpReadings(a,ref)
  })),[ath,athletes,ref]);
  const h=pool[0].h;
  const peers=pool.filter(a=>group==='team'||(a[group]&&a[group]===pool[0][group]));
  const val=id=>h[id]?.at(-1)?.v;
  const read=(id,label,unit,lower=false,short=label)=>({id,label,unit,short,lower,
    ...arpCompare(h[id]||[],peers.map(p=>p.h[id]?.at(-1)?.v).filter(Number.isFinite),lower)});
  const sprint=read('ten',L('İvmelenme','Acceleration'),'s',true,'10 m');
  const aerobic=read('vift',L('Aerobik','Aerobic'),'km/h',false,'VIFT');
  const move=read('fms',L('Hareket kalitesi','Movement quality'),'/21',false,'FMS');
  const rows=[
    val('relative')!=null?read('relative',L('Maks. kuvvet','Max strength'),L('× VA squat','× BW squat'),false,'Squat'):
      read('squat',L('Maks. kuvvet','Max strength'),'kg e1RM',false,'Squat'),
    read('rsi',L('Reaktif kuvvet','Reactive strength'),'RSI',false,'RSI'),
    read('eur',L('Elastik (EUR)','Elastic (EUR)'),' ',false,'EUR'),sprint,
    read('split',L('Hız · 10–20 m','Speed · 10–20 m'),'s',true,'10–20 m'),
    val('cod')!=null?read('cod',L('Yön değiştirme','Change of direction'),'s Δ505',true,'Δ505'):
      read('best',L('Yön değiştirme','Change of direction'),'s 505',true,'505'),
    aerobic,move];
  const scored=rows.filter(r=>r.z!=null).sort((a,b)=>a.z-b.z);
  const weak=scored.find(r=>r.z<=-.5),strong=scored.filter(r=>r.z>=.5).reverse();
  const priorities=ATP_QUALITIES.filter(q=>qualities[q.id]?.priority==='high').map(q=>atpT(q.en));
  const tier=diTier(ath,ref),pain=athPainReports(ath,ref).map(p=>ctLabelIn(p.tag,REPORT_LANG==='tr'));
  const note=athPainNote(ath,ref);
  const injury=[...(ath.injuries||[])].sort((a,b)=>(b.date||'').localeCompare(a.date||''))[0];
  const {w,ws,bf,h:height}=athProfileBasics(ath);
  const growth=phvGrowthVelocity(phvRecords(ath));
  const maturity=phv.ok?L(phv.status.tr,phv.status.en)+' · '+arpNum(phv.offset,true)+' '+L('yıl','yr'):'—';
  const groups=[['team',L('Takım','Team')],['position',L('Pozisyon','Position')+(pos?' · '+pos:'')],['maturity',L('Olgunlaşma grubu','Maturity group')]];
  const line=(k,v)=><div className="arp-line" key={k}><span>{k}</span><b>{v}</b></div>;
  const fmtV=(v,u='')=>v==null?'—':arpNum(v)+' '+u;
  const pair=(a,b,u)=>val(a)==null&&val(b)==null?'—':[arpNum(val(a)),arpNum(val(b))].join(' · ')+' '+u;
  const tag=z=>z==null?L('Veri yetersiz','Insufficient data'):z>=.5?L('Güçlü','Strong'):z<=-.5?L('Zayıf','Weak'):L('Ortalama','Average');
  const tone=z=>z==null?'':z>=.5?'good':z<=-.5?'low':'';
  const changes=[read('cmj','CMJ','cm'),rows[1],{...sprint,label:'10 m'},read('left',L('505 sol','505 left'),'s',true),
    read('right',L('505 sağ','505 right'),'s',true),{...aerobic,label:'VIFT'}, {...move,label:'FMS'},
    read('ankleleft',L('Ayak bileği DF sol','Ankle DF left'),'°'),read('ankleright',L('Ayak bileği DF sağ','Ankle DF right'),'°')];
  const active=(ath.injuries||[]).filter(i=>!i.actualReturn).map(i=>i.location||i.type||L('Aktif sakatlık','Active injury'));
  const restrictions=(ath.constraintTags||[]).map(id=>ctLabelIn(id,REPORT_LANG==='tr'));
  const caution=[...new Set([...pain,note?.text,...restrictions,...(tier.zayif_halka||[]),...active].filter(Boolean))];
  const vift=val('vift');
  const cardNotes=[
    val('eur')!=null?L('EUR, CMJ yüksekliğinin squat jump yüksekliğine oranıdır.','EUR divides CMJ height by squat jump height.'):null,
    val('cod')!=null?L('Fark, en hızlı 505 ile aynı testteki 10 m süresini karşılaştırır.','The gap compares the best 505 with the same battery’s 10 m sprint.'):null,
    vift?L('15 saniyelik mesafe, son VIFT hızının %90’ı ile hesaplanır.','The 15-second distance uses 90% of the latest VIFT.'):null,
    tier.zayif_halka?.length?L('Kademeyi belirleyen ölçüm · ','Tier determined by · ')+tier.zayif_halka.join(' · '):null
  ];
  const cards=[
    [L('Kuvvet & Güç','Strength & Power'),changes[0],[
      ['SJ · EUR',pair('sj','eur','').replace(' · ',' cm · ')],['RSI',arpNum(val('rsi'))],[L('Lateral CMJ asimetrisi','Lateral CMJ asymmetry'),fmtV(val('asym'),'%')],['Squat e1RM',fmtV(val('squat'),'kg')]]],
    [L('Hız & Çeviklik','Speed & Agility'),changes[2],[
      ['5 m · 20 m',pair('five','twenty','s')],[L('505 sol · sağ','505 left · right'),pair('left','right','s')],['505 − 10 m',fmtV(val('cod'),'s')]]],
    [L('Aerobik','Aerobic'),changes[5],[
      ['90% VIFT',fmtV(vift&&vift*.9,'km/h')],['15 s · 90% VIFT',fmtV(vift&&vift*.9/3.6*15,'m')]]],
    [move.label,changes[6],[['OHS',fmtV(val('ohs'),'/3')],[L('ASLR sol · sağ','ASLR left · right'),pair('aslrleft','aslrright','')],[L('Ayak bileği DF sol · sağ','Ankle DF left · right'),pair('ankleleft','ankleright','°')]]]
  ];
  const context=[
    tier.gecerli&&L('Kademe T','Tier T')+tier.gecerli,
    ...(tier.zayif_halka||[]),...restrictions,...pain,...active,
    ...priorities.map(p=>L('Öncelik · ','Priority · ')+p)
  ].filter(Boolean);
  const summary=(key,title,main,sub)=><div className={'arp-tile '+key}><small>{title}</small><strong>{main}</strong><span>{sub}</span></div>;
  const insufficient=L('Karşılaştırma için veri yetersiz','Insufficient comparison data');
  const lastDate=Object.values(h).map(s=>s.at(-1).date).sort().at(-1);
  const goals={
    relative:L('Alt vücut kuvveti','Lower-body strength'),squat:L('Alt vücut kuvveti','Lower-body strength'),
    rsi:L('Kısa temaslı sıçrama tekniği','Short-contact jump technique'),
    eur:L('Karşı hareketli sıçrama tekniği','Countermovement jump technique'),
    ten:L('Çıkış ve ilk adımlar','Starts and first steps'),split:L('Sprintte hızlanmayı sürdürme','Continued sprint acceleration'),
    best:L('Frenleme ve dönüş tekniği','Braking and turning technique'),cod:L('Frenleme ve dönüş tekniği','Braking and turning technique'),
    vift:L('Aerobik kapasite','Aerobic capacity'),fms:L('Hareket taramasını gözden geçir','Review movement screening')
  };
  const target=priorities.join(' · ')||(weak&&goals[weak.id]);
  return <div className="arp">
    <div className="arp-top">
      <section><div className="arp-head"><b>{L('Koç Özeti','Coach Summary')}</b><span>{groups.find(g=>g[0]===group)[1]} · {lastDate?fd(lastDate):L('Test kaydı yok','No tests')}</span></div>
        <div className="arp-duo">
          {summary('low',L('Limitleyici faktör','Limiting factor'),weak?.label||(scored.length?L('Belirgin zayıflık yok','No clear weakness'):insufficient),
            weak?fmtV(weak.last.v,weak.unit)+' · z '+arpNum(weak.z,true)+' · '+fd(weak.last.date):L('Ölçülen nitelikler arasındaki en düşük z-skoru','Lowest measured z-score'))}
          {summary('focus',L('Öncelikli hedef','Priority goal'),target||L('Öncelik seçilmedi','No priority selected'),
            priorities.length?L('Koçun yüksek öncelik verdiği nitelikler','High priorities set by coach'):weak?L('Karşılaştırmaya göre öneri','Suggested from comparison'):L('Aşağıdan gelişim önceliği seçilebilir.','Select development priorities below.'))}
          {summary('good',L('Güçlü yanlar','Strengths'),strong.map(r=>r.label+' '+arpNum(r.z,true)).join(' · ')||(scored.length?L('Eşik üstü sonuç yok','None above threshold'):insufficient),L('Seçili grupta z ≥ +0,5','Selected group z ≥ +0.5'))}
          {summary('warn',L('Dikkat','Watch'),caution.join(' · ')||L('Kayıtlı uyarı yok','No recorded flags'),L('Ağrı bildirimleri, sakatlık ve tarama bulguları','Pain reports, injury and screening findings'))}
        </div>
      </section>
      <section><div className="arp-head"><b>{L('Antropometri','Anthropometry')}</b></div>
        <div className="arp-duo">{[[L('Boy','Height'),height,'cm'],[L('Kanat açıklığı','Wingspan'),ws,'cm'],[L('Kilo','Weight'),w,'kg'],[L('Yağ oranı','Body fat'),bf,'%']].map(([k,x,u])=>
          <div className="arp-tile" key={k} title={x?.date?fd(x.date):''}><small>{k}</small><strong>{fmtV(x?.v,u)}</strong></div>)}</div>
        {line('Ape index',ws&&height?arpNum(ws.v-height.v,true)+' cm':'—')}
        {line(L('Boy uzama hızı','Growth velocity'),fmtV(growth?.cmPerYear,L('cm/yıl','cm/yr')))}
      </section>
    </div>
    <section>
      <div className="arp-head"><b>{L('Atletik Parmak İzi','Athletic Fingerprint')}</b>
        <div className="arp-tabs">{groups.map(([id,label])=><button key={id} type="button" aria-pressed={id===group} disabled={id!=='team'&&!pool[0][id]} onClick={()=>setGroup(id)}>{label}</button>)}</div>
      </div>
      <div className="arp-fingerprint">
        <div className="arp-radar"><ArpRadar rows={rows}/><span>{ath.name} · {L('Kesikli çizgi grup ortalamasıdır (z = 0).','Dashed line shows the group mean (z = 0).')}</span></div>
        <div>
          <div className="arp-axis"><span>{L('Nitelik','Quality')}</span><span>{L('Değer','Value')}</span><span>−2　　 0　　 +2</span><span>z</span><span>{L('Durum','Status')}</span></div>
          {rows.map(r=><div key={r.id} className={'arp-axis '+tone(r.z)}>
            <b>{r.label}</b><span>{fmtV(r.last?.v,r.unit)}<small>n = {r.n}{r.last?' · '+fd(r.last.date):''}</small></span>
            <div className="arp-bar">{r.z!=null&&<i style={{width:Math.min(50,Math.abs(r.z)*25)+'%',[r.z<0?'right':'left']:'50%'}}/>}</div>
            <b>{arpNum(r.z,true)}</b><em>{r.last?tag(r.z):'—'}</em>
          </div>)}
          <p>{L('Her testin son sonucu kullanılır. Sürelerde düşük değer daha iyidir. En az 3 farklı sporcu ve değişken sonuçlar gerekir. |z| ≥ 0,5 güçlü veya zayıf olarak gösterilir.',
            'Latest result per test. Lower times score higher. Requires at least 3 athletes and nonzero variance. |z| ≥ 0.5 marks strengths or weaknesses.')}</p>
        </div>
      </div>
    </section>
    <div className="arp-cards">{cards.map(([title,r,lines],i)=><section key={title}>
      <div className="arp-head"><b>{title}</b></div>
      <div className={'arp-tile '+tone(r.z)}>
        <small>{r.label} · {r.last?tag(r.z):L('Veri yok','No data')}</small>
        <div className="arp-value"><strong>{fmtV(r.last?.v,r.unit)}</strong><ArpTrend series={r.series}/></div>
        <span>{r.last?fd(r.last.date):'—'} {r.prev?' · Δ '+arpNum(r.delta,true):''}</span>
      </div>
      {lines.map(([k,v])=>line(k,v))}
      {cardNotes[i]&&<p>{cardNotes[i]}</p>}
    </section>)}</div>
    <div className="arp-top">
      <section><div className="arp-head"><b>{L('Gerçek Değişim','Performance Change')}</b></div>
        <div className="arp-scroll"><table><thead><tr>{['Test',L('Son','Latest'),L('Önceki','Previous'),'Δ','SWC',L('Durum','Status'),L('Tarih','Date')].map(k=><th key={k}>{k}</th>)}</tr></thead>
          <tbody>{changes.filter(r=>r.last).map(r=>{
            const d=r.delta,valid=d!=null&&r.swc!=null;
            const beyond=valid&&Math.abs(d)>r.swc+1e-8;
            const up=r.lower?d<0:d>0;
            return <tr key={r.id}><td>{r.label} {r.unit}</td><td>{arpNum(r.last.v)}</td><td>{arpNum(r.prev?.v)}</td>
              <td>{arpNum(d,true)}</td><td>{arpNum(r.swc)}</td>
              <td><em className={beyond?(up?'good':'low'):''}>{!valid?'—':beyond?(up?L('İyileşme ↑','Improved ↑'):L('Düşüş ↓','Declined ↓')):L('Eşik içinde','Within SWC')}</em></td>
              <td>{fd(r.last.date)}</td></tr>;
          })}{!changes.some(r=>r.last)&&<tr><td colSpan={7}>{L('Karşılaştırılacak test kaydı yok.','No tests for comparison.')}</td></tr>}</tbody></table></div>
        <p>{L('SWC seçili grubun standart sapmasının %20’sidir. Oklar performans yönünü gösterir. Ölçüm hatası bilinmediğinden eşik aşımı tek başına kesin değişim göstermez.',
          'SWC is 20% of the selected group standard deviation. Arrows show performance direction. Without measurement error, crossing SWC alone cannot establish real change.')}</p>
      </section>
      <section><div className="arp-head"><b>{L('Bağlam & Kısıtlar','Context & Constraints')}</b></div>
        {line(L('Olgunlaşma tahmini','Estimated maturity'),maturity)}
        {line(L('Ağrı bildirimi','Reported pain'),pain.join(', ')||note?.text||'—')}
        {line(L('Son sakatlık','Latest injury'),injury?[injury.location,injury.type,injury.date&&fd(injury.date)].filter(Boolean).join(' · '):'—')}
        {line(L('Geçerli kademe','Effective tier'),tier.gecerli?'T'+tier.gecerli:'—')}
        {line('CMJ',h.cmj?fd(h.cmj.at(-1).date):'—')}
        {line('30-15 IFT',aerobic.last?fd(aerobic.last.date):'—')}
      </section>
    </div>
    <section><div className="arp-head"><b>{L('Program Motoruna Giden Profil','Programme Engine Profile')}</b></div>
      <div className="arp-tags">{context.length?[...new Set(context)].map(t=><em key={t}>{t}</em>):L('Henüz kademe, kısıt veya yüksek öncelik kaydı yok.','No tier, constraints or high priorities recorded.')}</div>
    </section>
  </div>;
}
