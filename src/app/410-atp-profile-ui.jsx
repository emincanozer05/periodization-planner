/* ═══ ATHLETIC PROFILE — the tab beside Profile ═══
   The athletic report, the sprint analysis, the FMS results (411), every test's latest
   result and the F-V summary. The Athletic Development Priorities and Exercise Exposure
   were taken off the tab: priorities saved earlier stay on `ath.trainingProfile` and are
   still read by atpRead(), and the exposure is still computed for the individualization
   JSON (atpSnapshot, 570). */
/* ---- The latest test results, at the top of the tab ----
   Movement Quality, Jump & Reactivity and Speed & Agility, each test as one small box
   with its most recent result, the date it was taken and how it moved against the
   result before it. Only the tests the athlete has actually done are shown — a category
   with none taken does not appear at all. The boxes are one width across the strip, and
   when there are more than eight they fold into two even rows. */
const ATH_TEST_BOXES=[
  {g:'move',id:'ankleDF',tr:'Ayak Bileği DF',en:'Ankle DF',u:'°',dir:'hi',bi:t=>[cmpN(t.ankleDF&&t.ankleDF.right),cmpN(t.ankleDF&&t.ankleDF.left)]},
  {g:'move',id:'aslr',tr:'ASLR',en:'ASLR',u:'/3',dir:'hi',bi:t=>[cmpN(t.aslr&&t.aslr.right),cmpN(t.aslr&&t.aslr.left)]},
  {g:'move',id:'ohs',tr:'Overhead Squat',en:'Overhead Squat',u:'/3',dir:'hi',get:t=>cmpN(t.ohs&&t.ohs.score)},
  {g:'move',id:'fms',tr:'FMS',en:'FMS',u:'/21',dir:'hi',get:t=>{const f=fmsCalc(t.fms);return f.n?f.total:null;}},
  {g:'move',id:'yBalance',tr:'Y Balance',en:'Y Balance',u:'%',dir:'hi',bi:t=>{const y=ybCalc(t.yBalance);return[y.compR,y.compL];}},
  {g:'jump',id:'verticalJump',tr:'Dikey Sıçrama',en:'Vertical Jump',u:'cm',dir:'hi',get:t=>cmpN(t.verticalJump)},
  {g:'jump',id:'cmj',tr:'CMJ',en:'CMJ',u:'cm',dir:'hi',get:t=>cmpN(t.cmj)},
  {g:'jump',id:'squatJump',tr:'Squat Jump',en:'Squat Jump',u:'cm',dir:'hi',get:t=>cmpN(t.squatJump)},
  {g:'jump',id:'dropJump',tr:'Drop Jump',en:'Drop Jump',u:'RSI',dir:'hi',get:t=>cmpN(t.dropJump)},
  {g:'jump',id:'horizontalJump',tr:'Yatay Sıçrama',en:'Horizontal Jump',u:'cm',dir:'hi',get:t=>cmpN(t.horizontalJump)},
  {g:'jump',id:'lateralCmj',tr:'Lateral CMJ',en:'Lateral CMJ',u:'cm',dir:'hi',bi:t=>[cmpN(t.lateralCmj&&t.lateralCmj.right),cmpN(t.lateralCmj&&t.lateralCmj.left)]},
  {g:'speed',id:'sprint',tr:'20 m Sprint',en:'20 m Sprint',u:'s',dir:'lo',get:t=>cmpN(t.sprint20m&&t.sprint20m.time)},
  {g:'speed',id:'tTest',tr:'T-Test',en:'T-Test',u:'s',dir:'lo',get:t=>cmpN(t.tTest)},
  {g:'speed',id:'fiveZeroFive',tr:'5-0-5',en:'5-0-5',u:'s',dir:'lo',get:t=>cmpN(t.fiveZeroFive)},
  {g:'speed',id:'laneAgility',tr:'Lane Agility',en:'Lane Agility',u:'s',dir:'lo',get:t=>cmpN(t.laneAgility)},
  {g:'speed',id:'curvedRun',tr:'Curved Run',en:'Curved Run',u:'s',dir:'lo',bi:t=>{const c=curvedRunCalc(t);return[c.r,c.l];}},
  {g:'speed',id:'shuttleRun',tr:'Shuttle Run',en:'Shuttle Run',u:'VO2max',get:t=>cmpN(t.shuttleRun)},
];
const ATH_TEST_GROUPS=['move','jump','speed'];
/* Every box with a result: its latest value(s), the date, and the change against the
   record before it (single-value tests) or the side-to-side gap (two-sided tests). */
function athLatestTests(ath){
  const ts=[...(ath.tests||[])].filter(t=>t&&t.date).sort((a,b)=>a.date.localeCompare(b.date));
  const out=[];
  ATH_TEST_BOXES.forEach(b=>{
    const vals=ts.map(t=>({t,v:b.bi?b.bi(t):b.get(t)}))
      .filter(x=>b.bi?(x.v[0]!=null||x.v[1]!=null):x.v!=null);
    if(!vals.length)return;
    const last=vals[vals.length-1],prev=vals[vals.length-2]||null;
    let delta=null,gap=null;
    if(b.bi){if(last.v[0]!=null&&last.v[1]!=null)gap=+Math.abs(last.v[0]-last.v[1]).toFixed(1);}
    else if(prev)delta=+(last.v-prev.v).toFixed(2);
    out.push({...b,v:last.v,date:last.t.date,delta,gap,good:delta==null||!b.dir?null:(b.dir==='hi'?delta>0:delta<0)});
  });
  return out;
}
const athTestFmt=v=>v==null?'—':String(+(Math.round(v*100)/100));
function AtpTestStrip({ath}){
  const all=athLatestTests(ath);
  const groups=ATH_TEST_GROUPS.map(g=>({g,meta:TEST_GROUPS.find(x=>x.id===g),items:all.filter(b=>b.g===g)})).filter(x=>x.items.length);
  if(!groups.length)return(<div className="ats ats-empty">
    <div className="ats-h"><b>{L('Son Test Sonuçları','Latest Test Results')}</b></div>
    <div className="ats-none">{L('Hareket Kalitesi, Sıçrama & Reaktivite ya da Hız & Çeviklik kategorisinde alınmış test yok. Testler Test ve Değerlendirme ekranından girilir.',
      'No Movement Quality, Jump & Reactivity or Speed & Agility test taken yet. Tests are entered on the Testing & Assessment screen.')}</div>
  </div>);
  const N=all.length,rows=N>8?2:1;
  const cols=groups.map(x=>Math.ceil(x.items.length/rows));
  return(<div className="ats">
    <div className="ats-h"><b>{L('Son Test Sonuçları','Latest Test Results')}</b><span>{L(`${N} test · her testin en son sonucu`,`${N} tests · each test's latest result`)}</span></div>
    <div className="ats-grid" style={{gridTemplateColumns:cols.map(c=>`minmax(0,${c}fr)`).join(' ')}}>
      {groups.map((x,gi)=><div key={x.g} className={`ats-g ats-${x.g}`} style={{'--cols':cols[gi]}}>
        <div className="ats-gh">{L(x.meta.tr,x.meta.en)}</div>
        <div className="ats-boxes">{x.items.map(b=><div key={b.id} className="ats-b" title={`${L(b.tr,b.en)} · ${fd(b.date)}`}>
          <div className="ats-n"><span>{L(b.tr,b.en)}</span><em>{b.u}</em></div>
          {b.bi?<div className="ats-v ats-bi">
              <span><small>{L('Sağ','R')}</small>{athTestFmt(b.v[0])}</span>
              <span><small>{L('Sol','L')}</small>{athTestFmt(b.v[1])}</span>
            </div>
            :<div className="ats-v">{athTestFmt(b.v)}{b.delta!=null&&b.delta!==0&&<i className={b.good==null?'':b.good?'up':'dn'}>{b.delta>0?'+':''}{athTestFmt(b.delta)}</i>}</div>}
          <div className="ats-d">{fd(b.date)}{b.gap!=null&&<span>{L('fark','gap')} {athTestFmt(b.gap)}</span>}</div>
        </div>)}</div>
      </div>)}
    </div>
  </div>);
}
function TrainingProfileTab({sprintWs,teamId,ath,athletes,updAth}){
  return(<div className="atp-wrap">
    <AthleticReport ath={ath} athletes={athletes}/>
    <SprintPanel key={JSON.stringify([sprintWs,teamId,ath.id])} ws={sprintWs} team={teamId} athlete={ath.id} ath={ath} athletes={athletes} updAth={updAth}/>
    <FmsResults key={ath.id} ath={ath}/>
    <details className="arp-more"><summary>{L("Tüm test sonuçları","All test results")}</summary><AtpTestStrip ath={ath}/></details>
    <FvSummaryCard ath={ath}/>
  </div>);
}
