/* =========================================================
   KİŞİSEL MODEL BAĞLANTISI — "kendi anahtarını getir"

   Varsayılan olarak asistan sunucudaki Gemini anahtarıyla konuşur (660, geminiProxy).
   Koç isterse Ayarlar → S&C Asistanı'ndan KENDİ hesabını bağlar: Gemini, Claude,
   ChatGPT (OpenAI) ya da OpenRouter (tek anahtarla yüzlerce model). Bağlıyken
   asistanın sohbeti, günlük raporu ve program yorumu o modelle yazılır.

   ANAHTAR NEREDE. Yalnızca bu cihazda, bu hesaba ait localStorage girdisinde
   (`coachos_ai_byok_<uid>`). Senkronlanan çalışma alanına, Firestore'a ya da
   sunucuya hiç gitmez: tarayıcı sağlayıcıya DOĞRUDAN bağlanır. Başka bir hesap aynı
   cihazda oturum açarsa bu anahtarı görmez ve kullanmaz. Bağlantıyı kesmek girdiyi siler.

   GİZLİLİK. Modele giden şey sunucu yolundakiyle aynıdır: sporcu adları [A3] gibi
   kodlanır (687, agMask), kod yanıt geldikten sonra tarayıcıda ada çevrilir.
   ========================================================= */
const AI_BYOK_LS='coachos_ai_byok_';
const AI_BYOK_EVT='coachos-byok';

/* `models` yalnızca bir başlangıç listesi: bağlanınca liste sağlayıcının kendisinden
   alınır (aiByokModels), böylece yeni çıkan bir model sürüm beklemeden seçilebilir. */
const AI_BYOK_PROVIDERS={
  gemini:{label:'Gemini',vendor:'Google',placeholder:'AIza…',keyUrl:'https://aistudio.google.com/apikey',keyWhere:'aistudio.google.com/apikey',
    note:['Ücretsiz kotası olan anahtar Google AI Studio\'dan alınır.','A key with a free quota comes from Google AI Studio.'],
    models:GEMINI_SEED_MODELS.map(m=>({id:m.id,label:m.label}))},
  anthropic:{label:'Claude',vendor:'Anthropic',placeholder:'sk-ant-…',keyUrl:'https://console.anthropic.com/settings/keys',keyWhere:'console.anthropic.com',
    note:['Kullandıkça öde; hesabında bakiye olmalı.','Pay as you go; the account needs credit.'],
    models:[{id:'claude-sonnet-5-5',label:'Claude Sonnet 5.5'},{id:'claude-opus-5-5',label:'Claude Opus 5.5'},{id:'claude-haiku-5-5',label:'Claude Haiku 5.5'}]},
  openai:{label:'ChatGPT',vendor:'OpenAI',placeholder:'sk-…',keyUrl:'https://platform.openai.com/api-keys',keyWhere:'platform.openai.com/api-keys',
    note:['ChatGPT aboneliğinden ayrıdır: API hesabında bakiye olmalı.','Separate from a ChatGPT subscription: the API account needs credit.'],
    models:[{id:'gpt-5',label:'GPT-5'},{id:'gpt-5-mini',label:'GPT-5 mini'}]},
  openrouter:{label:'OpenRouter',vendor:'OpenRouter',placeholder:'sk-or-…',keyUrl:'https://openrouter.ai/keys',keyWhere:'openrouter.ai/keys',
    note:['Tek anahtarla Gemini, Claude, GPT, Llama, Mistral, DeepSeek…','One key for Gemini, Claude, GPT, Llama, Mistral, DeepSeek…'],
    models:[{id:'openrouter/auto',label:'Otomatik (OpenRouter seçer)'}]},
};
const AI_BYOK_IDS=Object.keys(AI_BYOK_PROVIDERS);

/* ---- Saklama ---------------------------------------------------------------------- */
function aiByokUid(){try{const fb=FB();const u=fb&&fb.auth&&fb.auth().currentUser;return(u&&u.uid)||'';}catch(e){return'';}}
function aiByokValid(c){return!!(c&&typeof c==='object'&&AI_BYOK_PROVIDERS[c.p]&&typeof c.key==='string'&&c.key.trim()&&typeof c.model==='string'&&c.model.trim());}
function aiByokGet(uid){
  const u=uid===undefined?aiByokUid():uid;
  if(!u)return null;
  try{const c=JSON.parse(localStorage.getItem(AI_BYOK_LS+u)||'null');return aiByokValid(c)?c:null;}catch(e){return null;}
}
function aiByokSave(uid,c){
  if(!uid)throw new Error(L('Oturum bulunamadı — sayfayı yenile.','No session — reload the page.'));
  if(c&&!aiByokValid(c))throw new Error(L('Bağlantı bilgisi eksik.','The connection is incomplete.'));
  try{c?localStorage.setItem(AI_BYOK_LS+uid,JSON.stringify({p:c.p,key:c.key.trim(),model:c.model.trim(),label:c.label||'',at:Date.now()}))
       :localStorage.removeItem(AI_BYOK_LS+uid);}
  catch(e){throw new Error(L('Tarayıcı bu cihazda kayda izin vermedi.','The browser refused to store it on this device.'));}
  try{window.dispatchEvent(new Event(AI_BYOK_EVT));}catch(e){}
}
function useAiByok(uid){
  const[c,setC]=useState(()=>aiByokGet(uid||''));
  useEffect(()=>{
    const f=()=>setC(aiByokGet(uid||''));f();
    window.addEventListener(AI_BYOK_EVT,f);window.addEventListener('storage',f);
    return()=>{window.removeEventListener(AI_BYOK_EVT,f);window.removeEventListener('storage',f);};
  },[uid]);
  return c;
}
/* Anahtarın yalnızca başı ve sonu: ekranda hangi anahtarın bağlı olduğunu tanımaya yeter. */
const aiByokMask=k=>{const s=String(k||'');return s.length<=10?'••••':s.slice(0,5)+'…'+s.slice(-4);};
const aiByokLabel=c=>{if(!c)return'';const P=AI_BYOK_PROVIDERS[c.p];
  const m=(P.models||[]).find(x=>x.id===c.model);const l=c.label||(m&&m.label)||c.model;
  return l===c.model&&!l.toLowerCase().startsWith(P.label.toLowerCase())?`${P.label} ${l}`:l;};

/* ---- Hatalar: koçun okuyacağı dille, `byok` işaretiyle --------------------------------
   429 bir KOTA hatasıdır, bakiye değil: Google'ın 429 mesajı "check your plan and billing"
   dese de asıl bilgi `details` içindedir: hangi kota (günlük / dakikalık, ücretsiz katman),
   sınırı (0 ise bu model bu projede hiç açık değil) ve ne kadar sonra yeniden denenebileceği.
   `err` sağlayıcının JSON'daki `error` nesnesi (yoksa düz metin). */
function aiByokQuota(err,msg){
  const d=(err&&typeof err==='object'&&Array.isArray(err.details))?err.details:[];
  const ids=[];let retry=null;
  d.forEach(x=>{
    if(!x||typeof x!=='object')return;
    (x.violations||[]).forEach(v=>{if(v&&(v.quotaId||v.quotaMetric))ids.push(String(v.quotaId||v.quotaMetric));});
    if(x.retryDelay!=null){const n=parseFloat(String(x.retryDelay));if(isFinite(n))retry=Math.ceil(n);}
  });
  const all=ids.join(' ')+' '+msg;
  return{
    zero:/limit:\s*0\b/i.test(msg),
    day:/PerDay|per[_ ]?day|daily/i.test(all),
    minute:/PerMinute|per[_ ]?minute/i.test(all),
    free:/free[_ ]?tier/i.test(all),
    retry:retry==null?((/retry in ([\d.]+)\s*s/i.exec(msg)||[])[1]?Math.ceil(parseFloat(/retry in ([\d.]+)\s*s/i.exec(msg)[1])):null):retry,
  };
}
function aiByokError(p,status,msg,err,model){
  const who=(AI_BYOK_PROVIDERS[p]||{}).vendor||p;
  const m=String(msg||'').slice(0,240);
  const code=String((err&&typeof err==='object'&&(err.code||err.type))||'');
  const mdl=model?` (${model})`:'';
  let t,kind='other',q=null;
  if(status===401||status===403||/api[_ ]?key|invalid.*key|unauthori[sz]ed|permission/i.test(m)&&status<500){kind='auth';
    t=L(`${who} anahtarı reddetti (${status}). Anahtarı ve modele erişimini kontrol et.`,`${who} rejected the key (${status}). Check the key and its model access.`);}
  else if(status===402||code==='insufficient_quota'||(status!==429&&/credit balance|insufficient.*(credit|balance|funds)|payment required/i.test(m))){kind='billing';
    t=L(`${who} hesabında bakiye yok. Sağlayıcının faturalandırma sayfasından bakiye yükle.`,`${who} account is out of credit. Add credit on the provider's billing page.`);}
  else if(status===429){kind='quota';q=aiByokQuota(err,m);
    const wait=q.retry!=null?L(` ${q.retry} sn sonra yeniden dene.`,` Try again in ${q.retry} s.`):'';
    if(q.zero)t=L(`${who}: bu modelin${mdl} bu anahtarın projesinde kotası yok (sınır 0)${q.free?' — ücretsiz katmanda açık değil':''}. Başka bir model seç ya da projede faturalandırmayı aç.`,
      `${who}: this model${mdl} has no quota on this key's project (limit 0)${q.free?' — not available on the free tier':''}. Pick another model or enable billing on the project.`);
    else if(q.day)t=L(`${who}: bu modelin${mdl} günlük kotası doldu. Yarın yenilenir; o zamana kadar başka bir model seç.`,`${who}: the daily quota for this model${mdl} is used up. It resets tomorrow; pick another model meanwhile.`);
    else if(q.minute)t=L(`${who}: dakikalık istek sınırı doldu${mdl}.`,`${who}: per-minute request limit reached${mdl}.`)+(wait||L(' Biraz sonra yeniden dene.',' Try again shortly.'));
    else t=L(`${who}: kullanım kotası doldu (429)${mdl}.`,`${who}: usage quota reached (429)${mdl}.`)+(wait||L(' Biraz sonra yeniden dene ya da başka bir model seç.',' Try again later or pick another model.'));}
  else if(status===404){kind='model';t=L(`${who} bu modeli bulamadı (404)${mdl}. Ayarlardan başka bir model seç.`,`${who} could not find this model (404)${mdl}. Pick another model in Settings.`);}
  else if(status===0){kind='net';t=L('Ağ hatası — internet bağlantını kontrol et.','Network error — check your connection.');}
  else t=`${who} ${status}`+(m?': '+m:'');
  return Object.assign(new Error(t),{byok:true,status,kind,quota:q,detail:m,code:'BYOK_'+(status||'NET')});
}
async function aiByokFetch(p,url,init,model){
  let r;
  try{r=await fetch(url,init);}
  catch(e){if(init&&init.signal&&init.signal.aborted)throw e;throw aiByokError(p,0,'');}
  if(!r.ok){
    let msg='',err=null;
    try{const j=await r.json();err=j&&j.error;msg=(err&&(err.message||(typeof err==='string'?err:'')))||(j&&j.message)||'';}catch(e){}
    throw aiByokError(p,r.status,msg,err,model);
  }
  return r;
}
/* Sağlayıcıların SSE akışı: her `data:` satırı bir JSON; OpenAI uyumlular "[DONE]" ile biter. */
async function aiByokSSE(body,receive){
  const reader=body.getReader(),dec=new TextDecoder();let rest='';
  const line=raw=>{const v=raw.replace(/\r$/,'');if(!v.startsWith('data:'))return;const d=v.slice(5).trim();
    if(!d||d==='[DONE]')return;let j;try{j=JSON.parse(d);}catch(e){return;}receive(j);};
  try{
    while(true){const{done,value}=await reader.read();if(done)break;
      const ls=(rest+dec.decode(value,{stream:true})).split('\n');rest=ls.pop();ls.forEach(line);}
    line(rest+dec.decode());
  }catch(e){await reader.cancel().catch(()=>{});throw e;}
  finally{reader.releaseLock();}
}

/* ---- Sağlayıcıya göre istek ---------------------------------------------------------- */
const AI_BYOK_OPENAI_BASE={openai:'https://api.openai.com/v1',openrouter:'https://openrouter.ai/api/v1'};
function aiByokHeaders(c){
  if(c.p==='anthropic')return{'content-type':'application/json','x-api-key':c.key,'anthropic-version':'2023-06-01','anthropic-dangerous-direct-browser-access':'true'};
  if(c.p==='gemini')return{'content-type':'application/json','x-goog-api-key':c.key};
  const h={'content-type':'application/json',authorization:'Bearer '+c.key};
  if(c.p==='openrouter'){try{h['HTTP-Referer']=location.origin;}catch(e){}h['X-Title']='Atletron';}
  return h;
}
/* OpenAI'nin akıl yürüten modelleri (o-serisi, GPT-5) `temperature` kabul etmez ve
   düşünme jetonlarını da çıktı sınırından düşer: sınır geniş, sıcaklık gönderilmez. */
const aiByokReasoning=id=>/^(o\d|gpt-5)/i.test(String(id||''));

/* Gemini'nin düşünen modellerinde düşünme jetonları da çıktı sınırından düşer: sınır en az 8192.
   {text}: `messages` [{role:'user'|'assistant', content}], `system` düz metin.
   opts: maxTokens, temperature, signal, onText(birikmiş metin) — verilirse akış açılır. */
async function aiByokAsk(c,system,messages,opts){
  const o=opts||{},stream=typeof o.onText==='function';
  const msgs=(messages||[]).map(m=>({role:m.role==='assistant'?'assistant':'user',content:String(m.content||'')}));
  const max=o.maxTokens||4000;
  aiDebugLog('byok:'+c.p,c.model,'');
  let text='';
  const push=t=>{if(!t)return;text+=t;if(stream)o.onText(text);};
  if(c.p==='anthropic'){
    const body={model:c.model,max_tokens:max,system,messages:msgs};
    if(o.temperature!=null)body.temperature=o.temperature;
    if(stream)body.stream=true;
    const r=await aiByokFetch(c.p,'https://api.anthropic.com/v1/messages',{method:'POST',signal:o.signal,headers:aiByokHeaders(c),body:JSON.stringify(body)},c.model);
    if(stream){await aiByokSSE(r.body,ev=>{
        if(ev.type==='error')throw aiByokError(c.p,500,ev.error&&ev.error.message);
        if(ev.delta&&ev.delta.type==='text_delta')push(ev.delta.text);});}
    else{const j=await r.json();text=(j.content||[]).filter(b=>b.type==='text').map(b=>b.text).join('\n');}
  }else if(c.p==='gemini'){
    const body={systemInstruction:{parts:[{text:system}]},
      contents:msgs.map(m=>({role:m.role==='assistant'?'model':'user',parts:[{text:m.content}]})),
      generationConfig:{maxOutputTokens:Math.max(max,8192),...(o.temperature!=null?{temperature:o.temperature}:{})}};
    const base='https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(c.model);
    const r=await aiByokFetch(c.p,base+(stream?':streamGenerateContent?alt=sse':':generateContent'),
      {method:'POST',signal:o.signal,headers:aiByokHeaders(c),body:JSON.stringify(body)},c.model);
    const take=j=>(((j.candidates||[])[0]||{}).content||{}).parts||[];
    if(stream)await aiByokSSE(r.body,j=>take(j).forEach(p=>{if(!p.thought)push(p.text);}));
    else{const j=await r.json();text=take(j).filter(p=>!p.thought).map(p=>p.text||'').join('');
      if(!text&&j.promptFeedback&&j.promptFeedback.blockReason)throw aiByokError(c.p,400,'blocked: '+j.promptFeedback.blockReason);}
  }else{
    const body={model:c.model,messages:[{role:'system',content:system},...msgs]};
    if(c.p==='openai'){body.max_completion_tokens=aiByokReasoning(c.model)?Math.max(max,8000):max;
      if(aiByokReasoning(c.model))body.reasoning_effort='low';else if(o.temperature!=null)body.temperature=o.temperature;}
    else{body.max_tokens=max;if(o.temperature!=null)body.temperature=o.temperature;}
    if(stream)body.stream=true;
    const r=await aiByokFetch(c.p,AI_BYOK_OPENAI_BASE[c.p]+'/chat/completions',{method:'POST',signal:o.signal,headers:aiByokHeaders(c),body:JSON.stringify(body)},c.model);
    if(stream)await aiByokSSE(r.body,j=>{if(j.error)throw aiByokError(c.p,500,j.error.message);
      const d=((j.choices||[])[0]||{}).delta;if(d&&typeof d.content==='string')push(d.content);});
    else{const j=await r.json();const m=((j.choices||[])[0]||{}).message;text=(m&&typeof m.content==='string')?m.content:'';}
  }
  text=String(text||'').trim();
  if(!text)throw Object.assign(new Error(L('Model boş yanıt döndürdü — tekrar dene.','The model returned an empty reply — try again.')),{byok:true,code:'BYOK_EMPTY'});
  return{text,model:c.model};
}

/* Kota dolunca (429) ya da model bu anahtarda yoksa (404) aynı anahtarla daha hafif bir Gemini
   modeli denenir: yeni modellerin ücretsiz kotası çoğu zaman 0'dır, Flash-Lite ve önceki nesil
   Flash ise genelde açıktır. Anahtar, ağ ya da bakiye hatasında zincir hemen durur; başka bir
   sağlayıcıya asla geçilmez. Dönen `model` yanıtı gerçekten yazan modeldir, `fellBack` ilk
   modelin hatasıdır (ekran söyler). Yalnız Gemini'de: öbür sağlayıcılarda model seçimi ücreti
   değiştirir, koç seçmeden değiştirilmez. */
const AI_BYOK_GEMINI_FALLBACK=['gemini-3.5-flash-lite','gemini-2.5-flash'];
const aiByokChain=c=>c.p!=='gemini'?[c.model]:[...new Set([c.model,...AI_BYOK_GEMINI_FALLBACK])].slice(0,3);
async function aiByokAskFallback(c,system,messages,opts){
  const o=opts||{};let first=null;
  for(const id of aiByokChain(c)){
    if(o.signal&&o.signal.aborted)throw new Error('ABORTED');
    try{const r=await aiByokAsk({...c,model:id},system,messages,o);return{...r,fellBack:id===c.model?null:first};}
    catch(e){
      if(!(e&&e.byok&&(e.kind==='quota'||e.kind==='model')))throw first&&e&&e.byok&&e.kind!=='net'?first:e;
      if(!first)first=e;
    }
  }
  throw first;
}
const aiByokModelLabel=(p,id)=>{const m=((AI_BYOK_PROVIDERS[p]||{}).models||[]).find(x=>x.id===id);return(m&&m.label)||id;};

/* Anahtarın çağırabildiği metin modelleri, sağlayıcının kendisinden. Aynı çağrı anahtarı da
   doğrular: geçersizse aiByokError fırlar. [{id,label}] */
const AI_BYOK_NON_CHAT=/embed|whisper|tts|audio|realtime|transcribe|dall-e|image|moderation|search|davinci|babbage|instruct|codex|computer-use|sora|veo|imagen|aqa|live/i;
async function aiByokModels(p,key,signal){
  const c={p,key,model:'x'};
  const ver=id=>{const m=String(id).match(/(\d+(?:\.\d+)?)/);return m?parseFloat(m[1]):0;};
  if(p==='gemini'){
    const r=await aiByokFetch(p,'https://generativelanguage.googleapis.com/v1beta/models?pageSize=200',{signal,headers:{'x-goog-api-key':key}});
    const j=await r.json();
    return(j.models||[]).filter(m=>(m.supportedGenerationMethods||[]).includes('generateContent'))
      .map(m=>({id:String(m.name||'').replace(/^models\//,''),label:m.displayName||''}))
      .filter(m=>m.id&&!GEMINI_NON_TEXT.test(m.id)&&/^gemini/i.test(m.id))
      .sort((a,b)=>ver(b.id)-ver(a.id)||a.id.localeCompare(b.id));
  }
  if(p==='anthropic'){
    const r=await aiByokFetch(p,'https://api.anthropic.com/v1/models?limit=100',{signal,headers:aiByokHeaders(c)});
    const j=await r.json();
    return(j.data||[]).map(m=>({id:m.id,label:m.display_name||m.id}));
  }
  if(p==='openai'){
    const r=await aiByokFetch(p,'https://api.openai.com/v1/models',{signal,headers:aiByokHeaders(c)});
    const j=await r.json();
    return(j.data||[]).map(m=>String(m.id||'')).filter(id=>/^(gpt-|o\d|chatgpt)/i.test(id)&&!AI_BYOK_NON_CHAT.test(id))
      .sort((a,b)=>ver(b)-ver(a)||a.localeCompare(b)).map(id=>({id,label:id}));
  }
  if(p==='openrouter'){
    /* Model listesi herkese açık; anahtarı ayrıca /key doğrular. */
    await aiByokFetch(p,'https://openrouter.ai/api/v1/key',{signal,headers:aiByokHeaders(c)});
    const r=await aiByokFetch(p,'https://openrouter.ai/api/v1/models',{signal});
    const j=await r.json();
    const list=(j.data||[]).filter(m=>{const io=m.architecture&&m.architecture.output_modalities;return!io||io.includes('text');})
      .map(m=>({id:m.id,label:m.name||m.id})).sort((a,b)=>a.label.localeCompare(b.label));
    return[{id:'openrouter/auto',label:L('Otomatik (OpenRouter seçer)','Auto (OpenRouter picks)')},...list.filter(m=>m.id!=='openrouter/auto')];
  }
  return[];
}
