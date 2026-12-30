/* =========================================================
   MOVEMENT TAXONOMY — Kategori · Tür · Yön
   =========================================================
   ONE list of movement categories for the whole app: the chips of the pattern table (the
   calendar's block editor and the individualization brief alike), the Kategori / Tür / Yön
   boxes on every exercise row, the exercise picker's filter, the exercise library's shelves
   and filters, and the weekly load distribution all read this table.

   Every value is stored in English (`k`) — saved sessions, library cards and the load
   distribution key off these exact strings — and shown in the app's language through the
   labels beside it. A category without a direction list has no Yön box. `id` is the slug the
   individualization brief stores its rows under.

   The two boxes are called Tür and Yön unless a category names them otherwise: the push and the
   pull read Düzlem (Plane: horizontal / vertical) and Duruş (Stance: standing, seated, supine …)
   — `typeLab` / `dirLab`, as [tr, en]. A plane is stored under its own English value
   ("Horizontal Push") and shown as Yatay / Dikey. */
const MV_DIR_GROUND=[['In Place','Yerinde','In place'],['Forward','Öne','Forward'],['Backward','Geriye','Backward'],
  ['Lateral','Yana','Lateral'],['Diagonal','Çapraz','Diagonal'],['Multi-Directional','Çok Yönlü','Multi-directional']];
const MV_PLANE_PUSH=[['Horizontal Push','Yatay','Horizontal'],['Vertical Push','Dikey','Vertical']];
const MV_PLANE_PULL=[['Horizontal Pull','Yatay','Horizontal'],['Vertical Pull','Dikey','Vertical']];
const MV_STANCE=[['Standing','Ayakta','Standing'],['Seated','Oturarak','Seated'],['Tall Kneeling','Diz Üstü','Tall Kneeling'],
  ['Half Kneeling','Tek Diz Üstü','Half Kneeling'],['Split Stance','Bölünmüş Duruş','Split Stance'],
  ['Single-Leg Stance','Tek Ayak Üzerinde','Single-Leg Stance'],['Bent-Over','Öne Eğilerek','Bent-Over'],
  ['Supine','Sırtüstü Yatarak','Supine'],['Prone','Yüzüstü Yatarak','Prone'],['Incline','Eğimli Yatarak','Incline'],
  ['Chest-Supported','Göğüs Destekli','Chest-Supported'],['Hanging','Asılı Pozisyonda','Hanging']];
const MV_CATS=[
  {k:'Knee Dominant',id:'knee_dominant',tr:'Diz Dominant',en:'Knee Dominant',color:'#3987e5',
    types:[['Squat','Squat','Squat'],['Split Squat','Split Squat','Split Squat'],['Lunge','Lunge','Lunge'],
      ['Step-up','Step-up','Step-up'],['Step-down','Step-down','Step-down']],
    dirs:MV_DIR_GROUND},
  {k:'Hip Dominant',id:'hip_dominant',tr:'Kalça Dominant',en:'Hip Dominant',color:'#199e70',
    types:[['Deadlift','Deadlift','Deadlift'],['RDL','RDL','RDL'],['Good Morning','Good Morning','Good Morning'],
      ['Hip Thrust','Hip Thrust','Hip Thrust'],['Glute Bridge','Glute Bridge','Glute Bridge'],
      ['Pull-through','Pull-through','Pull-through'],['Swing','Swing','Swing']],
    dirs:[]},
  {k:'Upper Body Push',id:'upper_push',tr:'Üst Vücut İtiş',en:'Upper Body Push',color:'#d55181',
    types:MV_PLANE_PUSH,typeLab:['Düzlem','Plane'],
    dirs:MV_STANCE,dirLab:['Duruş','Stance']},
  {k:'Upper Body Pull',id:'upper_pull',tr:'Üst Vücut Çekiş',en:'Upper Body Pull',color:'#c98500',
    types:MV_PLANE_PULL,typeLab:['Düzlem','Plane'],
    dirs:MV_STANCE,dirLab:['Duruş','Stance']},
  {k:'Core',id:'core',tr:'Core',en:'Core',color:'#8b5cf6',
    types:[['Anti-Extension','Anti-ekstansiyon','Anti-extension'],['Anti-Flexion','Anti-fleksiyon','Anti-flexion'],
      ['Anti-Rotation','Anti-rotasyon','Anti-rotation'],['Anti-Lateral Flexion','Anti-lateral fleksiyon','Anti-lateral flexion'],
      ['Flexion','Fleksiyon','Flexion'],['Extension','Ekstansiyon','Extension'],['Rotation','Rotasyon','Rotation'],
      ['Lateral Flexion','Lateral fleksiyon','Lateral flexion']],
    dirs:[]},
  {k:'Carry',id:'carry',tr:'Carry',en:'Carry',color:'#0ea5b7',
    types:[["Farmer's Carry","Farmer's Carry","Farmer's Carry"],['Suitcase Carry','Suitcase Carry','Suitcase Carry'],
      ['Front Rack Carry','Front Rack Carry','Front Rack Carry'],['Overhead Carry','Overhead Carry','Overhead Carry'],
      ['Zercher Carry','Zercher Carry','Zercher Carry']],
    dirs:[]},
  {k:'Olympic Lift',id:'olympic',tr:'Olimpik Kaldırış',en:'Olympic Lift',color:'#e5484d',
    types:[['Clean','Clean','Clean'],['Snatch','Snatch','Snatch'],['Jerk','Jerk','Jerk'],['Olympic Pull','Pull','Pull'],
      ['Technique / Assistance','Teknik / Yardımcı','Technique / Assistance']],
    dirs:[]},
  {k:'Plyometric',id:'plyometric',tr:'Pliometrik',en:'Plyometric',color:'#7cb518',
    /* Jump çift ayakla, Hop aynı ayakla, Bound bir ayaktan diğerine; Drop Jump yükseklikten inip hemen
       sıçrama, Landing yalnızca iniş. Upper Body temas sayımına girmez (677). */
    types:[['Jump','Jump','Jump'],['Hop','Hop','Hop'],['Bound','Bound','Bound'],['Drop Jump','Drop Jump','Drop Jump'],
      ['Landing','Landing','Landing'],['Upper Body','Upper Body','Upper Body']],typeLab:['Egzersiz Türü','Plyometric Type'],
    dirs:[['Vertical','Dikey','Vertical'],['Forward','Öne','Forward'],['Backward','Geriye','Backward'],
      ['Lateral','Yana','Lateral'],['Diagonal','Çapraz','Diagonal'],['Rotational','Rotasyonel','Rotational'],
      ['Multi-Directional','Çok Yönlü','Multi-directional']],dirLab:['Hareket Yönü','Movement Direction']},
  /* Multi-Directional Speed — sprint and field work filed by the quality it trains: getting up to
     speed, braking, reacting, cutting and running a curve. */
  {k:'Multi-Directional Speed',id:'mds',tr:'Çok Yönlü Hız',en:'Multi-Directional Speed',color:'#0891b2',
    types:[['Acceleration','İvmelenme','Acceleration'],['Deceleration','Yavaşlama','Deceleration'],
      ['Agility','Çeviklik','Agility'],['Change of Direction','Yön Değiştirme','Change of Direction'],
      ['Curvilinear Sprint','Kavisli Koşu','Curvilinear Sprint']],
    dirs:[]},
  {k:'Medicine Ball',id:'med_ball',tr:'Med Ball',en:'Med Ball',color:'#f08c3c',
    types:[['Chest Pass','Chest Pass','Chest Pass'],['Overhead Throw','Overhead Throw','Overhead Throw'],
      ['Rotational Throw','Rotational Throw','Rotational Throw'],['Scoop Toss','Scoop Toss','Scoop Toss'],
      ['Slam','Slam','Slam'],['Shot Put Throw','Shot Put Throw','Shot Put Throw']],
    dirs:[['Forward','Öne','Forward'],['Backward','Geriye','Backward'],['Up','Yukarı','Up'],['Down','Aşağı','Down'],
      ['Lateral','Yana','Lateral'],['Rotational','Rotasyonel','Rotational'],['Diagonal','Diyagonal','Diagonal']]},
  {k:'Full Body',id:'full_body',tr:'Tüm Vücut',en:'Full Body',color:'#9c6644',
    types:[['Squat + Press','Squat + Press','Squat + Press'],['Lunge + Press','Lunge + Press','Lunge + Press'],
      ['Hinge + Pull','Hinge + Pull','Hinge + Pull'],['Hinge + Press','Hinge + Press','Hinge + Press'],
      ['Squat + Pull','Squat + Pull','Squat + Pull'],['Pull + Press','Pull + Press','Pull + Press'],
      ['Get-up','Get-up','Get-up'],['Ground to Standing','Ground to Standing','Ground to Standing'],
      ['Complex / Flow','Complex / Flow','Complex / Flow']],
    dirs:MV_DIR_GROUND},
  {k:'Accessory',id:'accessory',tr:'Aksesuar',en:'Accessory',color:'#5c8a99',
    types:[['Shoulder','Omuz','Shoulder'],['Arm','Kol','Arm'],['Forearm / Grip','Ön Kol / Kavrama','Forearm / Grip'],
      ['Calf','Baldır','Calf'],['Tibialis','Tibialis','Tibialis'],['Hip Isolation','Kalça İzolasyonu','Hip Isolation'],
      ['Knee Extension','Diz Ekstansiyonu','Knee Extension'],['Knee Flexion','Diz Fleksiyonu','Knee Flexion'],
      ['Neck','Boyun','Neck'],['Scapula','Skapula','Scapula'],['Rotator Cuff','Rotator Cuff','Rotator Cuff'],
      ['Adductor','Adduktor','Adductor'],['Abductor','Abduktor','Abductor']],
    dirs:[]},
  /* FMS — the screen's movement patterns, so a corrective drill is filed under the pattern it
     works on (the SFMA's cervical / upper-extremity / multi-segmental patterns included). */
  {k:'FMS',id:'fms',tr:'FMS',en:'FMS',color:'#d946ef',
    types:[['Active Straight Leg Raise','Aktif Düz Bacak Kaldırma','Active Straight Leg Raise'],
      ['Cervical Patterns','Servikal Paternler','Cervical Patterns'],['Deep Squat','Derin Squat','Deep Squat'],
      ['Hurdle Step','Engel Adımı','Hurdle Step'],['Inline Lunge','Tek Hat Lunge','Inline Lunge'],
      ['Multi-Segmental Extension','Çok Segmentli Ekstansiyon','Multi-Segmental Extension'],
      ['Multi-Segmental Flexion','Çok Segmentli Fleksiyon','Multi-Segmental Flexion'],
      ['Multi-Segmental Rotation','Çok Segmentli Rotasyon','Multi-Segmental Rotation'],
      ['Rotary Stability','Rotasyonel Stabilite','Rotary Stability'],['Shoulder Mobility','Omuz Mobilitesi','Shoulder Mobility'],
      ['Single Leg Stance','Tek Ayak Duruşu','Single Leg Stance'],
      ['Trunk Stability Pushup','Gövde Stabilite Şınavı','Trunk Stability Pushup'],
      ['Upper Extremity Patterns','Üst Ekstremite Paternleri','Upper Extremity Patterns']],
    typeLab:['Patern','Pattern'],
    dirs:[]},
  /* Mobility — filed by the region worked on (the regions the old Mobility shelf already used, so
     a card saved under it lands here with its type intact). */
  {k:'Mobility',id:'mobility',tr:'Mobilite',en:'Mobility',color:'#6366f1',
    types:[['Ankle','Ayak Bileği','Ankle'],['Hip','Kalça','Hip'],['Spine','Omurga','Spine'],['Shoulder','Omuz','Shoulder'],
      ['Wrist','El Bileği','Wrist'],['Neck','Boyun','Neck']],
    typeLab:['Bölge','Region'],
    dirs:[]},
  /* Motor Control — what the drill trains in the nervous system rather than the muscle: how the
     joint is held, felt and controlled. */
  {k:'Motor Control',id:'motor_control',tr:'Motor Kontrol',en:'Motor Control',color:'#b3a100',
    types:[['Breathing','Nefes','Breathing'],['Movement Quality','Hareket Kalitesi','Movement Quality'],
      ['Joint Stability','Eklem Stabilitesi','Joint Stability'],['Balance','Denge','Balance'],
      ['Proprioception','Propriosepsiyon','Proprioception'],['Landing Mechanics','İniş Mekaniği','Landing Mechanics']],
    dirs:[]},
];
const MV_KEYS=MV_CATS.map(c=>c.k);
const mvCat=k=>MV_CATS.find(c=>c.k===k)||null;
const mvCatById=id=>MV_CATS.find(c=>c.id===id)||null;
const mvCatLabel=k=>{const c=mvCat(k);return c?L(c.tr,c.en):String(k||'');};
const mvTypes=k=>{const c=mvCat(k);return c?c.types.map(t=>t[0]):[];};
const mvDirs=k=>{const c=mvCat(k);return c?c.dirs.map(t=>t[0]):[];};
/* What the category calls its two boxes, as [tr, en]. */
const mvTypeLab=k=>(mvCat(k)||{}).typeLab||['Tür','Type'];
const mvDirLab=k=>(mvCat(k)||{}).dirLab||['Yön','Direction'];
/* A type or a direction of a category, in the app's language. The same English word can
   read differently under two categories ("Diagonal" is Çapraz for a jump and Diyagonal for a
   throw), so the category is part of the question. */
const mvTerm=(k,v)=>{const c=mvCat(k);if(!c||!v)return'';
  const hit=c.types.find(t=>t[0]===v)||c.dirs.find(t=>t[0]===v);return hit?L(hit[1],hit[2]):'';};
const mvTermOr=(k,v)=>mvTerm(k,v)||(typeof exLabel==='function'?exLabel(v):v);

/* ---- Reading a type and a direction off an exercise's name -----------------
   A row whose exercise was picked or typed is filled in with what its name says, so the
   coach only answers what the name does not. Most specific first; every answer is one of
   the category's own values, and nothing is guessed where nothing matches. */
const MV_TYPE_WORDS={
  'Knee Dominant':[[/step[- ]?down/,'Step-down'],[/step[- ]?up/,'Step-up'],[/split ?squat|bulgarian|rfess|rear[- ]?foot/,'Split Squat'],
    [/lunge|hamle/,'Lunge'],[/squat|leg press|pistol|wall sit|\bsissy\b/,'Squat']],
  'Hip Dominant':[[/good ?morning/,'Good Morning'],[/hip thrust/,'Hip Thrust'],[/glute bridge|\bbridge\b/,'Glute Bridge'],
    [/pull[- ]?through/,'Pull-through'],[/\bswing\b/,'Swing'],[/\brdl\b|romanian|stiff[- ]?leg/,'RDL'],[/deadlift|\bdl\b/,'Deadlift']],
  'Upper Body Push':[[/overhead|shoulder press|military|\bohp\b|push press|\bjerk\b|z[- ]?press|arnold|handstand|pike/,'Vertical Push'],
    [/landmine/,'Vertical Push'],
    [/bench|push[- ]?up|chest|\bfly\b|floor press|incline|decline|\bdip\b|\bdb press\b/,'Horizontal Push']],
  'Upper Body Pull':[[/pull[- ]?up|chin[- ]?up|pulldown|pull ?down|\blat\b|pullover/,'Vertical Pull'],
    [/\brow\b|face ?pull|rear delt|inverted/,'Horizontal Pull']],
  'Core':[[/anti[- ]?rotation|pallof|bird ?dog|\bpress ?out\b/,'Anti-Rotation'],
    [/anti[- ]?lateral|side ?plank|copenhagen plank/,'Anti-Lateral Flexion'],
    [/anti[- ]?extension|\bplank\b|dead ?bug|ab ?wheel|roll ?out|body ?saw|\bhollow\b/,'Anti-Extension'],
    [/anti[- ]?flexion/,'Anti-Flexion'],[/side ?bend|lateral flexion/,'Lateral Flexion'],
    [/woodchop|\bchop\b|russian ?twist|\btwist\b|rotation/,'Rotation'],
    [/back ?extension|superman|reverse hyper|\bextension\b/,'Extension'],
    [/crunch|sit[- ]?up|leg raise|knee raise|\bv[- ]?up\b|toes ?to ?bar|\bflexion\b/,'Flexion']],
  'Carry':[[/farmer/,"Farmer's Carry"],[/suitcase/,'Suitcase Carry'],[/front ?rack|rack carry|goblet carry/,'Front Rack Carry'],
    [/overhead|waiter/,'Overhead Carry'],[/zercher/,'Zercher Carry']],
  'Olympic Lift':[[/\bpull\b/,'Olympic Pull'],[/snatch/,'Snatch'],[/\bjerk\b/,'Jerk'],[/clean/,'Clean'],
    [/drill|technique|teknik|complex|balance|muscle|tall|scarecrow/,'Technique / Assistance']],
  'Plyometric':[[/push[- ]?up|clap|upper|plyo push|med ?ball push/,'Upper Body'],[/drop ?jump|depth ?jump|\bdj\b/,'Drop Jump'],
    [/^(?!.*(jump|hop|bound)).*(landing|snap ?down|depth ?drop|altitude ?drop|i\u0307?niş)/,'Landing'],[/bound/,'Bound'],[/\bhop|pogo|skip/,'Hop'],
    [/jump|cmj|\bdj\b|depth|drop/,'Jump']],
  'Multi-Directional Speed':[[/curv|bend|\barc\b|circle|kavis/,'Curvilinear Sprint'],[/react|mirror|agility|çeviklik/,'Agility'],
    [/\bcod\b|change of direction|cut|shuttle|5[- ]?0[- ]?5|pro[- ]?agility|t[- ]?test|zig ?zag/,'Change of Direction'],
    [/decel|brake|stop|yavaşla/,'Deceleration'],[/accel|start|sprint|ivme/,'Acceleration']],
  'Medicine Ball':[[/scoop/,'Scoop Toss'],[/shot ?put/,'Shot Put Throw'],[/slam/,'Slam'],[/chest pass|chest throw|\bpass\b/,'Chest Pass'],
    [/rotational|side toss|\btwist\b|rotation/,'Rotational Throw'],[/overhead|backward throw|over the head/,'Overhead Throw']],
  'Full Body':[[/get[- ]?up|turkish/,'Get-up'],[/burpee|ground to stand|sprawl/,'Ground to Standing'],[/complex|flow/,'Complex / Flow'],
    [/thruster|squat.*press|wall ball/,'Squat + Press'],[/lunge.*press/,'Lunge + Press'],[/squat.*(row|pull)/,'Squat + Pull'],
    [/(deadlift|rdl|hinge|clean).*(press)/,'Hinge + Press'],[/(deadlift|rdl|hinge).*(row|pull)|renegade/,'Hinge + Pull'],
    [/(row|pull).*press|press.*(row|pull)/,'Pull + Press']],
  'Accessory':[[/external rotation|internal rotation|rotator|\bcuff\b|\ber\b/,'Rotator Cuff'],[/scap|y[- ]?t[- ]?w|\bytw\b|serratus/,'Scapula'],
    [/neck/,'Neck'],[/tibialis|tib raise|\btib\b/,'Tibialis'],[/calf|soleus/,'Calf'],[/leg extension|knee extension|tke/,'Knee Extension'],
    [/leg curl|hamstring curl|nordic|knee flexion/,'Knee Flexion'],[/adduct|copenhagen/,'Adductor'],
    [/abduct|clam|band walk|monster walk|lateral walk/,'Abductor'],[/grip|wrist|forearm|plate pinch/,'Forearm / Grip'],
    [/curl|bicep|tricep|skull|pushdown|kickback/,'Arm'],[/raise|delt|shoulder|\bfly\b/,'Shoulder'],
    [/glute|hip (ext|abd|flex)|kick ?back|fire hydrant/,'Hip Isolation']],
  'FMS':[[/straight[- ]?leg raise|\baslr\b|leg lower/,'Active Straight Leg Raise'],[/cervical|neck/,'Cervical Patterns'],
    [/deep squat|overhead squat/,'Deep Squat'],[/hurdle/,'Hurdle Step'],[/in[- ]?line lunge/,'Inline Lunge'],
    [/rotary|bird ?dog|quadruped/,'Rotary Stability'],[/trunk stability|push[- ]?up/,'Trunk Stability Pushup'],
    [/shoulder mobility|reach/,'Shoulder Mobility'],[/single[- ]?leg stance|single[- ]?leg balance/,'Single Leg Stance'],
    [/upper extremity/,'Upper Extremity Patterns']],
  'Mobility':[[/ankle|calf stretch|dorsiflexion/,'Ankle'],[/hip|90[- ]?90|pigeon|couch|hamstring|adductor|groin|frog/,'Hip'],
    [/thoracic|t[- ]?spine|spine|cat[- ]?cow|open book|lumbar|rotation/,'Spine'],[/shoulder|scap|lat stretch|pec|sleeper|wall slide/,'Shoulder'],
    [/wrist|forearm/,'Wrist'],[/neck|cervical/,'Neck']],
  'Motor Control':[[/breath|diaphragm|crocodile|90[- ]?90 breathing/,'Breathing'],[/landing|stick|drop landing|deceleration/,'Landing Mechanics'],
    [/proprioception|eyes closed|perturbation/,'Proprioception'],[/balance|single[- ]?leg stance|y[- ]?balance|star excursion/,'Balance'],
    [/posture|postural|dead ?bug|bird ?dog|neuromuscular|activation|motor control|patterning|movement quality/,'Movement Quality'],
    [/stability|stabilization|isometric hold|rhythmic/,'Joint Stability']],
};
const MV_STANCE_WORDS_PUSH=[[/half[- ]?kneeling|\bhk\b/,'Half Kneeling'],[/tall[- ]?kneeling/,'Tall Kneeling'],
  [/split[- ]?stance|staggered/,'Split Stance'],[/single[- ]?leg|1[- ]?leg|one[- ]?leg/,'Single-Leg Stance'],
  [/incline/,'Incline'],[/seated|\bsit\b/,'Seated'],[/bent[- ]?over/,'Bent-Over'],[/prone/,'Prone'],
  [/bench|floor press|supine|\bfly\b|\bdb press\b|chest press|skull|lying|decline/,'Supine'],
  [/standing|overhead|shoulder press|military|\bohp\b|push press|\bjerk\b|landmine/,'Standing']];
const MV_STANCE_WORDS_PULL=[[/half[- ]?kneeling|\bhk\b/,'Half Kneeling'],[/tall[- ]?kneeling/,'Tall Kneeling'],
  [/split[- ]?stance|staggered/,'Split Stance'],[/single[- ]?leg|1[- ]?leg|one[- ]?leg/,'Single-Leg Stance'],
  [/chest[- ]?supported|seal row|\bsupported\b/,'Chest-Supported'],[/pull[- ]?up|chin[- ]?up|\bhang|toes ?to ?bar/,'Hanging'],
  [/incline/,'Incline'],[/bent[- ]?over|\bbo\b|barbell row|pendlay|t[- ]?bar/,'Bent-Over'],
  [/seated|\bsit\b|pulldown|pull ?down|low row|cable row/,'Seated'],[/prone|\by[- ]?t[- ]?w\b|\bytw\b/,'Prone'],
  [/inverted|supine|\bring row\b|body ?weight row/,'Supine'],[/standing|face ?pull|\bpull[- ]?apart|\bstraight[- ]?arm/,'Standing']];
const MV_DIR_WORDS={
  'Knee Dominant':[[/lateral|side|cossack|skater/,'Lateral'],[/reverse|backward|rear(?![- ]?foot)/,'Backward'],[/curtsy|crossover|diagonal/,'Diagonal'],
    [/walking|forward/,'Forward'],[/clock|multi/,'Multi-Directional']],
  'Upper Body Push':MV_STANCE_WORDS_PUSH,
  'Upper Body Pull':MV_STANCE_WORDS_PULL,
  'Plyometric':[[/rotat|twist|\b(90|180|360)\b/,'Rotational'],[/lateral|skater|side/,'Lateral'],[/backward|reverse/,'Backward'],[/diagonal|zig ?zag/,'Diagonal'],
    [/broad|forward|horizontal|\bbound/,'Forward'],[/multi/,'Multi-Directional'],[/box|tuck|vertical|cmj|squat jump|depth|drop|pogo|snap ?down/,'Vertical']],
  'Medicine Ball':[[/slam/,'Down'],[/scoop|backward|overhead back/,'Backward'],[/rotational|side|twist/,'Rotational'],
    [/vertical|up/,'Up'],[/chest|shot ?put|forward/,'Forward']],
  'Full Body':[[/lateral|side/,'Lateral'],[/reverse|backward/,'Backward'],[/walking|forward/,'Forward']],
};
/* What a direction follows from its type when the name says nothing else: a slam goes down. */
const MV_DIR_FROM_TYPE={'Slam':'Down','Chest Pass':'Forward','Rotational Throw':'Rotational','Scoop Toss':'Backward','Overhead Throw':'Backward','Shot Put Throw':'Rotational'};
function mvGuessType(k,name){
  const nm=String(name||'').toLowerCase();
  if(!nm)return'';
  const ok=mvTypes(k);
  const hit=(MV_TYPE_WORDS[k]||[]).find(([re,t])=>ok.includes(t)&&re.test(nm));
  return hit?hit[1]:'';
}
function mvGuessDir(k,name,type){
  const ok=mvDirs(k);if(!ok.length)return'';
  const nm=String(name||'').toLowerCase().replace(/(uni|bi|contra|ipsi)lateral/g,'');   // "Unilateral" yana demek değil
  const hit=nm&&(MV_DIR_WORDS[k]||[]).find(([re,d])=>ok.includes(d)&&re.test(nm));
  if(hit)return hit[1];
  const d=MV_DIR_FROM_TYPE[type];
  return d&&ok.includes(d)?d:'';
}
/* Words an older version of the app stored as a row's "execution", read into the type they
   now are. Anything else that is not one of the category's types is read off the name. */
const MV_TYPE_ALIAS={
  'Upper Body Push':{Horizontal:'Horizontal Push',Vertical:'Vertical Push'},
  'Upper Body Pull':{Horizontal:'Horizontal Pull',Vertical:'Vertical Pull'},
  /* Postural Control and Neuromuscular Control were folded into one type, Movement Quality. */
  'Motor Control':{'Postural Control':'Movement Quality','Neuromuscular Control':'Movement Quality'},
};
/* The push and the pull were once filed by the direction of the arm (Horizontal / Vertical /
   Angled); that is their plane now, so only an angled press carries over — as an incline. */
const MV_DIR_RETIRED={Horizontal:'',Vertical:'',Angled:'Incline'};
const MV_DIR_RETIRED_CATS=['Upper Body Push','Upper Body Pull'];
/* Pliometrikte hareket düzlemi: kartta seçilen (mPlane), seçilmemişse yönünden çıkan. İkisi de yoksa ''. */
const MV_PLYO_PLANES=['Sagittal','Frontal','Transverse','Multiplanar'];
const MV_PLYO_PLANE_OF_DIR={Vertical:'Sagittal',Forward:'Sagittal',Backward:'Sagittal',Lateral:'Frontal',
  Rotational:'Transverse',Diagonal:'Multiplanar','Multi-Directional':'Multiplanar'};
const mvPlyoPlane=(set,dir)=>MV_PLYO_PLANES.includes(set)?set:(MV_PLYO_PLANE_OF_DIR[dir]||'');
function mvNormType(k,v,name){
  const ok=mvTypes(k);if(!ok.length)return'';
  const s=String(v||'').trim();
  if(ok.includes(s))return s;
  const al=(MV_TYPE_ALIAS[k]||{})[s];
  if(al)return al;
  return mvGuessType(k,name);
}
function mvNormDir(k,v,name,type){
  const ok=mvDirs(k);if(!ok.length)return'';
  const s=String(v||'').trim();
  if(ok.includes(s))return s;
  const al=MV_DIR_RETIRED_CATS.includes(k)?MV_DIR_RETIRED[s]:'';
  if(al&&ok.includes(al))return al;
  return mvGuessDir(k,name,type);
}
/* A library card's category — the shelf it sits on, else the category a program row last
   tagged it with — and its type and direction under that category. */
function mvLibCat(it){
  if(!it)return'';
  if(MV_KEYS.includes(it.type))return it.type;
  if(MV_KEYS.includes(it.exPattern))return it.exPattern;
  return'';
}
/* A card's Kategori · Tür · Yön (k, t, d) exactly as it is filed: '' where the card says nothing.
   Nothing is read off the name — mvLibType / mvLibDir below are the ones that guess. null without
   a category. */
function mvLibFiling(it){
  const k=mvLibCat(it);
  if(!k)return null;
  const okT=mvTypes(k);
  const t=okT.includes(it.subType)?it.subType:((MV_TYPE_ALIAS[k]||{})[it.subType]
    ||(it.exPattern===k&&okT.includes(it.exPlane)?it.exPlane:''));
  return{k,t,d:mvDirs(k).includes(it.dir)?it.dir:''};
}
function mvLibType(it,k){
  if(!it||!k)return'';
  const ok=mvTypes(k);
  if(ok.includes(it.subType))return it.subType;
  const al=(MV_TYPE_ALIAS[k]||{})[it.subType];if(al)return al;
  if(it.exPattern===k&&ok.includes(it.exPlane))return it.exPlane;
  return mvNormType(k,it.exPattern===k?it.exPlane:'',it.name);
}
function mvLibDir(it,k,type){
  if(!it||!k)return'';
  const ok=mvDirs(k);
  if(ok.includes(it.dir))return it.dir;
  return mvGuessDir(k,it.name,type||mvLibType(it,k));
}
/* A library card saved under the shelves an older version had, read into this taxonomy once
   (data migration). Only a sub-type that is set and is not one of its category's types is
   touched — a card the coach left blank stays blank — so running it again changes nothing.
   What the old value said is kept where it still means something: a Horizontal press is a
   horizontal push pressed horizontally, a plyometric filed "Lateral" jumps sideways, an
   eccentric squat keeps its contraction on the contraction field. */
const MV_OLD_DIR={'Plyometric':{Vertical:'Vertical',Horizontal:'Forward',Lateral:'Lateral','Multi-Directional':'Multi-Directional'},
  'Medicine Ball':{Vertical:'Up',Horizontal:'Forward',Rotational:'Rotational'}};
const MV_OLD_KIND={'Plyometric':{Jump:'Jump','Drop Jump':'Drop Jump',Hop:'Hop',Bound:'Bound',Landing:'Landing'},'Medicine Ball':{Slam:'Slam',Pass:'Chest Pass'}};
const MV_OLD_ACC={'Shoulder & Scapula':'Shoulder','Arms':'Arm','Forearm & Grip':'Forearm / Grip','Calf & Ankle':'Calf','Neck':'Neck',
  'Glutes':'Hip Isolation','Quadriceps':'Knee Extension','Adductors & Abductors':'Adductor'};
function mvMigrateLibCard(e){
  if(!e||typeof e!=='object')return e;
  if(MV_DIR_RETIRED_CATS.includes(e.type)&&Object.prototype.hasOwnProperty.call(MV_DIR_RETIRED,e.dir))e={...e,dir:MV_DIR_RETIRED[e.dir]};
  let type=e.type;
  const sub=String(e.subType||'').trim();
  if(sub==='Olympic Lift'&&type==='Full Body')type='Olympic Lift';
  if(!MV_KEYS.includes(type))return type===e.type?e:{...e,type};
  const ok=mvTypes(type);
  if(!sub||ok.includes(sub))return type===e.type?e:{...e,type};
  const out={...e,type};
  const nm=String(e.name||'');
  const oldDir=(MV_OLD_DIR[type]||{})[sub]||'';
  if(oldDir&&!e.dir&&mvDirs(type).includes(oldDir))out.dir=oldDir;
  if(['Concentric','Eccentric','Isometric'].includes(sub)){
    const cur=Array.isArray(e.contraction)?e.contraction:(e.contraction?[e.contraction]:[]);
    if(!cur.includes(sub))out.contraction=[...cur,sub];
  }
  out.subType=(MV_TYPE_ALIAS[type]||{})[sub]||(MV_OLD_KIND[type]||{})[e.exKind]
    ||(type==='Knee Dominant'&&({'Step-Up':'Step-up',Lunges:'Lunge'})[e.pattern])
    ||mvGuessType(type,nm)||(type==='Accessory'&&MV_OLD_ACC[sub])||'';
  return out;
}
