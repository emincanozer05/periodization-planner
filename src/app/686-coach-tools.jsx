/* Typed, local tools only. No model output, history or athlete notes enter this parser. */
function agNorm(x){
  return String(x||'').toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ı/g,'i').replace(/[’‘]/g,"'").replace(/\s+/g,' ').trim();
}
function agNames(q,roster){
  const text=' '+agNorm(q).replace(/[^a-z0-9']+/g,' ')+' ';
  const hits=[];
  for(const a of roster){
    const name=agNorm(a.name).replace(/[^a-z0-9']+/g,' ').trim();
    if(!name)continue;
    for(const n of new Set([name,name.split(' ')[0]])){
      let i=text.indexOf(' '+n);
      while(i>=0&&!/^([ ']|(?:in|un|nin|nun|a|e|ya|ye) )/.test(text.slice(i+n.length+1)))i=text.indexOf(' '+n,i+1);
      if(i<0)continue;
      hits.push({a,i,end:i+n.length});break;
    }
  }
  return hits.filter(h=>!hits.some(k=>k.i<=h.i&&k.end>=h.end&&k.end-k.i>h.end-h.i)).map(h=>h.a);
}
function agDate(q,now,past=false){
  const dates=[];
  for(const x of q.matchAll(/\b(\d{4})-(\d\d?)-(\d\d?)\b|\b(\d\d?)[./](\d\d?)[./](\d{4})\b/g)){
    dates.push((x[1]||x[6])+'-'+pad(+(x[2]||x[5]))+'-'+pad(+(x[3]||x[4])));
  }
  const months='ocak subat mart nisan mayis haziran temmuz agustos eylul ekim kasim aralik'.split(' ');
  for(const x of q.matchAll(/\b(\d{1,2}) (ocak|subat|mart|nisan|mayis|haziran|temmuz|agustos|eylul|ekim|kasim|aralik)(?: (\d{4}))?\b/g)){
    dates.push((x[3]||now.slice(0,4))+'-'+pad(months.indexOf(x[2])+1)+'-'+pad(+x[1]));
  }
  const days='pazar pazartesi sali carsamba persembe cuma cumartesi sunday monday tuesday wednesday thursday friday saturday'.split(' ');
  for(const token of q.split(/[^a-z]+/)){
    const i=days.indexOf(token);
    if(i!==-1){
      const offset=i%7-parseD(now).getDay();
      let delta=past?-((-offset+7)%7):(offset+7)%7;
      if(/gelecek hafta|onumuzdeki hafta|next week|bu hafta|gecen hafta|last week/.test(q)){
        delta=((i%7+6)%7)-((parseD(now).getDay()+6)%7)+(/bu hafta/.test(q)?0:/gecen|last/.test(q)?-7:7);
      }
      dates.push(asShift(now,delta));
    }
    if(['bugun','today','yarin','tomorrow','dun','yesterday'].includes(token))dates.push(asShift(now,/bugun|today/.test(token)?0:/dun|yesterday/.test(token)?-1:1));
  }
  if(!dates.length)return null;
  return dates.every(k=>k===dates[0]&&fmt(parseD(k))===k&&k>='1900-01-01'&&k<'2200-01-01')?dates[0]:false;
}

function agCommand(input,team,now,scope,chosen){
  const q=agNorm(input);
  const roster=team.athletes||[],names=agNames(q,roster);
  const injury=/\b(burktu|burkuldu|sakatlandi|incitti|incindi|sprained|injured)\b/.test(q)||(/sakatlik|yaralanma|injury/.test(q)&&/\b(ekle|kaydet|gir|bildir|log|record)\b/.test(q));
  const add=/\b(ekle|koy|olustur|yaz|isle|planla|add|schedule|book)\b/.test(q);
  const revise=/\b(guncelle|degistir|kisalt|uzat|update|shorten|reschedule)\b/.test(q)&&/seans|session|workout/.test(q);
  if(!injury&&!add&&!revise)return null;
  // Requests for advice and drafts belong in the conversation. Only explicit
  // calendar instructions may turn "write / plan" into a site edit.
  if(!injury&&!revise&&!/takvim|calendar|\b(ekle|koy|isle|add|schedule|book)\b/.test(q))return null;
  if(/[?]|(?:ne yap|nasil|oner|acikla|yorumla|anlat|sence|ornek|what should|can you explain)/.test(q))return null;
  const fail=text=>({text});
  // A mention of a write verb (example, negation, question, quote) isn't authorization.
  const imperative=/\b(ekle|koy|olustur|yaz|isle|planla|guncelle|degistir|kisalt|uzat|kaydet|gir|bildir|burktu|burkuldu|sakatlandi|incitti|incindi)[.!]?$/.test(q);
  const english=/^(please )?(add|schedule|book|log|record|update|shorten|reschedule) | (sprained|injured) /.test(q);
  const denied=/[?]|ornek|mesela|eger |belki|sanirim|gibi|olsaydi|durumunda|yanlis|degil|olabilir|nasil|don't|dedi|yerine|olursa|istemiyorum|duydum|hatirlat|haric|acaba|hakkinda|\b(mi|mu|miydi|mumkun|if|would|example|not|dont|never|without|sil|iptal|veya|ya da|no|cancel|did|how|maybe|instead|avoid|say|said|think|whether|thought|reported|ve|ayrica|and|sonra|once|her|tekrar|yok|diye)\b/.test(q);
  if(!injury&&!revise&&!/seans|session|workout|takvim|antrenman|training|practice|kuvvet|toparlanma|cmj/.test(q))return null;
  if(!(imperative||english)||denied||(revise&&(add||injury))||/["“”;\n]/.test(input)||input.length>200)
    return fail(L('Kayıt yapmadım. Her işlem için tek, doğrudan bir komut yaz.','Nothing saved. Use one direct instruction per action.'));
  const athlete=chosen?names.find(a=>a.id===chosen):names.length===1?names[0]:
    !names.length&&scope?roster.find(a=>a.id===scope):null;
  if(!athlete){
    if(names.length>1&&new Set(names.map(a=>agNorm(a.name).split(' ')[0])).size===1&&!chosen)
      return {text:L('Hangi sporcuya kaydedeyim?','Which athlete should I use?'),choices:names.map(({id,name,number})=>({id,name,number}))};
    return fail(L('Kayıt yapmadım. Tek bir sporcunun kadrodaki adını yaz.','Nothing saved. Specify one athlete by roster name.'));
  }
  if(scope&&scope!==athlete.id)return fail(L('Seçili sporcu ile komuttaki isim farklı. Seçimi kontrol et.','The name differs from your selection. Check the athlete.'));
  const name=agNorm(athlete.name),first=name.split(' ')[0];
  const words=(names.length?q.replace(q.includes(name)?name:first,' '):q).replace(/[0-9:./,!'-]+/g,' ').trim().split(/\s+/);
  // Unknown words may be a second athlete, a negation or an unsupported instruction.
  const allowed=[
    /^(in|nin|un|nun|a|e|ya|ye|icin|takvimine|takvime|takviminde|bireysel|programina|gunu|gune|bu|gelecek|onumuzdeki|gecen|hafta|bugun|yarin|dun)$/,
    /^(pazar|pazartesi|sali|carsamba|persembe|cuma|cumartesi|ocak|subat|mart|nisan|mayis|haziran|temmuz|agustos|eylul|ekim|kasim|aralik)$/,
    /^(saat|dk|dakika|dakikalik|saatlik|dklik|te|ta|de|da|lutfen|olarak|bir|ekle|koy|olustur|yaz|isle|planla|guncelle|degistir|kisalt|uzat)$/,
    /^(kaydet|gir|bildir|burktu|burkuldu|sakatlandi|incitti|incindi|kaydi|sakatlik|yaralanma|antrenman(?:i|inda|ini|in|da)?|macta|sag|sol|el|ayak)$/,
    /^(bile[kg]\w*|diz\w*|omuz\w*|omz\w*|bel\w*|baldir\w*|kasik\w*|hamstring|arka|uyluk\w*|burkulma\w*|kuvvet|guc|surat|hiz|sprint|ceviklik)$/,
    /^(kondisyon|dayaniklilik|toparlanma|basketbol|takim|mac|musabaka|test\w*|cmj|seans\w*|suresini|saatini)$/,
    /^(please|add|schedule|book|log|record|update|shorten|reschedule|sprained|injured|injury|an|his|her|the|s|on|for|to|at|in|during|calendar)$/,
    /^(today|tomorrow|yesterday|next|week|last|monday|tuesday|wednesday|thursday|friday|saturday|sunday|strength|power|speed|conditioning)$/,
    /^(endurance|recovery|team|practice|match|competition|session|workout|training|minutes?|min|hours?|right|left|ankle|wrist|knee|calf|groin|back|shoulder)$/
  ];
  if(words.some(w=>!allowed.some(re=>re.test(w))))return fail(L('Sporcu adını ve komutu kontrol et. Kayıt yapmadım.','Check the roster name and the command. Nothing saved.'));
  const date=agDate(q,now,injury);
  if(!date||(injury&&date>now))return fail(L('Tek bir geçerli tarih belirt. Örneğin bugün veya 24.09.2026. Sakatlık tarihi gelecekte olamaz.','Specify one valid day, e.g. today or 2026-09-24. Injuries cannot be in the future.'));
  const base={teamId:team.id,id:athlete.id,name:athlete.name,date};
  if(injury){
    if(/seans|session|kuvvet|strength|workout/.test(q))return fail(L('Sakatlık bildirimini ayrı yaz.','Log the injury separately.'));
    if(add&&!/sakatlik|yaralanma|injury/.test(q))return fail(L('Tek işlem belirt.','Specify one action.'));
    const region=[[/ayak bile|ankle/,'Ayak bileği','Ankle'],[/el bile|wrist/,'El bileği','Wrist'],[/bile[kğg]/,'Bilek','Wrist / ankle unspecified'],[/diz|knee/,'Diz','Knee'],[/omuz|omz|shoulder/,'Omuz','Shoulder'],[/hamstring|arka uyluk/,'Arka uyluk','Hamstring'],[/kasik|groin/,'Kasık','Groin'],[/baldir|calf/,'Baldır','Calf'],[/\bbel|back/,'Bel','Lower back']].find(([re])=>re.test(q));
    const location=region?L(region[1],region[2]):'';
    const type=/burk|sprain/.test(q)?L('Burkulma bildirimi','Reported sprain'):L('Sakatlık bildirimi','Reported injury');
    const side=/\b(sag|right)\b/.test(q)?'Right':/\b(sol|left)\b/.test(q)?'Left':'';
    const record={id:uid(),date,firstInjuryDay:date,sidelinedDate:'',context:/macta|during match/.test(q)?'Match':/antrenmanda|in training/.test(q)?'Training':'Other',
      side,location,type,grade:'',diagnosis:'',tissueType:'',mechanism:'',estimatedReturn:'',actualReturn:'',status:'Active',notes:input};
    return {...base,kind:'injury',record,label:[side==='Right'?L('Sağ','Right'):side?L('Sol','Left'):'',location].filter(Boolean).join(' ')+(location?' · ':'')+type};
  }
  const stripped=q.replace(/\b\d\d?[./]\d\d?[./]\d{4}\b/g,'');
  const tm=stripped.match(/\b(\d{1,2})[:.](\d\d)\b/)||stripped.match(/\bsaat (\d{1,2})\b/);
  const dur=q.match(/\b(\d+)\s*(dk|dakika|min|saat|hour)/);
  const time=tm?pad(+tm[1])+':'+(tm[2]||'00'):null;
  const duration=dur?+dur[1]*(/saat|hour/.test(dur[2])?60:1):null;
  if((time&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))||(dur&&(duration<1||duration>360))||
      /[.,]\d+\s*(dk|dakika|min|saat|hour)|\b(sabah|aksam|ogle|pm|am)\b/.test(q)||(!time&&/:|\bsaat\b/.test(q)&&!dur)||
      (stripped.match(/\d+[:.]\d+/g)||[]).length>1)
    return fail(L('Saati 24 saat biçiminde, süreyi dakika olarak yaz.','Use 24-hour time and a duration in minutes.'));
  if(revise){
    const rows=asDaySessions(athlete.days,date);
    const old=rows[0];
    if(date<now||rows.length!==1||!old.id||old.indiv||old.sourceId||asIsEvent(old)||old.au||old.sRPE||(!tm&&!dur)||/set\b|rpe|tekrar|%/.test(q))
      return fail(L('Yalnızca tek bir bağımsız, yük girilmemiş seansın saatini veya süresini değiştirebilirim.','Use one standalone unrated session to change time or duration.'));
    const record={...old,time:time||old.time,duration:duration||old.duration};
    const desc=s=>s.time+' · '+s.duration+L(' dk',' min');
    return {...base,kind:'revise',record,old,label:old.name+' · '+desc(old)+' → '+desc(record)};
  }
  const types=[/kuvvet|guc|strength|power/,/surat|sprint|ceviklik|hiz|speed/,/kondisyon|dayaniklilik|conditioning|endurance/,/toparlanma|recovery/,/basketbol|takim antrenmani|team practice/,/\bmac\b|musabaka|competition|match/,/test|cmj/];
  const body=words.join(' ');
  const indices=types.map((r,i)=>r.test(body)?i:-1).filter(i=>i>=0);
  if(indices.length!==1||/set\b|rpe|tekrar|squat|\bkg|%|alt vucut|ust vucut/.test(q))return fail(L('Takvime tek bir boş seans ekleyebilirim. Kuvvet, sürat, kondisyon, toparlanma, basketbol, maç veya test seç.','Choose one empty session preset. Strength, speed, conditioning, recovery, team practice, match or test.'));
  const i=indices[0],preset=SPRESETS.find(p=>p.name===['Strength & Power','On-Court Performance','Conditioning','Recovery','Team Practice','Competition','Test'][i]);
  if(!preset)return fail(L('Seans şablonu bulunamadı.','Session preset unavailable.'));
  const record=SESS(spData(preset));
  if(time)record.time=time;
  if(dur)record.duration=duration;
  if(i===6&&/cmj/.test(q))record.tests=['cmj'];
  return {...base,kind:'session',record,label:[record.name,record.tests?'CMJ':'',record.time,record.duration+L(' dk',' min')].filter(Boolean).join(' · ')};
}

/* updateTeam runs synchronously on the latest store snapshot. Every action is one
   primitive change on one list: add (record), update (old → record) or delete (old).
   The list is the athlete's injuries, the athlete's day or, for id 'team', the team
   calendar day. Undo reverses only our still-unchanged object, never a snapshot or
   another edit. */
function agCommit(action,edit,undo=false){
  const {teamId,id,date,name,kind}=action;
  let result=L('Kayıt değişti veya erişim yok. İşlem yapılmadı.','Record changed or access denied. No changes.');
  if(!edit)return L('Bu hesap salt okunur.','This account is read only.');
  const old=action.old||null,record=action.record||null;
  const [from,to]=undo?[record,old]:[old,record];
  if(!from&&!to)return result;
  edit(teamId,t=>{
    const team=id==='team';
    const ath=team?null:(t.athletes||[]).find(a=>a.id===id&&a.name===name);
    if(!team&&!ath)return {};
    const inj=/^injury/.test(kind);
    if(inj&&team)return {};
    const days=(team?t.days:ath.days)||{};
    const day=days[date]||EDAY(date);
    const rows=(inj?ath.injuries:day.sessions)||[];
    if(from&&!rows.some(r=>r.id===from.id&&smCanon(r)===smCanon(from)))return {};
    if(!from&&rows.some(r=>r.id===to.id))return {};
    if(!undo&&to){
      if(!inj){
        const mins=s=>hhmmMin(s.time)??NaN;
        const list=team?asDaySessions(t.days,date):asAthDay(t,ath,date).sessions;
        const others=list.filter(r=>r.id!==to.id&&(!from||r.id!==from.id));
        if(others.some(r=>mins(r)<mins(to)+Number(to.duration)&&mins(to)<mins(r)+(Number(r.duration)||1))){
          result=L('Seans mevcut programla çakışıyor. Farklı bir saat belirt.','Session overlaps the schedule. Choose another time.');return {};
        }
        if(!from&&others.some(r=>r.time===to.time||(!r.time&&r.name===to.name))){
          result=L('Aynı saatte seans var. Yeni kayıt eklemedim.','A session at that time already exists. Nothing added.');return {};
        }
      }else if(!from&&rows.some(r=>r.date===to.date&&agNorm(r.location)===agNorm(to.location)&&(r.side||'')===(to.side||''))){
        result=L('Aynı gün ve bölgede kayıt var. Yeni kayıt eklemedim.','An injury for this date and area already exists. Nothing added.');
        return {};
      }
    }
    const next=from&&to?rows.map(r=>r.id===from.id?to:r):from?rows.filter(r=>r.id!==from.id):[...rows,to];
    result='';
    if(inj)return {athletes:t.athletes.map(a=>a===ath?{...ath,injuries:next}:a)};
    const nd={...days,[date]:{...day,sessions:next}};
    /* The second half of a move to another day: the athletes' copies and their individual
       programmes go with the session (090), and come back with it on undo. */
    if(action.movedFrom){
      const id=(from||to).id,[a,b]=undo?[date,action.movedFrom]:[action.movedFrom,date];
      const key=d=>team?teamSrcKey(d,id):indivAthSrcKey(d,ath.id,id);
      const indiv=moveIndivStore(t.indiv,a,b,key(a),key(b));
      const iv=indiv===t.indiv?{}:{indiv};
      if(team)return {days:nd,athletes:moveSessionCopies(t.athletes,a,b,id),...iv};
      return {athletes:t.athletes.map(x=>x===ath?{...ath,days:nd}:x),...iv};
    }
    return team?{days:nd}:{athletes:t.athletes.map(a=>a===ath?{...ath,days:nd}:a)};
  });
  return result;
}

/* All or nothing: on the first refusal the changes already made are reversed. */
function agCommitAll(actions,edit,undo=false){
  const list=undo?[...actions].reverse():actions,done=[];
  for(const a of list){
    const error=agCommit(a,edit,undo);
    if(error){
      for(const d of done.reverse())agCommit(d,edit,!undo);
      return error;
    }
    done.push(a);
  }
  return '';
}
