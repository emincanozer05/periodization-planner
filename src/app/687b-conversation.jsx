/* Natural dialogue is the default. A question can use a CoachOS snapshot without
   turning every chat message into a report. Edits never run on generated text. */
function agNeedsData(q,hasAthlete){
  const n=agNorm(q);
  if(/^(merhaba|selam|gunaydin|nasilsin|tesekkurler|sag ol|hello|hi|how are you)[.!? ]*$/.test(n))return false;
  if(/nedir|ne demek|ne anlama|nasil hesaplan|explain what|what is|what does/.test(n)&&!hasAthlete)return false;
  if(/rapor|report|brief|verileri|kayitlar|takvim|calendar|wellness|hazir olus|sakatlik gecmis|basantrenor|oyuncular|kadrom|takimim/.test(n))return true;
  const relevant=/test|olcum|mikro|uyaran|microcycle|protokol|protocol|cmj|perform|gelisim|sprint|yuk|load|hrv|srpe|uyku|nabiz|sleep|yorgun|toparlan|hazir|sakat|donus|kisit|injur|return|recovery|seans|session|antrenman|program|plan|mikro|egzersiz|kuvvet|training|workout|mac|match|calisalim|yapalim|durum|nasil/;
  return !!(hasAthlete||/analiz|analys|karsilastir|compare|takim|kadro|squad|team|son \d+|hafta|week|yarin|bugun|dun|today|tomorrow|sezon|season|sporcu|mevcut|kimler/.test(n))&&relevant.test(n);
}

function agDialogue(messages,q,ids,roster,cb,facts,editable){
  // Same target only. Keep complete turns, never pair a failed request with another answer.
  const history=[];
  const current=smCanon(ids);
  for(const m of messages.slice(-16)){
    if(m.wait||m.error||!m.ai||smCanon(m.ids)!==current||!!m.management!==!!facts?.management)continue;
    const state=m.proposal&&{pending:'waiting for approval',applied:'approved and saved',rejected:'rejected by the coach',undone:'saved, then undone',failed:'not saved'}[m.proposal.status];
    history.push({role:'user',content:m.q},{role:'assistant',content:m.ai.slice(0,4500)+(state?'\n[App: proposal '+state+']':'')});
  }
  // Keep private measurements out of history. Only the text the coach saw is reused.
  const turns=agMask(history.slice(-12),roster,cb);
  const question=agMask(q,roster,cb);
  const data=facts?'\n\nCoachOS data (JSON)\n'+JSON.stringify(agMask(facts,roster,cb)):'';
  const records=editable?'\n\nEditable records (JSON)\n'+JSON.stringify(agMask(editable,roster,cb)):'';
  turns.push({role:'user',content:question+data+records});
  return turns;
}

function agModelOrder(first,models){
  // Use the actual generateContent catalogue, including Flash versions outside
  // the program writer's fixed generation. Never switch providers.
  const live=(models||[]).map(m=>m.id).filter(id=>/^gemini-[a-z0-9.-]+$/i.test(id)&&!GEMINI_NON_TEXT.test(id));
  const flash=live.filter(id=>/flash/.test(id)&&!/experiment|robot|computer-use|deep-research/.test(id));
  const seeds=GEMINI_SEED_MODELS.map(m=>m.id).filter(id=>id.includes('flash'));
  const order=live.length?[first,...seeds,...flash].filter(id=>live.includes(id)):
    [first,'gemini-flash-latest',...seeds.slice(-1)];
  return [...new Set(order.length?order:[first])].slice(0,3);
}

async function agAskChat(ai,turns,signal,catalog){
  const engine=asAiEngine(ai),system=agSystem();
  const opts={signal,maxTokens:3500,effort:'low',temperature:0.55};
  if(engine.p==='anthropic'){
    const text=await askCoach(engine.key,engine.model,system,turns,opts);
    if(!text)throw new Error('EMPTY_RESPONSE');
    return {text,label:engine.label};
  }
  if(!catalog.current||catalog.current.expires<Date.now()){
    const probe=new AbortController();
    const cancel=()=>probe.abort();
    signal.addEventListener('abort',cancel,{once:true});
    const timer=setTimeout(cancel,4000);
    try{
      const models=await geminiListModels(probe.signal);
      if(models.length&&!signal.aborted)catalog.current={models,expires:Date.now()+600000};
    }catch(e){
      if(['UNAUTHENTICATED','SERVER_NOT_CONFIGURED'].includes(e.code))throw e;
      // A catalogue outage need not prevent generation.
    }finally{clearTimeout(timer);signal.removeEventListener('abort',cancel);}
  }
  const candidates=agModelOrder(catalog.current?.recent||engine.model,catalog.current?.models);
  let error;
  for(const id of candidates){
    if(signal.aborted)throw new Error('ABORTED');
    try{
      const text=await askGemini(engine.key,id,system,turns,opts);
      if(catalog.current&&!signal.aborted)catalog.current.recent=id;
      return {text,label:asGeminiLabel(id)};
    }catch(e){
      error=e;
      if(!['MODEL_UNAVAILABLE','RATE_LIMITED','QUOTA_EXHAUSTED_DAILY','UNAVAILABLE'].includes(e.code)&&
         !String(e.message).includes('('+id+' ·'))throw e;
    }
  }
  throw error;
}

function agFailure(e){
  const msg=String(e?.message||'');
  if(e?.code==='UNAUTHENTICATED'||e?.status===401||/oturum/i.test(msg))return L('Oturumunu doğrulayamadım. Yeniden giriş yapıp mesajı tekrar gönder.','Sign in again and resend your message.');
  if(e?.code==='SUBSCRIPTION_REQUIRED')return L('AI sohbeti için aktif abonelik gerekiyor. Ayarlar → Abonelik bölümünü kontrol et.','Chat needs an active subscription. Check Settings → Subscription.');
  if(e?.status===429||/kota|429/.test(msg))return L('Şu an AI kullanım sınırına ulaşıldı. Biraz sonra yeniden deneyebilirsin.','AI usage limit reached. Try again later.');
  if(e?.code==='REQUEST_TOO_LARGE')return L('Veriler tek mesaja sığmadı. Bir sporcu veya daha kısa bir dönem seç.','Try one athlete or a shorter period.');
  if(['AUTH_ERROR','SERVER_NOT_CONFIGURED','PERMISSION_DENIED','MODEL_UNAVAILABLE'].includes(e?.code))return L('Sohbet modeline erişilemiyor. Sunucudaki model ve API erişimi kontrol edilmeli.','The chat model is unavailable. Check server configuration and model access.');
  if(/Ağ hatası|Network error/.test(msg))return L('Bağlantı kurulamadı. Mesajını kaybetmeden tekrar deneyebilirsin.','Connection failed. Retry without retyping.');
  return L('Şu an yanıt oluşturamadım. Mesajını tekrar deneyebilirsin.','I couldn’t generate a response. Try again.');
}

function agLocalReply(q,facts,people,date){
  const n=agNorm(q);
  if(/^(merhaba|selam|hey|hi|hello|gunaydin|iyi aksamlar|nasilsin)\b/.test(n)&&n.length<24)
    return L('Selam koç! Buradayım. Bugün ne konuşalım?','Hi coach! What’s on your mind?');
  if(!facts||facts.management)return '';
  const first=facts.athletes[0];
  if(people.length===1&&first){
    const name=people[0].name;
    if(/yuk|srpe|load/.test(n)&&first.total!=null)
      return L(name+' son 7 günde '+first.days+' gün yük bildirdi. Toplam '+first.total+' AU.',name+' reported '+first.total+' AU across '+first.days+' of the last 7 days.');
    if(/hazir|wellness|readiness/.test(n)&&first.wellness?.readiness?.today!=null)
      return name+' · '+fd(first.period.through)+' · '+L('Hazır oluş ','Readiness ')+first.wellness.readiness.today+'/5';
  }
  if(/takvim|seans|calendar|session/.test(n)){
    const plan=facts.microcycle.find(day=>day.date===date)?.plan||[];
    if(plan.length)return fd(date)+' · '+plan.map(s=>s.session).join(', ');
  }
  return '';
}
