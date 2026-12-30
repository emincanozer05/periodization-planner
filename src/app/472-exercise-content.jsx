/* =========================================================
   EGZERSİZ İÇERİĞİ — kartın boş alanlarını adından doldurur
   =========================================================
   Kütüphanedeki her kartın Kategori, Tür, Yön, Ekipman, Zorluk, Taraf, Alet, Kas ve (pliometrikte)
   Düzlem / Temas alanları burada bulunur. Yalnızca BOŞ alan doldurulur: koçun yazdığı hiçbir değer
   değişmez. Kaynak sırası: EXC_BY_NAME (adı kuralla okunmayan kartlar) → EXC_RULES (adındaki
   kelimeler, en belirgin kural en üstte). Hiçbiri tutmazsa EXC_REST: kategorisiz kart kalmaz.

   Taraf / Alet yük hesabını etkiler (675 liftMultFor): bu yüzden yalnızca ad açıkça söylediğinde
   ya da hareketin kendisi tek seçenek bıraktığında yazılır. Aletini adının söylemediği diz / kalça
   hareketinde Alet boş ("Otomatik") kalır, programdaki yazıdan ("DBs", "2×16") okunur. */

/* [ad kalıbı, kategori, tür, yön, zorluk, kaslar] — boş yön mvGuessDir ile bulunur. */
const EXC_LEGS=['Quadriceps','Glutes'],EXC_HAM=['Hamstrings','Glutes'],EXC_CORE=['Abs & Core'],EXC_PUSH=['Chest','Triceps','Shoulders'],
  EXC_SHO=['Shoulders','Triceps'],EXC_PULL=['Upper Back','Lats','Biceps'],EXC_JUMP=['Quadriceps','Glutes','Calves'],EXC_RUN=['Hamstrings','Glutes','Calves'],
  EXC_BACK=['Upper Back','Shoulders'];
const EXC_RULES=[
  /* İki hareketi birleştirenler, parçalarından önce okunur. */
  [/rdl.*(row)|bird ?dog.*zz/,'Full Body','Hinge + Pull','In Place',3,['Hamstrings','Glutes','Upper Back']],
  [/rdl.*(press)/,'Full Body','Hinge + Press','In Place',3,['Hamstrings','Glutes','Shoulders']],
  [/(split squat|lunge|step[- ]?up).*press/,'Full Body','Lunge + Press','In Place',2,['Quadriceps','Glutes','Shoulders']],
  [/squat.*press|thruster|wall ball/,'Full Body','Squat + Press','In Place',2,['Quadriceps','Glutes','Shoulders']],
  [/get[- ]?up/,'Full Body','Get-up','In Place',3,['Full Body']],
  /* Med ball: önce fırlatışlar; topla yapılan sıçrama kendi rafında kalır. */
  [/med ?ball.*(slam).*(jump)/,'Medicine Ball','Slam','Forward',3,['Full Body']],
  [/(rainbow|rotational|pivot).*slam/,'Medicine Ball','Slam','Rotational',2,['Abs & Core','Shoulders']],
  [/slam/,'Medicine Ball','Slam','Down',1,['Abs & Core','Lats']],
  [/scoop/,'Medicine Ball','Scoop Toss','Up',2,['Glutes','Hamstrings','Abs & Core']],
  [/(rotational|step behind).*(throw|pass|toss)/,'Medicine Ball','Rotational Throw','Rotational',2,['Abs & Core','Glutes']],
  [/med ?ball.*(backward|back) throw|backward overhead/,'Medicine Ball','Overhead Throw','Backward',2,['Glutes','Hamstrings','Shoulders']],
  [/med ?ball.*overhead throw/,'Medicine Ball','Overhead Throw','Forward',2,['Lats','Abs & Core']],
  [/med ?ball.*supine|supine.*med ?ball.*pass/,'Medicine Ball','Chest Pass','Up',1,['Chest','Triceps']],
  [/med ?ball.*chest (pass|throw)/,'Medicine Ball','Chest Pass','Forward',2,['Chest','Triceps']],
  /* Hız ve saha. */
  [/curv|circle drill|\barc\b/,'Multi-Directional Speed','Curvilinear Sprint','',2,EXC_RUN],
  [/mirror|chaos|reactive|ball drop|chase|quickness|agility -|game/,'Multi-Directional Speed','Agility','',2,EXC_RUN],
  [/(hurdle|hop).*sprint.*slide|pro agility|\bcod\b|shuttle|shuffle.*(pedal|slide)|zig ?zag|t[- ]?test|hurdle shuffle/,'Multi-Directional Speed','Change of Direction','',2,EXC_RUN],
  [/deceleration|decel\b/,'Multi-Directional Speed','Deceleration','',2,['Quadriceps','Hamstrings','Glutes']],
  [/triple hurdle jump to sprint/,'Plyometric','Jump','Forward',3,EXC_JUMP],
  [/shuffle|back ?pedal/,'Multi-Directional Speed','Change of Direction','',1,['Glutes','Abductors','Quadriceps']],
  [/sprint|wicke[td] run|scissors to run|\brun\b|start\b|tempo/,'Multi-Directional Speed','Acceleration','',2,EXC_RUN],
  [/butt kick|(a|b) skip/,'Multi-Directional Speed','Acceleration','',1,['Hip Flexors','Hamstrings','Calves']],
  [/dribbling|handed pass/,'Motor Control','Balance','',2,['Glutes','Calves']],
  /* Teknik koşu ve kalça geçişleri. */
  [/hip switch|wall switch|psoas march|wall lean/,'Motor Control','Movement Quality','',1,['Hip Flexors','Glutes']],
  /* Pliometrik. */
  [/(plyo\w*|clap\w*|explosive) push[- ]?up/,'Plyometric','Upper Body','Vertical',3,['Chest','Triceps']],
  [/(drop|depth).*(to|jump).*(jump|hop)|drop to box jump/,'Plyometric','Drop Jump','',3,EXC_JUMP],
  [/lateral drop.*jump/,'Plyometric','Drop Jump','Lateral',3,EXC_JUMP],
  [/landing|box drop\b/,'Plyometric','Landing','',2,EXC_JUMP],
  [/bound/,'Plyometric','Bound','',2,EXC_JUMP],
  [/skater jump/,'Plyometric','Bound','Lateral',2,['Glutes','Quadriceps','Abductors']],
  [/(1|single|one)[- ]?leg.*jump/,'Plyometric','Hop','',3,EXC_JUMP],
  [/hop to box jump/,'Plyometric','Jump','Lateral',3,EXC_JUMP],
  [/skip/,'Plyometric','Hop','',1,EXC_JUMP],
  [/pogo|jumping rope|jump rope/,'Plyometric','Jump','',1,['Calves']],
  [/\bhops?\b/,'Plyometric','Hop','',2,EXC_JUMP],
  [/jump/,'Plyometric','Jump','',2,EXC_JUMP],
  /* Olimpik. */
  [/split jerk|\bjerk\b/,'Olympic Lift','Jerk','',3,['Shoulders','Triceps','Quadriceps']],
  [/high pull/,'Olympic Lift','Olympic Pull','',2,['Glutes','Hamstrings','Upper Back']],
  [/\bclean\b/,'Olympic Lift','Clean','',3,['Full Body']],
  [/snatch/,'Olympic Lift','Snatch','',3,['Full Body']],
  /* Taşıma. */
  [/overhead.*(march|carry|walk)/,'Carry','Overhead Carry','',2,['Shoulders','Abs & Core']],
  [/(1arm|unilateral|suitcase).*(march|carry|walk|farmer)/,'Carry','Suitcase Carry','',2,['Abs & Core','Forearms']],
  [/farmer/,'Carry',"Farmer's Carry",'',1,['Forearms','Abs & Core']],
  /* Nefes, denge, propriosepsiyon. */
  [/breath|diaphragm/,'Motor Control','Breathing','',1,EXC_CORE],
  [/(?<!counter)balance|airplane/,'Motor Control','Balance','',2,['Glutes','Calves']],
  [/perturbation/,'Core','Anti-Extension','',3,EXC_CORE],
  /* FMS düzeltici çalışmaları. */
  [/leg lowering|active (straight )?leg|leg lock bridge|leg raise core/,'FMS','Active Straight Leg Raise','',1,['Hamstrings','Hip Flexors']],
  [/deep squat|prayer squat|overhead squat|overhead wall squat|squat anterior/,'FMS','Deep Squat','',2,['Quadriceps','Glutes','Upper Back']],
  [/^active$/,'FMS','Active Straight Leg Raise','',1,['Hamstrings']],
  [/chop.*(cable bar|half kneeling|stance)|chop from/,'FMS','Inline Lunge','',2,EXC_CORE],
  [/quadruped diagonal|resisted quadruped/,'FMS','Rotary Stability','',2,['Abs & Core','Glutes']],
  /* Mobilite. */
  [/dorsiflexion|ankle mobility/,'Mobility','Ankle','',1,['Calves']],
  [/t-spine er|pvc er/,'Mobility','Shoulder','',1,['Shoulders','Upper Back']],
  [/hip (cars|stretch)|pigeon|groin|hip flexor stretch|adductor rock ?back$|banded adductor rock|heel click|90\/90 (hip|lift)|cossack.*assist|greatest/,'Mobility','Hip','',1,['Hip Flexors','Adductors','Glutes']],
  [/t-spine|thoracic|open book|cat camel/,'Mobility','Spine','',1,['Upper Back']],
  [/dead hang/,'Mobility','Shoulder','',1,['Forearms','Lats']],
  [/hip hinge/,'Motor Control','Movement Quality','',1,EXC_HAM],
  /* Baldır, diz ve kalça izolasyonu. */
  [/calf|ankle inversion/,'Accessory','Calf','',1,['Calves']],
  [/tibialis/,'Accessory','Tibialis','',1,['Calves']],
  [/nordic|hamstring curl|leg curl/,'Accessory','Knee Flexion','',2,['Hamstrings']],
  [/leg extension|knee extension/,'Accessory','Knee Extension','',1,['Quadriceps']],
  [/copenhagen|adductor/,'Accessory','Adductor','',2,['Adductors','Abs & Core']],
  [/clamshell|monster walk|diagonal walk|band.*walk/,'Accessory','Abductor','',1,['Abductors','Glutes']],
  [/hip ir\b|hip flexion|hip flexor march/,'Accessory','Hip Isolation','',1,['Hip Flexors']],
  [/shoulder external rotation/,'Accessory','Rotator Cuff','',1,['Shoulders']],
  /* Core — çekiş ve itişten önce: "Pallof Press", "Bird Dog Row" core'dur. */
  [/pallof/,'Core','Anti-Rotation','',2,EXC_CORE],
  [/bird ?dog/,'Core','Anti-Rotation','',1,['Abs & Core','Glutes']],
  [/side plank/,'Core','Anti-Lateral Flexion','',2,EXC_CORE],
  [/shoulder tap/,'Core','Anti-Rotation','',2,['Abs & Core','Shoulders']],
  [/knee-to-elbow|plank|dead ?bug|roll ?out|ab ?wheel|body saw|hollow|stir/,'Core','Anti-Extension','',2,EXC_CORE],
  [/lateral flexion|side bend/,'Core','Lateral Flexion','',1,EXC_CORE],
  [/chop|russian|rotation|jab step|pivot|woodchop/,'Core','Rotation','',2,EXC_CORE],
  [/superman|back extension/,'Core','Extension','',1,['Glutes','Hamstrings']],
  [/crunch|leg raise|v-up|ab curl|sit[- ]?up/,'Core','Flexion','',2,['Abs & Core','Hip Flexors']],
  /* Omuz kuşağı. */
  [/external rotation/,'Accessory','Rotator Cuff','',1,['Shoulders']],
  [/scapular|y-t-w|iyt|y raise|wall slide/,'Accessory','Scapula','',1,EXC_BACK],
  [/reverse fly|rear delt|lateral raise/,'Accessory','Shoulder','',1,EXC_BACK],
  /* Kalça. */
  [/good ?morning/,'Hip Dominant','Good Morning','',2,EXC_HAM],
  [/hip thrust/,'Hip Dominant','Hip Thrust','',2,['Glutes','Hamstrings']],
  [/bridge/,'Hip Dominant','Glute Bridge','',1,['Glutes','Hamstrings']],
  [/pull[- ]?through/,'Hip Dominant','Pull-through','',1,EXC_HAM],
  [/swing/,'Hip Dominant','Swing','',2,EXC_HAM],
  [/\brdl\b|romanian/,'Hip Dominant','RDL','',2,EXC_HAM],
  [/deadlift/,'Hip Dominant','Deadlift','',2,['Glutes','Hamstrings','Quadriceps']],
  /* Çekiş, itiş. */
  [/pull[- ]?up|chin[- ]?up/,'Upper Body Pull','Vertical Pull','Hanging',2,['Lats','Biceps','Upper Back']],
  [/pull ?down|pullover/,'Upper Body Pull','Vertical Pull','Seated',1,['Lats','Biceps']],
  [/face pull/,'Upper Body Pull','Horizontal Pull','',1,EXC_BACK],
  [/inverted row|trx row/,'Upper Body Pull','Horizontal Pull','Supine',2,EXC_PULL],
  [/\brow\b/,'Upper Body Pull','Horizontal Pull','',2,EXC_PULL],
  [/push[- ]?ups?\b/,'Upper Body Push','Horizontal Push','Prone',1,EXC_PUSH],
  [/shoulder press|overhead press|military|landmine press/,'Upper Body Push','Vertical Push','',2,EXC_SHO],
  [/bench press|chest press|floor press/,'Upper Body Push','Horizontal Push','Supine',2,EXC_PUSH],
  [/\bpress\b/,'Upper Body Push','Horizontal Push','',2,EXC_PUSH],
  /* Diz. */
  [/step[- ]?down/,'Knee Dominant','Step-down','',2,EXC_LEGS],
  [/step[- ]?up/,'Knee Dominant','Step-up','',2,EXC_LEGS],
  [/lateral split squat|cossack/,'Knee Dominant','Lunge','Lateral',2,['Quadriceps','Glutes','Adductors']],
  [/split squat|bulgarian/,'Knee Dominant','Split Squat','In Place',2,EXC_LEGS],
  [/lunge/,'Knee Dominant','Lunge','',2,EXC_LEGS],
  [/lateral squat/,'Knee Dominant','Squat','Lateral',2,['Quadriceps','Glutes','Adductors']],
  [/squat|wall sit|leg press/,'Knee Dominant','Squat','In Place',2,EXC_LEGS],
  [/curl|triceps|biceps/,'Accessory','Arm','',1,['Biceps']],
  [/bike|cycling|rower|erg\b/,'Motor Control','Movement Quality','',1,['Cardio']],
];
/* Kuralın yanlış ya da eksik okuyacağı adlar: [kategori, tür, yön, zorluk, kaslar]. */
const EXC_BY_NAME={
  'slider':['Accessory','Hip Isolation','',1,['Glutes','Hamstrings']],
  'stabili':['Core','Anti-Extension','',1,['Abs & Core']],
  'tempo':['Multi-Directional Speed','Acceleration','',1,['Hamstrings','Glutes','Cardio']],
  'y balance':['Motor Control','Balance','',2,['Glutes','Quadriceps']],
  'step up to plate overhead press':['Full Body','Lunge + Press','Forward',2,['Quadriceps','Glutes','Shoulders']],
  'adductor side plank':['Accessory','Adductor','',2,['Adductors','Abs & Core']],
  'side plank with banded/cable row':['Core','Anti-Lateral Flexion','',3,['Abs & Core','Upper Back']],
  'bird dog plank row':['Core','Anti-Rotation','',3,['Abs & Core','Lats']],
  '2arm banded explosive rotational row':['Core','Rotation','',2,['Abs & Core','Lats']],
  'back extension machine':['Hip Dominant','Good Morning','',1,['Glutes','Hamstrings']],
  '45 degree back extension':['Hip Dominant','Good Morning','',1,['Glutes','Hamstrings']],
  'y raise on back extension machine':['Accessory','Scapula','',2,['Upper Back','Shoulders']],
  'prone external rotation to overhead press':['Accessory','Rotator Cuff','',2,['Shoulders','Upper Back']],
  'med ball vertical jump':['Plyometric','Jump','Vertical',2,['Quadriceps','Glutes','Calves']],
  'med ball chest throw w/ broad jump':['Medicine Ball','Chest Pass','Forward',3,['Chest','Quadriceps','Glutes']],
  'med ball chest throw w/ jump':['Medicine Ball','Chest Pass','Forward',2,['Chest','Quadriceps','Glutes']],
  'forward lunge with ball rotation':['Knee Dominant','Lunge','Forward',2,['Quadriceps','Glutes','Abs & Core']],
  'step behind rotational med ball throw':['Medicine Ball','Rotational Throw','Rotational',3,['Abs & Core','Glutes']],
  'pivot move with med ball':['Multi-Directional Speed','Change of Direction','',2,['Glutes','Quadriceps']],
  'cable jab step':['Multi-Directional Speed','Acceleration','',2,['Glutes','Quadriceps']],
  'med ball skater bound with stick':['Plyometric','Bound','Lateral',2,['Glutes','Quadriceps','Abductors']],
  'zombie squat':['Knee Dominant','Squat','In Place',2,['Quadriceps','Glutes']],
  'standing 1arm press':['Upper Body Push','Vertical Push','Standing',2,['Shoulders','Triceps']],
  'split stance 1arm cable press':['Upper Body Push','Horizontal Push','Split Stance',2,['Chest','Triceps','Abs & Core']],
  'dead bug with banded hip flexion':['Core','Anti-Extension','',2,['Abs & Core','Hip Flexors']],
  'hip flexion resisted dead bug':['Core','Anti-Extension','',2,['Abs & Core','Hip Flexors']],
  'supported hip airplane':['Motor Control','Balance','',2,['Glutes']],
  'med ball tall kneeling chest pass with hip hinge':['Medicine Ball','Chest Pass','Forward',2,['Chest','Triceps','Glutes']],
  'medball chest pass with hip hinge':['Medicine Ball','Chest Pass','Forward',2,['Chest','Triceps','Glutes']],
  '1arm db row':['Upper Body Pull','Horizontal Pull','Bent-Over',2,['Upper Back','Lats','Biceps']],
  '1arm db row (bench supported)':['Upper Body Pull','Horizontal Pull','Bent-Over',1,['Upper Back','Lats','Biceps']],
  'landmine row':['Upper Body Pull','Horizontal Pull','Bent-Over',2,['Upper Back','Lats','Biceps']],
  'feet elevated push up':['Upper Body Push','Horizontal Push','Prone',2,['Chest','Triceps','Shoulders']],
  '3pt start med ball chest pass':['Medicine Ball','Chest Pass','Forward',3,['Chest','Triceps','Glutes']],
  'half kneeling thoracic rotation with med ball':['Mobility','Spine','',1,['Upper Back','Abs & Core']],
  'side plank w/ leg raises':['Core','Anti-Lateral Flexion','',2,['Abs & Core','Abductors']],
  'spanish squat isometric':['Knee Dominant','Squat','In Place',1,['Quadriceps']],
  'spanish squat iso hold':['Knee Dominant','Squat','In Place',1,['Quadriceps']],
  '90/90 banded hip stretch with thoracic rotation':['Mobility','Hip','',1,['Glutes','Upper Back']],
  'adductor rockback w/ t-spine rotation':['Mobility','Hip','',1,['Adductors','Upper Back']],
  'split stance t-spine er/ir rotation with pvc':['Mobility','Spine','',1,['Upper Back','Shoulders']],
  'assisted cossack squat':['Mobility','Hip','',1,['Adductors','Quadriceps']],
  'lateral hops + sprint + slide':['Multi-Directional Speed','Change of Direction','',2,['Glutes','Quadriceps','Calves']],
  'sprint-lateral hurdle shuffle-back pedal':['Multi-Directional Speed','Change of Direction','',2,['Glutes','Quadriceps','Calves']],
  'triple hurdle jump to sprint':['Plyometric','Jump','Forward',3,['Quadriceps','Glutes','Calves']],
  'triple lateral hurdle jump to slide':['Plyometric','Jump','Lateral',3,['Quadriceps','Glutes','Calves']],
  'hack squat calf raise':['Accessory','Calf','',1,['Calves']],
  'one-leg, one-handed pass':['Motor Control','Balance','',2,['Glutes','Calves']],
  'banded deceleration':['Multi-Directional Speed','Deceleration','',2,['Quadriceps','Hamstrings','Glutes']],
  'exercise bike':['Motor Control','Movement Quality','',1,['Cardio','Quadriceps']],
};
const EXC_REST=['Full Body','Complex / Flow','Multi-Directional',1,['Full Body']];
/* Ekipman: adındaki kelime → listedeki değer (470). Pliometriğin kendi listesi var. */
const EXC_EQUIP=[[/trap ?bar/,'Trap Bar'],[/barbell|\bbb\b|military press|power clean|\binverted row|hang clean/,'Barbell'],[/dbs?\b|dumbbell|dambıl|(standing|half kneeling|with) 1arm (shoulder )?press|plank row/,'Dumbbell'],[/goblet/,'Dumbbell'],
  [/kettlebell|\bkbs?\b/,'Kettlebell'],[/landmine/,'Landmine'],[/smith|machine|hack squat|leg press|(?<!quadruped )leg extension|45 degree|lat pull ?down|nordic machine|bike/,'Machine'],
  [/cable|^(?!.*band).*pallof/,'Cable'],[/mini ?band/,'Mini Band'],[/(?<!mini )(?<!mini)\bband|resisted hip|\brnt\b|terminal knee|spanish|\bfmt\b|^resisted|hip flexion resisted|diagonals resisted/,'Band'],[/trx/,'TRX'],
  [/stability ball|swiss ball/,'Stability Ball'],[/med ?ball|\bslam\b|ball squeeze|water ?ball/,'Medicine Ball'],[/bosu/,'BOSU'],[/slider|glider|body saw/,'Slider'],
  [/ab wheel/,'Ab Wheel'],[/airex|balance pad/,'Balance Pad'],[/roller/,'Foam Roller'],[/pull[- ]?up|chin[- ]?up|dead hang|hanging/,'Pull-Up Bar'],
  [/copenhagen|bench|incline|chest[- ]supported|bulgarian|rear foot|hip thrust|feet elevated (glute|push)|hands elevated/,'Bench'],
  [/box|step[- ]?(up|down)|1leg elevated glute|front foot elevated|slant/,'Box'],[/wall/,'Wall'],[/hurdle|wicke[td]/,'Hurdle'],
  [/cone|pro agility/,'Cone'],[/sled/,'Sled'],[/battle rope/,'Battle Rope']];
const EXC_EQUIP_PLYO=[[/hurdle/,'Hurdle'],[/box|depth|drop/,'Box'],[/band/,'Resistance Band'],[/med ?ball/,'Medicine Ball'],[/\bdb\b|dumbbell/,'Dumbbell'],
  [/trap bar/,'Trap Bar'],[/barbell/,'Barbell'],[/rope/,'Jump Rope'],[/cone/,'Cone'],[/trx/,'TRX'],[/weighted/,'Weight Vest']];
const EXC_UNI=/\b1 ?-?leg|\bsingle[- ]leg|\bone[- ]leg|\bsl\b|\b1 ?-?arm|\b1db\b|unilateral|split squat|split stance|lunge|step[- ]?(up|down)|b-stance|skater|shrimp|half kneeling|bird ?dog|side plank|copenhagen|clamshell|contralateral|alternating|open book|pigeon|suitcase|lateral squat|cossack|jab step|rotation|chop|pallof|march|dead ?bug|terminal knee|hip airplane|superman|staggered|pivot slam|bulgarian|rear foot|hip flexor stretch|groin/;
const EXC_PAIR=/\b2 ?dbs?\b|\b2arm db|two dumbbell|\bdb (rdl|chest press|alternating|split squat|rnt|reverse lunge|overhead split|squat jump)|swiss ball db chest|1leg 2arm db|standing db alternating/;
const EXC_ONE=/goblet|\b1 ?db\b|\b1 ?-?arm|barbell|trap bar|landmine|cable|machine|smith|hack squat|kettlebell (rdl|swing)|kettlebell|military|med ?ball|pull ?down|counterbalance|zombie|db hip thrust|suitcase|plate overhead/;
const excNorm=n=>String(n||'').trim().toLocaleLowerCase('en').replace(/\s+/g,' ');
const excRule=n=>{if(EXC_BY_NAME[n])return EXC_BY_NAME[n];const r=EXC_RULES.find(x=>x[0].test(n));return r?r.slice(1):null;};
const exKnown=n=>!!excRule(excNorm(n));
/* Adın söylediği bütün içerik; ad boşsa null. */
function exContentOf(name){
  const n=excNorm(name);
  if(!n)return null;
  const rule=excRule(n)||EXC_REST;
  const[type,sub,dir0,lvl,muscle]=rule,plyo=type==='Plyometric';
  const dirs=mvDirs(type);
  let dir=dirs.includes(dir0)?dir0:/^standing\b/.test(n)&&dirs.includes('Standing')?'Standing':plyo&&/\blinear\b(?!.*lateral)/.test(n)?'Forward':mvGuessDir(type,n,sub);
  if(!dir&&dirs.length)dir=type==='Knee Dominant'?(/^Step/.test(sub)?'Forward':'In Place'):type==='Upper Body Push'||type==='Upper Body Pull'?'Standing':plyo?(sub==='Bound'?'Forward':'Vertical'):'';
  const list=plyo?EXC_EQUIP_PLYO:EXC_EQUIP;
  let equipment=[...new Set(list.filter(x=>x[0].test(n)).map(x=>x[1]))];
  /* "Hands Elevated Push-Ups": sehpa; "Hack Squat": makine, kutu değil. */
  if(equipment.includes('Machine'))equipment=equipment.filter(x=>x!=='Barbell'&&x!=='Box');
  if(!equipment.length)equipment=[plyo?'No Equipment':'Bodyweight'];
  /* Pliometrikte Taraf temas sayısını da çarpar (677): yalnız adı "tek ayak" ya da "çift ayak" diyende yazılır,
     gerisi programdaki yazıdan ("5 e/s") okunur. */
  const single=/\b(1 ?-?leg|sl)\b|single[- ]leg|unilateral/.test(n);
  const liftSide=plyo?(single?'2':/\bbilateral|broad jump|box jump|squat jump|vertical jump|jumping rope/.test(n)&&!/lateral/.test(n.replace(/bilateral/g,''))?'1':''):EXC_UNI.test(n)?'2':'1';
  const loaded=type==='Knee Dominant'||type==='Hip Dominant'||type==='Full Body';
  const named=equipment.some(x=>['Barbell','Trap Bar','Dumbbell','Kettlebell','Landmine','Machine','Cable','Medicine Ball'].includes(x));
  const liftImpl=EXC_PAIR.test(n)&&!/\b1 ?-?arm/.test(n)?'2':EXC_ONE.test(n)?'1':loaded&&!named?'':'1';
  /* Zorluk: tek ayak / patlayıcı / ağır varyasyon bir basamak yukarı, destekli olan bir basamak aşağı. */
  let d=lvl+(/\b1leg|single[- ]leg|explosive|weighted|copenhagen(?!.*bent)|depth/.test(n)&&lvl<3&&!EXC_BY_NAME[n]?1:0)-(/assisted|supported|hands elevated|supine|counterbalance|goblet/.test(n)&&lvl>1?1:0);
  d=Math.max(1,Math.min(3,d));
  const out={type,subType:sub,dir,equipment,difficulty:'Level '+d,liftSide,liftImpl,muscle};
  if(plyo){
    out.mPlane=mvPlyoPlane('',dir);
    /* Bir tekrarda yere iniş: yüksekten inişin kendisi + sıçramanın inişi; "triple" üç iniş; sonda kutuya iniş. */
    out.plyoContacts=String((/triple/.test(n)?3:1)+(sub==='Drop Jump'?1:0)+(/triple.*to box jump/.test(n)?1:0));
  }
  return out;
}
/* Kartın boş alanlarını doldurur; değişecek bir şey yoksa aynı kartı döndürür. */
function exFill(e){
  if(!e||exLib(e)==='ball')return e;
  const c=exContentOf(e.name);
  if(!c||e.cv)return e;   // cv: bir kez dolduruldu; koçun sonradan boşalttığı alan geri gelmez
  const blank=v=>v==null||v===''||(Array.isArray(v)&&!v.length);
  const out={},put=(k,v)=>{if(blank(e[k])&&!blank(v))out[k]=v;};
  /* Koçun koyduğu raf durur; tür ve yön o rafın kendi listesinden seçilir. */
  const type=MV_KEYS.includes(e.type)?e.type:MV_KEYS.includes(e.exPattern)?e.exPattern:c.type;
  if(type!==e.type)out.type=type;
  const same=type===c.type;
  const sub=!blank(e.subType)&&mvTypes(type).includes(e.subType)?e.subType
    :mvTypes(type).includes(e.exPlane)&&type===e.exPattern?e.exPlane:same?c.subType:mvGuessType(type,e.name)||mvTypes(type)[0]||'';
  if(sub&&sub!==e.subType&&(blank(e.subType)||type!==e.type))out.subType=sub;
  const dirs=mvDirs(type);
  if(dirs.length)put('dir',same?c.dir:mvGuessDir(type,e.name,sub)||(dirs.includes('In Place')?'In Place':dirs.includes('Standing')?'Standing':dirs[0]));
  const plyo=type==='Plyometric',ok=plyo?EX_PLYO_EQUIPMENT:EX_GENERAL_EQUIPMENT;
  const eq=c.equipment.filter(x=>ok.includes(x));
  put('equipment',eq.length?eq:[plyo?'No Equipment':'Bodyweight']);
  ['difficulty','liftSide','liftImpl','muscle'].forEach(k=>put(k,c[k]));
  if(plyo){put('mPlane',mvPlyoPlane('',out.dir||e.dir));put('plyoContacts',c.plyoContacts||'1');}
  return{...e,...out,cv:1};
}
/* Yalnız adından doldurulmuş, koçun eliyle dokunmadığı kart: program satırında ad değişince atılabilir. */
function exIsStub(e){
  const c=exFill({id:e.id,name:e.name})||{};
  const empty=v=>v==null||v===''||v===false||(Array.isArray(v)&&!v.length);
  return Object.keys(e).every(k=>k==='id'||k==='name'||k==='cv'||empty(e[k])||JSON.stringify(e[k])===JSON.stringify(c[k]));
}
const exNewCard=(nm,extra)=>exFill({id:uid(),name:nm,type:'',subType:'',pattern:'',movePattern:'',contra:[],difficulty:'',muscle:[],
  videoUrl:'',videoData:'',thumb:'',purpose:'',...(extra||{})});
/* Adı da içeriği de olmayan kart ("Egzersiz Ekle" açılıp bırakılmış): silinmez ama raflarda sayılmaz. */
const exIsBlank=e=>!String(e.name||'').trim()&&!['image','planImage','videoUrl','videoData','thumb','purpose'].some(k=>e[k]);
