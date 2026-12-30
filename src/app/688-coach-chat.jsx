/* One geometric mark at all scales. Cap, smile and whistle stay legible on the launcher. */
function AgentMark(){
  return <svg className="ag-mark" viewBox="0 0 112 112" fill="none" aria-hidden="true">
    <g stroke="#0e1014" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round">
      <path fill="#5bb8ff" d="M7 107v-7Q7 79 36 73h38q27 6 29 27v7z"/>
      <path fill="#fffdf3" d="M42 64v12l13 11 14-11V64"/>
      <path fill="#14161a" d="M24 32h59v19H26z"/>
      <path fill="#fffdf3" d="M34 35h50v14q0 26-25 26-17 0-23-15h-4a9 9 0 1 1 2-17z"/>
      <path d="M52 46v5m20-5v5" strokeWidth="5"/>
      <path d="M56 60q6 5 12-1" strokeWidth="3.5"/>
      <path fill="#5bb8ff" d="M20 36Q22 6 51 6t31 22h13q7 0 7 8H20Z"/>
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
  const scroll=useRef(null),field=useRef(null),follow=useRef(true);
  useEffect(()=>{chat.warm();},[chat.provider,chat.model]);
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
    follow.current=true;
    if(last)el.scrollTop=last.offsetTop-12;
  },[messages.at(-1)?.key]);
  useEffect(()=>{
    const el=scroll.current;
    if(!follow.current||!messages.length)return;
    const last=el.querySelector('article:last-of-type');
    // Reveal the reply as it grows, keeping the question in view on long answers.
    if(last)el.scrollTop=last.offsetTop-12;
  },[messages.at(-1)?.partial,messages.at(-1)?.wait]);
  useEffect(()=>{const t=field.current;t.style.height='auto';t.style.height=Math.min(120,t.scrollHeight)+'px';},[draft]);
  return <>
    <div className="ag-body" ref={scroll} onWheel={()=>{follow.current=false;}} onTouchMove={()=>{follow.current=false;}}>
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
        {messages.map(m=><article key={m.key}>
          <div className="ag-user">{m.q}</div>
          <div className="ag-by"><AgentMark/> {m.target||L('Asistan Koç','Assistant Coach')} <small>{m.source}</small></div>
          <AgentReply m={m} chat={chat}/>
        </article>)}
      </div>}
    </div>
    <form className="ag-form" onSubmit={e=>{e.preventDefault();send(draft);}}>
      <div className="ag-input">
        <textarea rows={2} maxLength={1400} ref={field} value={draft} onChange={e=>setDraft(e.target.value)}
          aria-label={L('Koça mesaj','Message coach')} placeholder={L('Koçla sohbet et…','Message your coach…')}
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
      <small>{chat.edit?L('Asistanın önerdiği değişiklikler sen onaylamadan kaydedilmez.','Nothing the assistant proposes is saved without your approval.'):L('Salt okunur • Kayıt yapılamaz','Read only • Changes disabled')}</small>
    </form>
  </>;
}

function AgentReply({m,chat}){
  const [copied,setCopied]=useState('');
  const copy=async()=>{
    const tables=(m.tables||[]).map(t=>[t.title,t.head.join('\t'),...t.rows.map(r=>r.join('\t'))].join('\n'));
    try{await navigator.clipboard.writeText((m.ai?[m.ai]:[m.target,m.offline,m.text,...tables]).filter(Boolean).join('\n\n'));setCopied(L('Kopyalandı','Copied'));}
    catch(e){setCopied(L('Metni seçip kopyala','Select text to copy'));}
  };
  return <div className="ag-answer">
    {m.wait&&!m.partial&&<div className="ag-loading" role="status">{L('Yazıyor…','Typing…')}</div>}
    {(m.ai||m.partial)&&<div className="ag-comment" aria-busy={!!m.wait} dangerouslySetInnerHTML={{__html:recMd(m.ai||m.partial)}}/>}
    {m.offline&&<div className="ag-text">{m.offline}</div>}
    {m.error&&<div className="ag-error" role="status">{m.error}
      <button disabled={chat.busy} onClick={()=>chat.retry(m)}><AgentIcon k="refresh" size={14}/>{L('Tekrar dene','Retry')}</button></div>}
    {!m.ids&&m.text&&<div className="ag-text">{m.text}</div>}
    {m.proposal&&<AgentProposal m={m} chat={chat}/>}
    {m.notice&&<small role="status">{m.notice}</small>}
    {m.choices?.map(a=><button className="ag-choice" key={a.id} onClick={()=>chat.choose(m,a.id)}>{a.name} {a.number?'#'+a.number:''}</button>)}
    {m.tables&&<details className="ag-evidence" open={m.error&&!m.offline?true:undefined}>
      <summary>{L('Atletron verileri','Atletron data')}</summary>
      <div className="ag-text">{m.text}</div>
      {m.polarNote&&<small>{m.polarNote}</small>}
    {m.tables.map((t,i)=><div key={i} className="ag-block">
      <strong>{t.title}</strong>
      {t.chart&&<div className="ag-chart">{t.chart.map(([label,n],j)=><div key={j}>
        <small>{n??'–'}</small><i style={{height:(n==null?0:Math.max(1,n/Math.max(1,...t.chart.map(x=>x[1]||0))*64))+'px'}}/><small>{label}</small>
      </div>)}</div>}
      <div className="ag-table"><table><thead><tr>{t.head.map((h,j)=><th key={j}>{h}</th>)}</tr></thead>
        <tbody>{t.rows.map((r,j)=><tr key={j}>{r.map((c,k)=><td key={k}>{c??'—'}</td>)}</tr>)}</tbody></table></div>
    </div>)}
    </details>}
    {m.ids&&!m.wait&&(m.ai||m.tables)&&<div className="ag-links ag-tools"><button onClick={copy}><AgentIcon k="copy" size={14}/>{copied||L('Kopyala','Copy')}</button>
      {m.withData&&<button onClick={()=>asSet({tab:'eval',evalDate:m.date})}>{L('Plan kontrolü','Plan review')} <AgentIcon k="right" size={14}/></button>}</div>}
  </div>;
}

/* What the assistant wants to change, shown before anything is written. */
function AgentProposal({m,chat}){
  const p=m.proposal,n=p.items.length;
  const state={pending:L('Onayını bekliyor','Waiting for your approval'),applied:L('Onaylandı ve kaydedildi','Approved and saved'),
    rejected:L('Vazgeçildi · Değişiklik yapılmadı','Rejected · Nothing changed'),undone:L('Geri alındı','Undone'),failed:L('Kaydedilmedi','Not saved')}[p.status];
  const injury=p.items.some(it=>it.actions.some(a=>a.kind==='injury'));
  return <div className={'ag-proposal is-'+p.status} role="group" aria-label={L('Önerilen değişiklik','Proposed change')}>
    <div className="ag-proposal-head"><b>{n>1?L(n+' değişiklik',n+' changes'):L('Değişiklik','Change')}</b><small role="status">{state}</small></div>
    <ul>{p.items.map((it,i)=><li key={i}>
      <span className="ag-verb">{it.verb}</span>
      <div><b>{it.who}</b> · {fd(it.date)}<span>{it.detail}</span>{it.note&&<small>{L('Not: ','Note: ')+it.note}</small>}</div>
      {p.status==='applied'&&it.open&&<button onClick={()=>chat.visit(it.open.id,it.open.tab,it.open.date)} aria-label={L('Kaydı aç','View record')}><AgentIcon k="arrow" size={14}/></button>}
    </li>)}</ul>
    {p.error&&<small className="ag-error" role="status">{p.error}</small>}
    {p.notice&&<small role="status">{p.notice}</small>}
    {p.status==='pending'&&(chat.edit?<div className="ag-decide">
      <button className="ag-approve" onClick={()=>chat.approve(m)}>{L('Onayla ve kaydet','Approve & save')}</button>
      <button onClick={()=>chat.reject(m)}>{L('Vazgeç','Reject')}</button>
    </div>:<small>{L('Salt okunur hesap · Kaydedilemez','Read only · Cannot be saved')}</small>)}
    {p.status==='applied'&&chat.edit&&<div className="ag-links"><button onClick={()=>chat.undo(m)}>{L('Geri al','Undo')}</button></div>}
    {p.status==='applied'&&injury&&<small>{L('Taraf, bölge, kısıt ve kadro dışı tarihini sağlık ekibiyle kontrol et.','Verify side, area, restrictions and time loss with medical staff.')}</small>}
  </div>;
}

function useAgentChat({team,ai,edit,visit,customTests,ctxDate}){
  const [messages,setMessages]=useState([]),[draft,setDraft]=useState(''),[scope,setScope]=useState('');
  const serial=useRef(0),pending=useRef(null),catalog=useRef(null),polarCache=useRef(null);
  const engine=asAiEngine(ai);
  const warm=()=>agWarmChat(ai,catalog);
  const roster=team.athletes||[];
  const busy=messages.some(m=>m.wait);
  const patch=(key,delta)=>setMessages(ms=>ms.map(m=>m.key===key?{...m,...delta}:m));
  const cancel=()=>{
    const item=pending.current;
    if(item){pending.current=null;clearTimeout(item.timer);clearTimeout(item.paint);item.controller.abort();}
    return item;
  };
  useEffect(()=>()=>{cancel();},[]);
  const stop=()=>{
    const item=cancel();
    if(item)patch(item.key,{wait:false,partial:null,error:L('Yanıt durduruldu.','Response stopped.')});
  };
  const reset=()=>{cancel();polarCache.current=null;setMessages([]);setDraft('');setScope('');};

  // Retry only ever re-runs this read-only path, even if the roster or selection changed.
  const answer=async(m,history)=>{
    if(pending.current)return;
    const {q,key,ids,date}=m;
    const people=roster.filter(a=>ids.includes(a.id));
    if(people.length!==ids.length){
      patch(key,{wait:false,partial:null,error:L('Kadro değişti. Sporcuyu yeniden seç.','Roster changed. Select the athlete again.')});return;
    }
    const controller=new AbortController(),signal=controller.signal;
    /* A whole-squad question with its data is a long answer, and the server gives the
       model up to 120 s. Cutting it off at 45 s threw away answers that were nearly done,
       so the wait now runs to just under the server's own limit, and a streamed answer
       that is still arriving is never cut while text keeps coming. */
    const item={key,controller,timer:null};
    const expire=()=>{
      if(pending.current?.key!==key)return;
      cancel();
      patch(key,{wait:false,partial:null,error:L('Yanıt alınamadı. Mesajını yeniden deneyebilirsin.','No response arrived. Try again.')});
    };
    const arm=ms=>{clearTimeout(item.timer);item.timer=setTimeout(expire,ms);};
    arm(115000);
    pending.current=item;
    const ready=warm();
    let latest='';
    const onText=text=>{
      if(signal.aborted)return;
      latest=text;
      arm(60000);
      if(item.paint)return;
      item.paint=setTimeout(()=>{
        item.paint=null;
        if(!signal.aborted)patch(key,{partial:cb.restore(latest.replace(/```\s*coachos[\s\S]*$/i,'').replace(/`{1,3}[a-z]*\s*$/i,'').replace(/\[A?\d*$/,''))});
      },40);
    };
    const now=fmt(new Date()),cb=asCodebook(roster);
    let facts=null;
    try{
      if(m.withData){
        const end=date>now?now:date;
        const args={teamId:team.id,from:asShift(end,-29),to:end,kinds:['sleep','recharge','activity','exercises']};
        if(people.length===1)args.athleteId=String(people[0].id);
        let polar=[];
        if(people.length&&/polar|hrv|mesafe|uyku|toparlan|wellness|yuk|load|srpe|sleep|recovery|distance|fatigue/.test(agNorm(q))){
          const cacheKey=JSON.stringify(args),cached=polarCache.current;
          if(cached?.key===cacheKey&&cached.expires>Date.now()&&!/yenile|guncel|refresh|latest/.test(agNorm(q))){
            polar=cached.athletes;
          }else{
            let timeout;
            const p=await Promise.race([polarCall('/team-data',args).catch(()=>null),new Promise(r=>{timeout=setTimeout(()=>r(null),4000);})]);
            clearTimeout(timeout);
            if(signal.aborted)return;
            polar=p?.athletes||[];
            polarCache.current=polar.length?{key:cacheKey,athletes:polar,expires:Date.now()+30000}:null;
          }
          if(!polar.length)patch(key,{polarNote:L('Polar verisi alınamadı.','Polar data unavailable.')});
        }
        const report=agReport({team,people,customTests,q,now,date,polar});
        facts=report.facts;
        patch(key,{text:report.text,tables:report.tables,management:!!facts.management});
      }
      const editable=agEditable({team,people,now,q});
      const turns=agDialogue(history,q,ids,roster,cb,facts,editable?.block);
      const response=await agAskChat(ai,turns,signal,catalog,ready,!editable&&agQuickChat(q,m.withData),onText);
      if(signal.aborted)return;
      const split=agSplit(response.text);
      const plan=agProposal(split.spec,{team,now,refs:editable?.refs,cb,restore:cb.restore});
      patch(key,{wait:false,partial:null,source:response.label,ai:cb.restore(split.text)||L('Değişikliği hazırladım. Onayını bekliyor.','I prepared the change. It waits for your approval.'),
        proposal:plan.items.length?{items:plan.items,skipped:plan.skipped,status:'pending',
          notice:plan.skipped?L(plan.skipped+' öneri doğrulanamadığı için listede yok.',plan.skipped+' proposal(s) failed validation and are not listed.'):''}:null,
        notice:!plan.items.length&&plan.skipped?L('Önerilen değişiklik doğrulanamadı. Kayıt yapılmadı.','The proposed change failed validation. Nothing saved.'):''});
    }catch(e){
      if(signal.aborted)return;
      const offline=agLocalReply(q,facts,people,date);
      patch(key,{wait:false,partial:null,error:agFailure(e),offline});
    }finally{
      clearTimeout(item.timer);clearTimeout(item.paint);
      if(pending.current?.controller===controller)pending.current=null;
    }
  };
  const send=(value,choice)=>{
    const q=value.trim();
    if(!q||pending.current)return;
    const key=++serial.current,now=fmt(new Date());
    const active=roster.find(a=>a.id===scope);
    const add=msg=>setMessages(ms=>[...ms.slice(-39),{key,q,...msg}]);
    setDraft('');
    if(scope&&!active){setScope('');add({text:L('Sporcu listesi değişti. Yeniden seç.','Roster changed. Choose again.')});return;}
    // A clear typed command becomes a proposal at once. Anything the parser can't
    // read goes to the conversation, which may propose the change itself.
    const cmd=agCommand(q,team,now,scope,choice);
    if(cmd?.choices){add(cmd);return;}
    if(cmd?.record){
      add({text:'',target:cmd.name,source:'Atletron',proposal:{items:[agCommandItem(cmd)],status:'pending',skipped:0}});
      return;
    }
    const n=agNorm(q),named=agNames(q,roster);
    if(named.length>1&&new Set(named.map(a=>agNorm(a.name).split(' ')[0])).size===1&&!choice){
      add({text:L('Hangi sporcuyu inceleyelim?','Which athlete?'),choices:named.map(({id,name,number})=>({id,name,number}))});return;
    }
    const last=messages.at(-1);
    const teamRequest=/tum takim|takimin tamami|entire team|whole squad/.test(n)||(!active&&/takim|kadro|team|squad/.test(n));
    const follow=last?.scope===scope&&!teamRequest&&!named.length&&!active&&
      (last.ids||last.proposal?.items.flatMap(i=>i.actions.map(a=>a.id)).filter(id=>id!=='team'));
    const people=choice?roster.filter(a=>a.id===choice):named.length?named:teamRequest?roster:active?[active]:
      follow?.length?roster.filter(a=>follow.includes(a.id)):roster;
    const personal=!!(named.length||choice||!teamRequest&&(active||people.length<roster.length));
    const target=/yonetim|management/.test(n)?L('Yönetim','Management'):personal?people.map(a=>a.name).join(', '):'';
    const day=agDate(n,now);
    const date=day||(/gelecek hafta|next week/.test(n)?asShift(now,7):/gecen hafta|last week/.test(n)?asShift(now,-7):/secili|selected/.test(n)?ctxDate:now);
    const withData=day!==false&&(agNeedsData(q,personal)||agentTopics().some(t=>t[2]===q));
    const m={key,q,scope,ids:people.map(a=>a.id),date,withData,wait:true,target};
    add(m);
    answer(m,messages);
  };
  const retry=m=>{
    if(!m.error||!m.ids||pending.current)return;
    patch(m.key,{wait:true,error:null,offline:null,polarNote:null});
    answer(m,messages.slice(0,messages.indexOf(m)));
  };
  const choose=(m,id)=>{
    if(pending.current)return;
    patch(m.key,{choices:null});
    send(m.q,id);
  };
  const actionsOf=m=>m.proposal.items.flatMap(i=>i.actions);
  const approve=m=>{
    if(m.proposal?.status!=='pending')return;
    const error=agCommitAll(actionsOf(m),edit);
    patch(m.key,{proposal:{...m.proposal,status:error?'failed':'applied',error,notice:''}});
  };
  const reject=m=>{if(m.proposal?.status==='pending')patch(m.key,{proposal:{...m.proposal,status:'rejected',notice:''}});};
  const undo=m=>{
    if(m.proposal?.status!=='applied')return;
    const error=agCommitAll(actionsOf(m),edit,true);
    patch(m.key,{proposal:{...m.proposal,status:error?'applied':'undone',notice:error||''}});
  };
  return {warm,provider:engine.p,model:engine.model,messages,draft,setDraft,scope,setScope,send,stop,reset,busy,edit,visit,undo,approve,reject,choose,retry};
}
