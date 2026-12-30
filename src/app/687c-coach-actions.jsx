/* Changes the model may PROPOSE. Nothing here writes: the model's block is parsed,
   validated against the roster and the editable records it was shown, and turned into
   primitive agCommit actions. The coach sees every change and approves or rejects it. */
const AG_TYPES=[
  ['strength','Strength & Power'],['speed','On-Court Performance'],['conditioning','Conditioning'],
  ['recovery','Recovery'],['practice','Team Practice'],['match','Competition'],['test','Test']
];
const AG_WRITE=/ekle|sil|kaydet|kayit|guncelle|degistir|iptal|tasi|kaldir|cikar|sakat|burk|incin|yaralan|planla|koy\b|olustur|duzelt|iyiles|dondu|add|delete|remove|update|change|move|cancel|\blog\b|record|schedule|injur|recover|edit|fix/;

function agActionGuide(){
  return 'You can propose changes to Atletron, but you never save anything yourself. The coach approves or rejects each proposal in the app. '+
    'Only propose a change when the coach asks for one. Ask one short question first if the athlete, day or record is unclear. '+
    'To propose, finish your reply with exactly one fenced block labelled coachos containing JSON {"actions":[...]} with at most 8 actions. Never put the block anywhere else. '+
    'Actions: '+
    '{"op":"add_session","athlete":"A1" or "team","date":"YYYY-MM-DD","type":"strength|speed|conditioning|recovery|practice|match|test","time":"HH:MM","duration":minutes,"title":"optional","note":"optional"}; '+
    '{"op":"update_session","ref":"S1","date":"optional new day","time":"optional","duration":optional,"title":"optional","note":"optional"}; '+
    '{"op":"delete_session","ref":"S1"}; '+
    '{"op":"add_injury","athlete":"A1","date":"YYYY-MM-DD, not in the future","location":"body area","side":"Right|Left|","context":"Training|Match|Other","type":"short description","diagnosis":"only if known","note":"optional"}; '+
    '{"op":"update_injury","ref":"I1","status":"Active|Recovered","diagnosis":"…","estimatedReturn":"YYYY-MM-DD","actualReturn":"YYYY-MM-DD","location":"…","side":"…","type":"…","note":"replaces the note"}; '+
    '{"op":"delete_injury","ref":"I1"}. '+
    'Use athlete codes like A1 and the S/I refs from the editable records block only. Resolve relative days from its today field. Leave unknown facts empty, never guess a diagnosis or grade. '+
    'Above the block, say briefly what you prepared and that it waits for the coach’s approval. Never say it is saved.';
}

const agRefMap=refs=>new Map(refs.map(r=>[r.ref,r]));
/* The records the model may change, with short refs. Names leave masked by the caller. */
function agEditable({team,people,now,q}){
  const intent=AG_WRITE.test(agNorm(q));
  const close=people.length&&people.length<=3;
  if(!intent&&!close)return null;
  const refs=[],brief=s=>({date:s.date,time:s.time||'',duration:Number(s.duration)||null,title:s.name||'',
    loadLogged:!!(s.au||s.sRPE)||undefined,note:String(s.notes||'').slice(0,160)||undefined});
  const sessions=(days,owner)=>{
    const out=[];
    for(let i=-14;i<=28&&out.length<30;i++){
      const date=asShift(now,i);
      for(const s of asDaySessions(days,date)){
        if(!s.id||s.sourceId!=null||s.indiv||out.length>=30)continue;
        const ref='S'+(refs.length+1);
        refs.push({ref,kind:'session',owner,date,id:s.id});
        out.push({ref,...brief({...s,date})});
      }
    }
    return out;
  };
  const block={today:now,weekday:parseD(now).toLocaleDateString('en-GB',{weekday:'long'}),athletes:[]};
  if(close)for(const a of people){
    const injuries=[...(a.injuries||[])].filter(i=>i&&i.id).sort((x,y)=>String(y.date).localeCompare(String(x.date))).slice(0,10).map(i=>{
      const ref='I'+(refs.length+1);
      refs.push({ref,kind:'injury',owner:a.id,id:i.id});
      return {ref,date:i.date||'',location:i.location||'',side:i.side||'',type:i.type||'',status:i.status||'',
        diagnosis:i.diagnosis||'',estimatedReturn:i.estimatedReturn||'',actualReturn:i.actualReturn||'',note:String(i.notes||'').slice(0,200)};
    });
    block.athletes.push({athlete:a.name,sessions:sessions(a.days||{},a.id),injuries});
  }
  if(intent)block.teamSessions=sessions(team.days||{},'team');
  return {block,refs};
}

/* Split the reply from its block. Text is what the coach reads; a broken block never
   reaches the app as a change. */
function agSplit(raw){
  const text=String(raw||'');
  const re=/```\s*coachos\s*\n?([\s\S]*?)```/i;
  const m=text.match(re);
  if(!m)return {text:text.trim(),spec:null};
  let spec=null;
  try{spec=JSON.parse(m[1].trim());}catch(e){spec={broken:true};}
  return {text:text.replace(re,'').replace(/```\s*coachos[\s\S]*$/i,'').trim(),spec};
}

function agValidDay(d){
  return typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)&&fmt(parseD(d))===d&&d>='2000-01-01'&&d<'2100-01-01';
}
const agStr=(v,max)=>v==null?'':String(v).replace(/[\u0000-\u001f]+/g,' ').trim().slice(0,max);

/* Model JSON → primitive actions plus a line for the coach. `restore` turns codes back
   into names inside free text. Anything doubtful is dropped and counted. */
function agProposal(spec,{team,now,refs,cb,restore}){
  const roster=team.athletes||[];
  const out={items:[],skipped:0};
  if(!spec)return out;
  const list=Array.isArray(spec.actions)?spec.actions.slice(0,8):[];
  out.skipped=spec.broken?1:Math.max(0,(Array.isArray(spec.actions)?spec.actions.length:0)-list.length);
  const map=agRefMap(refs||[]);
  const byCode=code=>{const c=String(code||'').replace(/[\[\]\s]/g,'').toUpperCase();return roster.find(a=>cb.code(a.id)==='['+c+']')||null;};
  const text=(v,max)=>restore(agStr(v,max));
  const time=v=>{const m=/^(\d{1,2}):(\d\d)$/.exec(agStr(v,5));return m&&+m[1]<24&&+m[2]<60?pad(+m[1])+':'+m[2]:null;};
  const minutes=v=>{const n=Math.round(Number(v));return n>=1&&n<=360?n:null;};
  const side=v=>{const s=agNorm(v);return /^(right|sag)$/.test(s)?'Right':/^(left|sol)$/.test(s)?'Left':'';};
  const who=id=>id==='team'?L('Takım','Team'):(roster.find(a=>a.id===id)||{}).name||'';
  const desc=s=>[s.name,s.time,(s.duration||'')+L(' dk',' min')].filter(Boolean).join(' · ');
  const injDesc=i=>[i.side==='Right'?L('Sağ','Right'):i.side==='Left'?L('Sol','Left'):'',i.location,i.type].filter(Boolean).join(' ');
  const findSession=r=>{
    const days=r.owner==='team'?team.days:(roster.find(a=>a.id===r.owner)||{}).days;
    return asDaySessions(days||{},r.date).find(s=>s.id===r.id)||null;
  };
  const base=owner=>({teamId:team.id,id:owner,name:owner==='team'?'team':(roster.find(a=>a.id===owner)||{}).name});
  for(const x of list){
    const op=x&&x.op;
    try{
      if(op==='add_session'){
        const owner=agNorm(x.athlete)==='team'?'team':byCode(x.athlete)?.id;
        const type=AG_TYPES.find(t=>t[0]===x.type);
        const preset=type&&SPRESETS.find(p=>p.name===type[1]);
        if(!owner||!preset||!agValidDay(x.date))throw 0;
        const record=SESS(spData(preset));
        if(x.time!=null){const t=time(x.time);if(!t)throw 0;record.time=t;}
        if(x.duration!=null){const d=minutes(x.duration);if(!d)throw 0;record.duration=d;}
        const title=text(x.title,80);if(title)record.name=title;
        const note=text(x.note,500);if(note)record.notes=note;
        out.items.push({verb:L('Ekle','Add'),who:who(owner),date:x.date,detail:desc(record),note,open:owner==='team'?null:{id:owner,tab:'calendar',date:x.date},
          actions:[{...base(owner),date:x.date,kind:'session',record}]});
      }else if(op==='update_session'||op==='delete_session'){
        const r=map.get(x.ref);
        if(!r||r.kind!=='session')throw 0;
        const old=findSession(r);
        if(!old)throw 0;
        if(op==='delete_session'){
          if(old.au||old.sRPE)throw 0;
          out.items.push({verb:L('Sil','Delete'),who:who(r.owner),date:r.date,detail:desc(old),
            actions:[{...base(r.owner),date:r.date,kind:'session-delete',old}]});
          continue;
        }
        const record={...old};
        if(x.time!=null){const t=time(x.time);if(!t)throw 0;record.time=t;}
        if(x.duration!=null){const d=minutes(x.duration);if(!d)throw 0;record.duration=d;}
        if(x.title!=null){const t=text(x.title,80);if(!t)throw 0;record.name=t;}
        if(x.note!=null)record.notes=text(x.note,500);
        const date=x.date==null||x.date===r.date?r.date:agValidDay(x.date)?x.date:null;
        if(!date||(date!==r.date&&(old.au||old.sRPE)))throw 0;
        if(date===r.date&&smCanon(record)===smCanon(old))throw 0;
        const detail=desc(old)+' → '+(date!==r.date?fd(date)+' · ':'')+desc(record);
        const actions=date===r.date?[{...base(r.owner),date,kind:'revise',old,record}]:
          [{...base(r.owner),date:r.date,kind:'session-delete',old},{...base(r.owner),date,kind:'session',record,movedFrom:r.date}];
        out.items.push({verb:L('Güncelle','Update'),who:who(r.owner),date:r.date,detail,note:record.notes!==old.notes?record.notes:'',
          open:r.owner==='team'?null:{id:r.owner,tab:'calendar',date},actions});
      }else if(op==='add_injury'){
        const a=byCode(x.athlete);
        if(!a||!agValidDay(x.date)||x.date>now)throw 0;
        const location=text(x.location,40),note=text(x.note,500);
        const ctx=['Training','Match','Other'].includes(x.context)?x.context:'Other';
        const record={id:uid(),date:x.date,firstInjuryDay:x.date,sidelinedDate:'',context:ctx,side:side(x.side),location,
          type:text(x.type,80)||L('Sakatlık bildirimi','Reported injury'),grade:'',diagnosis:text(x.diagnosis,120),tissueType:'',mechanism:'',
          estimatedReturn:'',actualReturn:'',status:'Active',notes:note};
        out.items.push({verb:L('Sakatlık ekle','Log injury'),who:a.name,date:x.date,detail:injDesc(record)+(record.diagnosis?' · '+record.diagnosis:''),note,
          open:{id:a.id,tab:'injuries',date:x.date},actions:[{...base(a.id),date:x.date,kind:'injury',record}]});
      }else if(op==='update_injury'||op==='delete_injury'){
        const r=map.get(x.ref);
        if(!r||r.kind!=='injury')throw 0;
        const a=roster.find(p=>p.id===r.owner);
        const old=(a?.injuries||[]).find(i=>i.id===r.id);
        if(!old)throw 0;
        if(op==='delete_injury'){
          out.items.push({verb:L('Sakatlığı sil','Delete injury'),who:a.name,date:old.date,detail:injDesc(old),
            actions:[{...base(a.id),date:old.date,kind:'injury-delete',old}]});
          continue;
        }
        const record={...old},changes=[];
        const set=(k,v,label)=>{if(v!==(old[k]||'')){record[k]=v;changes.push(label+': '+(v||'—'));}};
        if(x.status!=null){if(!['Active','Recovered'].includes(x.status))throw 0;set('status',x.status,L('Durum','Status'));}
        for(const [k,label] of [['estimatedReturn',L('Tahmini dönüş','Expected return')],['actualReturn',L('Dönüş','Return')]]){
          if(x[k]==null)continue;
          if(x[k]!==''&&!agValidDay(x[k]))throw 0;
          set(k,x[k],label);
        }
        if(record.actualReturn&&record.actualReturn>now)throw 0;
        if(x.diagnosis!=null)set('diagnosis',text(x.diagnosis,120),L('Tanı','Diagnosis'));
        if(x.location!=null)set('location',text(x.location,40),L('Bölge','Area'));
        if(x.type!=null)set('type',text(x.type,80),L('Tür','Type'));
        if(x.side!=null)set('side',side(x.side),L('Taraf','Side'));
        if(x.note!=null)set('notes',text(x.note,500),L('Not','Note'));
        if(!changes.length)throw 0;
        out.items.push({verb:L('Sakatlığı güncelle','Update injury'),who:a.name,date:old.date,detail:injDesc(old)+' · '+changes.join(' · '),
          open:{id:a.id,tab:'injuries',date:old.date},actions:[{...base(a.id),date:old.date,kind:'injury-update',old,record}]});
      }else throw 0;
    }catch(e){out.skipped++;}
  }
  // Two proposals on the same record would make the second one fail on approval.
  const seen=new Set();
  out.items=out.items.filter(it=>{
    const keys=it.actions.filter(a=>a.old).map(a=>a.id+':'+a.old.id);
    if(keys.some(k=>seen.has(k))){out.skipped++;return false;}
    keys.forEach(k=>seen.add(k));return true;
  });
  return out;
}

/* A typed command from the coach takes the same path: it is shown before it is saved. */
function agCommandItem(cmd){
  const kind=cmd.kind;
  return {verb:kind==='injury'?L('Sakatlık ekle','Log injury'):kind==='revise'?L('Güncelle','Update'):L('Ekle','Add'),
    who:cmd.name,date:cmd.date,detail:cmd.label,note:'',open:{id:cmd.id,tab:kind==='injury'?'injuries':'calendar',date:cmd.date},actions:[cmd]};
}
