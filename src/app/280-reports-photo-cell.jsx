/* =========================================================
   GENERIC REPORTS RENDERER (used by team & athletes)
   ========================================================= */
function ReportsBody({days,weeks,selected,setSelected,ownerName,onExportPDF}){
  const{year,month}=selected;const ms=`${year}-${pad(month)}-01`;const me=fmt(new Date(year,month,0));
  const mWeeks=useMemo(()=>{const o=[];let c=sow(parseD(ms));while(c<=parseD(me)){const s=fmt(c),e=fmt(addD(c,6));
    o.push({wkStart:s,wkEnd:e,...monoWeek(monoCtx(days),'plan',null,s)});c=addD(c,7);}return o;},[days,ms,me]);
  const pMix=useMemo(()=>{const t={};Object.values(days).forEach(d=>{if(!d?.date||d.date<ms||d.date>me)return;
    (d.sessions||[]).forEach(s=>{const dur=+s.duration||0;t[s.purpose]=(t[s.purpose]||0)+dur;});});
    const tot=Object.values(t).reduce((a,b)=>a+b,0);
    return Object.entries(t).map(([k,v])=>({label:k,min:v,pct:tot?(v/tot*100):0})).sort((a,b)=>b.pct-a.pct);},[days,ms,me]);
  const acwrVal=useMemo(()=>calcACWR(days,fmt(today)),[days]);
  const acwrCls=acwrVal>1.5?'danger':acwrVal>=.8&&acwrVal<=1.3?'ok':'warn';
  const sLS=useMemo(()=>{if(!weeks?.length)return[];return weeks.map(w=>{const e=fmt(addD(parseD(w.week),6));
    const l=dailyLoads(days,w.week,e);return{week:w.week,load:l.reduce((a,b)=>a+b.load,0),target:w.volume*w.intensity/10};});},[weeks,days]);
  // daily sRPE chart for selected month
  const dailySRPE=useMemo(()=>{const out=[];let c=parseD(ms),e=parseD(me);while(c<=e){const k=fmt(c);out.push({date:k,sRPE:dSRPEAvg(days[k]),au:dLoad(days[k])});c=addD(c,1);}return out;},[days,ms,me]);

  return(<div>
    <div className="metrics">
      <div className={`metric ${acwrCls}`}><div className="ml">{L('ACWR (bugün)','ACWR (today)')}</div><div className="mv">{acwrVal.toFixed(2)}</div><div className="mh">{L('Güvenli 0.8-1.3 · Risk >1.5','Safe 0.8-1.3 · Risk >1.5')}</div></div>
      <div className="metric"><div className="ml">{L('Ay toplamı','Month total')}</div><div className="mv">{Math.round(mWeeks.reduce((a,b)=>a+b.total,0))}</div><div className="mh">{L('AU = sRPE × dk','AU = sRPE × min')}</div></div>
      <div className="metric"><div className="ml">{L('Ortalama planlanan monotoni','Mean planned monotony')}</div><div className="mv">{(v=>monoF2(v.length?v.reduce((a,b)=>a+b,0)/v.length:null))(mWeeks.map(w=>w.monotony).filter(v=>v!=null))}</div><div className="mh">{L('geçerli haftaların ortalaması','mean of the valid weeks')}</div></div>
      <div className="metric"><div className="ml">{L('Kaydedilen seanslar','Sessions logged')}</div><div className="mv">{Object.values(days).filter(d=>d?.date>=ms&&d?.date<=me).reduce((a,d)=>a+(d.sessions||[]).length,0)}</div><div className="mh">{L(`${exLabel(MN[month-1])} ${year} içinde`,`in ${MN[month-1]} ${year}`)}</div></div>
    </div>

    <div className="grid cols-2">
      <div className="panel"><h2>{L('Günlük sRPE','Daily sRPE')} — {MN[month-1]} {year}</h2><div className="chart-box sm">
        <ChartC type="line" chartData={{labels:dailySRPE.map(d=>fd(d.date).slice(0,5)),datasets:[
          {label:'sRPE (0-10)',data:dailySRPE.map(d=>+d.sRPE.toFixed(1)),borderColor:'#22d3ee',backgroundColor:'rgba(34,211,238,.15)',tension:.25,fill:true,borderWidth:2,yAxisID:'y'},
          {label:L('Günlük AU','Daily AU'),data:dailySRPE.map(d=>d.au),borderColor:'#f97316',tension:.25,borderWidth:2,yAxisID:'y1'}]}}
          options={{responsive:true,maintainAspectRatio:false,...CHART_DARK,scales:{x:CHART_DARK.scales.x,y:{...CHART_DARK.scales.y,position:'left',max:10,title:{display:true,text:'sRPE',color:'#94a3b8'}},y1:{position:'right',ticks:{color:'#94a3b8'},grid:{drawOnChartArea:false},beginAtZero:true,title:{display:true,text:'AU',color:'#94a3b8'}}},plugins:{legend:{position:'bottom',labels:CHART_DARK.plugins.legend.labels}}}}/>
      </div></div>
      <div className="panel"><h2>{L('Haftalık Monotoni · Planlanan','Weekly Monotony · Planned')}</h2><div className="chart-box sm">
        <ChartC type="bar" chartData={{labels:mWeeks.map(w=>fd(w.wkStart).slice(0,5)),datasets:[{label:L('Monotoni','Monotony'),data:mWeeks.map(w=>w.monotony),
          backgroundColor:mWeeks.map(w=>monoVerdict(w).dot)}]}}
          options={{responsive:true,maintainAspectRatio:false,...CHART_DARK,plugins:{legend:{display:false}}}}/>
      </div></div>
    </div>

    <div className="grid cols-2">
      <div className="panel"><h2>{L('Antrenman Amacı Dağılımı','Training Purpose Distribution')}</h2><div className="chart-box sm">
        {pMix.length>0?<ChartC type="doughnut" chartData={{labels:pMix.map(p=>exLabel(p.label)),datasets:[{data:pMix.map(p=>+p.pct.toFixed(1)),
          backgroundColor:['#06b6d4','#8b5cf6','#f97316','#ec4899','#10b981','#f59e0b','#ef4444','#22d3ee','#a855f7','#84cc16','#f43f5e']}]}}
          options={{responsive:true,maintainAspectRatio:false,plugins:{legend:{position:'right',labels:{color:'#334155'}}}}}/>
        :<div className="empty-st">{L('Bu ay için veri yok','No data for this month')}</div>}
      </div></div>
      <div className="panel"><h2>{L('Haftalık Detay','Weekly Detail')}</h2>
        <table><thead><tr><th>{L('Hafta','Week')}</th><th>{L('Toplam','Total')}</th><th>{L('Ort.','Mean')}</th><th>SD</th><th>{L('Mono','Mono')}</th><th>{L('Zorlanma','Strain')}</th><th>{L('İşaret','Flag')}</th></tr></thead><tbody>
          {mWeeks.map(w=><tr key={w.wkStart}><td>{fd(w.wkStart).slice(0,5)}</td><td>{monoF0(w.total)}</td><td>{monoF0(w.mean)}</td><td>{monoF2(w.sd)}</td>
            <td>{monoF2(w.monotony)}</td><td>{monoF0(w.strain)}</td>
            <td style={{color:monoVerdict(w).c}}>{monoVerdict(w).t}</td></tr>)}</tbody></table>
      </div>
    </div>
  </div>);
}

/* =========================================================
   YÜK RAPORU VERİSİ — haftalık ve aylık çıktının ortak kurucusu
   =========================================================
   Her sayı ekrandakiyle aynı yoldan: monotoni, zorlanma ve dinamik referans 085'in haftası
   (monoWeek; biten hafta gerçekleşen, süren/gelecek hafta planlanan yükten, kaynağı yanında yazar),
   sporcunun günlük yükü athDayLoad, ACWR teamLoadStats (sporcu başına, sonra ortalama).
   Aylık monotoni yalnız ay içinde biten geçerli haftaların ortalamasıdır; ayın bütün günlerinin
   monotonisi değildir. Yük "sporcu başına ortalama AU" olarak verilir (o gün/hafta yük kaydı olan
   sporcuların ortalaması); takım toplamı sporcu tablosunun alt satırında.
   Antrenman türü: sessionType (Kuvvet, Takım antrenmanı, Hız…). Antrenman odağı: seansın
   odak listesi (sesFocus) — çok odaklı bir seansın süresi odaklarına EŞİT bölünür; böylece
   dağılımın toplamı gerçek antrenman dakikasına eşit kalır. (Eski çıktı `purpose` metnini
   olduğu gibi grupluyordu: "Strength, Power, …" gibi her birleşim ayrı bir satır oluyordu.) */
const RPT_TYPE_LBL={strength:['Kuvvet & Güç','Strength & Power'],practice:['Takım antrenmanı','Team practice'],speed:['Hız & Çeviklik','Speed & Agility'],
  recovery:['Toparlanma','Recovery'],match:['Maç','Match'],endurance:['Kondisyon','Conditioning']};
const RPT_TYPE_COL={strength:'#16a34a',practice:'#f97316',speed:'#9333ea',recovery:'#0d9488',match:'#dc2626',endurance:'#0891b2'};
const RPT_PAL=['#1f7cc2','#16a34a','#9333ea','#f97316','#0891b2','#db2777','#ca8a04','#dc2626','#4f46e5','#65a30d','#0d9488','#78716c'];
function buildLoadReport({team,kind,from,to,label,dayLoad,teamFirst}){
  const tk=fmt(today);
  const ref=to<=tk?to:(from<=tk?tk:to);
  const ath=(team.athletes||[]);
  const days=[];for(let c=parseD(from);fmt(c)<=to;c=addD(c,1))days.push(fmt(c));
  const mctx=monoCtx(team.days,ath,tk,monoMinPctOf(team.setup));
  const weekStarts=[];for(let c=sow(parseD(from));fmt(c)<=to;c=addD(c,7))weekStarts.push(fmt(c));
  const mean=a=>{const v=a.filter(x=>x!=null&&!isNaN(x));return v.length?v.reduce((x,y)=>x+y,0)/v.length:null;};
  /* Henüz gelmemiş günler sayılmaz: ayın ortasında basılan aylık rapor, planlanmış ama
     yapılmamış seansları "yapılmış" gibi göstermesin (yük, gün, seans, dağılım, haftalar). */
  const done=days.filter(k=>k<=tk);
  /* Günlük yük: haftalık raporda haftanın kaynağından, aylıkta yalnız gerçekleşen kayıtlardan.
     Kaydı olmayan günde planlanan yük gerçekleşenin yerine geçmez. */
  const tm=kind==='week'?monoWeek(mctx,monoDefaultSrc(from,tk),null,from):null;
  const actDay=k=>{const ws=fmt(sow(parseD(k)));return monoWeek(mctx,'act',null,ws).days[diffD(ws,k)];};
  const daily=days.map((k,i)=>{const x=tm?tm.days[i]:actDay(k);
    const ses=(((team.days||{})[k]||{}).sessions||[]).map(s=>({name:s.name||'',type:sessionType(s),duration:Number(s.duration)||0}));
    return{k,fut:k>tk,avg:x.v!=null?x.v:x.known||0,n:x.n||0,ses};});
  /* Seanslar: tür ve odak dağılımı (dakika). */
  const typeM={},focM={};let nSes=0,mins=0;
  done.forEach(k=>(((team.days||{})[k]||{}).sessions||[]).forEach(s=>{const d=Number(s.duration)||0;nSes++;mins+=d;if(!d)return;
    const t=sessionType(s);(typeM[t]||(typeM[t]={min:0,n:0}));typeM[t].min+=d;typeM[t].n++;
    const fs=sesFocus(s);const keys=fs.length?fs:['—'];keys.forEach(f=>{(focM[f]||(focM[f]={min:0,n:0}));focM[f].min+=d/keys.length;focM[f].n++;});}));
  const dist=(m,lab,col)=>{const tot=Object.values(m).reduce((x,y)=>x+y.min,0);
    return Object.entries(m).map(([k,v],i)=>({key:k,label:lab(k),color:col(k,i),min:Math.round(v.min),n:v.n,pct:tot?v.min/tot*100:0})).sort((x,y)=>y.min-x.min);};
  const types=dist(typeM,k=>L(...(RPT_TYPE_LBL[k]||[k,k])),k=>RPT_TYPE_COL[k]||'#78716c');
  const focus=dist(focM,k=>k==='—'?L('Belirtilmemiş','Not set'):focusLabel(k),(k,i)=>k==='—'?'#a8a29e':RPT_PAL[i%RPT_PAL.length]);
  focus.forEach((f,i)=>{if(f.key!=='—')f.color=RPT_PAL[i%RPT_PAL.length];});
  /* Haftalar: ay için ayın haftaları; hafta için o hafta ve önceki üç hafta (bağlam). */
  const wks=(kind==='week'?[-3,-2,-1,0].map(o=>fmt(addD(parseD(from),o*7))):weekStarts).map(ws=>{
    const we=fmt(addD(parseD(ws),6));const wr=we<=tk?we:(ws<=tk?tk:we);
    const m=monoWeek(mctx,monoDefaultSrc(ws,tk),null,ws);
    const loads=ath.map(a=>athLoadSum(a,ws,we)).filter(x=>x>0);
    return{ws,we,fut:ws>tk,m,src:m.src,load:m.src==='plan'||m.isComplete?m.total:mean(loads),mono:m.monotony,strain:m.strain,
      acwr:ws>tk?0:teamLoadStats(ath,dayLoad,wr,teamFirst).acwr};});
  /* Sporcular. */
  const cols=kind==='week'?days.map((k,i)=>({k,lab:DN[i]})):weekStarts.map(ws=>({k:ws,lab:fd(ws).slice(0,5)}));
  const rows=ath.map(a=>{
    const v=kind==='week'?monoWeek(mctx,'act',a,from).days.map(d=>d.v!=null?d.v:d.known||null)
      :weekStarts.map(ws=>monoWeek(mctx,'act',a,ws).days.reduce((t,d)=>t+(d.dk<from||d.dk>to?0:d.v!=null?d.v:d.known||0),0));
    const total=v.reduce((x,y)=>x+(y||0),0);
    /* Sporcunun gerçekleşen haftası: haftalıkta kendi referansıyla, aylıkta geçerli haftaların ortalaması. */
    const mw=weekStarts.map(ws=>monoWeek(mctx,'act',a,ws)).filter(w=>w.end<tk&&w.end>=from&&w.end<=to);
    const monos=mw.map(w=>w.monotony).filter(x=>x!=null),m=kind==='week'?monoWeek(mctx,'act',a,from):null;
    const w=athLoadWindows(a,ref);
    const rpe=mean(days.map(k=>athDayRPE(a,k)));
    const rd=mean((a.wellness||[]).filter(x=>x.date>=from&&x.date<=to&&x.readiness!==''&&x.readiness!=null).map(x=>Number(x.readiness)));
    return{name:a.name||'—',pos:posOf(a.position)||'',v,total,acwr:w.ch>0?athACWR(a,ref):null,mono:mean(monos),m,monoN:monos.length,rpe,rd};
  }).sort((x,y)=>y.total-x.total);
  const active=rows.filter(r=>r.total>0);
  const past=wks.filter(w=>w.src==='act'&&w.we>=from&&w.we<=to&&w.m.monotony!=null);
  const monoAvg=kind==='week'?tm.monotony:mean(past.map(w=>w.mono));
  const strainAvg=kind==='week'?tm.strain:mean(past.map(w=>w.strain));
  const acwr=teamLoadStats(ath,dayLoad,ref,teamFirst).acwr;
  const wl=ath.flatMap(a=>(a.wellness||[]).filter(x=>x.date>=from&&x.date<=to));
  const rdAll=mean(wl.map(x=>x.readiness===''||x.readiness==null?null:Number(x.readiness)));
  return{kind,label,teamName:(team.setup&&team.setup.teamName)||'',from,to,ref,
    partial:done.length<days.length,
    kpi:{load:tm&&(tm.src==='plan'||tm.isComplete)?tm.total:mean(active.map(r=>r.total))||0,loadSrc:tm?tm.src:'act',nAth:tm&&tm.isComplete&&tm.src==='act'?tm.included:active.length,trainDays:daily.filter(d=>!d.fut&&(d.avg>0||d.ses.length)).length,nDays:done.length,
      nSes,mins,mono:monoAvg,strain:strainAvg,m:tm,monoN:past.length,monoOf:wks.filter(w=>w.we>=from&&w.we<=to&&w.we<tk).length,acwr,rd:rdAll,rpe:mean(rows.map(r=>r.rpe))},
    daily,weeks:wks,types,focus,cols,rows,colTot:cols.map((_,i)=>rows.reduce((x,r)=>x+(r.v[i]||0),0))};
}

/* =========================================================
   TEAM REPORTS
   ========================================================= */
function TeamReports({team,weeks,selected,setSelected,updateTeam}){
  const{year,month}=selected;
  const ms=`${year}-${pad(month)}-01`;
  const me=fmt(new Date(year,month,0));
  // Team daily load (AU) by date for the trend chart and ACWR. Monotony and strain do not read
  // this map: it mixes planned and logged load, they keep the two apart (085).
  const teamDaily=useMemo(()=>teamDailyLoadMap(team.days,team.athletes),[team.days,team.athletes]);
  const dayLoad=d=>Math.round(teamDaily[d]||0);
  // Load Monitoring uses the same calendar-matching session-AU sum everywhere (trend, ACWR, monotony).
  const dayAvg=dayLoad;
  /* The squad's first day with load, so the team curve's chronic side divides by four
     weeks once its record is that long (see loadWindows). */
  const teamFirst=useMemo(()=>firstLoadKey(teamDaily),[teamDaily]);


  const refDate=me<=fmt(today)?me:fmt(today);   // end of selected month, capped at today
  // ---- Load Monitoring summary (acute/chronic means, monotony, strain) at the selected week's end ----
  const[lmWeek,setLmWeek]=useState(()=>fmt(sow(parseD(refDate))));   // Archivoy of the reference week
  const lmEnd=fmt(addD(parseD(lmWeek),6));                            // Sunday of that week
  // Metrics reference date: the selected week's Sunday, but never a future day. For the
  // in-progress week the Sunday hasn't happened yet, and using it pads the acute window
  // with empty future days (steady 500 AU/day reads ACWR 0.18 on Archivoy instead of 1.00).
  const lmRef=lmEnd<=fmt(today)?lmEnd:fmt(today);
  // Acute (7d) / chronic (28d) / ACWR averaged per athlete, like the monotony below.
  const lmLoad=teamLoadStats(team.athletes,dayAvg,lmRef,teamFirst);
  // Monotony and strain of the selected Mon–Sun week: the engine's own week (085), on the same
  // source the calendar opens that week with, so the two screens show the identical number.
  const mWk=monoWeek(monoCtx(team.days,team.athletes),monoDefaultSrc(lmWeek),null,lmWeek);
  const lmMonoZone=monoVerdict(mWk);   // monotony sits in a small tile under the ACWR
  const lmAcwrZ=acwrZoneOf(lmLoad.acwr,lmLoad.acwr>0);
  const[lmWin,setLmWin]=useState(7);
  // Per-day daily load + rolling acute(7d)/chronic(28d) means, over the trend window.
  // The window always ENDS on the selected week's Sunday (not on `lmRef`, which is clamped
  // to today) — every window length is a multiple of 7, so the chart always reads
  // Archivoy → Sunday. Days still ahead simply plot as 0.
  const lmTrend=useMemo(()=>{const out=[];const tk=fmt(today);
    for(let i=lmWin-1;i>=0;i--){
      const k=fmt(addD(parseD(lmEnd),-i));const daily=dayAvg(k);
      // Rolling means are left blank past today: their windows would be padded with days
      // that simply haven't happened yet and the lines would nosedive at the week's end.
      if(k>tk){out.push({k,daily,acute:null,chronic:null});continue;}
      const w=loadWindows(dayAvg,k,teamFirst);const a=w.ac/7,c=w.ch/(w.weeks*7);
      out.push({k,daily,acute:Math.round(a),chronic:Math.round(c)});}
    return out;},[teamDaily,teamFirst,lmEnd,lmWin]);
  // Aynı günlerin takım ortalaması HR bölgeleri (Polar) — günün yük çubuğunun içinde, bölge payına göre (429).
  const lmZ=useTeamHrZones(team.id,lmTrend.map(d=>d.k));
  const lmDaily=lmTrend.map(d=>d.daily);
  const lmZs=pwZoneDatasets(lmZ,lmDaily);
  const lmZOn=lmDaily.map((_,i)=>lmZs.length>0&&!!pwZoneDay(lmZ,lmDaily,i));

  const monthLabel=MN[month-1]+' '+year;
  /* Haftalık ve aylık rapor aynı kurucudan (buildLoadReport): ekrandaki kartla, takvimle ve
     panoyla aynı hesaplar (sporcu başına monotoni ve ACWR, sonra ortalama). */
  const rptBase={team,dayLoad,teamFirst};
  const printMonthly=()=>printLoadReport(buildLoadReport({...rptBase,kind:'month',from:ms,to:me,label:monthLabel}));
  // Haftalık rapor: Yük Takibi'nde seçili hafta (Haftalık Görünüm'ün hafta seçicisi).
  const printWeekly=()=>{const wkS=lmWeek,wkE=fmt(addD(parseD(wkS),6));
    printLoadReport(buildLoadReport({...rptBase,kind:'week',from:wkS,to:wkE,label:fd(wkS)+' – '+fd(wkE)}));};

  const stepMonth=n=>{const d=new Date(year,month-1+n,1);const y=d.getFullYear(),m=d.getMonth()+1;
    setSelected({...selected,year:y,month:m,date:`${y}-${pad(m)}-01`});};
  const fwd=ds=>{const d=parseD(ds);return d.getDate()+' '+MN[d.getMonth()];};

  return(<div>
    <PageHero title={L('Yük Takibi','Load Monitoring')}
      sub={L(`Haftalık ve aylık yük, monotoni ve ACWR · ${team.setup.teamName}`,
             `Weekly and monthly load, monotony and ACWR · ${team.setup.teamName}`)}
      stats={[{v:monthLabel,l:L('Rapor ayı','Report month')},
              {v:(team.athletes||[]).length,l:L('Sporcu','Athletes')}]}>
      <button className="btn sec sm" onClick={printWeekly}>{L('Haftalık Rapor','Weekly Report')}</button>
      <button className="btn sm" onClick={printMonthly}>{L('Aylık Rapor','Monthly Report')}</button>
    </PageHero>
    {/* Rapor seçici: ay ve hafta ‹ › ile, her birinin yanında kendi çıktısı. Haftalık rapor
        aşağıdaki Haftalık Görünüm'le aynı haftayı basar (ikisi aynı seçimi paylaşır). */}
    <div className="panel rp-bar">
      <div className="rp-grp">
        <span className="rp-k">{L('Aylık rapor','Monthly report')}</span>
        <div className="rp-step">
          <button onClick={()=>stepMonth(-1)} title={L('Önceki ay','Previous month')}>‹</button>
          <b>{monthLabel}</b>
          <button onClick={()=>stepMonth(1)} title={L('Sonraki ay','Next month')}>›</button>
        </div>
        <button className="btn sm" onClick={printMonthly}>{L('Aylık Rapor Al','Print Monthly')}</button>
      </div>
      <div className="rp-grp">
        <span className="rp-k">{L('Haftalık rapor','Weekly report')}</span>
        <div className="rp-step">
          <button onClick={()=>setLmWeek(fmt(addD(parseD(lmWeek),-7)))} title={L('Önceki hafta','Previous week')}>‹</button>
          <b>{fwd(lmWeek)} – {fwd(lmEnd)}</b>
          <button onClick={()=>setLmWeek(fmt(addD(parseD(lmWeek),7)))} title={L('Sonraki hafta','Next week')}>›</button>
        </div>
        <button className="btn sec sm" onClick={printWeekly}>{L('Haftalık Rapor Al','Print Weekly')}</button>
      </div>
      <div className="rp-note">{L('Raporlar A4 yatay basılır: göstergeler, günlük yük, ACWR ve monotoni, antrenman türü ve odağı dağılımı, sporcu tablosu.','Reports print on A4 landscape: key metrics, daily load, ACWR and monotony, training type and focus split, athlete table.')}</div>
    </div>

    <div className="lm-head" style={{display:'flex',alignItems:'flex-start',justifyContent:'space-between',flexWrap:'wrap',gap:12,marginBottom:16}}>
      <div>
        <div className="lm-title">{L('Haftalık Görünüm','Week View')}</div>
        <div className="lm-sub">{L('Akut:kronik iş yükü, antrenman monotonisi ve wellness trendleri','Acute:chronic workload, training monotony & wellness trends')}</div>
      </div>
      <div style={{display:'flex',alignItems:'center',gap:10,flexWrap:'wrap'}}>
        <div className="lm-wksel">
          <button onClick={()=>setLmWeek(fmt(addD(parseD(lmWeek),-7)))} title={L('Önceki hafta','Previous week')}>‹</button>
          <span className="lm-wklbl"><span className="lm-wkk">{L('Hafta','Week of')}</span>{fwd(lmWeek)} – {fwd(lmEnd)}</span>
          <button onClick={()=>setLmWeek(fmt(addD(parseD(lmWeek),7)))} title={L('Sonraki hafta','Next week')}>›</button>
          <button className="lm-wknow" onClick={()=>setLmWeek(fmt(sow(today)))} title={L('Bu haftaya git','Jump to current week')}>{L('Şimdi','Now')}</button>
        </div>
        <div className="lb-seg">
          {[7,14,21].map(n=><button key={n} className={lmWin===n?'on':''} onClick={()=>setLmWin(n)}>{n}d</button>)}
        </div>
      </div>
    </div>

    <div className="lm-grid" style={{marginBottom:16}}>
      {/* Büyük sayı takımın ortalama ACWR'ı (her sporcunun akut ÷ kronik oranı, sonra ortalama);
          haftanın monotonisi alttaki küçük kutulardan birinde. */}
      <div className="lm-gauge-card">
        <div className="lac-head">
          <span className="lac-title">{L('Ort. ACWR','Avg ACWR')}</span>
          <span className="lac-zone" style={{color:lmAcwrZ.dot}}><span className="lac-zdot" style={{background:lmAcwrZ.dot}}/>{exLabel(lmAcwrZ.t||'').toUpperCase()}</span>
        </div>
        <div className="lac-sub">{L(`Akut:kronik · ${lmLoad.n||0} sporcu ortalaması`,`Acute:chronic · avg across ${lmLoad.n||0} athlete${(lmLoad.n||0)===1?'':'s'}`)}</div>
        <div className="lac-val" style={{color:lmAcwrZ.c}}>{lmLoad.acwr?lmLoad.acwr.toFixed(2):'—'}</div>
        <div className="lac-vsub">{L('her sporcunun akut ÷ kronik oranı, sonra ortalama','each athlete\'s acute ÷ chronic, averaged')}</div>
        <AcwrBar value={lmLoad.acwr}/>
        <div className="lm-mini">
          <div className="m"><div className="mc"><div className="k">{L('Akut · 7g','Acute · 7d')}</div><div className="v" style={{color:'#3b6ef5'}}>{Math.round(lmLoad.acute).toLocaleString('en-US').replace(/,/g,'.')}</div></div></div>
          <div className="m"><div className="mc"><div className="k">{L('Kronik · 28g','Chronic · 28d')}</div><div className="v">{Math.round(lmLoad.chronic).toLocaleString('en-US').replace(/,/g,'.')}</div></div></div>
          <div className="m" title={`${monoSrcTxt(mWk.src)} · ${lmMonoZone.t} · ${L('Referans','Reference')} ${monoRange(mWk.ref.mono)}`}><div className="mc"><div className="k">{L('Monotoni','Monotony')} · {monoSrcTxt(mWk.src)}</div><div className="v" style={{color:lmMonoZone.c}}>{monoF2(mWk.monotony)}</div></div></div>
          <div className="m" title={`${monoSrcTxt(mWk.src)} · ${monoVerdict(mWk,'strain').t}`}><div className="mc"><div className="k">{L('Zorlanma','Strain')} · {monoSrcTxt(mWk.src)}</div><div className="v">{monoF0(mWk.strain)}</div></div></div>
        </div>
      </div>
      <div className="lm-trend-card">
        <div className="lm-th">
          <div><h3 style={{display:'inline'}}>{L('Takım Yük Trendi','Team Load Trend')}</h3><span className="lm-th-sub">{L(`sporcu başına ort. AU · akut ve kronik${lmZs.length?' · HR Zone dağılımı çubuk içinde':''} · ${lmWin} gün · Pzt–Paz`,`avg AU / athlete · acute & chronic${lmZs.length?' · HR zone split inside the bar':''} · ${lmWin} days · Mon–Sun`)}</span></div>
        </div>
        <div className="chart-box" style={{flex:1,minHeight:240}}>
          {/* One week fits weekday names; longer windows would crowd, so those stay dd/mm. */}
          <ChartC type="bar" chartData={{labels:lmTrend.map(d=>lmWin===7?DN[(parseD(d.k).getDay()+6)%7]:fd(d.k).slice(0,5)),datasets:[
            {type:'bar',label:L('Günlük','Daily'),data:lmTrend.map((d,i)=>lmZOn[i]?null:d.daily),stack:'load',yAxisID:'y',backgroundColor:vGrad('rgba(99,140,255,.95)','rgba(59,110,245,.12)'),hoverBackgroundColor:vGrad('rgba(130,165,255,1)','rgba(59,110,245,.3)'),borderRadius:0,borderSkipped:false,order:3,categoryPercentage:.82,barPercentage:.9},
            {type:'line',label:L('Akut 7g','Acute 7d'),data:lmTrend.map(d=>d.acute),borderColor:'#f59e0b',backgroundColor:vGrad('rgba(245,158,11,.28)','rgba(245,158,11,0)'),tension:.4,borderWidth:2.5,pointRadius:0,pointHoverRadius:5,pointBackgroundColor:'#f59e0b',fill:true,order:1,stack:'acute'},
            {type:'line',label:L('Kronik 28g','Chronic 28d'),data:lmTrend.map(d=>d.chronic),borderColor:'#a78bfa',backgroundColor:'#a78bfa',borderDash:[6,5],tension:.4,borderWidth:2,pointRadius:0,pointHoverRadius:4,fill:false,order:2,stack:'chronic'},
            ...lmZs
          ]}}
            options={{responsive:true,maintainAspectRatio:false,...CHART_DARK,
              interaction:{mode:'index',intersect:false},hover:{mode:'index',intersect:false},
              // Bölgeler günün yük çubuğunun dilimleri: yük ve bölgeler aynı `load` yığınında, tek
              // çubuk. Eksen yığınlı; akut ve kronik çizgiler kendi yığınlarında, toplanmazlar.
              scales:{x:{...CHART_DARK.scales.x,stacked:true,ticks:{...CHART_DARK.scales.x.ticks,maxTicksLimit:9,autoSkip:true,maxRotation:0}},y:{...CHART_DARK.scales.y,stacked:true}},
              plugins:{legend:{display:true,position:'top',align:'end',labels:{color:'#cdd3dc',font:{size:11,family:"'Archivo','IBM Plex Mono',monospace"},usePointStyle:true,pointStyle:'rect',boxWidth:8,padding:14,sort:(a,b)=>a.datasetIndex-b.datasetIndex}},
                tooltip:{mode:'index',intersect:false,filter:i=>i.raw!=null,callbacks:{
                  title:items=>{const d=lmTrend[items[0].dataIndex];if(!d)return'';const dt=parseD(d.k);return `${MN[dt.getMonth()]} ${dt.getDate()}, ${dt.getFullYear()}`;},
                  // Bölgeye bölünen günde "Günlük" dilimlerin toplamı olarak başta yazılır.
                  beforeBody:items=>{const ix=items[0]&&items[0].dataIndex;return lmZOn[ix]?`${L('Günlük','Daily')}: ${Math.round(lmDaily[ix])}`:'';},
                  label:i=>i.dataset.zmin?`${i.dataset.label}: ${i.dataset.zmin[i.dataIndex]} ${L('dk','min')} · ${pwPct(i.dataset.zpct[i.dataIndex])}`:`${i.dataset.label}: ${Math.round(i.parsed.y)}`,
                  // Yükü olmayan günde bölge dilimi çizilemez: dakikalar burada yazılır.
                  footer:items=>{const ix=items[0]&&items[0].dataIndex;const p=lmZ.per[ix];if(!p||!p.n)return'';
                    const head=L(`HR Zone: ${p.n} sporcunun ortalaması`,`HR zones: mean of ${p.n} athletes`);
                    return lmZOn[ix]?head:[head,p.avg.map((v,z)=>`Z${z+1} ${Math.round(v/6)/10}`).join(' · ')+' '+L('dk','min')];}}}}}}/>
        </div>
        <TeamHrZoneSummary Z={lmZ}/>
      </div>
    </div>

    <AthleteLoadBoard athletes={team.athletes} refDate={lmRef} teamId={team.id}
      updAth={updateTeam?(id,f)=>updateTeam(team.id,t=>({athletes:(t.athletes||[]).map(a=>a.id===id?{...a,...f(a)}:a)})):null}/>

    {/* Takım Yük: pliometrik temaslar, takım ve sporcu bazında (677). */}
    <PlyoLoadPanel key={team.id} athletes={team.athletes} team={team} setup={team.setup}
      updAth={updateTeam?(id,f)=>updateTeam(team.id,t=>({athletes:(t.athletes||[]).map(a=>a.id===id?{...a,...f(a)}:a)})):null}/>

    <MonotonyPanel key={team.id} team={team} refWeek={lmWeek} updateTeam={updateTeam}/>

    {/* Training Purpose Distribution is not on this screen any more. Minutes by purpose
        say what was PLANNED, not what the squad carried, and read beside monotony and
        ACWR — which are both built from what the athletes actually logged — it invited
        the two to be compared. The figure is still computed above and still printed on
        the weekly report, which is where it is read against the plan it belongs to. */}
  </div>);
}

/* =========================================================
   HAFTALIK MONOTONİ — takım ve sporcular, kendi geçmişlerine göre
   =========================================================
   Hesap 085'ten: aynı hafta ve aynı kaynak için takvimdeki, profildeki ve rapordaki sayının aynısı.
   Üstte hafta şeridi (tıklanan hafta seçilir, ‹ › dört hafta kaydırır). Grafikte her haftanın
   referans bandı yalnız O HAFTADAN ÖNCEKİ 12 haftadan çizilir. Sağdaki kart seçili haftanın dört
   ölçüsü; karta tıklayınca ayrıntı açılır. Altta haftanın nedeni: günlük yük dağılımı ve sporcu
   tablosu. Eksik günler tabloda görünür kalır ve koç oradan tek tek doğrulayabilir. */
const MN_VIEWS=[4,8,12,24,'season'];
const MN_SORTS=[['mono',()=>L('Monotoni','Monotony')],['load',()=>L('Haftalık yük','Weekly load')],['strain',()=>L('Zorlanma','Strain')],['z',()=>L('Z-skoru','Z-score')],['full',()=>L('Veri tamlığı','Data completeness')]];
function MonotonyPanel({team,refWeek,updateTeam}){
  const tk=fmt(today),curWk=fmt(sow(today)),maxWk=fmt(addD(parseD(curWk),56));
  const start=refWeek?(refWeek>maxWk?maxWk:refWeek):curWk;
  const[endWk,setEndWk]=useState(start>curWk?start:curWk);
  const[sel,setSel]=useState(start);
  const[view,setView]=useState(12);
  const[srcPick,setSrcPick]=useState(null);
  const[sort,setSort]=useState('mono');
  const[openDt,setOpenDt]=useState(false);
  const[openAth,setOpenAth]=useState(null);
  const NW=useMemo(()=>{if(view!=='season')return view;
    const mw=macroWindow(team.setup);if(!mw)return 24;
    return Math.max(4,Math.min(60,Math.round((parseD(endWk)-sow(parseD(mw.from)))/6048e5)+1));},[view,team.setup,endWk]);
  useEffect(()=>{if(refWeek&&refWeek<=maxWk){setSel(refWeek);
    setEndWk(e=>refWeek>e||refWeek<fmt(addD(parseD(e),-7*(NW-1)))?refWeek:e);}},[refWeek]);
  const src=srcPick||(sel>curWk?'plan':'act');
  const ctx=monoCtx(team.days,team.athletes,tk,monoMinPctOf(team.setup));
  const weeks=useMemo(()=>Array.from({length:NW},(_,i)=>{const ws=fmt(addD(parseD(endWk),-(NW-1-i)*7));
    return{ws,we:fmt(addD(parseD(ws),6)),...monoWeek(ctx,src,null,ws)};}),[ctx,src,endWk,NW]);
  const wRef=useRef(weeks);wRef.current=weeks;
  const stripRef=useRef(null);
  useEffect(()=>{const el=stripRef.current&&stripRef.current.querySelector('.on');
    if(el&&stripRef.current.scrollWidth>stripRef.current.clientWidth)stripRef.current.scrollLeft=el.offsetLeft-stripRef.current.clientWidth/2;},[sel,NW,endWk]);
  const ev=monoWeek(ctx,src,null,sel),other=monoWeek(ctx,src==='plan'?'act':'plan',null,sel);
  const pl=src==='plan'?ev:other,ac=src==='act'?ev:other,roll=monoRolling(ctx,null,fmt(addD(parseD(sel),6)));
  const rows=useMemo(()=>(team.athletes||[]).map(a=>{const e=monoWeek(ctx,src,a,sel);
    return{a,e,out:src==='act'&&!monoEligible(a,e.start,e.end)};}),[ctx,src,sel]);
  const sorted=useMemo(()=>{const key=r=>sort==='load'?(r.e.validDays?r.e.total:null):sort==='strain'?r.e.strain:sort==='z'?r.e.cls.mono.z:sort==='full'?r.e.completeness:r.e.monotony;
    return[...rows].sort((x,y)=>{const p=key(x),q=key(y);if(p==null||q==null)return(p==null)-(q==null)||String(x.a.name||'').localeCompare(String(y.a.name||''));return q-p;});},[rows,sort]);
  const monos=rows.map(r=>r.e.monotony).filter(v=>v!=null).sort((x,y)=>x-y);
  const med=monos.length?(monos.length%2?monos[(monos.length-1)/2]:(monos[monos.length/2-1]+monos[monos.length/2])/2):null;
  const above=rows.filter(r=>['high','vhigh'].includes(r.e.cls.mono.key)).length;
  const isMiss=d=>src==='act'?d.dk<tk&&d.v==null:d.v==null;
  const missing=rows.filter(r=>!r.out&&r.e.days.some(isMiss)).length;
  const z=monoVerdict(ev),zS=monoVerdict(ev,'strain'),zL=monoVerdict(ev,'load');
  const combos=monoCombos(ev,monoReadinessChange(team.athletes,ev.end));
  const fwd=k=>{const d=parseD(k);return`${d.getDate()} ${MN[d.getMonth()]}`;};
  const rng=ws=>{const a=parseD(ws),b=addD(a,6);return a.getMonth()===b.getMonth()?`${a.getDate()}–${b.getDate()} ${MN[b.getMonth()]}`:`${a.getDate()} ${MN[a.getMonth()]} – ${b.getDate()} ${MN[b.getMonth()]}`;};
  const dayL=dk=>`${DN[(parseD(dk).getDay()+6)%7]} ${fwd(dk)}`;
  const shift=n=>{const e=fmt(addD(parseD(endWk),n*7));setEndWk(e>maxWk?maxWk:e);};
  const maxL=Math.max(1,...rows.flatMap(r=>r.e.days.map(d=>d.v||0)));
  const pick=ws=>{setSel(ws);setOpenAth(null);};
  const selIx=weeks.findIndex(w=>w.ws===sel);
  const canW=typeof updateTeam==='function';
  const setAthDay=(id,dk,st)=>updateTeam(team.id,t=>({athletes:(t.athletes||[]).map(a=>a.id===id?{...a,days:setDayStatus(a.days,dk,st)}:a)}));
  const setTeamDay=(dk,st)=>updateTeam(team.id,t=>({days:setDayStatus(t.days,dk,st)}));
  /* Takımın o hafta hiçbir şey yazmadığı ve doğrulamadığı geçmiş günler. */
  const blank=src==='act'?Array.from({length:7},(_,i)=>fmt(addD(parseD(sel),i))).filter(dk=>dk<tk&&!(((team.days||{})[dk]||{}).sessions||[]).length&&!dayStatusOf((team.days||{})[dk])
    &&rows.some(r=>!r.out&&r.e.days.some(d=>d.dk===dk&&d.v==null))):[];
  const cell=(k,v,sub,c)=><div><span>{k}</span><b style={c?{color:c}:null}>{v}</b><em>{sub}</em></div>;
  const metricRow=(k,name,v,f,rf)=>{const r=ev.ref[k],c=ev.cls[k],q=monoVerdict(ev,k);
    return<tr key={k}><td>{name}</td><td><b style={{color:q.c}}>{f(v)}</b></td><td>{f(r.mean)}</td><td>{f(r.sd)}</td><td>{rf(r)}</td><td>{monoZTxt(c.z)}</td>
      <td>{r.n}/{MONO_CFG.refWeeks}</td><td>{monoChgTxt(ev.chg[k])||'—'}</td></tr>;};
  const chg=ev.monotony!=null&&ev.prev.monotony!=null?ev.monotony-ev.prev.monotony:null;
  return(<div className="panel mn">
    <div className="mn-head">
      <div>
        <div className="mn-title">{L('Haftalık Monotoni','Weekly Monotony')}<span className="mn-sub">{L('Foster monotonisi ve zorlanma · bir haftayı seç','Foster monotony & strain · pick a week')}</span></div>
        <div className="mn-help" title={MONO_METHOD()}>{L(`Ort. ÷ SS · önceki ${MONO_CFG.refWeeks} haftanın kendi referansına göre`,`Mean ÷ SD · read against the previous ${MONO_CFG.refWeeks} weeks' own reference`)}</div>
      </div>
      <div className="mn-ctl">
        <MonoSrcToggle src={src} onPick={setSrcPick}/>
        <div className="lb-seg" role="group" aria-label={L('Görünen hafta sayısı','Weeks shown')}>
          {MN_VIEWS.map(v=><button key={v} type="button" className={view===v?'on':''} aria-pressed={view===v} onClick={()=>setView(v)}>{v==='season'?L('Sezon','Season'):L(`${v} hf`,`${v} wk`)}</button>)}
        </div>
        <div className="mn-nav">
          <button onClick={()=>shift(-4)} title={L('Önceki haftalar','Earlier weeks')}>‹</button>
          <span>{fwd(weeks[0].ws)} – {fwd(weeks[NW-1].we)}</span>
          <button onClick={()=>shift(4)} disabled={endWk>=maxWk} title={L('Sonraki haftalar','Later weeks')}>›</button>
          <button className="now" onClick={()=>{setEndWk(curWk);pick(curWk);}}>{L('Bu hafta','This week')}</button>
        </div>
      </div>
    </div>

    <div className="mn-strip" role="tablist" ref={stripRef}>
      {weeks.map(w=>{const wz=monoVerdict(w);
        return<button key={w.ws} role="tab" aria-selected={w.ws===sel} title={`${rng(w.ws)} · ${monoSrcTxt(src)} · ${wz.t}`}
          className={'mn-wk'+(w.ws===sel?' on':'')+(w.monotony!=null?'':' none')} style={{'--wz':wz.dot}} onClick={()=>pick(w.ws)}>
          <span className="d">{fwd(w.ws)}</span>
          <b>{monoF2(w.monotony)}</b>
        </button>;})}
    </div>

    <div className="mn-grid">
      <div className="mn-chart">
        <div className="mn-k">{monoSrcTxt(src)} · {view==='season'?L('sezon','season'):L(`${NW} hafta`,`${NW} weeks`)}<em>{L('bant: her haftanın yalnız kendinden önceki 12 haftalık referansı (ort. ± SS)','band: each week\'s own reference from the 12 weeks before it (mean ± SD)')}</em></div>
        <div className="chart-box" style={{height:250}}>
          <ChartC type="bar"
            chartData={{labels:weeks.map(w=>fd(w.ws).slice(0,5)),datasets:[
              {label:L('Monotoni','Monotony'),data:weeks.map(w=>w.monotony),order:3,
                backgroundColor:weeks.map((w,i)=>monoVerdict(w).dot+(i===selIx?'':'8c')),
                borderColor:weeks.map((w,i)=>i===selIx?'#ffffff':'transparent'),borderWidth:weeks.map((w,i)=>i===selIx?1.5:0),
                borderRadius:0,borderSkipped:false,maxBarThickness:34,
                datalabels:{display:ctx=>NW<=12&&ctx.dataset.data[ctx.dataIndex]!=null,anchor:'end',align:'end',offset:2,
                  color:ctx=>ctx.dataIndex===selIx?'#f3f4f6':'#8a8f98',
                  font:ctx=>({weight:ctx.dataIndex===selIx?'bold':'normal',size:10.5}),formatter:v=>v==null?'':monoF2(v)}},
              {type:'line',label:L('Üst sınır (ort. + SS)','Upper limit (mean + SD)'),data:weeks.map(w=>w.ref.mono.hi),order:1,stepped:'middle',spanGaps:false,
                borderColor:'rgba(45,212,167,.55)',borderWidth:1.2,pointRadius:0,pointHitRadius:0,fill:'+1',backgroundColor:'rgba(45,212,167,.12)',datalabels:{display:false}},
              {type:'line',label:L('Alt sınır (ort. − SS)','Lower limit (mean − SD)'),data:weeks.map(w=>w.ref.mono.lo==null?null:Math.max(0,w.ref.mono.lo)),order:1,stepped:'middle',spanGaps:false,
                borderColor:'rgba(45,212,167,.55)',borderWidth:1.2,pointRadius:0,pointHitRadius:0,fill:false,datalabels:{display:false}},
              {type:'line',label:L('Referans ortalaması','Reference mean'),data:weeks.map(w=>w.ref.mono.mean),order:2,stepped:'middle',spanGaps:false,
                borderColor:'rgba(205,211,220,.6)',borderWidth:1.5,borderDash:[2,3],pointRadius:0,pointHitRadius:0,fill:false,datalabels:{display:false}}]}}
            options={{responsive:true,maintainAspectRatio:false,layout:{padding:{top:22}},...CHART_DARK,
              onClick:(_,els,ch)=>{const e=els&&els[0];const w=e&&wRef.current[e.index];if(w)pick(w.ws);},
              onHover:(evt,els)=>{const t=evt&&evt.native&&evt.native.target;if(t)t.style.cursor=els&&els.length?'pointer':'default';},
              interaction:{mode:'index',intersect:false},
              scales:{x:{...CHART_DARK.scales.x,grid:{display:false},ticks:{...(CHART_DARK.scales.x.ticks||{}),autoSkip:true,maxTicksLimit:14,maxRotation:0}},
                y:{...CHART_DARK.scales.y,beginAtZero:true,suggestedMax:Math.max(1,...weeks.map(w=>Math.max(w.monotony||0,w.ref.mono.hi||0)*1.15)),
                  grid:{color:'rgba(255,255,255,.05)'},ticks:{...(CHART_DARK.scales.y.ticks||{}),maxTicksLimit:6,callback:v=>monoFmt(v,1)}}},
              plugins:{legend:{display:true,position:'top',align:'end',labels:{color:'#94a3b8',font:{size:10},usePointStyle:true,pointStyle:'line',boxWidth:18,filter:i=>i.datasetIndex>0}},
                tooltip:{filter:i=>i.datasetIndex===0,callbacks:{title:it=>{const w=it[0]&&wRef.current[it[0].dataIndex];return w?rng(w.ws):'';},
                  label:i=>`${L('Monotoni','Monotony')}: ${monoF2(i.raw)}`,
                  afterBody:it=>{const w=it[0]&&wRef.current[it[0].dataIndex];if(!w)return'';
                    return[monoVerdict(w).t,`${L('Referans','Reference')}: ${monoRange(w.ref.mono)} (${w.ref.mono.n}/${MONO_CFG.refWeeks})`,`Z: ${monoZTxt(w.cls.mono.z)}`,`${L('Zorlanma','Strain')}: ${monoF0(w.strain)}`,
                      ...(src==='act'?[`${L('Veri tamlığı','Completeness')}: ${monoPct1(w.completeness)}`]:[])];}}}}}}/>
        </div>
      </div>

      <div className="mn-card" style={{'--wz':z.dot}}>
        <button type="button" className="mn-card-b" aria-expanded={openDt} onClick={()=>setOpenDt(o=>!o)} title={L('Ayrıntıyı aç / kapat','Open / close the details')}>
          <span className="mn-card-h"><span>{L('Monotoni','Monotony')} · {monoSrcTxt(src)}</span><span>{rng(sel)}</span></span>
          <span className={'mn-big'+(ev.monotony==null?' none':'')} style={{color:z.c}}>{monoF2(ev.monotony)}</span>
          <span className="mn-zone"><i/>{z.t}</span>
          <span className="mn-delta">{L('Referans','Reference')} {monoRange(ev.ref.mono)} · {ev.ref.mono.n}/{MONO_CFG.refWeeks} {L('hafta','weeks')}<br/>
            {chg==null?L('Önceki haftayla karşılaştırma yok','No previous week to compare'):<>{monoChgTxt(ev.chg.mono)} {L('önceki haftaya göre','vs previous week')} ({monoF2(ev.prev.monotony)})</>}</span>
        </button>
        {ev.monotony!=null&&<MonoBar value={ev.monotony} refr={ev.ref.mono}/>}
        {ac.status==='ongoing'&&<div className="mn-now">
          <span>{L('Planlanan monotoni','Planned monotony')}<b>{monoF2(pl.monotony)}</b></span>
          <span>{L('Gerçekleşen','Actual')}<b>{monoStatusText('ongoing')}</b></span>
          <span>{L('Son 7 gün','Last 7 days')}<b>{monoF2(roll.monotony)}</b></span></div>}
        <div className="mn-stats">
          {cell(L('Haftalık Yük','Weekly Load'),ev.validDays?monoF0(ev.total):'—',ev.isComplete?`AU · ${zL.t}`:ev.validDays?L('AU · yalnız bilinen günler','AU · known days only'):'AU',ev.isComplete?zL.c:null)}
          {cell(L('Zorlanma','Strain'),monoF0(ev.strain),ev.strain==null?monoStatusText(ev.status):`AU · ${zS.t}`,ev.strain!=null?zS.c:null)}
          {cell(L('Veri Tamlığı','Data Completeness'),monoPct1(ac.completeness),ac.eligible?L(`${ac.included}/${ac.eligible} sporcu · en az ${monoPct1(ctx.minPct)}`,`${ac.included}/${ac.eligible} athletes · min ${monoPct1(ctx.minPct)}`):L('beklenen sporcu yok','no eligible athletes'))}
          {cell(L('Son 7 Gün','Last 7 Days'),monoF2(roll.monotony),roll.monotony==null?monoStatusText(roll.status):monoVerdict(roll).t,roll.monotony!=null?monoVerdict(roll).c:null)}
        </div>
        {combos.length>0&&<div className="mn-combo">{combos.map(k=><p key={k}>{monoComboText(k)}</p>)}</div>}
      </div>
    </div>

    {openDt&&<div className="mn-dt">
      <div className="mn-dt-g">
        {cell(L('Planlanan monotoni','Planned monotony'),monoF2(pl.monotony),pl.monotony==null?monoStatusText(pl.status):monoRefTxt(pl.ref.mono))}
        {cell(L('Gerçekleşen monotoni','Actual monotony'),monoF2(ac.monotony),ac.monotony==null?monoStatusText(ac.status):monoRefTxt(ac.ref.mono))}
        {cell(L('Kayan 7 günlük monotoni','Rolling 7-day monotony'),monoF2(roll.monotony),`${fwd(roll.start)} – ${fwd(roll.end)} · ${monoRefTxt(roll.ref.mono)}`)}
        {cell(L('Önceki hafta','Previous week'),monoF2(ev.prev.monotony),ev.prev.monotony==null?monoStatusText(ev.prev.status):monoSrcTxt(src))}
        {cell(L('Günlük ortalama yük','Daily mean load'),monoF0(ev.mean),L('AU · bu haftanın 7 günü','AU · this week\'s 7 days'))}
        {cell(L('Günlük yük SS\'si','Daily load SD'),monoF2(ev.sd),L('AU · bu haftanın günleri arasında','AU · between this week\'s days'))}
        {cell(L('Hesaba giren sporcu','Athletes included'),src==='act'?`${ac.included}/${ac.eligible}`:'—',src==='act'?L('7 günü de bilinenler','all 7 days known'):L('takım planı','team plan'))}
        <div><span>{L('Veri tamlığı','Data completeness')}</span><b>{monoPct1(ac.completeness)}</b><em>{L('en az','at least')}{' '}
          {canW?<select value={ctx.minPct} aria-label={L('En az veri tamlığı','Minimum data completeness')} onChange={e=>{const v=Number(e.target.value);updateTeam(team.id,t=>({setup:{...t.setup,monoMinPct:v}}));}}>
            {[...new Set([50,60,70,75,80,85,90,95,100,ctx.minPct])].sort((x,y)=>x-y).map(v=><option key={v} value={v}>{monoFmt(v,0)}%</option>)}</select>:monoPct1(ctx.minPct)}</em></div>
      </div>
      <div className="mn-scroll"><table className="lb-tbl mn-ref"><thead><tr><th>{L('Ölçü','Metric')} · {monoSrcTxt(src)}</th><th>{L('Bu hafta','This week')}</th><th>{L('Tarihsel ortalama','Historical mean')}</th>
        <th title={L('Haftalar arasındaki standart sapma; bu haftanın günlük yük SS\'si değildir','Standard deviation between weeks; not this week\'s daily-load SD')}>{L('Tarihsel SS','Historical SD')}</th><th>{L('Dinamik referans aralığı','Dynamic reference range')}</th><th>Z</th><th>{L('Geçerli hafta','Valid weeks')}</th><th>{L('Önceki haftaya göre','vs previous week')}</th></tr></thead>
        <tbody>{metricRow('load',L('Haftalık yük (AU)','Weekly load (AU)'),ev.isComplete?ev.total:null,monoF0,monoRange0)}
          {metricRow('mono',L('Monotoni','Monotony'),ev.monotony,monoF2,monoRange)}
          {metricRow('strain',L('Zorlanma (AU)','Strain (AU)'),ev.strain,monoF0,monoRange0)}</tbody></table></div>
      <div className="mn-n">{MONO_METHOD().split('\n').map((t,i)=><p key={i}>{t}</p>)}</div>
    </div>}

    <div className="mn-detail">
      <div className="mn-days">
        <div className="mn-k">{L('Günlük yük dağılımı','Daily load spread')} · {monoSrcTxt(src)}<em>{src==='plan'?L('takım planı, AU','team plan, AU'):ev.isComplete?L(`aynı ${ev.included} sporcunun ortalaması, AU`,`mean of the same ${ev.included} athletes, AU`):L('kaydı olan sporcuların ortalaması, AU · geçici','mean of athletes with a record, AU · provisional')}</em></div>
        <div className="chart-box" style={{height:210}}>
          <ChartC type="bar" chartData={{labels:DN,datasets:[
            {label:L('Günlük yük','Daily load'),data:ev.days.map(d=>d.v==null?null:Math.round(d.v)),backgroundColor:z.dot+'bf',borderRadius:0,borderSkipped:false,maxBarThickness:40,order:3,
              datalabels:{display:ctx=>ctx.dataset.data[ctx.dataIndex]>0,anchor:'end',align:'end',offset:1,color:'#cdd3dc',font:{size:10},formatter:v=>v>0?monoF0(v):''}},
            ...(ev.mean!=null?[{type:'line',label:L('Ortalama','Mean'),data:ev.days.map(()=>ev.mean),borderColor:'rgba(205,211,220,.8)',borderWidth:1.5,pointRadius:0,fill:false,order:1,datalabels:{display:false}},
            {type:'line',label:L('+1 SS','+1 SD'),data:ev.days.map(()=>ev.mean+ev.sd),borderColor:'rgba(205,211,220,.35)',borderWidth:1,borderDash:[3,3],pointRadius:0,fill:false,order:2,datalabels:{display:false}},
            {type:'line',label:L('−1 SS','−1 SD'),data:ev.days.map(()=>Math.max(0,ev.mean-ev.sd)),borderColor:'rgba(205,211,220,.35)',borderWidth:1,borderDash:[3,3],pointRadius:0,fill:'-1',backgroundColor:'rgba(205,211,220,.06)',order:2,datalabels:{display:false}}]:[])]}}
            options={{responsive:true,maintainAspectRatio:false,layout:{padding:{top:16}},...CHART_DARK,
              scales:{x:{...CHART_DARK.scales.x,grid:{display:false}},y:{...CHART_DARK.scales.y,beginAtZero:true,grid:{color:'rgba(255,255,255,.05)'}}},
              plugins:{legend:{display:true,position:'top',align:'end',labels:{color:'#94a3b8',font:{size:10},usePointStyle:true,pointStyle:'line',boxWidth:16,filter:i=>i.datasetIndex===1||i.datasetIndex===2}},
                tooltip:{filter:i=>i.datasetIndex===0,callbacks:{title:it=>it[0]?`${DN[it[0].dataIndex]} · ${fd(ev.days[it[0].dataIndex].dk)}`:'',
                  label:i=>`${L('Yük','Load')}: ${monoF0(ev.days[i.dataIndex].v)} AU`+(src==='act'?` · ${ev.days[i.dataIndex].n} ${L('sporcu','athletes')}`:'')}}}}}/>
        </div>
      </div>
      <div className="mn-sum">
        {cell(L('Takım monotonisi','Team monotony'),monoF2(ev.monotony),L('günlük takım ortalamalarından','from the daily team means'),ev.monotony!=null?z.c:null)}
        {cell(L('Bireysel monotoni medyanı','Median individual monotony'),monoF2(med),L(`${monos.length} sporcu`,`${monos.length} athletes`))}
        {cell(L('Kendi referansının üstünde','Above own reference'),above,L('sporcu · Z ≥ 1','athletes · Z ≥ 1'))}
        {cell(L('Eksik verisi olan','With missing data'),missing,src==='act'?L('sporcu · bu haftanın geçen günleri','athletes · elapsed days this week'):L('sporcu · planlanan yükü eksik','athletes · planned load missing'))}
      </div>
    </div>

    {canW&&blank.length>0&&<div className="mn-blank"><span>{L('Takım takviminde seans olmayan ve doğrulanmayan günler eksik veri sayılır:','Days with no team session count as missing data until confirmed:')}</span>
      {blank.map(dk=><button key={dk} type="button" className="calw-cf" onClick={()=>setTeamDay(dk,'rest')}>{dayL(dk)} · {L('Dinlenme günü olarak doğrula','Confirm as a rest day')}</button>)}</div>}

    <div className="mn-aths">
      <div className="mn-k">{L('Sporcu monotonisi','Athlete monotony')} · {monoSrcTxt(src)}<em>{L('her sporcu kendi geçmişine göre değerlendirilir','each athlete is read against their own history')}</em>
        <label className="mn-sort">{L('Sırala','Sort by')} <select value={sort} onChange={e=>setSort(e.target.value)}>{MN_SORTS.map(([k,n])=><option key={k} value={k}>{n()}</option>)}</select></label></div>
      {rows.length===0?<div className="empty-st">{L('Kadroda sporcu yok','No athletes on the roster')}</div>
      :<div className="mn-scroll"><table className="lb-tbl mn-tbl"><thead><tr><th>{L('Sporcu','Athlete')}</th>{DN.map((d,i)=><th key={i} className="r">{d}</th>)}
        <th className="r">{L('Haftalık yük','Weekly load')}</th><th className="r">{L('Monotoni','Monotony')}</th><th className="r">{L('Zorlanma','Strain')}</th><th>{L('Durum','Status')}</th></tr></thead>
        <tbody>{sorted.map(({a,e,out})=>{const q=monoVerdict(e),on=openAth===a.id;
          const toggle=()=>setOpenAth(on?null:a.id);
          return<React.Fragment key={a.id||a.name}>
            <tr className={'mn-tr'+(on?' on':'')+(out?' out':'')} tabIndex={0} role="button" aria-expanded={on} onClick={toggle} onKeyDown={k=>{if(k.key==='Enter'||k.key===' '){k.preventDefault();toggle();}}}>
              <td className="nm">{a.name||'—'}</td>
              {e.days.map((d,i)=><td key={i} className={'r dy'+(d.v==null?' no':d.v===0?' zero':'')} title={`${DN[i]} · ${monoDayText(d.st)}`}>
                {d.v==null?(isMiss(d)?L('eksik','miss.'):'·'):<><i style={{width:`calc((100% - 20px)*${(d.v/maxL).toFixed(3)})`}}/>{monoF0(d.v)}</>}</td>)}
              <td className="r">{e.validDays?monoF0(e.total):'—'}{!e.isComplete&&e.validDays>0&&<sup title={L('Yalnız bilinen günler','Known days only')}>*</sup>}</td>
              <td className="r"><b style={{color:e.monotony==null?'var(--dim)':q.c}}>{monoF2(e.monotony)}</b></td>
              <td className="r">{monoF0(e.strain)}</td>
              <td><span className="mn-st" style={{'--wz':q.dot}}><i/>{out?L('Hesap dışı','Not counted'):q.t}</span></td>
            </tr>
            {on&&<tr className="mn-tr-d"><td colSpan={12}>
              <div className="mn-dt-g six">
                {cell(L('Haftalık Monotoni','Weekly Monotony'),monoF2(e.monotony),e.monotony==null?monoStatusText(e.status):monoSrcTxt(src),e.monotony!=null?q.c:null)}
                {cell(L('Kişisel Ortalama','Personal Mean'),monoF2(e.ref.mono.mean),`${L('haftalar arası SS','SD between weeks')} ${monoF2(e.ref.mono.sd)}`)}
                {cell(L('Kişisel Referans','Personal Reference'),monoRange(e.ref.mono),L('ort. ± SS','mean ± SD'))}
                {cell(L('Z-Skoru','Z-Score'),monoZTxt(e.cls.mono.z),L('kendi geçmişinden uzaklık','distance from own history'))}
                {cell(L('Durum','Status'),q.t,`${L('önceki hafta','previous week')} ${monoF2(e.prev.monotony)}`,q.c)}
                {cell(L('Referans','Reference'),`${e.ref.mono.n}/${MONO_CFG.refWeeks}`,L('geçerli hafta','valid weeks'))}
              </div>
              {monoCombos(e,monoReadinessChange([a],e.end)).map(k=><p key={k} className="mn-combo">{monoComboText(k)}</p>)}
              {src==='act'&&e.days.some(d=>d.dk<tk&&(d.v==null||dayStatusOf((a.days||{})[d.dk])))&&<div className="mn-fix">
                {e.days.filter(d=>d.dk<tk&&(d.v==null||dayStatusOf((a.days||{})[d.dk]))).map(d=>{const own=dayStatusOf((a.days||{})[d.dk]);
                  const has=((((a.days||{})[d.dk]||{}).sessions)||[]).length>0||(((team.days||{})[d.dk]||{}).sessions||[]).some(s=>teamSessionCovers(s,a.id));
                  return<div key={d.dk}><b>{dayL(d.dk)}</b><span>{monoDayText(d.st)}</span>
                    {canW&&(own?<button type="button" className="calw-cf" onClick={()=>setAthDay(a.id,d.dk,'')}>{L('Geri al','Undo')}</button>
                      :<>{!has&&<button type="button" className="calw-cf" onClick={()=>setAthDay(a.id,d.dk,'rest')}>{L('Dinlendi','Rested')}</button>}
                        <button type="button" className="calw-cf" onClick={()=>setAthDay(a.id,d.dk,'absent')}>{L('Katılmadı','Did not take part')}</button></>)}</div>;})}</div>}
            </td></tr>}
          </React.Fragment>;})}</tbody></table></div>}
    </div>
  </div>);
}

/* =========================================================
   PHOTO CELL — small reusable photo uploader (auto-resize)
   Used in the Test panel for posture / OHS / sprint step photos.
   ========================================================= */
function PhotoCell({photo,onChange,label,size=68}){
  const ref=useRef(null);
  return(<div style={{textAlign:'center',display:'inline-block'}}>
    <div onClick={()=>ref.current?.click()}
      style={{width:size,height:size,borderRadius:8,background:'var(--elevated)',border:hasMedia(photo)?'1px solid var(--accent)':'1px dashed var(--border)',display:'flex',alignItems:'center',justifyContent:'center',cursor:'pointer',overflow:'hidden',transition:'border-color .15s'}}>
      {hasMedia(photo)?<img src={mediaSrc(photo)} alt={label} style={{width:'100%',height:'100%',objectFit:'cover'}}/>:<span style={{color:'var(--dim)',fontSize:22}}>📷</span>}
    </div>
    <div style={{fontSize:10,color:'var(--muted)',marginTop:4,fontWeight:500}}>{label}</div>
    {hasMedia(photo)&&<button onClick={()=>onChange(null)} style={{marginTop:1,background:'none',border:'none',color:'var(--red)',cursor:'pointer',fontSize:10,padding:0}}>{L('Kaldır','Remove')}</button>}
    <input ref={ref} type="file" accept="image/*" style={{display:'none'}}
      onChange={e=>{const f=e.target.files?.[0];if(f)handleImageUpload(f,'tests',d=>onChange(d));e.target.value='';}}/>
  </div>);
}

