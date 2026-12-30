/* =========================================================
   ORTAK EGZERSİZ KÜTÜPHANESİ
   =========================================================
   Uygulama sahibinin kütüphanesi bütün hesaplara açık: sahip bir egzersiz ekledikçe ya da
   düzenledikçe kartlar `shared_library`'ye yazılır, diğer hesaplar onu dinler ve kendi
   kütüphanesine ekler. Yalnız kartlar paylaşılır; sporcu, takım ya da program verisi gitmez.

     shared_library/head   {rev, n, count, at}     rev = kartların özeti; değişmediyse hiçbir şey yazılmaz
     shared_library/c0…    {rev, items}            kartlar JSON metni olarak, parça başına ≤ SHX_CHUNK karakter

   Karşı tarafta: gelen kart kendi kimliğiyle eklenir ve özeti `sh`'de durur. Koç kartı düzenlediyse
   (özet tutmuyor) sahibin yeni sürümü üstüne yazmaz; sildiyse (`data.exLibGone`) geri gelmez; aynı adlı
   kendi kartı varsa kendi kartı kalır. Yazma yetkisi firestore.rules'ta da yalnız sahibindir. */
const SHX_OWNER='9mkzWtZzcJYDzuPPBQTUJMQvMxG2',SHX_COL='shared_library',SHX_CHUNK=600000;
const SHX_KEYS=['name','type','subType','dir','equipment','difficulty','liftSide','liftImpl','muscle','mPlane','plyoContacts',
  'pattern','movePattern','action','contraction','exKind','technique','position','bodyRegion','videoUrl','thumb','image','planImage','purpose'];
const shxHash=s=>{let a=5381,b=52711;for(let i=0;i<s.length;i++){const c=s.charCodeAt(i);a=((a*33)^c)>>>0;b=((b*31)+c)>>>0;}return a.toString(36)+b.toString(36);};
/* Paylaşılan hâli: sabit sırada, boş alansız. Cihaza özel (`local:`) ve metne gömülü (`data:`) dosya gitmez. */
function shxPick(e){
  const out={};
  SHX_KEYS.forEach(k=>{const v=e[k];
    if(v==null||v===''||v===false||(Array.isArray(v)&&!v.length))return;
    if(typeof v==='string'&&/^(local|data|blob):/.test(v))return;
    out[k]=v;});
  return out;
}
const shxSig=e=>shxHash(JSON.stringify(shxPick(e)));
const shxName=n=>String(n||'').trim().toLocaleLowerCase('en').replace(/\s+/g,' ');
/* Sahibin yayımladığı liste: adı olan S&C kartları. Program satırında yarım kalmış adlar dışarıda. */
const SHX_SKIP=['active','active leg','stabili','slider','tempo'];
function shxPayload(list){
  const seen=new Set();
  return(list||[]).filter(e=>{
    if(!e||!e.id||exLib(e)==='ball')return false;
    const n=shxName(e.name);
    if(!n||seen.has(n)||(exIsStub(e)&&(SHX_SKIP.includes(n)||!exKnown(n))))return false;
    seen.add(n);return true;}).map(e=>({id:e.id,...shxPick(e)}));
}
/* Gelen kartları koçun kütüphanesiyle birleştirir; değişen bir şey yoksa aynı `data`'yı döndürür. */
function shxMerge(data,items){
  const cur=data.exercises||[],gone=new Set(data.exLibGone||[]);
  const byId=new Map(),byName=new Map();
  cur.forEach((e,i)=>{if(!e||exLib(e)==='ball')return;byId.set(e.id,i);const n=shxName(e.name);if(n&&!byName.has(n))byName.set(n,i);});
  const next=[...cur],add=[];let changed=false;
  (items||[]).forEach(s=>{
    if(!s||!s.id||!shxName(s.name)||gone.has(s.id))return;
    const sh=shxSig(s);
    const card={videoUrl:'',videoData:'',thumb:'',purpose:'',muscle:[],contra:[],movePattern:'',...s,lib:'sc',cv:1,sh};
    const i=byId.has(s.id)?byId.get(s.id):byName.get(shxName(s.name));
    if(i==null){add.push(card);return;}
    const mine=next[i];
    if(mine.sh?mine.sh!==sh&&shxSig(mine)===mine.sh:exIsStub(mine)){next[i]={...card,id:mine.id};changed=true;}
  });
  return changed||add.length?{...data,exercises:[...next,...add]}:data;
}
/* Koçun sildiği ortak kart: bir daha eklenmesin. */
const shxForget=(data,e)=>e&&e.sh&&!(data.exLibGone||[]).includes(e.id)?{exLibGone:[...(data.exLibGone||[]),e.id]}:{};
const shxDb=()=>{const fb=FB();return fb&&fb.firestore?fb.firestore():null;};
async function shxPublish(list){
  const db=shxDb();if(!db)return false;
  const items=shxPayload(list);
  if(!items.length)return false;   // boş kütüphane yayımlanmaz
  const rev=shxHash(JSON.stringify(items)),col=db.collection(SHX_COL);
  const snap=await col.doc('head').get();
  const old=snap.exists?snap.data():{};
  if(old.rev===rev)return false;
  const parts=[];let buf=[],len=0;
  items.forEach(x=>{const t=JSON.stringify(x);if(len+t.length>SHX_CHUNK&&buf.length){parts.push(buf);buf=[];len=0;}buf.push(t);len+=t.length+1;});
  if(buf.length)parts.push(buf);
  const batch=db.batch();
  parts.forEach((p,i)=>batch.set(col.doc('c'+i),{rev,items:'['+p.join(',')+']'}));
  for(let i=parts.length;i<(old.n||0);i++)batch.delete(col.doc('c'+i));
  batch.set(col.doc('head'),{rev,n:parts.length,count:items.length,at:new Date().toISOString()});
  await batch.commit();
  return true;
}
/* Parçalar okunurken sahip yeni sürüm yazdıysa (rev tutmuyor) null: baş doküman zaten yeniden haber verir. */
async function shxRead(head){
  const col=shxDb().collection(SHX_COL);
  const docs=await Promise.all(Array.from({length:head.n||0},(_,i)=>col.doc('c'+i).get()));
  if(docs.some(d=>!d.exists||d.data().rev!==head.rev))return null;
  return docs.flatMap(d=>JSON.parse(d.data().items));
}
function useSharedLibrary({uid:me,ws,ready,canWrite,exercises,setData}){
  /* Bu oturumda en son yazılan / birleştirilen sürüm: her kayıttan sonra yeniden okunmasın. */
  const done=useRef('');
  const owner=me===SHX_OWNER&&(!ws||ws===SHX_OWNER),guest=!!me&&me!==SHX_OWNER&&ws!==SHX_OWNER;
  useEffect(()=>{
    if(!owner||!ready||!canWrite)return;
    const t=setTimeout(()=>{if(done.current===exercises)return;shxPublish(exercises).then(()=>{done.current=exercises;}).catch(e=>console.warn('ortak kütüphane yayımlanamadı',e&&e.code||e));},5000);
    return()=>clearTimeout(t);
  },[owner,ready,canWrite,exercises]);
  useEffect(()=>{
    if(!guest||!ready||!canWrite)return;
    let on=true,off=null;
    try{const db=shxDb();if(!db)return;
      off=db.collection(SHX_COL).doc('head').onSnapshot(s=>{
        if(!on||!s.exists)return;
        const head=s.data(),mark=me+'|'+(ws||'')+'|'+head.rev;
        if(done.current===mark)return;
        shxRead(head).then(items=>{if(on&&items){done.current=mark;setData(prev=>shxMerge(prev,items));}}).catch(e=>console.warn('ortak kütüphane okunamadı',e&&e.code||e));
      },e=>console.warn('ortak kütüphane dinlenemedi',e&&e.code||e));
    }catch(e){console.warn('ortak kütüphane',e);}
    return()=>{on=false;if(typeof off==='function')off();};
  },[guest,ready,canWrite,ws]);
}
