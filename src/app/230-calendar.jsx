/* =========================================================
   CALENDAR (reusable for team & athlete)
   ========================================================= */
const SESS_COLORS=['#67e8f9','#fcd34d','#86efac','#f9a8d4'];
/* `inline` keeps the session view and the day editor inside the calendar itself instead
   of throwing them over the page as a modal — the Individualization card uses it, so a
   coach editing an athlete's session never leaves the athlete's card. */
/* `coachAthlete` is the one athlete this calendar belongs to — passed only by the
   individualization card, where a session is being written FOR somebody. It is what the
   assistant coach reads; everywhere else it is absent and the button does not appear. */
/* SENDING THE WEEK. Printing it is one thing a coach does with a plan; the other, far
   more often, is sending it — and until now that meant printing to PDF and hunting for
   the file in WhatsApp. The week is written out as text the moment this opens (editable,
   because the message a coach sends usually has a line of their own at the top), and
   every way out of here carries that same text.
   THE STAFF COME FIRST, by name and by face: these are the people a weekly plan is
   actually sent to, and a coach should not have to remember which number is the
   physio's. One tap opens WhatsApp on that person's own conversation. Everyone else —
   a parents' group, a club address — is one row further down, where the generic
   buttons are. */
function ShareWeekModal({title,weekStart,days,athletes,staff,onClose,src,who,teamDays}){
  const base=useMemo(()=>weekShareText(title,weekStart,days,athletes,{src,who,teamDays}),[title,weekStart,days,athletes,src,who,teamDays]);
  const[text,setText]=useState(base);
  const[imgCopied,setImgCopied]=useState(false);
  /* The sheet itself, rendered once when the panel opens and held for every button that
     wants it: the preview on the left, the file that is downloaded, the image put on the
     clipboard, the file handed to the share sheet. Rendering it four times would be four
     html2canvas passes for one identical picture. */
  const[img,setImg]=useState({state:'loading',url:'',blob:null});
  useEffect(()=>{
    let dead=false,url='';
    setImg({state:'loading',url:'',blob:null});
    buildWeekImageBlob(title,weekStart,days,athletes,2,{src,who,teamDays}).then(blob=>{
      if(dead||!blob){return;}
      url=URL.createObjectURL(blob);
      setImg({state:'ok',url,blob});
    }).catch(e=>{if(!dead)setImg({state:'err',url:'',blob:null,msg:e&&e.message});});
    return()=>{dead=true;if(url)URL.revokeObjectURL(url);};
    // eslint-disable-next-line
  },[title,weekStart,days,athletes,src,who,teamDays]);
  const list=(Array.isArray(staff)?staff:[]).map(normStaff);
  const range=`${fd(weekStart)} – ${fd(fmt(addD(parseD(weekStart),6)))}`;
  const subject=L(`${title} · Haftalık plan ${range}`,`${title} · Weekly plan ${range}`);
  const fileName=`${String(title||'week').replace(/[^a-zA-Z0-9_-]/g,'_')}_${weekStart}.png`;
  // wa.me wants the number as digits alone — no +, no spaces, no dashes.
  const waNum=m=>String(`${m.phoneCode||''}${m.phone||''}`).replace(/\D/g,'');
  const open=url=>window.open(url,'_blank','noopener');
  // wa.me with a number opens that person's chat; without one, WhatsApp asks who to send to.
  const toWhatsApp=num=>open(`https://wa.me/${num||''}?text=${encodeURIComponent(text)}`);
  const toMail=()=>{window.location.href=`mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`;};
  /* FIVE WAYS OUT WAS FOUR TOO MANY. What is left is one row: send it, mail it, keep the
     file, put the picture on the clipboard — and the device's own share sheet where
     there is one. The three that went were each a second way to do one of these:
     "share as PDF" made a second copy of the very sheet the PNG already is, "copy text"
     duplicated the message box a coach can select from, and the text-only share was the
     share sheet without the picture. */
  const pngDownload=()=>{
    if(!img.blob)return;
    const a=document.createElement('a');a.href=img.url;a.download=fileName;
    document.body.appendChild(a);a.click();document.body.removeChild(a);
  };
  /* An image on the clipboard is the one that goes straight into a WhatsApp box with
     ⌘V. Only Chromium browsers carry ClipboardItem; where they do not, the file is
     downloaded instead so the coach still ends up holding the picture. */
  const pngCopy=async()=>{
    if(!img.blob)return;
    try{
      if(typeof ClipboardItem==='undefined'||!navigator.clipboard||!navigator.clipboard.write)throw new Error('no-clipboard');
      await navigator.clipboard.write([new ClipboardItem({'image/png':img.blob})]);
      setImgCopied(true);setTimeout(()=>setImgCopied(false),1800);
    }catch(e){
      pngDownload();
      alert(L('Tarayıcı görsel kopyalamayı desteklemiyor — dosya indirildi.',
              'This browser cannot copy images — the file was downloaded instead.'));
    }
  };
  const pngShare=async()=>{
    if(!img.blob)return;
    const file=new File([img.blob],fileName,{type:'image/png'});
    if(navigator.canShare&&navigator.canShare({files:[file]})){
      try{await navigator.share({files:[file],title:subject,text});return;}
      catch(e){if(e&&e.name==='AbortError')return;}
    }
    pngDownload();
  };
  return(<div className="modal-bg" onClick={onClose}>
    <div className="modal shw" onClick={e=>e.stopPropagation()}>
      <div className="modal-head">
        <div><h2 style={{margin:0,fontSize:18}}>{L('Haftayı Paylaş','Share the Week')}</h2>
          <div className="shw-sub">{title} · {range}</div></div>
        <button className="x-btn" onClick={onClose}>✕</button>
      </div>
      {/* THE SHEET ON THE LEFT, WHO AND WHAT ON THE RIGHT. What is being sent is the
          bigger half and is looked at first; the staff, the message and the buttons are
          the decision made about it. On a narrow screen the two stack, sheet first. */}
      <div className="shw-b">
        <section className="shw-prev">
          <div className="shw-lbl">{L('Haftalık antrenman çıktısı','The weekly plan sheet')}</div>
          <div className="shw-shot">
            {img.state==='loading'&&<div className="shw-shot-st"><span className="shw-spin"/>{L('Çıktı hazırlanıyor…','Rendering the sheet…')}</div>}
            {img.state==='err'&&<div className="shw-shot-st err">{L('Görsel oluşturulamadı','The image could not be rendered')}{img.msg?` — ${img.msg}`:''}</div>}
            {img.state==='ok'&&<img src={img.url} alt={subject}/>}
          </div>
        </section>
        <section className="shw-side">
          <div className="shw-lbl">{L('Teknik ekip','The staff')}</div>
          {list.length===0
            ?<div className="shw-none">{L('Kadroda teknik ekip yok — Kadro → Teknik Ekip sekmesinden ekleyebilirsin.',
                'No staff on this squad yet — add them on Roster → Staff.')}</div>
            :<div className="shw-staff">
              {list.map(m=>{const r=STAFF_ROLE_BY[m.role]||STAFF_ROLES[0];const num=waNum(m);
                return(<button key={m.id} className={'shw-card'+(num?'':' off')} disabled={!num}
                  onClick={()=>toWhatsApp(num)}
                  title={num?L(`${m.name||'—'} · WhatsApp ile gönder`,`${m.name||'—'} · send on WhatsApp`)
                    :L('Bu kişinin telefonu kayıtlı değil','No phone number saved for this person')}>
                  <span className="shw-av" style={{borderColor:r.c,background:r.bg,color:r.c}}>
                    {m.photo?<img src={mediaSrc(m.photo)} alt=""/>:((m.name||'?').trim().split(/\s+/).slice(0,2).map(x=>x[0]||'').join('').toUpperCase()||'?')}
                  </span>
                  <span className="shw-who"><b>{m.name||L('(isimsiz)','(unnamed)')}</b>
                    <i style={{color:r.c}}>{L(capTR(r.str),r.sen)}</i></span>
                  <span className="shw-go">{num?'WhatsApp ›':L('telefon yok','no phone')}</span>
                </button>);})}
            </div>}
          <div className="shw-lbl">{L('Mesaj','Message')}</div>
          <textarea className="shw-txt" value={text} onChange={e=>setText(e.target.value)} rows={10}/>
          {/* Every way out of here in one row, beside the message they all carry. The two
              that act on the sheet — keep the file, put the picture on the clipboard —
              wait for it to finish rendering; the two that act on the text do not. */}
          <div className="shw-acts">
            <button className="btn sm" onClick={()=>toWhatsApp('')}>{L('WhatsApp ile gönder','Send on WhatsApp')}</button>
            <button className="btn sm sec" onClick={toMail}>{L('E-posta','Email')}</button>
            <button className="btn sm sec" disabled={img.state!=='ok'} onClick={pngDownload}>{L('PNG indir','Download PNG')}</button>
            <button className="btn sm sec" disabled={img.state!=='ok'} onClick={pngCopy}>{imgCopied?L('✓ Kopyalandı','✓ Copied'):L('Görseli kopyala','Copy image')}</button>
            {typeof navigator!=='undefined'&&navigator.share&&
              <button className="btn sm sec" disabled={img.state!=='ok'} onClick={pngShare}><ShareIcon/> {L('Paylaş','Share')}</button>}
          </div>
          <div className="shw-foot"><button className="btn sm sec" onClick={onClose}>{L('Kapat','Close')}</button></div>
        </section>
      </div>
    </div>
  </div>);
}

/* The exercises written in a session card, for its hover note: [{id,name,parts}], empty when
   the card carries none. */
/* AY KARTLARI — ay görünümünde seanslı gün, ilk seansının rengiyle dolu bir kart olur
   (koçun seçtiği renk, yoksa seans türünün rengi; o da yoksa MT_SES_DEF). Yazı rengi
   zeminin parlaklığına göre: açık zeminde (sarı, camgöbeği, turuncu) koyu, koyuda beyaz. */
const MT_SES_DEF='#8b2cff';
const mtInk=c=>{const m=/^#([0-9a-f]{6})$/i.exec(String(c||''));if(!m)return'#fff';
  const n=parseInt(m[1],16);return(.299*(n>>16&255)+.587*(n>>8&255)+.114*(n&255))>150?'#0b0b0c':'#fff';};
function sesTipLines(s){
  const out=[];
  ((s&&s.blocks)||[]).forEach(b=>(b.exercises||[]).forEach((ex,i)=>{
    const name=String(ex&&ex.name||'').trim();if(!name)return;
    const cat=!ex.noPat&&MV_KEYS.includes(ex.pattern)?ex.pattern:'';
    const ty=cat?mvTerm(cat,ex.plane):'';
    const dose=[ex.sets&&ex.reps?`${ex.sets}×${ex.reps}`:(ex.sets?`${ex.sets} set`:''),ex.duration||''].filter(Boolean).join(' · ');
    out.push({id:`${b.id||''}:${ex.id||i}`,name,parts:[cat?mvCatLabel(cat)+(ty?` — ${ty}`:''):'',dose].filter(Boolean)});
  }));
  return out;
}
/* ---- The five week cards' visuals ------------------------------------------------
   Each card carries one small picture of the number above it, read off the same week:
   the seven daily loads as bars, strain as the two numbers it multiplies, the sessions
   as one bar split by kind, and RPE / monotony as a banded scale with this week's value
   as a marker (monotony also brackets its target above the scale). */
/* A banded scale: `bands` [{from,to,c,tr,en}], `tgt` [from,to,label], `ticks` values. */
function CwsScale({v,max,bands,tgt,ticks,fmtT,min=0,mid,noLg}){
  const pct=x=>`${Math.min(100,Math.max(0,(x-min)/(max-min)*100))}%`;
  const has=v!=null&&v>0;
  const last=bands.length-1;
  return(<div className="cwm" aria-hidden="true">
    {tgt&&<div className="cwm-tgt" style={{left:pct(tgt[0]),width:`calc(${pct(tgt[1])} - ${pct(tgt[0])})`}}><span>{tgt[2]}</span></div>}
    <div className="cwm-bar">
      {bands.map((b,i)=><i key={i} className={(has&&v>=b.from&&(v<b.to||i===last)?'on':'')+(i===0?' f':'')+(i===last?' l':'')}
        style={{left:pct(b.from),width:`calc(${pct(b.to)} - ${pct(b.from)})`,background:b.c}}/>)}
      {has&&<b className="cwm-mk" style={{left:pct(v)}}/>}
    </div>
    <div className="cwm-tk">{ticks.map((t,i)=><span key={t} className={mid?'':i===0?'f':i===ticks.length-1?'l':''} style={{left:pct(t)}}>{fmtT?fmtT(t,i):t}</span>)}</div>
    {!noLg&&<div className="cwm-lg">{bands.map((b,i)=><span key={i}><i style={{background:b.c}}/>{L(b.tr,b.en)}</span>)}</div>}
  </div>);
}
/* Monotony on its own reference: the bands are the squad's (or the athlete's) mean ± 1 and ± 2 SD
   over the previous 12 weeks (086 → monoScale), so they move with the history. Without enough
   of it the bar stays neutral and only shows where the number sits. */
function CwsMonoScale({v,refr}){
  const sc=monoScale(v,refr);
  return<CwsScale v={v} min={sc.min} max={sc.max} bands={sc.bands} ticks={sc.ticks} mid={sc.live} noLg={!sc.live}
    fmtT={t=>t===0?'0':monoFmt(t,sc.live?2:1)}/>;
}
/* Same bands and colours as the card's own Low / Normal / High pill (rpeBand). */
const CWS_RPE_BANDS=[
  {from:0,to:5,c:'#3b82f6',tr:'Düşük',en:'Low'},
  {from:5,to:7,c:'#22c55e',tr:'Normal',en:'Normal'},
  {from:7,to:10,c:'#f97316',tr:'Yüksek',en:'High'},
];
/* No target bracket here: the Low / Normal / High pill and the lit band already say
   where the week sits against 5–7. */
const CwsRpeScale=({v})=><CwsScale v={v} max={10} bands={CWS_RPE_BANDS} ticks={[0,5,7,10]}/>;
/* Seven bars, one per day (rest days stay as an empty track); the heaviest day is lit. */
function CwsDayBars({vals,tip}){
  const max=Math.max(1,...vals);const top=vals.indexOf(Math.max(...vals));
  return(<div className="cwd" aria-hidden="true">
    {vals.map((v,i)=><div key={i} className={'cwd-c'+(v>0&&i===top?' top':'')} title={tip?tip(v,i):undefined}>
      <span className="cwd-t"><i style={{height:v>0?`${Math.max(6,v/max*100)}%`:'0%'}}/></span>
      <em>{DN[i]}</em></div>)}
  </div>);
}
/* The week's sessions as one bar split by kind (the calendar cards' own colours, so a
   red slice is the red cards), with the count of each kind under it. The per-day counts
   it replaced repeated what the seven columns below already show. */
const CWS_SES_KINDS=[
  {k:'match',tr:'Müsabaka',en:'Match'},
  {k:'tp',tr:'Takım',en:'Team'},
  {k:'strength',tr:'Kuvvet & Güç',en:'Strength & Power'},
  {k:'court',tr:'Saha perf.',en:'On-court'},
  {k:'recovery',tr:'Toparlanma',en:'Recovery'},
  {k:'',tr:'Diğer',en:'Other'},
];
function CwsSesMix({mix}){
  const rows=CWS_SES_KINDS.map(x=>({...x,n:mix[x.k]||0,c:SES_TYPE_COLORS[x.k]||'#787878'})).filter(x=>x.n>0);
  return(<div className="cwx">
    <div className="cwx-bar" aria-hidden="true">
      {rows.length?rows.map(r=><i key={r.k||'o'} style={{flexGrow:r.n,background:r.c}} title={`${L(r.tr,r.en)} · ${r.n}`}/>)
        :<i className="nil"/>}
    </div>
    {rows.length>0&&<div className="cwx-lg">{rows.map(r=><span key={r.k||'o'}><i style={{background:r.c}}/>{L(r.tr,r.en)}<b>{r.n}</b></span>)}</div>}
  </div>);
}
/* Strain as what it is made of — the week's total load times its monotony. Both are shown
   rounded; the strain above is their full-precision product. */
function CwsStrainParts({load,mono,approx}){
  const q=approx?'≈ ':'';
  return(<div className="cwf" aria-hidden="true">
    <div className="cwf-t"><em>{L('Toplam Yük','Total Load')}</em><b>{q}{monoF0(load)}<small>AU</small></b></div>
    <span className="cwf-op">×</span>
    <div className="cwf-t"><em>{L('Monotoni','Monotony')}</em><b>{q}{monoF2(mono)}</b></div>
  </div>);
}
function CalendarView({days,selected,setSelected,goDayView,weeks,saveDays,setup,athletes,staff,saveAthletes,saveIndiv,labelOwner,exercises,inline,coachAthlete,sesTip,ownerAth,headLeft,teamDays}){
  const ref=parseD(selected.date);
  const weekStart=sow(ref);
  const weekEnd=addD(weekStart,6);
  const dayCells=[];for(let i=0;i<7;i++)dayCells.push(addD(weekStart,i));
  const setWeek=d=>{const n=addD(weekStart,d*7);setSelected({year:n.getFullYear(),month:n.getMonth()+1,date:fmt(n)});};
  /* TEK PENCERE. Bir günün her şeyi burada: `win` hangi günün, hangi seansının açık olduğunu tutar. Seansın kendisi kopyalanmaz, her
     çizimde `days`ten okunur: egzersiz satırları, saat, katılımcılar aynı kayda yazar ve başka
     bir cihazdan gelen değişiklik eski bir kopyayla ezilmez. */
  const[win,setWin]=useState(null);              // {date,id}
  const[winOut,setWinOut]=useState(false);       // kapanış animasyonu sürüyor
  const winTimer=useRef(null);
  const winDate=win?win.date:null;
  const winDay=winDate?(days[winDate]||EDAY(winDate)):null;
  const winRaw=(winDay&&winDay.sessions)||[];     // kayıttaki sıra: yazımlar bunun üzerinden
  const winList=sesByTime(winRaw);                // sekmeler: saat sırası
  const drawerSes=win?(winList.find(x=>x.id===win.id)||winList[0]||null):null;
  /* Seans seçilmeden açılan gün ilk seansı gösterir; o seans hemen sabitlenir. Yoksa saati
     değiştirilince sıra değişir ve pencere düzenleme ortasında başka seansa geçerdi. */
  const winSesId=drawerSes?drawerSes.id:null;
  useEffect(()=>{if(winSesId!=null)setWin(w=>w&&w.id==null?{...w,id:winSesId}:w);},[winDate,winSesId]);
  const openWin=(date,id)=>{clearTimeout(winTimer.current);setWinOut(false);setWin({date,id:id||null});};
  const closeWin=()=>{
    clearTimeout(winTimer.current);
    if(inline||(window.matchMedia&&window.matchMedia('(prefers-reduced-motion:reduce)').matches)){setWin(null);return;}
    setWinOut(true);
    winTimer.current=setTimeout(()=>{setWin(null);setWinOut(false);},170);
  };
  useEffect(()=>()=>clearTimeout(winTimer.current),[]);
  const[rpeOpen,setRpeOpen]=useState(false);
  const[monthRef,setMonthRef]=useState(()=>parseD(selected.date));
  /* single calendar: 'week' (rich strip) | 'month' (grid). The last one picked is kept on this
     device, so a coach who plans by the month opens the calendar on the month. */
  const[calMode,setCalModeS]=useState(()=>{try{return localStorage.getItem('coachos_cal_mode')==='month'?'month':'week';}catch(e){return'week';}});
  const setCalMode=m=>{setCalModeS(m);try{localStorage.setItem('coachos_cal_mode',m);}catch(e){}};
  const[shareOpen,setShareOpen]=useState(false);   // the week, as a message to send
  // What is on the training clipboard right now, so every day column here offers to paste it
  // the moment it is copied — from this calendar or from another athlete's.
  const sesClip=useSessionClipboard();
  const[copied,setCopied]=useState(false);
  /* A session card's hover note, on calendars that ask for one (`sesTip`): what is written IN
     that card — its exercises, each with its category and dose — drawn in a small box beside
     the card, outside the scrolling grid. A card with no exercise written (a match, a team
     practice) shows nothing. */
  const[tipBox,setTipBox]=useState(null);
  /* The sessions this week already showed: a session that turns up after the first drawing of
     the week (added, pasted, duplicated, copied in) is the "new" one and animates in. */
  const wkKey=fmt(weekStart);
  const seenSes=useRef(null);
  /* A re-render in the middle of the animation must not take the class away and cut it short:
     a new session stays "new" for the length of its entrance. */
  const newSesAt=useRef(new Map());
  /* While the session window is open, the week sits behind it: a session
     added there waits folded (`wt-pend`) and grows in once the panel closes, where it is seen. */
  const holdNew=!!win;
  useEffect(()=>{if(holdNew||calMode!=='week')return;const ids=new Set();for(let i=0;i<7;i++)((days[fmt(addD(weekStart,i))]||{}).sessions||[]).forEach(x=>ids.add(x.id));
    const prev=seenSes.current,now=Date.now();
    if(prev&&prev.wk===wkKey)ids.forEach(id=>{if(!prev.ids.has(id))newSesAt.current.set(id,now+900);});
    newSesAt.current.forEach((t,id)=>{if(t<now)newSesAt.current.delete(id);});
    seenSes.current={wk:wkKey,ids};});
  const showTip=(ev,s)=>{
    const lines=sesTip?sesTipLines(s):null;
    if(!lines||!lines.length){setTipBox(null);return;}
    const r=zRect(ev.currentTarget);
    const half=150,vw=vpW();
    setTipBox({x:Math.min(Math.max(r.left+r.width/2,half),Math.max(half,vw-half)),y:r.top,lines});
  };
  useEffect(()=>{setCopied(false);},[drawerSes&&drawerSes.id]);
  useEffect(()=>{setMonthRef(parseD(selected.date));},[selected.date]);
  // ---- Inline editing (so planning happens from the calendar, not the Program tab) ----
  const canEdit=typeof saveDays==='function';
  const teamMode=Array.isArray(athletes)&&typeof saveAthletes==='function';
  /* One athlete's own calendar: the week's numbers and every day's RPE are that
     athlete's — their logged load, their ratings, their check-ins — not a squad's. */
  const athMode=!teamMode&&!!ownerAth;
  /* One place to mirror a day's team sessions onto the athletes who carry them. The
     roster is written back only when the mirror actually moved — an edit that leaves every
     athlete's copy identical must not push a new roster through the app and the cloud. */
  const syncAths=(dateK,oldS,newS)=>{
    const next=syncSessionsToAthletes(athletes,dateK,oldS,newS);
    if(next!==athletes)saveAthletes(next);
  };
  const svDay=(dateK,upd)=>{
    const d0=days[dateK]||EDAY(dateK);
    const oldS=d0.sessions||[];
    const newDay={...d0,...upd,date:dateK};
    const newS=newDay.sessions||[];
    const nd={...days,[dateK]:newDay};
    if(teamMode&&newS!==oldS){saveDays(nd);syncAths(dateK,oldS,newS);}
    else saveDays(nd);
  };
  /* Yeni seans hemen açılır: eklenen seansın sekmesi seçilir, ekleme şeridi kapanır. */
  const winPush=ns=>{svDay(winDate,{sessions:[...winRaw,ns]});setWin({date:winDate,id:ns.id});};
  const winPut=(sid,ns)=>svDay(winDate,{sessions:winRaw.map(s=>s.id===sid?ns:s)});
  const winDel=sid=>{
    const i=winList.findIndex(s=>s.id===sid);const next=winList[i+1]||winList[i-1]||null;
    svDay(winDate,{sessions:winRaw.filter(s=>s.id!==sid)});
    if(next)setWin({date:winDate,id:next.id});else closeWin();
  };
  /* Sırayı saat belirler; oklar yalnız aynı saatte başlayan komşu seansların yerini değiştirir. */
  const winTie=(i,dir)=>!!(winList[i]&&winList[i+dir])&&sesClock(winList[i])===sesClock(winList[i+dir]);
  const winMv=(sid,dir)=>{const n=winList.findIndex(s=>s.id===sid);if(!winTie(n,dir))return;
    const a=[...winRaw];const i=a.indexOf(winList[n]),j=a.indexOf(winList[n+dir]);[a[i],a[j]]=[a[j],a[i]];svDay(winDate,{sessions:a});};
  /* Takvimin "+"sı ve boş güne tıklamak, basılan yerin altında küçük seans menüsünü açar (235 →
     SesAddMenu); seçilen seans güne eklenir ve penceresi açılır. Seansı olan güne tıklamak ilk seansı açar. */
  const[addMenu,setAddMenu]=useState(null);              // {k,r}
  const closeAddMenu=useCallback(()=>setAddMenu(null),[]);
  const askAdd=(k,el)=>setAddMenu({k,r:zRect(el)});
  const addSes=(k,p)=>{const ns=SESS(p);svDay(k,{sessions:[...((days[k]&&days[k].sessions)||[]),ns]});openWin(k,ns.id);};
  const openDay=(k,add,el)=>{if(!canEdit){goDayView(k);return;}
    if(el&&(add||!((days[k]&&days[k].sessions)||[]).length)){askAdd(k,el);return;}
    openWin(k);};
  /* Paste the copied training onto a day — here it lands on THIS calendar, which on an
     athlete's card is that athlete's own, so a program written for one player reaches
     another without being typed again. It is added to the day, never over what is there. */
  const pasteSession=k=>{
    const clip=getSessionClipboard();
    if(!canEdit||!clip)return;
    const d0=days[k]||EDAY(k);
    svDay(k,{sessions:[...(d0.sessions||[]),sessionFromClipboard(clip)]});
  };
  /* Inline mode renders the window where the calendar sits, so it needs no scrim and no
     portal — and once opened it is scrolled to, because in place it can land below the fold
     of the card it belongs to. */
  const layer=node=>inline?node:ReactDOM.createPortal(node,document.body);
  /* Inline, the open window TAKES the calendar's place — the week (or month)
     steps aside for it rather than the panel stacking underneath — and closing it
     brings the calendar back. */
  const inlineOpen=!!(inline&&win);
  const inlineRef=useRef(null);
  useEffect(()=>{
    if(!inline||!inlineRef.current)return;
    inlineRef.current.scrollIntoView({behavior:'smooth',block:'nearest'});
  },[inline,winDate,drawerSes&&drawerSes.id]);
  // Every field of the open session writes through here: saved to `days` (and mirrored onto
  // the athletes in team mode).
  const drwUpd=patch=>{if(canEdit&&drawerSes)winPut(drawerSes.id,{...drawerSes,...patch});};
  /* Penceredeki bölümler (Genel · Sporcular · Program): tıklayınca oraya kayar, kaydırdıkça
     bulunulan bölüm işaretlenir. */
  const bodyRef=useRef(null);
  const[sec,setSec]=useState('genel');
  useEffect(()=>{setSec('genel');if(bodyRef.current)bodyRef.current.scrollTop=0;},[winDate,drawerSes&&drawerSes.id]);
  const goSec=id=>{
    const b=bodyRef.current,el=b&&b.querySelector(`[data-sec="${id}"]`);if(!el)return;
    const calm=window.matchMedia&&window.matchMedia('(prefers-reduced-motion:reduce)').matches;
    el.scrollIntoView({behavior:calm?'auto':'smooth',block:'start'});
  };
  const onBodyScroll=()=>{
    const b=bodyRef.current;if(!b)return;
    const top=b.getBoundingClientRect().top+90;
    let cur='genel';
    b.querySelectorAll('[data-sec]').forEach(el=>{if(el.getBoundingClientRect().top<=top)cur=el.dataset.sec;});
    if(b.scrollTop>0&&b.scrollTop+b.clientHeight>=b.scrollHeight-4)cur='program';
    if(cur!==sec)setSec(cur);
  };
  /* Renaming from the session panel renames the block heading the editor shows with it
     (the first block's, or the heading of a session with no blocks yet): the card and the
     heading are one name. */
  const drwRename=v=>{
    if(!drawerSes)return;
    const bl=drawerSes.blocks||[];
    drwUpd(bl.length?{name:v,blocks:bl.map((b,i)=>i===0?{...b,name:v}:b)}:{name:v,soloName:v});
  };
  /* Who takes part, from the session panel. The same rule as the plan editor's picker
     (SessEd → setBlkAthletes): ticking one block's list writes out every other block's
     current list once, so they cannot change with it, and the session's own list is the
     union of its blocks — what the calendar, the sRPE roster and the sync read. A session
     with no blocks yet keeps its list on the session. */
  const drwPick=!!(teamMode&&drawerSes&&!drawerSes.sourceId);
  const drwAthletes=(bid,ids)=>{
    if(!drawerSes)return;
    if(!bid){drwUpd({athletes:ids});return;}
    const blocks=(drawerSes.blocks||[]).map(b=>({...b,athletes:b.id===bid?ids:blkAthIds(drawerSes,b)}));
    drwUpd({blocks,athletes:unionBlockAthletes(drawerSes,blocks)});
  };
  // ---- Per-athlete RPE for a team session ----
  // Writes to each athlete's srpeLog (the canonical inner-load record that powers
  // the sRPE chart, Wellness heatmap & ACWR). One entry per athlete per session,
  // tagged with sessionId so re-entering a value updates it instead of duplicating.
  const aInit=n=>(n||'').trim().split(/\s+/).slice(0,2).map(p=>p[0]||'').join('').toUpperCase()||'?';
  const srpeSlot=lt=>{const x=(lt||'').toLowerCase();return(x.includes('mechanical')||x.includes('neuromuscular'))?'sc':'tp';};
  /* A blank box is rated by nobody, so it takes no slot from the day's real sessions. */
  const rpeCatOf=ses=>isBlankSes(ses)?'':(ses&&ses.rpeCat)||(sesKind(ses)==='match'?'game':srpeSlot(ses&&ses.loadType));
  /* Who the session is for: the athletes assigned to it, or the whole roster while none
     are — the same list the RPE panel shows and the team sRPE averages. */
  const rpeRoster=ses=>{
    const ids=(ses&&ses.athletes)||[];
    const parts=ids.map(id=>(athletes||[]).find(a=>a.id===id)).filter(Boolean);
    return parts.length?parts:(athletes||[]);
  };
  /* One athlete's RPE for this session. A number the coach typed here is recorded against
     the session id, so it wins. Otherwise the athlete's OWN rating is read — the one they
     submitted on the day's form, which is what Load Monitoring charts — matched by the
     category this session records under, so a day holding both a ball practice and an S&C
     session takes the right rating for each. Load is the athlete's own sRPE for that slot
     when the form carried one, and RPE × this session's duration when it did not. */
  const athRPEFor=(a,ses,dk)=>{
    const log=(a&&a.srpeLog)||[];
    const dur=Number(ses&&ses.duration)||0;
    const own=log.find(e=>e.sessionId===(ses&&ses.id));
    if(own){
      const v=[own.scRPE,own.tpRPE,own.gameRPE].find(x=>x!==''&&x!=null);
      const ld=(own.totalLoad!==''&&own.totalLoad!=null)?own.totalLoad:'';
      const od=[own.scDuration,own.tpDuration,own.gameDuration].find(x=>x!==''&&x!=null);
      return{rpe:v==null?'':v,load:ld,dur:od==null?'':od,fromAthlete:false};
    }
    const cat=rpeCatOf(ses);
    /* What they submitted is a rating for their day, not for one session on it, so it is read
       onto a session only while the day holds a single session in that category. With two S&C
       sessions on one day there is no telling which one the number is for, and counting it on
       both would double the day's load. */
    if((((days[dk]||{}).sessions)||[]).filter(s=>rpeCatOf(s)===cat).length>1)return{rpe:'',load:'',fromAthlete:false};
    for(const e of log){
      if(e.sessionId||e.date!==dk)continue;
      const v=e[cat+'RPE'];
      if(v===''||v==null||isNaN(Number(v)))continue;
      const ld=e[cat+'Load'];
      /* The minutes they reported with it — for a match, the time they were on the floor. */
      const fd=e[cat+'Duration'];
      return{rpe:v,load:(ld!==''&&ld!=null)?ld:(dur?Math.round(Number(v)*dur):''),
        formLoad:(ld!==''&&ld!=null)?ld:'',dur:(fd!==''&&fd!=null&&!isNaN(Number(fd)))?Number(fd):'',fromAthlete:true};
    }
    return{rpe:'',load:'',fromAthlete:false};
  };
  /* The team sRPE and AU a session should be carrying, given what its athletes rated it —
     or null when it already says exactly that. Team sRPE = the average of their ratings;
     AU = avg × duration, unless the AU was set by hand. A session sRPE the coach typed
     themselves is left alone by the passive pass; entering a rating in the panel is a
     deliberate act, so that path passes `force`. */
  const srpePatchFor=(ses,dk,aths,opts)=>{
    if(!ses)return null;
    const handSet=ses.sRPE!==''&&ses.sRPE!=null&&!ses.srpeFromManual;
    if(handSet&&!(opts&&opts.force))return null;
    const ids=ses.athletes||[];
    const parts=ids.map(id=>(aths||[]).find(a=>a.id===id)).filter(Boolean);
    const roster=parts.length?parts:(aths||[]);
    const rs=[];
    roster.forEach(a=>{
      const r=athRPEFor(a,ses,dk).rpe;
      if(r!==''&&r!=null&&!isNaN(Number(r)))rs.push(Number(r));
    });
    const dur=Number(ses.duration)||0;
    const avg=rs.length?rs.reduce((x,y)=>x+y,0)/rs.length:null;
    let patch;
    if(avg!=null){
      patch={sRPE:Math.round(avg*10)/10,srpeFromManual:true};
      if(!ses.auManual)patch.au=Math.round(avg*dur);
    }else if(ses.srpeFromManual){ // last rating removed → clear what this pass set
      patch={sRPE:'',srpeFromManual:false};
      if(!ses.auManual)patch.au='';
    }else return null;
    // Nothing new to say: leave the session (and the render loop) alone.
    if(Object.keys(patch).every(k=>String(ses[k]==null?'':ses[k])===String(patch[k]==null?'':patch[k])))return null;
    return patch;
  };
  // The open session's own sRPE / AU, brought into step with the ratings on the spot.
  const syncSessionSRPE=(aths,dk)=>{
    if(!drawerSes)return;
    const d0=days[dk];if(!d0)return;
    const patch=srpePatchFor(drawerSes,dk,aths,{force:true});
    if(!patch)return;
    const newS=(d0.sessions||[]).map(s=>s.id===drawerSes.id?{...s,...patch}:s);
    saveDays({...days,[dk]:{...d0,sessions:newS,date:dk}});
  };
  /* The ratings arrive from the athletes' own forms, not from this panel, so every session
     on a day someone rated follows them by itself: the coach does not have to open a session
     for its load to be there. Only sessions whose sRPE this pass owns are touched, and the
     pass writes nothing once they agree, so it settles after one round. */
  useEffect(()=>{
    if(!teamMode)return;
    const dates=new Set();
    (athletes||[]).forEach(a=>(a.srpeLog||[]).forEach(e=>{if(e.date)dates.add(e.date);}));
    if(!dates.size)return;
    let changed=false;
    const nd={...days};
    dates.forEach(dk=>{
      const d0=days[dk];
      if(!d0||!(d0.sessions||[]).length)return;
      let dayChanged=false;
      const sessions=d0.sessions.map(s=>{
        const patch=srpePatchFor(s,dk,athletes);
        if(!patch)return s;
        dayChanged=true;return{...s,...patch};
      });
      if(dayChanged){nd[dk]={...d0,sessions,date:dk};changed=true;}
    });
    if(changed)saveDays(nd);
    // eslint-disable-next-line
  },[teamMode,days,athletes]);
  const drwDateKey=winDate;
  // A team practice, a match or a test day opens its own window instead of the exercise one.
  const drwKind=drawerSes?sesKind(drawerSes):'';
  /* `durOverride` is the minutes this one athlete was actually on for — a match, where
     the load is RPE × their own minutes rather than × the length of the game. */
  const setAthRPE=(athId,rpeRaw,durOverride)=>{
    if(!teamMode||!drawerSes)return;
    const dk=winDate;
    if(!dk)return;
    const dur=Number(durOverride)||Number(drawerSes.duration)||0;
    const slot=rpeCatOf(drawerSes);
    const rpe=(rpeRaw===''||rpeRaw==null)?'':Number(rpeRaw);
    const load=(rpe===''||isNaN(rpe))?'':Math.round(rpe*dur);
    const newAthletes=athletes.map(a=>{
      if(a.id!==athId)return a;
      const log=[...(a.srpeLog||[])];
      const idx=log.findIndex(e=>e.sessionId===drawerSes.id);
      if(rpe===''||isNaN(rpe)){if(idx>=0)log.splice(idx,1);return{...a,srpeLog:log};}
      const entry={id:idx>=0?log[idx].id:uid(),srcId:null,sessionId:drawerSes.id,date:dk,
        tpRPE:'',tpDuration:'',tpLoad:'',scRPE:'',scDuration:'',scLoad:'',gameRPE:'',gameDuration:'',gameLoad:'',totalLoad:load};
      entry[slot+'RPE']=rpe;entry[slot+'Duration']=dur;entry[slot+'Load']=load;
      if(idx>=0)log[idx]=entry;else log.push(entry);
      return{...a,srpeLog:log};
    });
    saveAthletes(newAthletes);
    syncSessionSRPE(newAthletes,dk);     // keep the session's own sRPE/AU in step automatically
  };
  // Change which sRPE category (tp / sc / game) the manual RPE is recorded under,
  // persist the choice on the session, and migrate any values already entered.
  const changeRpeCat=cat=>{
    if(!drawerSes)return;
    const dk=winDate;
    if(dk){const d0=days[dk]||EDAY(dk);
      const newS=(d0.sessions||[]).map(s=>s.id===drawerSes.id?{...s,rpeCat:cat}:s);
      saveDays({...days,[dk]:{...d0,sessions:newS,date:dk}});}
    if(!teamMode)return;
    const dur=Number(drawerSes.duration)||0;
    saveAthletes(athletes.map(a=>{
      const log=[...(a.srpeLog||[])];
      const idx=log.findIndex(e=>e.sessionId===drawerSes.id);
      if(idx<0)return a;
      const old=log[idx];
      const rpeV=[old.scRPE,old.tpRPE,old.gameRPE].find(v=>v!==''&&v!=null);
      if(rpeV===''||rpeV==null)return a;
      const load=Math.round(Number(rpeV)*dur);
      const entry={id:old.id,srcId:null,sessionId:drawerSes.id,date:old.date,
        tpRPE:'',tpDuration:'',tpLoad:'',scRPE:'',scDuration:'',scLoad:'',gameRPE:'',gameDuration:'',gameLoad:'',totalLoad:load};
      entry[cat+'RPE']=Number(rpeV);entry[cat+'Duration']=dur;entry[cat+'Load']=load;
      log[idx]=entry;return{...a,srpeLog:log};
    }));
  };
  // ---- Drag & drop sessions across days (mirrors Planner.moveOrCopySession) ----
  const[dragInfo,setDragInfo]=useState(null);
  const[dragOverDate,setDragOverDate]=useState(null);
  const moveOrCopy=(fromDate,sessionId,toDate,copy)=>{
    if(!canEdit||(fromDate===toDate&&!copy))return;
    const fromDay=days[fromDate];if(!fromDay?.sessions)return;
    const session=fromDay.sessions.find(s=>s.id===sessionId);if(!session)return;
    const oldFrom=fromDay.sessions;
    let newFrom=oldFrom;
    let newDays={...days};
    if(!copy){newFrom=oldFrom.filter(s=>s.id!==sessionId);newDays[fromDate]={...fromDay,sessions:newFrom,date:fromDate};}
    const own=!copy&&!teamMode&&ownerAth?moveOwnSession(session,fromDate,toDate,ownerAth.id):null;
    const newSession=copy
      ?{...session,id:uid(),sRPE:'',au:'',athletes:[],sourceId:null,blocks:(session.blocks||[]).map(b=>({...b,id:uid(),athletes:[],exercises:(b.exercises||[]).map(e=>({...e}))}))}
      :own?own.session:session;
    const toDay=newDays[toDate]||{date:toDate,sessions:[],dailyNotes:''};
    const oldTo=toDay.sessions||[];const newTo=[...oldTo,newSession];
    newDays[toDate]={...toDay,sessions:newTo,date:toDate};
    if(teamMode){
      let newAths=athletes;
      if(!copy)newAths=syncSessionsToAthletes(moveSessionCopies(newAths,fromDate,toDate,session.id),fromDate,oldFrom,newFrom);
      newAths=syncSessionsToAthletes(newAths,toDate,oldTo,newTo);
      saveDays(newDays);saveAthletes(newAths);
      if(!copy&&saveIndiv)saveIndiv(iv=>moveIndivStore(iv,fromDate,toDate,teamSrcKey(fromDate,session.id),teamSrcKey(toDate,session.id)));
    } else{
      saveDays(newDays);
      if(own&&saveIndiv)saveIndiv(iv=>moveIndivStore(iv,fromDate,toDate,own.oldKey,own.newKey,ownerAth.id));
    }
  };
  const printWeek=()=>{try{printWeekA4Land(labelOwner||setup?.teamName||'',fmt(weekStart),days,teamMode?athletes:undefined,{src:wkSrc,who:mWho,teamDays});}catch(e){alert('Print error: '+e.message);}};
  const printMonth=()=>{try{printMonthA4Land(labelOwner||setup?.teamName||'',yr,mo,days);}catch(e){alert('Print error: '+e.message);}};
  // Duplicate / delete a session directly from a calendar card
  const dupSession=(dateK,sid)=>{if(canEdit)moveOrCopy(dateK,sid,dateK,true);};
  /* Card colour — a right-click on a session card (week or month view) opens the
     palette at the pointer; the pick is the session's `color`, the calendar card's border
     and bar. It used to be chosen in each block header of the editor. */
  const[colorMenu,setColorMenu]=useState(null);
  const closeColorMenu=useCallback(()=>setColorMenu(null),[]);
  const openColorMenu=(e,dateK,s)=>{
    if(!canEdit)return;
    e.preventDefault();e.stopPropagation();setTipBox(null);
    setColorMenu({x:e.clientX,y:e.clientY,dateK,sid:s.id});
  };
  const setSesColor=(dateK,sid,c)=>{
    if(!canEdit)return;const day=days[dateK];if(!day?.sessions)return;
    const oldS=day.sessions;const newS=oldS.map(s=>s.id===sid?{...s,color:c}:s);
    const nd={...days,[dateK]:{...day,sessions:newS,date:dateK}};
    if(teamMode){saveDays(nd);syncAths(dateK,oldS,newS);}else saveDays(nd);
  };
  const colorMenuSes=colorMenu&&(days[colorMenu.dateK]?.sessions||[]).find(s=>s.id===colorMenu.sid);
  const delSession=(dateK,sid)=>{
    if(!canEdit)return;const day=days[dateK];if(!day?.sessions)return;
    const oldS=day.sessions;const newS=oldS.filter(s=>s.id!==sid);
    const nd={...days,[dateK]:{...day,sessions:newS,date:dateK}};
    if(teamMode){saveDays(nd);syncAths(dateK,oldS,newS);}
    else saveDays(nd);
  };
  const ltCls=lt=>{if(!lt)return'';const x=lt.toLowerCase();
    if(x.includes('mechanical'))return'mech';
    if(x.includes('metabolic'))return'metab';
    if(x.includes('neuromuscular'))return'neuro';
    if(x.includes('cognitive'))return'cog';return'';};
  const ltColor=cls=>cls==='mech'?'var(--accent)':cls==='metab'?'var(--peak-t)':cls==='neuro'?'var(--med-t)':cls==='cog'?'var(--high-t)':'var(--dim)';
  /* ---- The week's load, strain and monotony (085) ----------------------------------
     Planned load and actual load are two different weeks and are never mixed: `src` says which
     one the cards, the bars and the figure under each column are showing. A finished week opens
     on what was done, a running or coming one on the plan. The choice changes the view only —
     sessions, drag & drop and editing do not know about it. */
  const hasAct=teamMode||athMode;
  const[srcPick,setSrcPick]=useState(null);           // {wk,src}: the coach's pick, for that week
  const wkSrc=!hasAct?'plan':srcPick&&srcPick.wk===wkKey?srcPick.src:monoDefaultSrc(wkKey);
  const mCtx=monoCtx(athMode?teamDays:days,teamMode?athletes:null);
  const mWho=athMode?ownerAth:null;
  const mEv=useMemo(()=>monoWeek(mCtx,wkSrc,mWho,wkKey),[mCtx,wkSrc,athMode?ownerAth:days,wkKey]);
  const mAct=useMemo(()=>hasAct?monoWeek(mCtx,'act',mWho,wkKey):null,[mCtx,hasAct,athMode?ownerAth:days,wkKey]);
  const mRoll=useMemo(()=>hasAct&&mAct&&mAct.status==='ongoing'?monoRolling(mCtx,mWho):null,[mCtx,mAct]);
  /* Monotony needs seven known days, so the actual side of a running week has none of its own: its strain and
     monotony cards show the last seven completed days instead, and say so in their heading. */
  const mLast7=wkSrc==='act'&&!!mRoll&&monoShown(mRoll)!=null,mSh=mLast7?mRoll:mEv;
  const mZone=monoVerdict(mSh),mSrcTxt=monoSrcTxt(wkSrc)+(mLast7?' · '+L('son 7 gün','last 7 days'):'');
  /* No exact value (a match without a planned load, records missing): the approximate one of 085, marked ≈.
     It carries no class, no reference and no change against last week. */
  const mAp=mSh.monotony==null&&mSh.approx||null;
  const setDaySt=(dk,st)=>{if(canEdit)saveDays(setDayStatus(days,dk,st));};
  /* ---- What the week ADDS UP TO, read once at the top of it -------------------
     Seven columns say what happens on each day; none of them says what the week is.
     Load, strain and monotony come from `mEv` above; sessions and RPE are counted here. */
  const weekSum=useMemo(()=>{
    // How many sessions, of which kind (the card colour's kind), how long and on how many days.
    let sessions=0,mins=0,activeDays=0;const mix={};
    const rpes=[];
    for(let i=0;i<7;i++){
      const k=fmt(addD(weekStart,i));
      const list=(days[k]||{}).sessions||[];
      if(list.length)activeDays++;
      list.forEach(ss=>{
        sessions++;const t=sesTypeKey(ss);mix[t]=(mix[t]||0)+1;
        // A match has no length of its own (each athlete plays their own minutes).
        if(!isMatchSes(ss))mins+=Number(ss.duration)||0;
      });
      const r=teamMode?teamDayRPE(athletes,k):athMode?athDayRPE(ownerAth,k):null;
      if(r!=null)rpes.push(r);
    }
    const rpe=rpes.length?rpes.reduce((a,b)=>a+b,0)/rpes.length:null;
    return{sessions,mix,mins,activeDays,rpe};
  },[days,athletes,weekStart,teamMode,athMode,ownerAth]);
  const durTxt=m=>{const h=Math.floor(m/60),r=m%60;
    return h?(r?L(`${h} sa ${r} dk`,`${h} h ${r} min`):L(`${h} sa`,`${h} h`)):L(`${r} dk`,`${r} min`);};
  /* The planned band is 5-7: under it the week is too easy to adapt to, over it the squad
     is being asked for more than a week of training should ask. */
  const rpeBand=weekSum.rpe==null?{t:L('Veri yok','No data'),c:'var(--dim)'}
    :weekSum.rpe<5?{t:L('Düşük','Low'),c:'#3b82f6'}
    :weekSum.rpe<=7?{t:L('Normal','Normal'),c:'#22c55e'}
    :{t:L('Yüksek','High'),c:'#f97316'};
  // ---- Month view (grid) — same single card, toggled from the header ----
  const yr=monthRef.getFullYear(),mo=monthRef.getMonth();
  const setMo=d=>setMonthRef(new Date(yr,mo+d,1));
  const goToday=()=>{const k=fmt(today);setSelected({year:today.getFullYear(),month:today.getMonth()+1,date:k});setMonthRef(new Date(today.getFullYear(),today.getMonth(),1));};
  // Full weeks: pad leading days from the previous month and trailing from the next.
  const monthCells=(()=>{const first=new Date(yr,mo,1);const off=(first.getDay()+6)%7;const dim=new Date(yr,mo+1,0).getDate();const a=[];
    for(let i=off;i>0;i--)a.push({d:new Date(yr,mo,1-i),out:true});
    for(let d=1;d<=dim;d++)a.push({d:new Date(yr,mo,d),out:false});
    while(a.length%7!==0){const l=a[a.length-1].d;a.push({d:new Date(l.getFullYear(),l.getMonth(),l.getDate()+1),out:true});}
    return a;})();
  const pickMonth=(k,el)=>{const n=parseD(k);setSelected({year:n.getFullYear(),month:n.getMonth()+1,date:k});openDay(k,false,el);};
  const monthLoad=useMemo(()=>calMode==='month'?monthFocusLoad(days,yr,mo):null,[calMode,days,yr,mo]);
  /* Whose load the training table's "Haftalık Yük Dağılımı" opens: this calendar's own days
     (the athlete's, or the team's), around the day being written. */
  const loadCtx=useMemo(()=>({days,name:labelOwner||'',date:winDate||selected.date}),[days,labelOwner,winDate,selected.date]);
  return(<PlanLoadCtx.Provider value={loadCtx}>
  {/* Controls only. The screen is named once, by the masthead above it — the calendar
      used to title itself as well, so the tab opened with the word "Calendar" twice. */}
  {!inlineOpen&&<div className={athMode?'cal-head ath-cal-head':'cal-head'}>
    {/* The bar's left end: whatever the screen that owns this calendar puts there — the team
        calendar's "Ağırlık Salonu Modu" (676). The controls stay pushed to the right. */}
    {headLeft&&<div className="cal-head-l">{headLeft}</div>}
    <div className="calm-ctrl">
      <div className="calm-seg">
        <button className={calMode==='week'?'on':''} onClick={()=>setCalMode('week')}>{L('Hafta','Week')}</button>
        <button className={calMode==='month'?'on':''} onClick={()=>setCalMode('month')}>{L('Ay','Month')}</button>
      </div>
      {canEdit&&calMode==='week'&&<button className="btn sec sm" onClick={printWeek} title={L('Haftalık plan çıktısı (A4 yatay)','Weekly plan export (A4 landscape)')}>⎙ {L('Haftayı yazdır','Print week')}</button>}
      {canEdit&&calMode==='month'&&<button className="btn sec sm" onClick={printMonth}
        title={L('Aylık plan ve özelliklere göre yüklenme tablosu (A4 yatay)','Monthly plan and loading-by-quality table (A4 landscape)')}>⎙ {L('Ayı yazdır','Print month')}</button>}
      {/* White, because it is the one button on this bar that sends the week out of the
          app — "print" and the week arrows move around inside it. */}
      {calMode==='week'&&<button className="btn sm calm-share" onClick={()=>setShareOpen(true)}
        title={L('Haftayı WhatsApp ya da e-posta ile gönder','Send the week by WhatsApp or email')}>↗ {L('Paylaş','Share')}</button>}
      <div className="calm-nav">
        <button onClick={()=>calMode==='week'?setWeek(-1):setMo(-1)} title={L('Geri','Back')}>‹</button>
        <button className="td" onClick={goToday}>{L('Bugün','Today')}</button>
        <button onClick={()=>calMode==='week'?setWeek(1):setMo(1)} title={L('İleri','Forward')}>›</button>
      </div>
    </div>
  </div>}
  {shareOpen&&<ShareWeekModal src={wkSrc} who={mWho} teamDays={teamDays} onClose={()=>setShareOpen(false)}
    title={labelOwner||setup?.teamName||''} weekStart={fmt(weekStart)} days={days}
    athletes={teamMode?athletes:undefined} staff={staff}/>}
  <div className="panel">
    {!inlineOpen&&(calMode==='week'?<>
    {/* The week in five numbers, before the seven columns that make them up. */}
    <div className="calw-srcbar">
      <span className="k">{L('Yük kaynağı','Load source')}</span>
      {hasAct?<MonoSrcToggle src={wkSrc} onPick={src=>setSrcPick({wk:wkKey,src})}/>:<b>{monoSrcTxt('plan')}</b>}
      <span className="n">{wkSrc==='plan'
        ?(mEv.unknown.length?L(`Planlanan yükü girilmemiş: ${mEv.unknown.map(u=>`${DN[(parseD(u.dk).getDay()+6)%7]} ${u.names.join(', ')}`).join(' · ')}`,`No planned load entered: ${mEv.unknown.map(u=>`${DN[(parseD(u.dk).getDay()+6)%7]} ${u.names.join(', ')}`).join(' · ')}`)
          :mEv.est?L('Hedef RPE × süre · hedefi seçilmemiş seanslarda varsayılan RPE 7','Target RPE × minutes · RPE 7 where no target was chosen'):L('Hedef RPE × süre','Target RPE × minutes'))
        :mEv.status==='pending'?monoStatusText('pending')
        :[mEv.status==='ongoing'?monoStatusText('ongoing'):'',mEv.completeness==null?'':L(`Veri tamlığı ${monoPct1(mEv.completeness)}`,`Data completeness ${monoPct1(mEv.completeness)}`),
          teamMode?L(`${mEv.included}/${mEv.eligible} sporcu`,`${mEv.included}/${mEv.eligible} athletes`):L(`${mEv.validDays}/7 gün`,`${mEv.validDays}/7 days`)].filter(Boolean).join(' · ')}</span>
    </div>
    <div className="calw-stats">
      <div className="cws" title={L('Haftanın yedi günlük yükünün toplamı. Günlük yükler ekranda yuvarlanır, hesap tam değerlerle yapılır.','The sum of the week\'s seven daily loads. Daily loads are rounded on screen; the calculation uses the full values.')}>
        <span className="cws-ic blue"><TIc k="chart" size={19}/></span>
        <div className="cws-tx">
          <div className="cws-k">{L('Toplam Yük','Total Load')} · {monoSrcTxt(wkSrc)}</div>
          <div className="cws-v">{mEv.validDays?monoF0(mEv.total):'—'}{mEv.validDays>0&&<small>AU</small>}
            {mEv.chg.load!=null&&<em className={mEv.chg.load>=0?'up':'down'}
              title={L('Önceki haftanın aynı kaynaktaki toplam yüküne göre değişim','Change against the previous week\'s total from the same source')}>
              {monoChgTxt(mEv.chg.load)}</em>}
          </div>
          <CwsDayBars vals={mEv.days.map(d=>d.v||0)} tip={(v,i)=>`${DN[i]} · ${mEv.days[i].v==null?monoDayText(mEv.days[i].st):monoF0(v)+' AU'}`}/>
          <div className="cws-s">{!mEv.isComplete&&mEv.validDays>0?L('Yalnız yükü bilinen günler · ','Days with a known load only · '):''}
            {wkSrc==='plan'&&mAct&&mAct.status==='ongoing'?L(`Şu ana kadar gerçekleşen ${mAct.validDays?monoF0(mAct.total)+' AU':'—'}`,`Actual so far ${mAct.validDays?monoF0(mAct.total)+' AU':'—'}`)
              :mEv.prev.isComplete&&mEv.prev.total>0?L(`Önceki hafta ${monoF0(mEv.prev.total)} AU`,`Previous week ${monoF0(mEv.prev.total)} AU`):L('Önceki hafta karşılaştırılamıyor','No comparable previous week')}</div>
        </div>
      </div>
      <div className="cws" title={L('Haftalık zorlanma (Foster) = haftalık toplam yük × monotoni. Yük ile birlikte yükün ne kadar tekdüze dağıldığını da tartar. Çarpım yuvarlanmamış değerlerle yapılır.',
        'Weekly strain (Foster) = weekly total load × monotony. It weighs the load together with how evenly it is spread. The product uses the unrounded values.')}>
        <span className="cws-ic rose"><TIc k="wave" size={19}/></span>
        <div className="cws-tx">
          <div className="cws-k">{L('Haftalık Zorlanma','Weekly Strain')} · {mSrcTxt}</div>
          <div className="cws-v">{mAp?'≈ '+monoF0(mAp.strain):monoF0(mSh.strain)}{(mAp||mSh.strain!=null)&&<small>AU</small>}
            {mEv.chg.strain!=null&&<em className={mEv.chg.strain>=0?'up':'down'}
              title={L('Önceki haftanın zorlanma değerine göre değişim','Change against the previous week\'s strain')}>
              {monoChgTxt(mEv.chg.strain)}</em>}
          </div>
          <CwsStrainParts load={mAp?mAp.total:mSh.isComplete?mSh.total:null} mono={mAp?mAp.monotony:mSh.monotony} approx={!!mAp}/>
          <div className="cws-s">{mAp?L('Yaklaşık değer','Approximate value'):mSh.strain==null?monoStatusText(mSh.status)
            :mSh.ref.strain.mean!=null?L(`Referans ${monoRange0(mSh.ref.strain)} · `,`Reference ${monoRange0(mSh.ref.strain)} · `)+monoVerdict(mSh,'strain').t
            :!mLast7&&mSh.prev.strain>0?L(`Önceki hafta ${monoF0(mSh.prev.strain)} AU`,`Previous week ${monoF0(mSh.prev.strain)} AU`):monoVerdict(mSh,'strain').t}</div>
        </div>
      </div>
      <div className="cws">
        <span className="cws-ic violet"><TIc k="list" size={19}/></span>
        <div className="cws-tx">
          <div className="cws-k">{L('Toplam Seans','Total Sessions')}</div>
          <div className="cws-v">{weekSum.sessions}<small>{L('seans','sessions')}</small></div>
          <CwsSesMix mix={weekSum.mix}/>
          <div className="cws-s">{weekSum.sessions
            ?L(`${weekSum.activeDays} gün · ${7-weekSum.activeDays} seanssız gün`,`${weekSum.activeDays} days · ${7-weekSum.activeDays} without a session`)+(weekSum.mins>0?' · '+durTxt(weekSum.mins):'')
            :L('Bu hafta seans yok','No sessions this week')}</div>
        </div>
      </div>
      <div className="cws">
        <span className="cws-ic green"><TIc k="up" size={19}/></span>
        <div className="cws-tx">
          <div className="cws-k">{L('Ortalama RPE','Average RPE')}</div>
          <div className="cws-v">{weekSum.rpe!=null?weekSum.rpe.toFixed(1):'—'}
            <em className="band" style={{color:rpeBand.c,borderColor:rpeBand.c}}>{rpeBand.t}</em></div>
          <CwsRpeScale v={weekSum.rpe}/>
        </div>
      </div>
      <div className="cws" title={MONO_METHOD()}>
        <span className="cws-ic amber"><TIc k="tape" size={19}/></span>
        <div className="cws-tx">
          <div className="cws-k">{athMode?L('Haftalık Monotoni','Weekly Monotony'):L('Takım Monotonisi','Team Monotony')} · {mSrcTxt}</div>
          <div className="cws-v">{monoShownTxt(mSh)}
            {mSh.monotony!=null&&<em className="band" style={{color:mZone.c,borderColor:mZone.c}}>{mZone.t}</em>}</div>
          {(mAp||mSh.monotony!=null)&&<CwsMonoScale v={monoShown(mSh)} refr={mAp?null:mSh.ref.mono}/>}
          <div className="cws-s">{mAp?L('Yaklaşık değer. ','Approximate value. ')+monoApproxTxt(mSh):mSh.monotony==null?monoStatusText(mSh.status)
            :(mSh.ref.mono.mean!=null?L(`Referans ${monoRange(mSh.ref.mono)} · `,`Reference ${monoRange(mSh.ref.mono)} · `):'')+L(`${mSh.ref.mono.n}/${MONO_CFG.refWeeks} hafta`,`${mSh.ref.mono.n}/${MONO_CFG.refWeeks} weeks`)}
            {mRoll&&!mLast7&&<><br/>{L(`Gerçekleşen: hafta devam ediyor · son 7 gün ${monoShownTxt(mRoll)}`,`Actual: week in progress · last 7 days ${monoShownTxt(mRoll)}`)}</>}</div>
        </div>
      </div>
    </div>
    {canEdit&&<div className="calw-hint">{L(<>Bir seansı başka güne sürükle · bırakırken <strong>Ctrl/⌥</strong>'ye bas → kopyalar</>,<>Drag a session to another day · hold <strong>Ctrl/⌥</strong> and drop → copies</>)}</div>}
    <div className="calw-grid">
      {tipBox&&ReactDOM.createPortal(
        <div className="calw-pat-tip" style={{left:tipBox.x,top:tipBox.y}}>
          <div className="h">{L('Egzersizler','Exercises')}</div>
          {tipBox.lines.map(l=><div key={l.id} className="r"><b>{l.name}</b>{l.parts.length>0&&<span>{l.parts.join(' · ')}</span>}</div>)}
        </div>,document.body)}
      {dayCells.map((d,i)=>{
        const k=fmt(d);const day=days[k];const ss=sesByTime(day?.sessions);
        /* The figure under the column is one of the seven the cards above were computed from:
           same source, rounded here only. A day whose load is not known says so instead of 0. */
        const mDay=mEv.days[i],aDay=mAct?mAct.days[i]:null;
        const past=k<fmt(today),daySt=dayStatusOf(day);
        const teamSt=athMode?dayStatusOf((teamDays||{})[k]):'';
        const rested=ss.length===0&&(daySt==='rest'||(teamSt==='rest'&&!!aDay&&aDay.st==='rest'));
        /* Nothing recorded by anyone: the coach may confirm what the day was. */
        /* Boş gün: takımda yükü bilinmeyen beklenen sporcu varsa onay istenir (bir sporcunun kaydı ötekilerin gününü doğrulamaz). */
        const restAsk=hasAct&&canEdit&&k<=fmt(today)&&!!aDay&&(teamMode?mAct.missing.some(m=>m.days.some(d=>d.dk===k)):aDay.v==null)||false;
        const noRec=hasAct&&canEdit&&k<=fmt(today)&&!!aDay&&!(teamMode?(athletes||[]).some(a=>monoLogIndex(a).has(k)):monoLogIndex(ownerAth).has(k));
        // Team averages under the date. In team mode they come from the roster's logs;
        // on a personal calendar the "team" is the single athlete, so fall back to the
        // day's own session RPEs.
        const dayRPE=(teamMode||athMode)?null
          :(()=>{const v=ss.map(s=>Number(s.sRPE)).filter(x=>!isNaN(x)&&x>0);return v.length?v.reduce((a,b)=>a+b,0)/v.length:null;})();
        /* Split by what the athletes were actually asked about, so the day says which
           session earned the score. Only a team calendar can split it: a personal one has
           no check-ins to read and keeps the single figure. */
        const dayRpeSC=teamMode?teamDayRPE(athletes,k,['sc']):athMode?athDayRPEOf(ownerAth,k,['sc']):null;
        const dayRpeTP=teamMode?teamDayRPE(athletes,k,['tp']):athMode?athDayRPEOf(ownerAth,k,['tp']):null;
        const dayRpeGM=teamMode?teamDayRPE(athletes,k,['game']):athMode?athDayRPEOf(ownerAth,k,['game']):null;
        const dayRdy=teamMode?teamDayReadiness(athletes,k):athMode?teamDayReadiness([ownerAth],k):null;
        const isDrop=canEdit&&dragInfo&&dragOverDate===k&&dragInfo.fromDate!==k;
        return(<div key={k} className={`calw-col${isDrop?' drop':''}`}
          onDragOver={e=>{if(canEdit&&dragInfo){e.preventDefault();e.dataTransfer.dropEffect=(e.ctrlKey||e.metaKey||e.altKey)?'copy':'move';setDragOverDate(k);}}}
          onDragLeave={()=>{if(dragOverDate===k)setDragOverDate(null);}}
          onDrop={e=>{e.preventDefault();if(canEdit&&dragInfo){moveOrCopy(dragInfo.fromDate,dragInfo.sessionId,k,e.ctrlKey||e.metaKey||e.altKey);}setDragInfo(null);setDragOverDate(null);}}>
          <div className="dh">
            {/* The weekday leads and the date sits under it: the column is scanned by day
                name first, and a date squeezed onto the same line made both harder to
                read at seven columns wide. */}
            <span className="dh-d"><b>{DN[i]}</b><i>{d.getDate()} {MN[d.getMonth()]}</i></span>
            <span className="dh-acts">
              {/* Only while a training is on the clipboard — it is the paste half of the
                  session view's "Copy the Training". */}
              {canEdit&&sesClip&&<button className="add paste" onClick={e=>{e.stopPropagation();pasteSession(k);}}
                title={`Yapıştır: ${sesClip.name||'Antrenman'}`}>📋</button>}
              <button className="add" onClick={e=>{e.stopPropagation();openDay(k,true,e.currentTarget);}} aria-haspopup="menu" title={L('Antrenman ekle / planla','Add / plan training')}>+</button>
            </span>
          </div>
          {/* Team averages for the day, right under the date: session RPE (0–10) and
              wellness readiness (0–5), each tinted by its own severity scale. The RPE is
              given per kind of session — the check-in asks about S&C, ball practice and
              the match separately, so the day can say which of them was hard. All four
              rows are always shown (— when empty) so every column lines up. */}
          <div className={`calw-avg${athMode?' own':''}`}>
            {(teamMode||athMode)?<>
              <span className="cav" title={athMode?L('Sporcunun bu gün verdiği Kuvvet & Kondisyon RPE\'si (0–10)','The athlete\'s own S&C RPE for this day (0–10)'):L('Bu gün için takım ortalaması Kuvvet & Kondisyon RPE\'si (0–10)','Team average S&C RPE for this day (0–10)')}>
                <em>{'S&C'}</em><b style={{color:rpeColor(dayRpeSC)||'var(--dim)'}}>{dayRpeSC!=null?dayRpeSC.toFixed(1):'—'}</b>
              </span>
              <span className="cav" title={athMode?L('Sporcunun bu gün verdiği top antrenmanı RPE\'si (0–10)','The athlete\'s own ball practice RPE for this day (0–10)'):L('Bu gün için takım ortalaması top antrenmanı RPE\'si (0–10)','Team average ball practice RPE for this day (0–10)')}>
                <em>{L('Top Antrenmanı','Ball Practice')}</em><b style={{color:rpeColor(dayRpeTP)||'var(--dim)'}}>{dayRpeTP!=null?dayRpeTP.toFixed(1):'—'}</b>
              </span>
              <span className="cav" title={athMode?L('Sporcunun bu gün verdiği maç RPE\'si (0–10)','The athlete\'s own match RPE for this day (0–10)'):L('Bu gün için takım ortalaması müsabaka RPE\'si (0–10)','Team average match RPE for this day (0–10)')}>
                <em>{L('Maç','Match')}</em><b style={{color:rpeColor(dayRpeGM)||'var(--dim)'}}>{dayRpeGM!=null?dayRpeGM.toFixed(1):'—'}</b>
              </span>
            </>:<span className="cav" title={L('Bu gün için takım ortalaması seans RPE\'si (0–10)','Team average session RPE for this day (0–10)')}>
              <em>RPE</em><b style={{color:rpeColor(dayRPE)||'var(--dim)'}}>{dayRPE!=null?dayRPE.toFixed(1):'—'}</b>
            </span>}
            <span className="cav" title={athMode?L('Sporcunun bu günkü wellness check-in\'inden hazır oluş (0–5)','The athlete\'s readiness from this day\'s wellness check-in (0–5)'):L('Bu günün wellness check-in\'lerinden takım ortalama hazır oluşu (0–5)','Team average readiness from this day\'s wellness check-ins (0–5)')}>
              <em>{L('Hazır Oluş','Readiness')}</em><b style={{color:readyColor(dayRdy)}}>{dayRdy!=null?dayRdy.toFixed(1):'—'}</b>
            </span>
          </div>
          {/* Günün seans alanı: ayın kartlarıyla aynı dil. Tek seans alanın tamamını dolu bir
              kart olarak kaplar; ikinci seans eklenince ilki daralır, yenisi yer açarak gelir
              (`wt-new`: yalnız bu haftada sonradan eklenen seans, ilk çizimde değil). */}
          <div className={`wt-zone${ss.length===0?' rest':''}`}>
          {ss.length===0&&<div className="calw-empty">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"
              strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M3 18V8"/><path d="M3 12h18v6"/><path d="M21 18v-4a3 3 0 0 0-3-3h-7"/>
              <path d="M6.8 8.6a1.9 1.9 0 1 0 0 3.4"/>
            </svg>
            <span>{rested||!past?L('Dinlenme','Rest'):L('Planlı seans yok','No session planned')}</span>
            {rested&&<em className="calw-st">{L('Doğrulandı','Confirmed')}{daySt==='rest'&&canEdit&&<button type="button" onClick={e=>{e.stopPropagation();setDaySt(k,'');}}>{L('Geri al','Undo')}</button>}</em>}
            {!rested&&(restAsk||noRec&&!past)&&<button type="button" className="calw-cf" onClick={e=>{e.stopPropagation();setDaySt(k,'rest');}}
              title={L('Bu gün 0 yük olarak hesaba girer. Doğrulanmayan boş gün eksik veri sayılır.','The day then counts as zero load. An unconfirmed empty day counts as missing data.')}>{L('Dinlenme günü olarak doğrula','Confirm as a rest day')}</button>}
          </div>}
          {ss.map(s=>{
            const col=sesCardColor(s)||MT_SES_DEF;
            const isNew=!!(seenSes.current&&seenSes.current.wk===wkKey&&!seenSes.current.ids.has(s.id))||(newSesAt.current.get(s.id)||0)>Date.now();
            const sub=sesKindLine(s)||sesGoalLine(s);
            return(<div key={s.id} className={`wt${isNew?(holdNew?' wt-pend':' wt-new'):''}${dragInfo?.sessionId===s.id?' dragging':''}`}
              draggable={canEdit}
              style={{'--tc':col,'--ti':mtInk(col)}}
              onDragStart={e=>{if(!canEdit)return;e.stopPropagation();e.dataTransfer.effectAllowed='copyMove';try{e.dataTransfer.setData('text/plain',s.id);}catch{}setDragInfo({fromDate:k,sessionId:s.id});}}
              onDragEnd={()=>{setDragInfo(null);setDragOverDate(null);}}
              onMouseEnter={sesTip?(ev=>showTip(ev,s)):undefined} onMouseLeave={sesTip?(()=>setTipBox(null)):undefined}
              onContextMenu={canEdit?(e=>openColorMenu(e,k,s)):undefined}
              onClick={()=>openWin(k,s.id)}>
              {canEdit&&<div className="wt-act" onClick={e=>e.stopPropagation()}>
                <button title={L('Çoğalt','Duplicate')} onClick={e=>{e.stopPropagation();dupSession(k,s.id);}}>⎘</button>
                <button title={L('Sil','Delete')} className="del" onClick={e=>{e.stopPropagation();if(confirm(L('Bu seans silinsin mi?','Delete this session?')))delSession(k,s.id);}}>✕</button>
              </div>}
              {/* Clock and length on top (a match shows no length: each athlete plays their own
                  minutes), the name in the wide face, what it trains — only the goals, never the
                  sub-focuses — and under a rule the planned RPE band, the same target the session
                  editor's scale sets and the printed program prints. */}
              <div className="wt-top">
                <span className="wt-when"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>
                  {s.time||'—'}{!isMatchSes(s)&&<> · {Number(s.duration)||0}{L('dk','m')}</>}</span>
                <svg className="wt-arr" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 17L17 7"/><path d="M8 7h9v9"/></svg>
              </div>
              <div className="wt-nm">{s.name||L('Seans','Session')}</div>
              {sub&&<div className="wt-sub"><span>{sub}</span></div>}
              <div className="wt-bot">{(()=>{
                /* A match, a test day, a recovery session and a blank box carry no planned RPE band. */
                const fo=sesFocus(s);
                if(isMatchSes(s)||isBlankSes(s)||sesKind(s)==='test'||(fo.length===1&&(fo[0]==='Testing'||fo[0]==='Recovery')))return<span/>;
                const[rlo,rhi]=sesRpeRange(s);const rz=rpeZone(sesRpeTarget(s));
                /* Hedef bant, 1–10'luk ölçekte dolu çubuklar: kartın kendi yazı renginde. */
                return<span className="wt-rpe" title={L(`Hedeflenen RPE ${rlo}-${rhi} — ${rz.tr}`,`Target RPE ${rlo}-${rhi} — ${rz.en}`)}>
                  <em>RPE</em><b>{rlo}–{rhi}</b>
                  <span className="wt-rpe-bar" aria-hidden="true">{Array.from({length:10},(_,i)=><i key={i} className={i+1>=rlo&&i+1<=rhi?'on':''}/>)}</span></span>;
              })()}</div>
            </div>);
          })}
          </div>
          {/* Session days nobody has a record for: cancelled (team) or not attended (athlete). */}
          {ss.length>0&&past&&(teamMode?daySt==='cancelled':daySt==='absent')&&<div className="calw-st row">{teamMode?L('Antrenman iptal','Training cancelled'):L('Katılmadı','Did not take part')}
            {canEdit&&<button type="button" onClick={()=>setDaySt(k,'')}>{L('Geri al','Undo')}</button>}</div>}
          {ss.length>0&&past&&!daySt&&noRec&&wkSrc==='act'&&<button type="button" className="calw-cf" onClick={()=>setDaySt(k,teamMode?'cancelled':'absent')}
            title={L('Bu gün 0 yük olarak hesaba girer','The day then counts as zero load')}>{teamMode?L('Antrenman yapılmadı','Training did not take place'):L('Katılmadı olarak doğrula','Confirm as not attended')}</button>}
          {/* The day's load from the source chosen above, labelled with it. */}
          {(mDay.v>0||mDay.st==='no_target'||(wkSrc==='act'&&mDay.v==null&&past&&ss.length>0))&&<div className="calw-daytot">
            <div className="dtrow" title={mDay.v==null?(mDay.st==='no_target'?monoDayText('no_target'):L('Bu gün için sRPE kaydı yok','No sRPE record for this day'))
              :wkSrc==='plan'?L('Planlanan yük: hedef RPE × süre, günün seansları toplanır','Planned load: target RPE × minutes, summed over the day\'s sessions')
              :teamMode?L(`${mDay.n} sporcunun gerçekleşen yük ortalaması (RPE × dk)`,`Mean actual load of ${mDay.n} athletes (RPE × min)`):L('Sporcunun bu günkü gerçekleşen yükü (RPE × dk)','The athlete\'s actual load for this day (RPE × min)')}>
              <span>{wkSrc==='plan'?L('Planlanan Yük','Planned Load'):L('Gerçekleşen Yük','Actual Load')}</span><b>{mDay.v==null?'—':monoF0(mDay.v)+' AU'}</b></div>
          </div>}
        </div>);
      })}
    </div>
    </>:<>
    {/* The month in four numbers, and what its sessions train — the same split the
        printed sheet's table gives week by week, here as one bar across the month. */}
    <div className="calm-top">
      <div className="calm-month">{L(MN_TR[mo],MN_EN[mo])} <span>{yr}</span></div>
      {monthLoad&&<div className="calm-sum">
        <div className="calm-k"><b>{monthLoad.sessions}</b><span>{L('Seans','Sessions')}</span></div>
        <div className="calm-k"><b>{monthLoad.trainDays}</b><span>{L('Antrenman günü','Training days')}</span></div>
        <div className="calm-k"><b>{monthLoad.restDays}</b><span>{L('Dinlenme günü','Rest days')}</span></div>
        <div className="calm-k"><b>{fmtMin(monthLoad.minutes)}</b><span>{L('Toplam süre','Total time')}</span></div>
      </div>}
    </div>
    {monthLoad&&monthLoad.rows.length>0&&<div className="calm-mix">
      <div className="calm-mix-bar">{monthLoad.rows.map(r=><i key={r.id} style={{flexGrow:r.share,background:focusColor(r.id)}}
        title={`${focusName(r.id)} — ${r.n} ${L('seans','sessions')} · ${fmtMin(r.min)} · ${Math.round(r.share*100)}%`}/>)}</div>
      <div className="calm-mix-lg">{monthLoad.rows.map(r=><span key={r.id}><i style={{background:focusColor(r.id)}}/>{focusName(r.id)}<b>{Math.round(r.share*100)}%</b></span>)}</div>
    </div>}
    {/* Ay şeridi: bu ay ve çevresi, tek tıkla geçiş. */}
    <div className="mt-months" role="tablist" aria-label={L('Aylar','Months')}>
      {[-1,0,1,2,3,4].map(o=>{const m=new Date(yr,mo+o,1);const on=o===0;
        return(<button key={o} role="tab" aria-selected={on} className={on?'on':''} onClick={()=>setMonthRef(m)}>
          {L(MN_TR[m.getMonth()],MN_EN[m.getMonth()])} {m.getFullYear()}</button>);})}
    </div>
    {/* Ayın günleri yuvarlak köşeli kartlar. Zemin her günde aynı nötr ton; günün HER seansı
        kendi satırında, rengi yalnız solundaki şeritte. Üçten fazlası "+n seans" olur. */}
    <div className="mt-dows">{DN.map((d,i)=><div key={d} className={i>=5?'wk':''}>{dnL(i)}</div>)}</div>
    <div className="mt-grid">
      {monthCells.map((c,i)=>{
        const d=c.d;const k=fmt(d);const day=days[k];const ss=sesByTime(day?.sessions);
        const isToday=k===fmt(today);const isSel=k===selected.date;
        const plAU=monoPlannedDay(mCtx.days,k,mWho).v;
        const acAU=hasAct?monoWin(mCtx,'act',mWho,fmt(addD(sow(d),6))).days[(d.getDay()+6)%7].v:null;
        const s0=ss[0];
        const shown=ss.length>3?ss.slice(0,2):ss;
        const auTxt=[plAU>0?`${monoSrcTxt('plan')} ${monoF0(plAU)} AU`:'',acAU>0?`${monoSrcTxt('act')} ${monoF0(acAU)} AU`:''].filter(Boolean).join(' · ');
        const tip=ss.length?ss.map(s=>`${s.time?s.time+' · ':''}${s.name||L('Seans','Session')}`).join('\n')+(auTxt?'\n'+auTxt:''):L('Planla','Plan');
        const cls=`mt-cell${c.out?' out':''}${isSel?' sel':''}${isToday?' today':''}${i%7>=5?' wk':''}${s0?' has':''}`;
        return(<div key={k+'-'+i} className={cls} onClick={e=>pickMonth(k,e.currentTarget)} title={tip}>
          {s0&&<div className={'mt-list n'+shown.length}>
            {shown.map(s=>{
              const sub=ss.length===1?(sesKindLine(s)||sesGoalLine(s)):'';
              return(<div key={s.id} className="mt-ses" style={{'--tc':sesCardColor(s)||MT_SES_DEF}}
                onClick={e=>{e.stopPropagation();pickMonth(k);if(canEdit)openWin(k,s.id);}}
                onContextMenu={canEdit?(e=>openColorMenu(e,k,s)):undefined}>
                <span className="mt-when">{s.time||L('Saat yok','No time')}{!isMatchSes(s)&&Number(s.duration)>0?` · ${Number(s.duration)} ${L('dk','min')}`:''}</span>
                <div className="mt-ti">{s.name||L('Seans','Session')}</div>
                {sub&&<div className="mt-sub"><span>{sub}</span></div>}
              </div>);})}
            {ss.length>shown.length&&<div className="mt-rest">{L(`+${ss.length-shown.length} seans`,`+${ss.length-shown.length} sessions`)}</div>}
          </div>}
          <div className="mt-bot">
            {/* Hücrede tek değer: kaydı olan günde gerçekleşen, yoksa planlanan; ikisi birden ipucunda. */}
            <span className="mt-more">{(acAU>0||plAU>0)&&<>{monoSrcTxt(acAU>0?'act':'plan')}<br/>{monoF0(acAU>0?acAU:plAU)} AU</>}</span>
            <span className="mt-d">{d.getDate()}</span>
          </div>
        </div>);
      })}
    </div>
    </>)}
    {colorMenu&&colorMenuSes&&<CardColorMenu x={colorMenu.x} y={colorMenu.y} value={colorMenuSes.color||''}
      auto={sesTypeColor(colorMenuSes)} title={colorMenuSes.name||''} onClose={closeColorMenu}
      onPick={c=>setSesColor(colorMenu.dateK,colorMenu.sid,c)}/>}
    {addMenu&&<SesAddMenu anchor={addMenu.r} title={fdL(addMenu.k)} onPick={p=>addSes(addMenu.k,p)} onClose={closeAddMenu}/>}
    {win&&layer((<>
      {!inline&&<div className={'dw-scrim'+(winOut?' out':'')} onClick={closeWin}/>}
      <aside className={'dw dwx'+(drawerSes?'':' empty')+(inline?' inline':'')+(winOut?' out':'')} ref={inline?inlineRef:null}>
        <div className="dw-h">
          <div style={{flex:1,minWidth:0}}>
            {/* The title is the session's name as the calendar shows it — editable in
                place, saved like the other fields here. */}
            {!drawerSes?<div className="ti">{L('Antrenman Planı','Training Plan')}</div>
              :canEdit
              ?<input className="ti dw-ti-in" value={drawerSes.name||''} placeholder={L('Seans adı','Session name')} onChange={e=>drwRename(e.target.value)} title={L('Seans adını değiştir','Rename the session')}/>
              :<div className="ti">{drawerSes.name}</div>}
            <div className="su">{!drawerSes?fdLong(winDate):canEdit
              /* The type can be changed after the fact — a session added as a team
                 practice by mistake turns back into Kuvvet & Güç here. */
              ?<><SesTypeSelect session={drawerSes} onPick={ns=>winPut(drawerSes.id,ns)} className="dw-type"/> · {fdLong(winDate)}</>
              :`${drwKind?sesKindName(drwKind):drawerSes.purpose||''} · ${fdLong(winDate)}`}</div>
          </div>
          <button className="x" onClick={closeWin} aria-label={L('Kapat','Close')}>×</button>
        </div>
        {/* Günün seansları: her biri kendi kart renginde bir kart, açık olan mavi. Yanında
            seans ekleme; sağda açık seansın bölümleri. */}
        {drawerSes&&<div className="dwx-bar">
          <div className="dwx-days" role="tablist" aria-label={L('Günün seansları','Sessions of the day')}>
            {winList.map((s,i)=>{
              const on=!!drawerSes&&s.id===drawerSes.id;
              return(<div key={s.id} className={'dwx-ses'+(on?' on':'')} style={{'--tc':sesCardColor(s)||MT_SES_DEF}}>
                {on&&canEdit&&(winTie(i,-1)||winTie(i,1))&&<button type="button" className="mv" disabled={!winTie(i,-1)} onClick={()=>winMv(s.id,-1)}
                  title={L('Seansı öne al','Move the session earlier')} aria-label={L('Seansı öne al','Move the session earlier')}>‹</button>}
                <button type="button" role="tab" aria-selected={on} className="nm" onClick={()=>setWin({date:winDate,id:s.id})}>
                  <em>{s.time||'—'}</em><b>{s.name||L('Seans','Session')}</b></button>
                {on&&canEdit&&(winTie(i,-1)||winTie(i,1))&&<button type="button" className="mv" disabled={!winTie(i,1)} onClick={()=>winMv(s.id,1)}
                  title={L('Seansı sona al','Move the session later')} aria-label={L('Seansı sona al','Move the session later')}>›</button>}
              </div>);})}
            {canEdit&&<button type="button" className={'dwx-add'+(addMenu?' on':'')} aria-haspopup="menu" aria-expanded={!!addMenu}
              onClick={e=>askAdd(winDate,e.currentTarget)}><i aria-hidden="true">+</i>{L('Seans Ekle','Add Session')}</button>}
          </div>
          {drawerSes&&!drwKind&&<div className="dwx-secs">
            {[['genel',L('Genel','Overview')],drwPick&&['sporcu',L('Sporcular','Athletes')],['program',L('Program','Programme')]].filter(Boolean)
              .map(([id,t])=><button key={id} type="button" className={sec===id?'on':''} onClick={()=>goSec(id)}>{t}
                {id==='program'&&<u>{(drawerSes.blocks||[]).reduce((t,b)=>t+(b.exercises||[]).filter(e=>String(e.name||'').trim()).length,0)}</u>}</button>)}
          </div>}
        </div>}
        {canEdit&&!drawerSes&&<div className="dwx-new solo">
          <div className="dwx-new-t">{L('Bu günde henüz seans yok. Türünü seç, aynı pencerede yazmaya başla.','No sessions on this day yet. Pick a type and start writing in this window.')}</div>
          <BlockAddBar onAdd={p=>winPush(SESS(p))}/>
        </div>}
        {drawerSes&&<div className="dw-layout dwx-body" key={drawerSes.id} ref={bodyRef} onScroll={onBodyScroll}>
          <div className="dwx-top" data-sec="genel">
          <div className="dw-b">
            <div className="dwx-acts">
              {teamMode&&!drwKind&&<button className={`btn sm ${rpeOpen?'':'sec'}`} onClick={()=>setRpeOpen(o=>!o)} title={L('Her sporcunun RPE\'si — kendi gönderdikleri değerlendirmeler ve buraya senin gireceklerin; ikisi de profillerine senkronize olur','Each athlete\'s RPE — the ratings they submitted themselves, and anything you enter here; both sync to their profile')}>{L('RPE Değerleri','RPE Values')}</button>}
              {/* Copy the whole training, to be pasted onto another day or another athlete's
                  calendar: the paste button appears on every day column while something is
                  on the clipboard, in this card and in every other athlete's. */}
              <button className={'btn sm'+(copied?' outline':' sec')}
                onClick={()=>{copySessionToClipboard(drawerSes);setCopied(true);}}
                title={L(`"${drawerSes.name||'Antrenman'}" panoya kopyalanır — başka bir sporcunun (ya da günün) takviminde gün başlığındaki 📋 ile yapıştır`,`"${drawerSes.name||'Session'}" is copied to the clipboard — paste it with the 📋 on any day header, on another athlete's calendar or this one`)}>
                {copied?L('✓ Kopyalandı','✓ Copied'):L('Antrenmanı Kopyala','Copy the Training')}</button>
              {!drwKind&&<>
              <button className="btn sec sm" onClick={()=>printDayA4(labelOwner||setup?.teamName||'',fdLong(winDate),[drawerSes],{info:athMode?rptAthInfo(ownerAth):undefined})} title={L('Bu seansı yazdır','Print this session')}>⎙ {L('Yazdır','Print')}</button>
              <button className="btn sec sm" onClick={()=>printDayA4(labelOwner||setup?.teamName||'',fdLong(winDate),[drawerSes],{withImages:true,info:athMode?rptAthInfo(ownerAth):undefined})} title={L('Bu seansı yüklenen egzersiz görselleriyle birlikte yazdır','Print this session including the uploaded exercise images')}>⎙ {L('Görselle Yazdır','Print with Image')}</button></>}
              {canEdit&&<button className="btn sec sm dwx-del" title={L('Bu seansı sil','Delete this session')}
                onClick={()=>{if(confirm(drawerSes.sourceId
                  ?L('Bu takım-senkronlu seans yalnızca bu sporcudan silinsin mi? (Takım planı değişmez)','Delete this team-synced session from this athlete only? (The team plan is unchanged)')
                  :L('Seans silinsin mi? Bu, atandığı tüm sporculardan da kaldırılacak.','Delete session? This will also remove it from any athletes it was assigned to.')))winDel(drawerSes.id);}}>✕ {L('Seansı Sil','Delete Session')}</button>}
            </div>
            {drwKind?<SesKindForm session={drawerSes} dateKey={drwDateKey} onPatch={drwUpd} readOnly={!canEdit}
              roster={teamMode?athletes:undefined} teamName={labelOwner||setup?.teamName||''}
              rpe={teamMode?{get:a=>athRPEFor(a,drawerSes,drwDateKey),set:canEdit?setAthRPE:null}:null}/>
            :<>
              {teamMode&&rpeOpen&&(()=>{
                const list=rpeRoster(drawerSes);
                const CATS=[['tp','BP'],['sc','S&C'],['game','Match']];
                const cat=rpeCatOf(drawerSes);
                const catLbl=(CATS.find(c=>c[0]===cat)||['','S&C'])[1];
                const dk=drwDateKey;
                const own=list.filter(a=>athRPEFor(a,drawerSes,dk).fromAthlete).length;
                return(<div className="dw-rpe">
                  <div className="dw-rpe-h">
                    <span>{L('RPE Değerleri','RPE Values')}</span>
                    <div className="dw-rpe-seg">{CATS.map(([v,lbl])=><button key={v} className={cat===v?'on':''} onClick={()=>changeRpeCat(v)} title={'RPE → '+lbl}>{lbl}</button>)}</div>
                  </div>
                  <div className="dw-rpe-sub">{L(`${list.length} sporcu · ${Number(drawerSes.duration)||0} dk · profilde `,`${list.length} athletes · ${Number(drawerSes.duration)||0} min · saved to `)}<b style={{color:'var(--accent)'}}>{catLbl}</b>{L(' altına kaydedilir','')}{own>0?<> · <b style={{color:'var(--accent)'}}>{own}</b> {L(`tanesi sporcuların kendi ${catLbl} değerlendirmesinden`,`from the athletes' own ${catLbl} rating`)}</>:null}</div>
                  {list.length===0?<div className="dw-empty">{L('Kadroda sporcu yok — Athletes sekmesinden ekle.','No athletes on roster — add them in the Athletes tab.')}</div>:list.map(a=>{
                    /* Their own rating fills the box until the coach types over it, and the row
                       says so — the number is the athlete's, not something entered for them. */
                    const v=athRPEFor(a,drawerSes,dk);
                    return(<div key={a.id} className={'dw-rpe-row'+(v.fromAthlete?' own':'')}>
                      <span className="dw-rpe-av">{a.photo?<img src={mediaSrc(a.photo)} alt=""/>:aInit(a.name)}</span>
                      <span className="dw-rpe-nm">{a.name}</span>
                      {v.fromAthlete&&<span className="dw-rpe-src" title={L(`${a.name} bu günün formunda ${catLbl} için ${v.rpe} verdi — yük otomatik hesaplandı. Üzerine yazabilirsin.`,`${a.name} submitted ${v.rpe} for ${catLbl} on today's form — load was calculated automatically. You can overwrite it.`)}>{L('sporcu','athlete')}</span>}
                      <span className="dw-rpe-au">{v.load!==''&&v.load!=null?v.load+' AU':''}</span>
                      <input type="number" min="0" max="10" step="0.5" className="dw-rpe-in" placeholder="RPE" value={v.rpe} onChange={ev=>setAthRPE(a.id,ev.target.value)}/>
                    </div>);
                  })}
                </div>);
              })()}
              <SesInfoStrips session={drawerSes} u={drwUpd} readOnly={!canEdit}/>
              {drwPick&&<div className="dwx-ath" data-sec="sporcu">
                {drwPick&&(()=>{
                  /* Participants are a block's own (a guards' block and a forwards' block on one
                     day), so a session of several blocks gets one list per block; one block or
                     none is one list, the session's. */
                  const bl=drawerSes.blocks||[];
                  if(bl.length<=1)return<AthletePicker athletes={athletes} readOnly={!canEdit}
                    selected={bl.length?blkAthIds(drawerSes,bl[0]):(drawerSes.athletes||[])}
                    onChange={ids=>drwAthletes(bl.length?bl[0].id:null,ids)}/>;
                  return bl.map((b,i)=><AthletePicker key={b.id} athletes={athletes} readOnly={!canEdit}
                    title={L('Katılan Sporcular','Participating Athletes')+' · '+(String(b.name||'').trim()||L(`Blok ${i+1}`,`Block ${i+1}`))}
                    sub={i===0?undefined:''}
                    selected={blkAthIds(drawerSes,b)} onChange={ids=>drwAthletes(b.id,ids)}/>);
                })()}
              </div>}
            </>}
          </div>
          {!drwKind&&<div className="dw-right-panel"><TrainContent session={drawerSes} onPatch={drwUpd} readOnly={!canEdit}/></div>}
          </div>
          {/* Egzersizler: eskiden "Düzenle" ile açılan ayrı plan ekranı. Tablo geniş olduğu için
              iki sütunun altında, pencerenin tam genişliğinde durur. */}
          {!drwKind&&<section className="dwx-prog" data-sec="program">
            <div className="dwx-prog-h"><span>{L('Antrenman Programı','Training Programme')}</span></div>
            {canEdit
              ?<SessEd session={drawerSes} index={winList.indexOf(drawerSes)} total={1}
                onUpdate={ns=>winPut(drawerSes.id,ns)} onRemove={()=>winDel(drawerSes.id)}
                printContext={{title:labelOwner||setup?.teamName||'',subtitle:fdLong(winDate)}}
                athletes={teamMode?athletes:undefined}
                coach={coachAthlete?{ath:coachAthlete,date:winDate}:null} ownerId={(ownerAth||coachAthlete||{}).id} dateKey={winDate}
                bank={(ownerAth||coachAthlete||{}).phaseBank||{}} hideDetails/>
              :<>
                {(drawerSes.blocks||[]).length===0&&<div className="dw-empty">{L('Egzersiz bloğu yok','No exercise blocks')}</div>}
                {(drawerSes.blocks||[]).map(b=>{
                  const exs=b.exercises||[];
                  const cnt={};
                  const isBall=blkKind(b)==='ball';
                  return(<div key={b.id} className={'dw-blk'+(isBall?' ball':'')}>
                    <div className="bh">{b.name}{isBall&&<span className="dw-kind">{L('TOP','BALL')}</span>}</div>
                    {exs.length===0&&<div className="dw-empty">{isBall?L('Dril yok','No drills'):L('Egzersiz yok','No exercises')}</div>}
                    {exs.map((e,i)=>{
                      const ss=(e.superset||'').toString().toUpperCase().trim();
                      let tag;if(ss){cnt[ss]=(cnt[ss]||0)+1;tag=`${ss}${cnt[ss]}`;}
                      else{cnt._=(cnt._||0)+1;tag=String(cnt._).padStart(2,'0');}
                      // Show whatever was filled in — volume (sets×reps / sets×duration / reps / duration / sets), plus RPE, load, tempo and rest.
                      const _v=e.reps||e.duration;
                      const vol=e.sets&&_v?`${e.sets} × ${_v}`:(_v||(e.sets?L(`${e.sets} set`,`${e.sets} sets`):''));
                      const detail=isBall
                        ?[vol,e.players,e.rpe?`RPE ${e.rpe}`:'',e.rest?`rest ${e.rest}`:''].filter(Boolean).join(' · ')
                        :[vol,e.rpe?`RPE ${e.rpe}`:'',e.load,e.tempo?`tempo ${e.tempo}`:'',e.rest?`rest ${e.rest}`:''].filter(Boolean).join(' · ');
                      return(<div key={i} className={'dw-ex'+(isBall?' dw-drill':'')}>
                        <span className={`ss${e.name?'':' empty'}`}>{tag}</span>
                        <span className="en">{e.name||'—'}</span>
                        <span className="ed">{detail}</span>
                        {/* The diagram is how a coach recognises the drill, so the drawer shows
                            it rather than only naming it. */}
                        {isBall&&!sceneIsEmpty(e.court)&&<CourtView scene={e.court} className="dw-court"/>}
                      </div>);
                    })}
                  </div>);
                })}
                {drawerSes.planNote&&<div className="plan-note-view">{drawerSes.planNote}</div>}
              </>}
          </section>}
        </div>}
      </aside>
    </>))}
  </div>
  </PlanLoadCtx.Provider>);
}

