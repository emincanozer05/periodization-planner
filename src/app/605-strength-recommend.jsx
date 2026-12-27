/* =========================================================
   ÖNERİLEN EGZERSİZLER — hesap motoru (yalnız kuvvet seansı)
   =========================================================
   Bireyselleştirme → Haftalık Yük Dağılımı penceresindeki listeyi üretir (ekranı 606). Sporcunun
   takvimindeki geçmiş kuvvet satırlarının paterni ve düzlemi okunur, taslakta boş kalan her patern
   için sıradaki yön ve o yönde bir egzersiz seçilir.

   Kurallar sabittir: aynı girdi her zaman aynı sonucu verir. Rastgele seçim, model çağrısı ve
   toplam puan yoktur; ölçütler sırayla işler, sonrakine yalnız eşitlikte geçilir. Eksik veri
   sıfır, normal ya da uygun sayılmaz, eksik olduğu söylenir. Buradaki işlevler saftır: `srPut` ve
   `srTake` tablonun yeni hâlini döndürür, yazmak 630'un işidir; takvime ise yalnız koçun onayı yazar.

   Sonuç kod + değer taşır ({code,…}); cümleye 606 çevirir. Sıra: seans uygun mu → güvenlik
   kapısı → geçmiş → boş paternler → yön → egzersiz → doz. */
const SR_VERSION='sr1';
const SR_CFG={
  repeat:3,       // aynı hareket bu kadar kez yapılana dek ilk sırada kalır …
  window:28,      // … bu kadar günlük pencerede; takım dozu ve ertesi gün ağrısı da bu pencereden
  alternatives:2,
  ahead:14,       // sıradaki kuvvet seansı bu kadar gün ileriye kadar aranır
};
/* Paternlerin yönleri. `types` kütüphanenin türleridir (185); her tür tek bir yöndedir. */
const SR_SLOTS=[
  {id:'knee',k:'Knee Dominant',pri:'lower_body_strength',dirs:[
    {id:'bi',types:['Squat'],label:['Çift bacak','Bilateral']},
    {id:'uni',types:['Split Squat','Lunge','Step-up','Step-down'],label:['Tek bacak','Unilateral']}]},
  {id:'hip',k:'Hip Dominant',pri:'lower_body_strength',dirs:[
    {id:'hinge',types:['Deadlift','RDL','Good Morning','Pull-through'],label:['Kalça menteşesi','Hinge']},
    {id:'bridge',types:['Hip Thrust','Glute Bridge'],label:['Kalça köprüsü','Bridge']}]},
  {id:'push',k:'Upper Body Push',pri:'upper_body_strength',dirs:[
    {id:'h',types:['Horizontal Push'],label:['Yatay','Horizontal']},
    {id:'v',types:['Vertical Push'],label:['Dikey','Vertical']}]},
  {id:'pull',k:'Upper Body Pull',pri:'upper_body_strength',dirs:[
    {id:'h',types:['Horizontal Pull'],label:['Yatay','Horizontal']},
    {id:'v',types:['Vertical Pull'],label:['Dikey','Vertical']}]},
  /* Core'un türleri kendi aralarında döner. Kaydı hiç olmayan tür sona kalır (`knownFirst`):
     koçun kullanmadığı bir türü "en uzun süredir yapılmayan" diye öne almak öneri değil gürültü. */
  {id:'core',k:'Core',pri:'',knownFirst:true,
    dirs:mvCat('Core').types.map(([t,tr,en])=>({id:t,types:[t],label:[tr,en]}))},
];
const srSlotOf=k=>SR_SLOTS.find(s=>s.k===k)||null;
/* Kuvvet sayılmayanlar: Swing türü ve adı patlayıcı bir hareket söyleyen kartlar. atpClassify koçun
   etiketini addan önce okur ("Squat Jump" diz/squat etiketliyse kaldırış sayılır); aday seçerken ad
   ayrıca okunur, yalnız dışarıda bırakmak için. */
const SR_NOT_STRENGTH=['Swing'];
const SR_EXPLOSIVE=/jump|\bhops?\b|\bhopping\b|\bbounds?\b|\bbounding\b|plyo|pliometri|sicra|throw|\btoss\b|\bslams?\b|firlat|sprint|\bswings?\b|snatch|koparma|\bcleans?\b|\bjerks?\b|push press|explosive|patlayici|speed (squat|bench|deadlift)|dynamic effort/;

const srNum=v=>{const n=parseInt(v,10);return n>0?n:0;};
/* "3-4" yazılmış setin üst ucu: sınır denetimi fazlasını görmeli. */
const srMaxSets=v=>Math.max(0,...(String(v==null?'':v).match(/\d+/g)||[]).map(Number));
const srShift=(dk,n)=>fmt(addD(parseD(dk),n));
/* Isınma satırları hiçbir sayıma girmez. Faz adı serbest metin olduğundan sözcükle aranır; blok
   adı ise bütünüyle eşleşmeli: "Hazırlık Dönemi Kuvvet" adlı blok ısınma değildir. */
const srWarmPhase=nm=>/isinma|hazirlik|warm|prep|aktivasyon|activation/.test(phNorm(nm));
const srWarmBlock=nm=>/^(isinma|hazirlik|warm[- ]?up|aktivasyon|activation|prep(aration)?)( bolumu| blogu| block)?$/.test(phNorm(nm).trim());

/* ---- Yön ------------------------------------------------------------------
   Tek bacakla yapılan squat (kartta ya da satırda "Tek taraflı") tek bacak yönündedir. */
function srDirOf(slot,type,side){
  if(!slot||!type)return'';
  if(slot.id==='knee'&&type==='Squat'&&String(side||'')==='2')return'uni';
  const d=slot.dirs.find(x=>x.types.includes(type));
  return d?d.id:'';
}
const srTypeOf=(k,v)=>mvTypes(k).includes(v)?v:((MV_TYPE_ALIAS[k]||{})[v]||'');
/* Ağrı kurallarının sözlüğündeki patern(ler) (PAIN_RULES): sırt ağrısı squat'ı kapatır, lunge'ı kapatmaz. */
function srVocab(k,type){
  if(k==='Knee Dominant')return type==='Squat'?['Squat']:['Lunge / Unilateral'];
  if(k==='Hip Dominant')return['Hinge'];
  if(k==='Upper Body Push')return['Push'];
  if(k==='Upper Body Pull')return['Pull'];
  if(k==='Core')return type==='Rotation'?['Rotation']:['Core / Brace'];
  return[];
}

/* ---- Kütüphane kartları -----------------------------------------------------
   Kategori ve tür yalnız kartın kendi etiketinden (mvLibFiling); addan tahmin yapılmaz. Ad, sadece
   bir hareketi DIŞARIDA bırakmak için okunur: patlayıcı, baş üstü, barbell. */
function srCards(cards){
  const out=[],untyped={};
  (cards||[]).forEach(it=>{
    const name=String((it&&it.name)||'').trim();
    if(!name||!it.id||exLib(it)==='ball')return;
    const f=mvLibFiling(it),slot=f&&srSlotOf(f.k);
    if(!slot||SR_NOT_STRENGTH.includes(f.t))return;
    if(!f.t){untyped[slot.id]=(untyped[slot.id]||0)+1;return;}
    const n=liftNorm(name),cls=atpClassify({name},{[name.toLowerCase()]:it});
    if(cls.loading.includes('Ballistic')||cls.loading.includes('High-Velocity')||SR_EXPLOSIVE.test(phNorm(name)))return;
    const eq=[...new Set([...exMulti(it.equipment),atpEquipmentOf({name},it)].filter(Boolean))];
    /* Taraf: kartın "Taraf" seçimi, eski Movement Pattern alanı ya da türün kendisi. */
    const lat=it.liftSide==='2'||['Unilateral','Lunges','Step-Up'].includes(it.pattern)?'uni'
      :slot.id==='knee'&&f.t!=='Squat'?'uni':it.liftSide==='1'||it.pattern==='Bilateral'||f.t==='Squat'?'bi':'';
    const ovh=it.overhead===true||f.t==='Overhead Carry'||/overhead|bas ustu|\bohp\b|military press|handstand/.test(n)?'yes'
      :it.overhead===false?'no':'';
    const lv=DIFFICULTIES.indexOf(it.difficulty)+1;
    out.push({id:String(it.id),name,n,it,slot:slot.id,k:slot.k,t:f.t,d:f.d,dir:srDirOf(slot,f.t,it.liftSide),
      lat,latName:cls.laterality==='Unilateral'?'uni':'',ovh,eq,level:lv||null,contra:exContraOf(it),
      vocab:[...new Set([...srVocab(slot.k,f.t),...(it.movePattern?[it.movePattern]:[]),...(ovh==='yes'?['Push']:[])])]});
  });
  /* Kart sırası sonucu değiştirmesin: her şey sabit kimlik sırasından başlar. */
  out.sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
  const names={};out.forEach(c=>{names[c.n]=(names[c.n]||0)+1;});
  out.forEach(c=>{c.unique=names[c.n]===1;});
  return{list:out,untyped};
}

/* ---- Geçmiş -------------------------------------------------------------------
   Takvimdeki S&C seanslarının kuvvet satırları, eskiden yeniye. Her satırın kanıtı:
     log      set kaydı var → kayıtlı set sayısı yapılmıştır, kalanı "kayıt yok" (yapılmadı değil)
     rpe      set kaydı yok, sporcu seansa RPE vermiş → programdaki setler, "programa göre"
     unknown  ikisi de yok → yön programdan okunur, haftalık açık hesabına girmez */
function srHistory(ath,from,to,cards){
  const byName={};(cards||[]).forEach(c=>{if(c.unique)byName[c.n]=c;});
  const out=[];
  Object.keys((ath&&ath.days)||{}).filter(dk=>/^\d{4}-\d{2}-\d{2}$/.test(dk)&&(!from||dk>=from)&&dk<=to).sort().forEach(date=>{
    const logs=((ath.liftLog)||[]).filter(e=>e&&e.date===date).flatMap(e=>(e.ex||[]).map(x=>({k:x.k,n:liftNorm(x.n),sets:(x.s||[]).length,used:false})));
    const rpe=athDayRPEOf(ath,date,['sc'])!=null;
    ((ath.days[date]||{}).sessions||[]).map((s,si)=>({s,si})).filter(x=>x.s&&!sesKind(x.s))
      .sort((a,b)=>String(a.s.time||'').localeCompare(String(b.s.time||''))||a.si-b.si)
      .forEach(({s,si})=>{
        const rows=[];let any=false,logged=false,untagged=0;
        (s.blocks||[]).forEach((b,bi)=>{
          if(!b||b.removed||blkKind(b)==='ball')return;
          (b.exercises||[]).forEach((x,ei)=>{
            const name=String((x&&x.name)||'').trim();
            if(!name||x.removed)return;
            any=true;
            const n=liftNorm(name);
            const hit=logs.find(l=>!l.used&&l.n===n&&l.k===`${si}.${bi}.${ei}`)||logs.find(l=>!l.used&&l.n===n);
            if(hit){hit.used=true;logged=true;}
            const ph=exPhase(x);
            if(x.noPat||srWarmBlock(b.name)||ph==='hazirlik'||srWarmPhase(blkPhaseLbl(ph,b)))return;
            const card=byName[n];
            const tag=String(x.pattern||'').trim(),k=tag||(card?card.k:'');
            if(!k){untagged++;return;}
            const slot=srSlotOf(k);
            if(!slot)return;
            const t=srTypeOf(k,x.plane)||(card&&card.k===k?card.t:'');
            if(SR_NOT_STRENGTH.includes(t))return;
            const ss=/^[A-F]$/i.test(String(x.superset||'').trim())?String(x.superset).trim().toUpperCase():'';
            rows.push({n,name,ss,group:ss&&`${bi}|${ph}|${ss}`,slot:slot.id,k,t,dir:srDirOf(slot,t,x.liftSide||(card&&card.it.liftSide)),planned:srNum(x.sets),hit,row:x});
          });
        });
        const evidence=logged?'log':rpe?'rpe':'unknown';
        rows.forEach(r=>{
          const done=evidence==='log'?(r.hit?r.hit.sets:0):evidence==='rpe'?r.planned:0;
          r.done=done;r.missing=evidence==='rpe'?(r.planned?0:1):Math.max(r.planned?0:1,r.planned-done);
          if(evidence==='log'&&r.hit)r.missing=Math.max(0,r.planned-done);
          r.evidence=evidence==='log'&&!r.hit?'unknown':evidence;
          delete r.hit;
        });
        out.push({date,si,name:s.name||'',evidence,rows,untagged,empty:!any});
      });
  });
  return out;
}

/* ---- Güvenlik kapısı -----------------------------------------------------------
   Koçun tabloya yazdığı paterni açan kural (diCoachOpenSet) burada geçerli DEĞİL: öneri kendi
   kendine kapı açamaz. Kapı neden kapandığını hep söyler; koç hareketi elle yine yazabilir. */
const srChestText=s=>/gog(us|s)|chest|kalp|kalb/.test(phNorm(s));
/* Göğüs bildirimi. Bugünün anketi; yoksa dünkü; bugünkü varken dünkü yalnız "Fazla" ise sürer.
   `names`: göğüsten başka hangi gövde bölgeleri işaretli (kaburga, karın) ve şiddetleri. */
function srChest(ath,ref){
  const{today:t,yesterday:y}=painCheckinsFor(ath,ref);
  for(const[w,carry]of[[t,false],[y,!!t]]){
    if(!w)continue;
    const map=(w.painMap&&typeof w.painMap==='object'?w.painMap:parsePainMap(w.areaOfPain))||{};
    const chest=Object.keys(map).filter(r=>srChestText(r)&&(!carry||painCarries(Number(map[r])||0)));
    const text=!carry&&srChestText(painFreeText(w.areaOfPain));
    const trunk=Object.keys(map).filter(r=>!srChestText(r)&&(painTagsFromMap({[r]:1})||{}).trunk);
    /* Etiket "gövde" diyor ama hangi bölge olduğu yazmıyor: göğüs olmadığı söylenemez. */
    const unclear=!carry&&!chest.length&&!text&&!trunk.length&&w.pain&&typeof w.pain==='object'&&w.pain.trunk!=null;
    if(chest.length||text||unclear)return{date:w.date,unclear:!!unclear,other:Math.max(-1,...trunk.map(r=>Number(map[r])||0))};
  }
  return null;
}
/* Yetkili personelin değerlendirme notu: `ath.chestReview={result:'muscular',date,until}`. Bitiş
   tarihi yazılmamışsa yalnız değerlendirildiği gün geçerlidir. */
const srChestCleared=(ath,ref)=>{const r=ath&&ath.chestReview;
  return!!(r&&r.result==='muscular'&&r.date&&r.date<=ref&&ref<=(r.until||r.date));};

function srGate(ath,ref,bundle){
  const g={stop:null,closed:{},regions:new Set(),notes:[],restrictions:diRestrictions(bundle,null)};
  const close=(vocab,why)=>vocab.forEach(p=>{(g.closed[p]=g.closed[p]||[]).push(why);});
  const chest=srChest(ath,ref),cleared=chest&&srChestCleared(ath,ref);
  if(chest&&!cleared)g.stop={code:chest.unclear?'chest_unclear':'chest',date:chest.date};
  if(cleared){close(['Push'],{code:'chest_muscular',date:chest.date});g.regions.add('trunk');}
  ((bundle&&bundle.pain&&bundle.pain.regions)||[]).forEach(r=>{
    g.regions.add(r.region);
    /* Göğüs değerlendirildiyse gövdenin geri kalanını yalnız kendi bildirimi kapatır. */
    let sev=r.severity_0_5,grade=r.severity_0_3;   // eşik 0-5'ten, ekrandaki sözcük anketin 0-3'ünden
    if(cleared&&r.region==='trunk'&&!r.standing){if(chest.other<0)return;grade=chest.other;sev=diPain5(grade);}
    if(r.standing)close(r.loads_patterns,{code:'standing',region:r.region});
    else if(!sev)close(r.loads_patterns,{code:'pain_ungraded',region:r.region});
    else if(sev>=DI_PAIN_BLOCK)close(r.loads_patterns,{code:'pain',region:r.region,sev,grade});
    else g.notes.push({code:'pain_mild',region:r.region,sev,grade,vocab:r.loads_patterns});
  });
  /* Aktif sakatlık: kısıt yazılmışsa sözcükleri taranır (aşağıda, kart kart). Yazılmamışsa bilinmiyordur:
     bölgenin yüklendiği paternler kapanır; bölge de yoksa hiçbir şey uygun sayılamaz. */
  ((bundle&&bundle.injury&&bundle.injury.active)||[]).forEach(i=>{
    if(i.rtp_stage&&['Full training','Competition'].includes(i.rtp_stage[1]))return;
    const where=String(i.region||'').trim();
    const tags=Object.keys(painTagsFromMap({[where]:1})||{});
    tags.forEach(t=>g.regions.add(t));
    if(String(i.restrictions||'').trim())return;
    if(!where)g.stop=g.stop||{code:'injury_unknown'};
    else if(tags.length)tags.forEach(t=>close((PAIN_RULES[t]||{}).hit||[],{code:'injury',where}));
    else g.notes.push({code:'injury_unmapped',where});
  });
  return g;
}

/* ---- Atletik Profil: öncelik ve kısıtlar ---- */
/* Kuvvet seansını ilgilendirmeyen kısıtlar; gerisi ya uygulanır ya da "siz bakın" diye listelenir. */
const SR_CON_OTHER=['no_max_sprint','submax_sprint','limited_accel','no_jumping','no_high_impact_jump','limited_jumping',
  'low_impact_only','limit_high_impact','no_contact','limited_contact'];
const SR_CON_APPLIED=['no_overhead','no_barbell','no_machine','no_cable','no_heavy_load','no_bilateral_load','no_unilateral_load',
  'prefer_unilateral','prefer_dumbbell'];
function srProfile(ath){
  const p=atpRead(ath),hard=new Set(p.constraints.hard.map(c=>c.id)),soft=new Set(p.constraints.soft.map(c=>c.id));
  const high=id=>(p.qualities[id]||{}).priority==='high';
  return{hard,uni:high('unilateral_strength')||soft.has('prefer_unilateral'),dumbbell:soft.has('prefer_dumbbell'),
    slotHigh:s=>!!s.pri&&high(s.pri),
    manual:[...p.constraints.hard,...p.constraints.soft].filter(c=>!SR_CON_OTHER.includes(c.id)&&!SR_CON_APPLIED.includes(c.id))
      .map(c=>({code:'manual',con:c,text:String(c.note||c.value||'').trim()}))};
}

/* Kart ekipmanının salon envanterindeki karşılığı (580 → DI_EQUIPMENT). */
const SR_KIT={'Barbell':'barbell','Trap Bar':'trapbar','Dumbbell':'dumbbell','Cable':'cable','Machine':'machine','Band':'bands',
  'Mini Band':'bands','Sled':'sled','Medicine Ball':'medball','Box':'plyobox'};
/* Bir kart bugün önerilebilir mi: {out} çıkar (nedeniyle), {review} bilgi eksik olduğu için
   önerilmez ama "incelemeye ayrıldı"ya düşer, {notes} önerilir ve not taşır. */
function srScreen(c,cx){
  const{gate,prof,kit,tier,draft}=cx,notes=[];
  if(draft.has(c.n))return{out:{code:'in_draft'}};
  const shut=c.vocab.map(v=>gate.closed[v]).find(Boolean);
  if(shut)return{out:shut[0]};
  const region=c.contra.find(r=>gate.regions.has(r));
  if(region)return{out:{code:'contra',region}};
  const hit=gate.restrictions.find(r=>diRestrictionHits(c.name,r).length);
  if(hit)return{out:{code:'injury_text',text:hit.metin}};
  const H=id=>prof.hard.has(id);
  if(H('no_overhead')){
    if(c.ovh==='yes')return{out:{code:'con',id:'no_overhead'}};
    if(!c.ovh)return{review:{code:'no_mark',id:'no_overhead'}};
  }
  for(const[id,eq]of[['no_barbell','Barbell'],['no_machine','Machine'],['no_cable','Cable']])if(H(id)){
    if(c.eq.includes(eq))return{out:{code:'con',id}};
    if(!c.eq.length)return{review:{code:'no_mark',id}};
  }
  /* Taraf yasağı yüklenen kaldırışlar içindir; core'da taraf bilgisi aranmaz. */
  if(c.slot!=='core')for(const[id,side]of[['no_unilateral_load','uni'],['no_bilateral_load','bi']])if(H(id)){
    const lat=c.lat||c.latName;
    if(lat===side)return{out:{code:'con',id}};
    if(!lat)return{review:{code:'no_mark',id}};
  }
  /* Salon envanteri boşsa ekipman sınırı yoktur. Envanterin tanımadığı bir alet (kettlebell, TRX)
     listede yazmıyorsa çıkarılmaz, not düşülür. */
  if(kit.length)for(const e of c.eq){
    if(e==='Bodyweight'||kit.some(r=>r.id===SR_KIT[e]||liftNorm(r.label).includes(liftNorm(e))))continue;
    if(SR_KIT[e])return{out:{code:'kit',eq:e}};
    notes.push({code:'kit_unlisted',eq:e});
  }
  if(tier&&c.level>tier)return{out:{code:'level',level:c.level,tier}};
  gate.notes.filter(x=>x.code==='pain_mild'&&c.vocab.some(v=>x.vocab.includes(v))).forEach(x=>notes.push({code:'pain_mild',region:x.region,sev:x.sev,grade:x.grade}));
  if(!c.eq.length)notes.push({code:'no_equipment'});
  if(!c.level)notes.push({code:'no_level'});
  return{notes};
}

/* Adı tek olan kart geçmişte adıyla bulunur; aynı adlı iki kart varsa kategori ve tür de tutmalı. */
const srSame=(c,r)=>r.n===c.n&&(c.unique||(r.k===c.k&&r.t===c.t));

/* Hareketin yapıldığı günün ertesinde, o gün olmayan ve bu hareketin yüklediği bir bölgede ağrı yazılmış
   mı? Neden-sonuç iddiası değildir; eşit adaylar arasında yazılmamış olan öne geçer. */
function srPainAfter(ath,c,dates){
  const on=d=>{const ws=((ath.wellness)||[]).filter(w=>w&&w.date===d),w=ws[ws.length-1];
    return w?{...(painTagsFromMap(w.painMap&&typeof w.painMap==='object'?w.painMap:null)||{}),...(w.pain&&typeof w.pain==='object'?w.pain:{})}:null;};
  for(const d of dates){
    const next=on(srShift(d,1));if(!next)continue;
    const same=on(d)||{};
    const region=Object.keys(next).sort().find(t=>Number(next[t])>0&&!(Number(same[t])>0)&&((PAIN_RULES[t]||{}).hit||[]).some(v=>c.vocab.includes(v)));
    if(region)return{date:srShift(d,1),region};
  }
  return null;
}

/* ---- Doz -----------------------------------------------------------------------
   Sporcunun bu hareketteki son dozu; yoksa takımın penceredeki en sık dozu (kilosuz: başkasının kilosu
   bu sporcunun değildir); o da yoksa boş. Sınırı aşan doz kırpılmaz, sığmadığı söylenir. */
const SR_DOSE=['sets','reps','duration','load','tempo','rest','rpe'];
const srDoseOf=row=>{const o={};SR_DOSE.forEach(k=>{o[k]=String((row&&row[k])||'').trim();});return o;};
function srDose(c,cx){
  let d=null;
  const mine=[...cx.hist].reverse().map(s=>({s,r:s.rows.find(r=>srSame(c,r)&&(r.planned||String(r.row.reps||r.row.duration||'').trim()))})).find(x=>x.r);
  if(mine)d={...srDoseOf(mine.r.row),src:'own',date:mine.s.date,liftSide:mine.r.row.liftSide||'',liftImpl:mine.r.row.liftImpl||''};
  else{
    const by={};
    cx.mates().forEach(s=>s.rows.forEach(r=>{
      if(!srSame(c,r)||!r.planned)return;
      const v=srDoseOf(r.row),key=[v.sets,v.reps,v.duration].join('|');
      const e=by[key]||(by[key]={key,n:0,date:'',v});
      e.n++;if(s.date>e.date||(s.date===e.date&&JSON.stringify(v)<JSON.stringify(e.v))){e.date=s.date;e.v=v;}
    }));
    const top=Object.values(by).sort((a,b)=>b.n-a.n||(a.date<b.date?1:a.date>b.date?-1:0)||(a.key<b.key?-1:1))[0];
    if(top)d={...top.v,load:'',src:'team',date:top.date,n:top.n};
  }
  if(!d)return{src:'none',issues:[]};
  const issues=[],cap=diTierCaps(cx.tier),sets=srMaxSets(d.sets);
  if(cap&&sets>cap.max_sets)issues.push({code:'over_tier',cap:cap.max_sets,sets});
  if(cx.prof.hard.has('no_heavy_load')&&atpClassify({name:c.name,pattern:c.k,plane:c.t,...d},{[c.name.toLowerCase()]:c.it}).loading.includes('Heavy Loading'))
    issues.push({code:'heavy'});
  const t=cx.week(c.slot,c.dir);
  /* Üst sınırda kaydı olmayan set yapılmış sayılır: bilinmeyen yüzünden sınır aşılmasın. */
  if(t&&t.max!=null&&sets+t.known+t.missing>t.max)issues.push({code:'over_max',max:t.max,sets,missing:t.missing});
  return{...d,issues};
}

/* Önerinin tabloya yazılacak satırı. Sınırı aşan set, yasağa uymayan ağır doz BOŞ yazılır: koç girer. */
function srRowOf(c,dose){
  const has=code=>dose.issues.some(i=>i.code===code),heavy=has('heavy'),over=has('over_tier')||has('over_max');
  const o={id:mvCat(c.k).id,exercise:c.name,type:[c.t],direction:c.d?[c.d]:[],superset:'',
    link:safeURL(c.it.videoUrl)||'',image:exPicture(c.it)||videoThumb(c.it.videoData||c.it.videoUrl)||''};
  SR_DOSE.forEach(k=>{o[k]=(heavy&&k!=='tempo'&&k!=='rest')||(over&&k==='sets')?'':dose[k]||'';});
  if(dose.liftSide)o.liftSide=dose.liftSide;
  if(dose.liftImpl)o.liftImpl=dose.liftImpl;
  return o;
}

/* ---- Egzersiz ---- */
function srPick(slot,dir,cx,only){
  const inDir=cx.cards.filter(c=>c.slot===slot.id&&c.dir===dir.id&&(!only||c.t===only));
  const ok=[],out=[],review=[];
  inDir.forEach(c=>{const r=srScreen(c,cx);
    if(r.out)out.push({c,why:r.out});else if(r.review)review.push({name:c.name,why:r.review});else ok.push({c,notes:r.notes});});
  const from=srShift(cx.date,-SR_CFG.window);
  /* Bu yönün pencere içindeki son seansı: blok devamlılığı oradan okunur. */
  const last=[...cx.hist].reverse().find(s=>s.rows.some(r=>r.slot===slot.id&&r.dir===dir.id));
  const list=ok.map(({c,notes})=>{
    const days=[...new Set(cx.hist.filter(s=>s.rows.some(r=>srSame(c,r))).map(s=>s.date))];
    const recent=days.filter(d=>d>=from);
    const cont=!!(last&&last.date>=from&&recent.length<SR_CFG.repeat&&last.rows.some(r=>r.slot===slot.id&&r.dir===dir.id&&srSame(c,r)));
    return{c,notes,times:recent.length,last:days[days.length-1]||'',cont,after:srPainAfter(cx.ath,c,recent)};
  });
  const rank=x=>[cx.prof.uni&&x.c.lat!=='uni'?1:0,cx.prof.dumbbell&&!x.c.eq.includes('Dumbbell')?1:0,x.cont?0:1,x.after?1:0,x.last?0:1,x.last,x.c.id];
  list.sort((a,b)=>{const p=rank(a),q=rank(b);for(let i=0;i<p.length;i++)if(p[i]!==q[i])return p[i]<q[i]?-1:1;return 0;});
  const picks=[];
  list.forEach(x=>{
    if(picks.length>SR_CFG.alternatives||picks.some(p=>p.n===x.c.n))return;
    const why=cx.prof.uni&&x.c.lat==='uni'?{code:'pri_uni'}:x.cont?{code:'continue',times:x.times,of:SR_CFG.repeat,date:x.last}
      :x.last?{code:'known',date:x.last}:{code:'new'};
    if(x.after)x.notes.push({code:'pain_after',region:x.after.region,date:x.after.date});
    const dose=srDose(x.c,cx);
    picks.push({id:x.c.id,name:x.c.name,n:x.c.n,k:x.c.k,type:x.c.t,dir:x.c.dir,why,notes:x.notes,dose,row:srRowOf(x.c,dose)});
  });
  return{picks,out,review,total:inDir.length};
}

/* ---- Haftalık hedef ----------------------------------------------------------------
   Koçun girdiği set sayıları: `team.weekTargets` ve sporcuda onu geçersiz kılan `ath.weekTargets`,
   {'push|v':{sets,max}}. Boş = tanımlı değil; 0 = bu yön istenmiyor. Hazır sayı yoktur. Sporcuya hedef
   yazıldıysa o satır bütünüyle onundur; yalnız üst sınır yazıldıysa hedef takımdan gelir. */
const srTargetNum=v=>{const s=String(v==null?'':v).trim();return/^\d{1,2}$/.test(s)?Number(s):null;};
const srTargetKeys=()=>SR_SLOTS.flatMap(s=>s.dirs.map(d=>s.id+'|'+d.id));
function srTargets(team,ath){
  const T=(team&&team.weekTargets)||{},A=(ath&&ath.weekTargets)||{},out={};
  srTargetKeys().forEach(k=>{
    const t=T[k]||{},a=A[k]||{},as=srTargetNum(a.sets),am=srTargetNum(a.max),own=as!=null;
    const sets=own?as:srTargetNum(t.sets),max=own||am!=null?am:srTargetNum(t.max);
    if(sets!=null||max!=null)out[k]={sets,max,own:own||am!=null};
  });
  return out;
}
/* Bir kutunun yazılmış hâliyle yeni eşleme; ikisi de boş kalan satır silinir. */
function srSetTarget(raw,key,field,value){
  if(!srTargetKeys().includes(key)||(field!=='sets'&&field!=='max'))return raw||{};
  const row={...((raw||{})[key]||{})},n=srTargetNum(value),next={...(raw||{})};
  if(n==null)delete row[field];else row[field]=n;
  if(Object.keys(row).length)next[key]=row;else delete next[key];
  return next;
}
/* Taslağın ısınma dışındaki satırları. Egzersizi yazılmış satır paterni doldurur; yalnız kategorisi (ve
   türü) seçilmiş boş satır, koçun o paterni o yönde istediğini söyler. */
function srDraftRows(patterns,phases){
  const warm=srWarmIds(phases);
  return diMovePatterns(patterns).filter(r=>!warm.has(r.phase)).map(r=>{
    const k=(diMoveRow(r.id)||{}).k||'',slot=srSlotOf(k),t=(r.type&&r.type[0])||'';
    return{slot:slot&&slot.id,phase:r.phase,t,dir:srDirOf(slot,t,r.liftSide),name:String(r.exercise||'').trim(),sets:srNum(r.sets)};
  }).filter(r=>r.slot);
}
/* Haftanın (pazartesi–pazar) setleri, yön başına: yapılan, kaydı olmayan, bugünün taslağındaki ve
   sonraki günlere yazılmış. `have`: motorun elindeki kart listesi ve geçmiş. */
function srWeekCount({ath,date,patterns,phases,cards},have){
  const monday=fmt(sow(parseD(date))),sunday=srShift(monday,6),list=have?have.list:srCards(cards).list;
  const past=have?have.hist.filter(s=>s.date>=monday):srHistory(ath,monday,srShift(date,-1),list);
  const later=date<sunday?srHistory(ath,srShift(date,1),sunday,list):[],rows=srDraftRows(patterns,phases);
  const sum=(ss,slot,dir,f)=>ss.flatMap(s=>s.rows).filter(r=>r.slot===slot&&r.dir===dir).reduce((n,r)=>n+f(r),0);
  const of=(slot,dir)=>{
    const c={done:sum(past,slot,dir,r=>r.done),missing:sum(past,slot,dir,r=>r.missing),later:sum(later,slot,dir,r=>r.planned),
      draft:rows.filter(r=>r.slot===slot&&r.dir===dir&&r.name).reduce((n,r)=>n+r.sets,0)};
    return{...c,known:c.done+c.draft+c.later};
  };
  return{monday,sunday,of};
}
/* Yönün hedefe göre durumu. Kaydı olmayan set varken açık yazılmaz (null); hedef bilinen setlerle
   dolduysa yine doludur. Üst sınır hedeften küçükse üst sınırda durur. */
function srWeekState(c,t){
  if(!t||(t.sets==null&&t.max==null))return null;
  const target=t.sets==null?null:t.sets,max=t.max==null?null:t.max,left=target==null?null:target-c.known;
  const full=left!=null&&left<=0?(target?'target':'zero'):max!=null&&c.known>=max?'max':'';
  return{...c,target,max,full,gap:full||left==null?0:c.missing?null:left};
}

/* ---- Yön -------------------------------------------------------------------------
   Sıra: koç önceliği (tek taraflı) → haftalık açık oranı (hedefi olan yönler; hedefsiz yön açık
   sayılmaz; hedefli bir yönün setlerinde kayıt eksikse ölçüt atlanır) → son kuvvet seansında
   yapılmayan → en uzun süredir yapılmayan → sabit sıra. Belirleyen ölçüt `why` ile söylenir. */
function srDirs(slot,cx){
  const seen=d=>[...cx.hist].reverse().find(s=>s.rows.some(r=>r.slot===slot.id&&r.dir===d.id));
  const last=cx.last;
  const anySeen=slot.dirs.some(seen);
  const xs=slot.dirs.map((d,i)=>{
    const s=seen(d),w=cx.week(slot.id,d.id);
    return{d,i,seen:s||null,inLast:!!(last&&last.rows.some(r=>r.slot===slot.id&&r.dir===d.id)),
      week:w,full:!!(w&&w.full),pri:slot.id==='knee'&&cx.prof.uni?(d.id==='uni'?0:1):0};
  });
  const open=xs.filter(x=>!x.full);
  const aimed=x=>!!(x.week&&x.week.target),blind=open.filter(x=>aimed(x)&&x.week.gap==null);
  const useGap=open.some(aimed)&&!blind.length;
  const never=slot.knownFirst&&anySeen?'9999':'';
  const keys=[['pri',x=>x.pri],['gap',x=>useGap&&aimed(x)?-x.week.gap/x.week.target:0],['last',x=>x.inLast?1:0],['longest',x=>x.seen?x.seen.date:never],['order',x=>x.i]];
  const cmp=(a,b)=>{for(const[,f]of keys){const p=f(a),q=f(b);if(p!==q)return p<q?-1:1;}return 0;};
  open.sort(cmp);
  return{open,full:xs.filter(x=>x.full),missing:blind.reduce((n,x)=>n+x.week.missing,0),
    /* `x` neden `y`'den önce: ayrıldıkları ilk ölçüt. */
    why:(x,y)=>{
      if(!anySeen&&!x.pri&&!(y&&y.pri))return{code:'no_history'};
      if(!y)return{code:'only'};
      const k=keys.find(([,f])=>f(x)!==f(y))[0];
      if(k==='pri')return{code:'pri_uni'};
      if(k==='gap')return{code:'gap',gap:x.week.gap,target:x.week.target};
      if(k==='last')return{code:'last',date:last.date,evidence:last.evidence,dir:y.d.id};
      if(k==='longest')return x.seen?{code:'longest',date:x.seen.date}:{code:'never',dir:y.d.id,date:y.seen.date};
      return{code:'order'};
    }};
}

/* ---- Tabloya ekleme ve geri alma ------------------------------------------------
   Taslağın ({patterns,phases}) yeni hâlini döndürürler; null = yapılacak bir şey yok. Aynı öneri iki
   kez girmez, dolu paterne ikinci satır açılmaz, başka satıra dokunulmaz. */
const srWarmIds=phases=>new Set(diMovePhases(phases).filter(p=>p.preset==='prep'||(!p.preset&&srWarmPhase(p.name))).map(p=>p.id));
/* Kuvvet satırının gireceği faz: hazır "Ana Bölüm"; yoksa adı kuvvet diyen, yoksa ısınma ve soğuma
   olmayan ilk faz. Faz hiç açılmamışsa tablo tek bölümdür. Yalnız ısınma / soğuma varsa Ana Bölüm açılır. */
const srCoolPhase=nm=>/soguma|cool|tamamlayici|complement|finish/.test(phNorm(nm));
function srMainPhase(raw){
  const phases=diMovePhases(raw);
  if(!phases.length)return{id:'',phases};
  const work=phases.filter(p=>p.preset?p.preset==='main':!srWarmPhase(p.name)&&!srCoolPhase(p.name));
  const hit=work.find(p=>p.preset==='main')||work.find(p=>/kuvvet|strength/.test(phNorm(p.name)))||work[0];
  if(hit)return{id:hit.id,phases};
  if(phases.length>=6)return{id:'',phases};
  const np={id:'ph_main',name:'',preset:'main'},i=phases.findIndex(p=>p.preset==='cool');
  while(phases.some(p=>p.id===np.id))np.id+='_';
  return{id:np.id,phases:i<0?[...phases,np]:[...phases.slice(0,i),np,...phases.slice(i)]};
}
/* Satırın koçun değiştirebileceği hâli; eklendiği andakiyle karşılaştırılır. */
const srRowSig=r=>[r.exercise,...SR_DOSE.map(k=>r[k]),r.superset,r.note,r.alt&&r.alt.name,r.liftSide,r.liftImpl].map(v=>String(v||'').trim()).join('|').slice(0,900);
function srPut(instr,pick){
  const list=diMovePatterns(instr&&instr.patterns),warm=srWarmIds(instr&&instr.phases),row=pick.row;
  if(list.some(r=>r.rec&&r.rec.id===pick.rec))return null;
  const named=r=>!!String(r.exercise||'').trim();
  const mine=list.filter(r=>r.id===row.id&&!warm.has(r.phase));
  const blank=mine.find(r=>!named(r)&&(!(r.type||[])[0]||r.type[0]===row.type[0]));
  if(!blank&&mine.some(named))return null;
  const seal=(r,put)=>{const c=diMovePatterns([r])[0];return{...c,rec:{id:pick.rec,card:pick.id,was:srRowSig(c),...(put?{put}:{})}};};
  if(blank){
    /* Koçun açtığı boş satır yerinde dolar. Dozdan bir kutuyu bile yazmışsa doz onundur, karıştırılmaz. */
    const own=SR_DOSE.some(k=>String(blank[k]||'').trim());
    const put=Object.keys(row).filter(k=>k!=='id'&&!(own&&(SR_DOSE.includes(k)||k==='liftSide'||k==='liftImpl'))
      &&!String(blank[k]||'').trim()&&String(row[k]||'').trim());
    const next={...blank};put.forEach(k=>{next[k]=row[k];});
    return{patterns:diMovePatterns(list.map(r=>r===blank?seal(next,put):r)),phases:diMovePhases(instr&&instr.phases)};
  }
  const ph=srMainPhase(instr&&instr.phases);
  return{patterns:diMovePatterns([...list,seal({...row,phase:ph.id})]),phases:ph.phases};
}
function srTake(instr,recId){
  const list=diMovePatterns(instr&&instr.patterns),r=list.find(x=>x.rec&&x.rec.id===recId);
  if(!r)return null;
  let next=list.filter(x=>x!==r);
  if(r.rec.put){
    const{rec,...back}=r;
    rec.put.forEach(k=>{if(k in back)back[k]=Array.isArray(back[k])?[]:'';});
    next=list.map(x=>x===r?back:x);
  }
  return{patterns:diMovePatterns(next),phases:diMovePhases(instr&&instr.phases)};
}
/* Tablodaki öneriden gelmiş satırlar; `changed`: koç eklendikten sonra elle değiştirdi. */
const srAdded=patterns=>diMovePatterns(patterns).filter(r=>r.rec).map(r=>({id:r.rec.id,card:r.rec.card,name:r.exercise.trim(),
  slot:(srSlotOf((diMoveRow(r.id)||{}).k)||{}).id||'',row:r,changed:srRowSig(r)!==r.rec.was}));
/* O satırlar BUGÜNKÜ bilgiyle yeniden kapıdan geçer: {öneri kimliği:{why,survey}}. `why` doluysa hareket
   artık önerilmezdi (yeni ağrı, yeni kısıt); satır silinmez, işaret alır. Koçun yerine başka hareket
   yazdığı satır onundur, denetlenmez. */
function strengthRecheck({ath,date,patterns,cards,setup,bundle}){
  const rows=srAdded(patterns),out={};
  if(!rows.length)return out;
  const gate=srGate(ath,date,bundle),list=srCards(cards).list;
  const cx={gate,prof:srProfile(ath),kit:eqAvailable(setup),tier:(bundle&&bundle.tier&&bundle.tier.gecerli)||null,draft:new Set()};
  const survey=!painCheckinsFor(ath,date).today;
  rows.forEach(r=>{
    const same=r.row.rec.was.split('|')[0]===r.name;
    if(!same)return;
    const c=list.find(x=>x.id===r.card),s=c&&!gate.stop?srScreen(c,cx):null;
    out[r.id]={why:gate.stop||(s&&(s.out||s.review))||null,survey};
  });
  return out;
}

/* ---- Seans uygun mu ---- */
function srSession(session){
  const s=session||{};
  if(s.kind&&s.kind!=='sc')return'hidden';
  const f=s.focus||[];
  if(f.includes('Strength'))return'ok';
  return!f.length&&/kuvvet|strength/.test(phNorm(s.name))?'focus':'other';
}
/* Açık seans kuvvet değilken gösterilecek kuvvet seansı: aynı günün, yoksa sonraki `SR_CFG.ahead` günün
   ilki. Takımın takvimi (kimseye atanmamış ya da bu sporcuya atanmış) ve sporcunun kendi takvimi. */
function srNextStrength(teamDays,ath,date){
  const of=(days,d,mine)=>((((days||{})[d])||{}).sessions||[]).filter(s=>s&&srSession(s)==='ok'
    &&(mine||!(s.athletes||[]).length||s.athletes.includes(ath.id)));
  for(let i=0;i<=SR_CFG.ahead;i++){
    const d=srShift(date,i),hit=[...of(teamDays,d),...of(ath&&ath.days,d,true)]
      .sort((a,b)=>String(a.time||'99')<String(b.time||'99')?-1:1)[0];
    if(hit)return{date:d,name:hit.name||'',time:hit.time||''};
  }
  return null;
}

/* THE LIST. Girdi: ath, date, session {kind,focus,name}, patterns/phases (taslak tablo), cards (kütüphane
   kartları), setup (salon), bundle (diBundle), mates (takım arkadaşları), targets (srTargets,
   isteğe bağlı: {'push|v':{sets,max}}). */
function strengthRecommend({ath,date,session,patterns,phases,cards,setup,bundle,mates,targets}){
  const status=srSession(session);
  if(status!=='ok')return{version:SR_VERSION,status,slots:[],notes:[]};
  const gate=srGate(ath,date,bundle),notes=[];
  if(!painCheckinsFor(ath,date).today)notes.push({code:'no_survey'});
  if(gate.stop)return{version:SR_VERSION,status:'stopped',stop:gate.stop,slots:[],notes};

  const lib=srCards(cards),prof=srProfile(ath),tier=(bundle&&bundle.tier&&bundle.tier.gecerli)||null;
  const hist=srHistory(ath,null,srShift(date,-1),lib.list);
  const table=diMovePatterns(patterns),rows=srDraftRows(patterns,phases);
  const draft=new Set(table.map(r=>liftNorm(r.exercise)).filter(Boolean));
  const count=srWeekCount({ath,date,patterns,phases},{list:lib.list,hist});
  const week=(slot,dir)=>{const t=(targets||{})[slot+'|'+dir];return t?srWeekState(count.of(slot,dir),t):null;};
  /* Süperset harfi: son programda bu patern başka bir ana paternle eşleştiyse aynı harf. Harf o seansta
     iki ayrı gruptaysa ya da taslakta başka bir işe ait bir satırdaysa kullanılmaz. */
  const superset=(slotId,phase)=>{
    const last=(cx.last&&cx.last.rows)||[],mine=last.find(r=>r.slot===slotId&&r.ss);
    if(!mine||last.some(r=>r.ss===mine.ss&&r.group!==mine.group))return null;
    const mates=[...new Set(last.filter(r=>r.group===mine.group&&r.slot!==slotId).map(r=>r.slot))];
    if(!mates.length||table.some(r=>r.superset===mine.ss&&r.phase===phase
      &&!mates.includes((srSlotOf((diMoveRow(r.id)||{}).k)||{}).id)))return null;
    return{letter:mine.ss,with:mates};
  };
  let mateHist=null;
  const cx={ath,date,cards:lib.list,hist,gate,prof,tier,draft,week,kit:eqAvailable(setup),
    last:[...hist].reverse().find(s=>s.rows.some(r=>r.slot!=='core'))||null,
    mates:()=>mateHist||(mateHist=(mates||[]).filter(a=>a&&a.id!==ath.id)
      .flatMap(a=>srHistory(a,srShift(date,-SR_CFG.window),srShift(date,-1),lib.list)))};

  const slots=SR_SLOTS.map((slot,i)=>({slot,i,high:prof.slotHigh(slot)})).sort((a,b)=>(b.high-a.high)||a.i-b.i).map(({slot,high})=>{
    const mine=rows.filter(r=>r.slot===slot.id),blank=mine.find(r=>!r.name),filled=mine.filter(r=>r.name);
    const o={id:slot.id,k:slot.k,high,untyped:lib.untyped[slot.id]||0,skipped:[],review:[],picks:[]};
    if(filled.length&&!blank)return{...o,state:'filled',names:filled.map(r=>r.name)};
    const D=srDirs(slot,cx);
    let order=D.open;
    if(blank&&blank.dir){
      order=[...D.open,...D.full].filter(x=>x.d.id===blank.dir);
    }else{
      D.full.forEach(x=>o.skipped.push({dir:x.d.id,why:x.week.full==='zero'?{code:'target_zero'}
        :{code:x.week.full==='max'?'max_full':'target_full',sets:x.week.known,of:x.week.full==='max'?x.week.max:x.week.target}}));
      if(D.missing)o.unsure={code:'gap_unknown',n:D.missing};
    }
    for(let j=0;j<order.length;j++){
      const x=order[j],r=srPick(slot,x.d,cx,blank&&blank.dir?blank.t:'');
      r.review.forEach(v=>o.review.push(v));
      if(r.picks.length){
        const ss=superset(slot.id,blank?blank.phase:srMainPhase(phases).id);
        return{...o,state:'pick',dir:x.d.id,week:x.week,superset:ss,
          why:blank&&blank.dir?{code:'draft_dir'}:D.why(x,order[j+1]||null),
          picks:r.picks.map(p=>({...p,rec:`${slot.id}:${p.id}`,row:{...p.row,superset:ss?ss.letter:''}}))};
      }
      /* Neden çıkmadı: en sık neden, eşitlikte adına göre. */
      const by={};r.out.forEach(v=>{const key=JSON.stringify(v.why);(by[key]=by[key]||{why:v.why,n:0}).n++;});
      const top=Object.keys(by).sort((a,b)=>by[b].n-by[a].n||(a<b?-1:1)).map(k=>by[k])[0];
      const shut=x.d.types.map(t=>srVocab(slot.k,t).map(v=>gate.closed[v]).find(Boolean));
      o.skipped.push({dir:x.d.id,why:shut.every(Boolean)?shut[0][0]:!r.total?{code:'no_card'}:top?top.why:{code:'only_review',n:r.review.length}});
    }
    return{...o,state:order.length?'none':'full'};
  });

  if(!tier)notes.push({code:'no_tier'});
  if(!Object.keys(targets||{}).length)notes.push({code:'no_targets'});
  gate.notes.filter(n=>n.code==='injury_unmapped').forEach(n=>notes.push(n));
  gate.restrictions.forEach(r=>notes.push({code:'injury_words',text:r.metin}));
  prof.manual.forEach(n=>notes.push(n));
  const untagged=hist.filter(s=>s.date>=srShift(date,-SR_CFG.window)).reduce((n,s)=>n+s.untagged,0);
  if(untagged)notes.push({code:'untagged',n:untagged});
  return{version:SR_VERSION,status:'ok',last:cx.last&&{date:cx.last.date,evidence:cx.last.evidence},slots,notes};
}
