/* One geometric mark at all scales. Cap, smile and whistle stay legible on the launcher. */
function AgentMark(){
  return <svg className="ag-mark" viewBox="0 0 112 112" fill="none" aria-hidden="true">
    <g stroke="#0e1014" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round">
      <path fill="#d4ff1a" d="M7 107v-7Q7 79 36 73h38q27 6 29 27v7z"/>
      <path fill="#fffdf3" d="M42 64v12l13 11 14-11V64"/>
      <path fill="#14161a" d="M24 32h59v19H26z"/>
      <path fill="#fffdf3" d="M34 35h50v14q0 26-25 26-17 0-23-15h-4a9 9 0 1 1 2-17z"/>
      <path d="M52 46v5m20-5v5" strokeWidth="5"/>
      <path d="M56 60q6 5 12-1" strokeWidth="3.5"/>
      <path fill="#d4ff1a" d="M20 36Q22 6 51 6t31 22h13q7 0 7 8H20Z"/>
      <path d="M44 36l10-8h28M52 19l5-4"/>
      <path d="M34 77l18 21m24-21L58 97M22 98v8m65-8v8"/>
      <path fill="#fffdf3" d="M55 93h17v7H62a7 7 0 1 1-7-7Z" strokeWidth="3.5"/>
    </g></svg>;
}
function AgentIcon({k,size=19}){
  const d={
    chat:'M4 17V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-9l-5 4z M8 9h8m-8 4h4',
    plus:'M5 12h14M12 5v14',send:'M12 20V4m-7 7 7-7 7 7',arrow:'M6 18 18 6M7 6h11v11',
    load:'M3 12h4l3-9 4 18 3-9h4',test:'M5 20V9m7 11V4m7 16v-7',
    plan:'M3 9v6m3-9v12m12-12v12m3-9v6M6 12h12',
    roster:'M15 20v-2a6 5 0 0 0-12 0v2M9 4a3 3 0 1 0 .1 0m8 1a3 3 0 0 1 0 6m1 3q4 1 3 6',
    recovery:'M12 20 4 12C-2 5 7 0 12 7c5-7 14-2 8 5zM8 12h2l1-2 2 4 1-2h2',
    report:'M5 3h10l4 4v14H5zM9 11h6m-6 4h5',injury:'M8 3h8v5h5v8h-5v5H8v-5H3V8h5z',
    copy:'M8 8h12v13H8zM4 16V3h11',down:'M6 9l6 6 6-6',minus:'M5 12h14'
  }[k];
  return d?<svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d}/></svg>:<AsIcon k={k} size={size}/>;
}

function agentTopics(){
  return [
    ['test',L('Performans','Performance'),L('Test trendlerini, takım içi güçlü ve gelişime açık yönleri karşılaştır.','Compare test trends, strengths and areas for improvement against the squad.')],
    ['load',L('Yük analizi','Training load'),L('Haftalık hedef ve sRPE yükünü harici yükle karşılaştır. Olağandışı değişimleri ve haftalık dağılım önerini göster.','Compare target, sRPE and external load. Flag unusual changes and suggest a weekly distribution.')],
    ['recovery',L('Toparlanma','Recovery'),L('Bugünkü wellness, uyku, HRV ve dinlenik nabız verilerinde birikmiş yorgunluk var mı?','Review today’s wellness, sleep, HRV and resting HR for accumulated fatigue.')],
    ['plan',L('Antrenman planı','Training plan'),L('Bu haftanın mikro döngüsünü ve uyaran çakışmalarını incele. Set, tekrar ve yoğunluk revizyonu öner.','Check this microcycle for stimulus conflicts. Suggest revised sets, reps and intensity.')],
    ['cal',L('Test protokolü','Test protocol'),L('Test protokolü ve takvim öner. Ölçüm hatası ve yeniden test ihtiyacını değerlendir.','Suggest a testing protocol and schedule. Assess noise and retest needs.')],
    ['injury',L('Sahaya dönüş','Return to play'),L('Sakatlık geçmişini, aktif kısıtları ve sahaya dönüş kriterlerini incele. Egzersiz alternatifleri öner.','Check injury history, active restrictions and return criteria. Suggest exercise alternatives.')],
    ['report',L('Haftalık rapor','Weekly report'),L('Haftalık takım performans raporu hazırla.','Create a weekly team performance report.')],
    ['report',L('Aylık gelişim','Monthly progress'),L('Aylık sporcu gelişim raporu hazırla.','Create a monthly athlete progress report.')],
    ['report',L('Koç özeti','Coach brief'),L('Başantrenöre kısa bir bilgilendirme hazırla.','Prepare a short head coach briefing.')],
    ['report',L('Sezon raporu','Season report'),L('Yönetim için sezonluk performans raporu hazırla.','Prepare a season performance report for management.')]
  ];
}

function AgentChat({team,chat,todayKey}){
  const {messages,draft,setDraft,send,scope,setScope,busy}=chat;
  const scroll=useRef(null),field=useRef(null);
  const [more,setMore]=useState(false);
  const roster=team.athletes||[];
  const selected=roster.find(a=>a.id===scope);
  const topics=agentTopics();
  const sample=selected||roster[0];
  const prompt=q=>{setDraft(q);field.current?.focus();};
  useEffect(()=>{
    const el=scroll.current;
    if(!messages.length)return;
    const last=el.querySelector('article:last-of-type');
    if(last)el.scrollTop=last.offsetTop-12;
  },[messages.length]);
  useEffect(()=>{const t=field.current;t.style.height='auto';t.style.height=Math.min(120,t.scrollHeight)+'px';},[draft]);
  return <>
    <div className="ag-body" ref={scroll}>
      {!messages.length?<div className="ag-home">
        <div className="ag-hero">
          <div className="ag-today">{parseD(todayKey).toLocaleDateString(L('tr-TR','en-GB'),{weekday:'long',day:'numeric',month:'long'})}</div>
          <strong>{L('Merhaba,','Hello,')}<br/><em>{L('Koç!','Coach!')}</em></strong>
          <svg viewBox="0 0 200 150" className="ag-play" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path strokeDasharray="5 5" d="M22 112Q8 54 71 55T174 14"/><path d="m160 16 14-2 1 15M44 19l13 13m-13 0 13-13"/><circle cx="22" cy="112" r="7"/></svg>
          <AgentMark/>
        </div>
        <div className="ag-section">{L('Bugün neye odaklanalım?','What should we focus on?')}</div>
        <div className="ag-topics">
          {topics.slice(0,more?topics.length:4).map(([icon,title,q])=><button key={title} onClick={()=>send(q)}>
            <AgentIcon k={icon} size={22}/><AgentIcon k="arrow" size={15}/><b>{title}</b></button>)}
        </div>
        <button className="ag-more" aria-expanded={more} onClick={()=>setMore(!more)}>{more?L('Daha az göster','Show less'):L('Tüm analiz ve raporlar','All analyses & reports')}<AgentIcon k="down" size={15}/></button>
        {sample&&<><div className="ag-section">{L('Hızlı işlem','Quick action')}</div>
          <div className="ag-quick">
            <button onClick={()=>prompt(L(sample.name+' için perşembe günü kuvvet seansı ekle','Add a strength session for '+sample.name+' on Thursday'))}><AgentIcon k="cal"/>{L('Seans ekle','Add session')}</button>
            <button onClick={()=>prompt(L(sample.name+' bugün ','Today '+sample.name+' '))}><AgentIcon k="injury"/>{L('Sakatlık bildir','Log injury')}</button>
          </div></>}
      </div>:<div role="log" aria-label={L('Sohbet','Chat')}>
        {messages.map((m,i)=><article key={i}>
          <div className="ag-user">{m.q}</div>
          <div className="ag-by"><AgentMark/> {m.target||L('Takım','Team')} <small>{m.source}</small></div>
          <AgentReply m={m} chat={chat}/>
        </article>)}
      </div>}
    </div>
    <form className="ag-form" onSubmit={e=>{e.preventDefault();send(draft);}}>
      <div className="ag-input">
        <textarea rows={2} maxLength={1400} ref={field} value={draft} onChange={e=>setDraft(e.target.value)}
          aria-label={L('Koça mesaj','Message coach')} placeholder={L('Bir soru sor veya işlem iste…','Ask a question or request an action…')}
          onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();send(draft);}}}/>
        <div className="ag-actions">
          <label className="ag-scope"><AgentIcon k="roster" size={16}/><span>{selected?.name||L('Tüm takım','Entire team')}</span><AgentIcon k="down" size={14}/>
            <select aria-label={L('Sporcu seç','Choose athlete')} value={scope} onChange={e=>setScope(e.target.value)}>
              <option value="">{L('Tüm takım','Entire team')}</option>{roster.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </label>
          {busy?<button type="button" onClick={chat.stop} className="ag-send" aria-label={L('Durdur','Stop')}>■</button>:
            <button className="ag-send" disabled={!draft.trim()} aria-label={L('Gönder','Send')}><AgentIcon k="send" size={23}/></button>}
        </div>
      </div>
      <small>{chat.edit?L('Komutlar kaydedilir ve geri alınabilir.','Commands save immediately and can be undone.'):L('Salt okunur • Kayıt yapılamaz','Read only • Changes disabled')}</small>
    </form>
  </>;
}

function AgentReply({m,chat}){
  const [copied,setCopied]=useState('');
  const copy=async()=>{
    const tables=(m.tables||[]).map(t=>[t.title,t.head.join('\t'),...t.rows.map(r=>r.join('\t'))].join('\n'));
    try{await navigator.clipboard.writeText([m.target,m.text,...tables,m.ai].filter(Boolean).join('\n\n'));setCopied(L('Kopyalandı','Copied'));}
    catch(e){setCopied(L('Metni seçip kopyala','Select text to copy'));}
  };
  return <div className="ag-answer">
    <div className="ag-text">{m.text}</div>
    {m.action&&<div className="ag-links">
      <button onClick={()=>chat.visit(m.action.id,m.action.kind==='injury'?'injuries':'calendar',m.action.date)}>{L('Kaydı aç','View record')} <AgentIcon k="arrow" size={14}/></button>
      {chat.edit&&<button onClick={()=>chat.undo(m)}>{L('Geri al','Undo')}</button>}
    </div>}
    {m.action?.kind==='injury'&&<small>{L('Dönüş takibi için kaydı aç.','Open the record to track return criteria.')}</small>}
    {m.notice&&<small role="status">{m.notice}</small>}
    {m.choices?.map(a=><button className="ag-choice" key={a.id} onClick={()=>chat.choose(m,a.id)}>{a.name} {a.number?'#'+a.number:''}</button>)}
    {m.tables?.map((t,i)=><div key={i} className="ag-block">
      <strong>{t.title}</strong>
      {t.chart&&<div className="ag-chart">{t.chart.map(([label,n],j)=><div key={j}>
        <small>{n??'–'}</small><i style={{height:(n==null?0:Math.max(1,n/Math.max(1,...t.chart.map(x=>x[1]||0))*64))+'px'}}/><small>{label}</small>
      </div>)}</div>}
      <div className="ag-table"><table><thead><tr>{t.head.map((h,j)=><th key={j}>{h}</th>)}</tr></thead>
        <tbody>{t.rows.map((r,j)=><tr key={j}>{r.map((c,k)=><td key={k}>{c??'—'}</td>)}</tr>)}</tbody></table></div>
    </div>)}
    {m.ai&&<div className="ag-comment" dangerouslySetInnerHTML={{__html:recMd(m.ai)}}/>}
    {m.wait&&<div className="ag-loading" role="status">{L('Koç yorumu hazırlanıyor…','Preparing commentary…')}</div>}
    {m.polarNote&&<small>{m.polarNote} </small>}
    {m.error&&<small>{m.error}</small>}
    {m.tables&&!m.wait&&<div className="ag-links"><button onClick={copy}><AgentIcon k="copy" size={14}/>{copied||L('Kopyala','Copy')}</button>
      <button onClick={()=>asSet({tab:'eval',evalDate:m.date})}>{L('Plan kontrolü','Plan review')} <AgentIcon k="right" size={14}/></button></div>}
  </div>;
}

function useAgentChat({team,ai,edit,visit,customTests,ctxDate}){
  const [messages,setMessages]=useState([]),[draft,setDraft]=useState(''),[scope,setScope]=useState('');
  const serial=useRef(0),running=useRef(false);
  const roster=team.athletes||[];
  const busy=!!messages.at(-1)?.wait;
  useEffect(()=>()=>{serial.current++;running.current=false;},[]);
  const patch=(id,delta)=>setMessages(ms=>ms.map(m=>m.key===id?{...m,...delta}:m));
  const stop=()=>{
    const id=serial.current++;
    running.current=false;
    patch(id,{wait:false,error:L('Yorum durduruldu.','Commentary stopped.')});
  };
  const reset=()=>{stop();setMessages([]);setDraft('');setScope('');};
  const send=async(value,choice)=>{
    const q=value.trim();
    if(!q||running.current)return;
    const key=++serial.current,now=fmt(new Date());
    const active=roster.find(a=>a.id===scope);
    const add=msg=>setMessages(ms=>[...ms.slice(-39),{key,q,...msg}]);
    setDraft('');
    if(scope&&!active){setScope('');add({text:L('Sporcu listesi değişti. Yeniden seç.','Roster changed. Choose again.')});return;}
    const cmd=agCommand(q,team,now,scope,choice);
    if(cmd){
      if(!cmd.record){add(cmd);return;}
      const error=agCommit(cmd,edit);
      const injury=cmd.kind==='injury';
      const text=error||cmd.label+' · '+fd(cmd.date)+'\n'+(injury?
        L('Aktif bildirim kaydedildi. Taraf, bölge, kısıt ve kadro dışı tarihini sağlık ekibiyle kontrol et.','Active report saved. Verify side, area, restrictions and time loss with medical staff.'):
        cmd.kind==='revise'?L('Seans güncellendi.','Session updated.'):L('Sporcunun takvimine boş seans eklendi.','Empty session added to the athlete calendar.'));
      add({text,target:cmd.name,action:error?null:cmd,source:'CoachOS'});
      return;
    }
    const n=agNorm(q),named=agNames(q,roster);
    if(named.length>1&&new Set(named.map(a=>agNorm(a.name).split(' ')[0])).size===1&&!choice){
      add({text:L('Hangi sporcuyu inceleyelim?','Which athlete?'),choices:named.map(({id,name,number})=>({id,name,number}))});return;
    }
    const previous=messages.filter(m=>m.tables).slice(-3);
    const follow=!active&&!named.length&&/^(peki|ayni|bunu|ona |onun |bu sporcu|what about|same|his |her |their )/.test(n)&&previous.at(-1)?.ids;
    const people=choice?roster.filter(a=>a.id===choice):named.length?named:active?[active]:follow?roster.filter(a=>follow.includes(a.id)):roster;
    const target=/yonetim|management/.test(n)?L('Yönetim','Management'):people===roster?L('Takım','Team'):people.map(a=>a.name).join(', ');
    const chosenDay=agDate(n,now);
    if(chosenDay===false){add({text:L('Tek bir geçerli tarih belirt.','Specify one valid date.')});return;}
    const date=chosenDay||(/gelecek hafta|next week/.test(n)?asShift(now,7):/gecen hafta|last week/.test(n)?asShift(now,-7):/secili|selected/.test(n)?ctxDate:now);
    const cb=asCodebook(roster);
    running.current=true;
    try{
      const report=agReport({team,people,customTests,q,now,date});
      const ids=people.map(a=>a.id);
      add({target,ids,date,text:report.text,tables:report.tables,wait:true,source:'CoachOS'});
      const end=date>now?now:date;
      const args={teamId:team.id,from:asShift(end,-29),to:end,kinds:['sleep','recharge','activity','exercises']};
      if(people.length===1)args.athleteId=String(people[0].id);
      let result=report;
      if(people.length&&/polar|hrv|mesafe|uyku|toparlan|wellness|yuk|load|srpe|sleep|recovery|distance|fatigue/.test(n)){
        const p=await Promise.race([polarCall('/team-data',args).catch(()=>null),new Promise(r=>setTimeout(()=>r(null),6000))]);
        if(key!==serial.current)return;
        if(!p?.athletes?.length)patch(key,{polarNote:L('Polar verisine ulaşılamadı.','Polar data unavailable.')});
        if(p?.athletes?.length){
          result=agReport({team,people,customTests,q,now,date,polar:p.athletes});
          patch(key,{text:result.text,tables:result.tables});
        }
      }
      const relevant=result.facts.management?[]:previous.filter(m=>smCanon(m.ids)===smCanon(ids));
      const payload=agMask({question:q,context:relevant.map(m=>[m.q,m.ai?.slice(0,800)]),...result.facts},roster,cb);
      if(!people.length&&!report.facts.microcycle.some(day=>day.plan.length)&&/takim|team|rapor|report/.test(n)){
        patch(key,{wait:false});return;
      }
      if(key!==serial.current)return;
      const response=await asAsk(ai,agSystem(),payload);
      if(key!==serial.current)return;
      patch(key,{wait:false,source:response.label,ai:cb.restore(response.text)});
    }catch(e){
      if(key!==serial.current)return;
      running.current=false;
      setMessages(ms=>ms.some(m=>m.key===key)?ms.map(m=>m.key===key?{...m,wait:false,error:L('AI yorumuna ulaşılamadı. CoachOS hesapları gösteriliyor.','AI unavailable. Showing CoachOS calculations.')}:m):
        [...ms,{key,q,text:L('Analiz hazırlanamadı. Tarih ve kayıtları kontrol et.','Review failed. Check dates and records.')}]);
    }finally{if(key===serial.current)running.current=false;}
  };
  const choose=(m,id)=>{
    if(running.current)return;
    patch(m.key,{choices:null});
    send(m.q,id);
  };
  const undo=m=>{
    const error=agCommit(m.action,edit,true);
    patch(m.key,error?{notice:error}:{action:null,text:L('İşlem geri alındı.','Change undone.')});
  };
  return {messages,draft,setDraft,scope,setScope,send,stop,reset,busy,edit,visit,undo,choose};
}
