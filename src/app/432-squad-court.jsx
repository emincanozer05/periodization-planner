/* =========================================================
   KADRO SAHASI — sporcular yarı sahada, pozisyonlarının yerinde (430 Athletes çizer)
   Saha 15 × 14 m, FIBA ölçüleriyle (SVG birimi cm). Çizim iki parça: orta yuvarlak üste,
   üçlük çizgisi ve boyalı alan tabana bağlı. Kadro kalabalıksa saha ortadan uzar, çizgiler
   bozulmaz. Guard'lar orta yuvarlağın altında yay çizer, Center'lar boyalı alanda,
   Forward'lar iki kanatta. Dar ekranda aynı kartlar başlıklarıyla alt alta dizilir
   (19zzzz-akis.css, `saha-*`).

   SÜRÜKLEME. Kart fareyle tutulup, dokunmatikte basılı tutulup taşınır. Aynı pozisyondaki bir
   kartın üstüne bırakılırsa ikisi yer değiştirir; başka bir bölgeye bırakılırsa sporcunun
   pozisyonu da değişir (üstüne bırakılan sporcununki değişmez). Yerleşim takımda durur:
   `team.court` = {g,l,c,r}, her biri sporcu kimlikleri. Pozisyon profilden değişirse ya da
   yeni sporcu eklenirse `courtZones` onu kendi bölgesinin sonuna koyar.
   ========================================================= */
const SAHA_ROW=5;                                            // bir yayda en çok guard
const SAHA_POS={g:'Guard',l:'Forward',c:'Center',r:'Forward'};
/* rows: [{a}] — gelen sıra, yerleşimde adı geçmeyenlerin sırasıdır. */
function courtZones(rows,court){
  const z={g:[],l:[],c:[],r:[]},left=new Map(rows.map(r=>[r.a.id,r]));
  if(court)Object.keys(z).forEach(k=>(Array.isArray(court[k])?court[k]:[]).forEach(id=>{
    const r=left.get(id);
    if(r&&posOf(r.a.position)===SAHA_POS[k]){z[k].push(r);left.delete(id);}
  }));
  const rest=[...left.values()],F=rest.filter(r=>posOf(r.a.position)==='Forward'),half=Math.ceil(F.length/2);
  F.forEach((r,i)=>(court?(z.l.length<=z.r.length?z.l:z.r):(i<half?z.l:z.r)).push(r));
  rest.forEach(r=>{const p=posOf(r.a.position);if(p==='Guard')z.g.push(r);else if(p==='Center')z.c.push(r);});
  z.rest=rest.filter(r=>!['Guard','Forward','Center'].includes(posOf(r.a.position)));
  return z;
}
/* Bırakma. ids: {g,l,c,r} kimlik listeleri; to: hedef bölge; at: {over: üstüne bırakılan} ya da
   {i: taşınan çıkarıldıktan sonraki sıra}. Yeni listeleri döndürür, değişen yoksa null. */
function courtDrop(ids,id,to,at){
  const n={g:[...ids.g],l:[...ids.l],c:[...ids.c],r:[...ids.r]};
  const from=Object.keys(n).find(k=>n[k].includes(id));
  if(!n[to]||at.over===id)return null;
  if(at.over&&from&&SAHA_POS[from]===SAHA_POS[to]){
    n[from][ids[from].indexOf(id)]=at.over;n[to][ids[to].indexOf(at.over)]=id;
  }else{
    if(from)n[from]=n[from].filter(x=>x!==id);
    const i=at.over?n[to].indexOf(at.over):at.i;
    n[to].splice(i<0||i==null?n[to].length:i,0,id);
  }
  return Object.keys(n).some(k=>n[k].join()!==ids[k].join())?n:null;
}

function SquadCourt({rows,card,court,onMove}){
  const z=courtZones(rows,court),G=z.g,F=z.l.length+z.r.length;
  const nRow=Math.ceil(G.length/SAHA_ROW),arcs=[];
  for(let i=0,at=0;i<nRow;i++){const n=Math.ceil((G.length-at)/(nRow-i));arcs.push(G.slice(at,at+n));at+=n;}
  const root=useRef(null),live=useRef(null),flip=useRef(null);
  live.current={ids:{g:G.map(r=>r.a.id),l:z.l.map(r=>r.a.id),c:z.c.map(r=>r.a.id),r:z.r.map(r=>r.a.id)},onMove};

  /* Bırakılınca kartlar eski yerlerinden yenisine kayar. */
  useLayoutEffect(()=>{
    const was=flip.current;flip.current=null;
    if(!was||!root.current)return;
    const still=window.matchMedia&&matchMedia('(prefers-reduced-motion:reduce)').matches,k=uiZoom(),top=root.current.getBoundingClientRect();
    root.current.querySelectorAll('.rt[data-ath]').forEach(el=>{
      const o=was.get(el.dataset.ath);if(!o||!el.animate)return;
      if(el.getAnimations)el.getAnimations({subtree:true}).forEach(a=>{if(a.animationName)a.cancel();});   // giriş hareketi yeniden oynamasın
      const b=el.getBoundingClientRect(),dx=(o.x-(b.left-top.left))/k,dy=(o.y-(b.top-top.top))/k;
      if(!still&&(Math.abs(dx)>1||Math.abs(dy)>1))el.animate([{transform:`translate(${dx}px,${dy}px)`},{transform:'none'}],{duration:320,easing:'cubic-bezier(.22,1,.36,1)'});
    });
  });

  /* Sürükleme React durumuna yazılmaz: kart ve işaretler doğrudan oynatılır, veri yalnız bırakınca değişir. */
  useEffect(()=>{
    const el=root.current;if(!el)return;
    let d=null,skipClick=false;
    const zoneEls=()=>[...el.querySelectorAll('.saha-c [data-z]')];
    const cardsIn=ze=>[...ze.querySelectorAll('.rt[data-ath]')].filter(c=>c!==d.card);
    const inside=(b,x,y)=>x>=b.left&&x<=b.right&&y>=b.top&&y<=b.bottom;
    const gap=(b,x,y)=>Math.hypot(Math.max(b.left-x,0,x-b.right),Math.max(b.top-y,0,y-b.bottom));
    const near=(list,x,y)=>list.map(c=>({c,b:c.getBoundingClientRect()})).sort((p,q)=>gap(p.b,x,y)-gap(q.b,x,y))[0];
    /* İmlecin gösterdiği yer: bir kart ya da bir bölgenin boş yeri. Saha dışı = vazgeç. */
    const target=(x,y)=>{
      const box=el.querySelector('.saha-c').getBoundingClientRect();
      if(!inside(box,x,y))return null;
      const zs=zoneEls();
      for(const ze of zs)for(const c of cardsIn(ze))if(inside(c.getBoundingClientRect(),x,y))return{ze,over:c};
      const by=k=>zs.find(e=>e.dataset.z===k),front=el.querySelector('.saha-f').getBoundingClientRect();
      let ze;
      if(getComputedStyle(by('c')).display!=='contents'){                 // saha düzeni: bölgeler yerlerinden okunur
        const u=(x-box.left)/box.width;ze=y<front.top?by('g'):by(u<.346?'l':u>.654?'r':'c');
      }else{                                                             // alt alta düzen: en yakın kart ya da başlık
        const n=near(zs.flatMap(e=>[...cardsIn(e),...e.querySelectorAll('.saha-h')]).filter(e=>e.offsetParent),x,y);
        if(!n)return null;ze=n.c.closest('[data-z]');
      }
      const cs=cardsIn(ze),n=near(cs,x,y);
      return{ze,i:n?cs.indexOf(n.c)+(x>(n.b.left+n.b.right)/2?1:0):0};
    };
    const mark=t=>{
      el.querySelectorAll('.to,.over').forEach(e=>e.classList.remove('to','over'));
      if(t){t.ze.classList.add('to');if(t.over)t.over.classList.add('over');}
    };
    const place=()=>{
      const o=el.getBoundingClientRect(),k=uiZoom();
      d.card.style.transform=`translate(${(d.x-d.x0-(o.left-d.left))/k}px,${(d.y-d.y0-(o.top-d.top))/k}px) scale(1.03)`;
      d.to=target(d.x,d.y);mark(d.to);
    };
    /* Saha ekrandan uzun: imleç üst ya da alt kenara gelince sayfa kayar. */
    const tick=()=>{
      if(!d||!d.on)return;
      const up=120-d.y,dn=d.y-(window.innerHeight-90),v=up>0?-Math.min(16,up/5):dn>0?Math.min(16,dn/5):0;
      if(v){const s=window.scrollY;window.scrollBy(0,v);if(window.scrollY!==s)place();}
      d.raf=requestAnimationFrame(tick);
    };
    const begin=()=>{
      const o=el.getBoundingClientRect();
      Object.assign(d,{on:true,left:o.left,top:o.top});
      el.classList.add('moving');d.card.classList.add('drag');
      place();d.raf=requestAnimationFrame(tick);
    };
    const end=drop=>{
      if(!d)return;
      const c=d;clearTimeout(c.hold);cancelAnimationFrame(c.raf);
      window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',up);
      window.removeEventListener('pointercancel',cancel);window.removeEventListener('keydown',key,true);
      if(c.on){
        skipClick=true;setTimeout(()=>{skipClick=false;},0);
        const o=el.getBoundingClientRect(),was=new Map([...el.querySelectorAll('.rt[data-ath]')].map(e=>{const b=e.getBoundingClientRect();return[e.dataset.ath,{x:b.left-o.left,y:b.top-o.top}];}));
        mark(null);el.classList.remove('moving');c.card.classList.remove('drag');c.card.style.transform='';
        if(drop&&c.to){
          const to=c.to.ze.dataset.z,nx=courtDrop(live.current.ids,c.id,to,c.to.over?{over:c.to.over.dataset.ath}:{i:c.to.i});
          if(nx){flip.current=was;live.current.onMove(c.id,SAHA_POS[to],nx);}
        }
      }
      d=null;
    };
    const move=e=>{
      if(!d||e.pointerId!==d.pid)return;
      d.x=e.clientX;d.y=e.clientY;
      if(d.on){place();return;}
      const far=Math.hypot(d.x-d.x0,d.y-d.y0);
      if(d.touch){if(far>10)end(false);}else if(far>6)begin();            // dokunmatikte hareket = sayfayı kaydırma
    };
    const up=e=>{if(d&&e.pointerId===d.pid)end(true);};
    const cancel=e=>{if(d&&e.pointerId===d.pid)end(false);};
    const key=e=>{if(e.key==='Escape'&&d&&d.on){e.preventDefault();e.stopPropagation();end(false);}};
    const down=e=>{
      const c=e.target.closest('.rt[data-ath]');
      if(d||!c||e.button!==0||e.target.closest('button'))return;
      d={card:c,id:c.dataset.ath,pid:e.pointerId,touch:e.pointerType==='touch',x0:e.clientX,y0:e.clientY,x:e.clientX,y:e.clientY};
      if(d.touch)d.hold=setTimeout(()=>{if(d&&!d.on)begin();},350);
      window.addEventListener('pointermove',move);window.addEventListener('pointerup',up);
      window.addEventListener('pointercancel',cancel);window.addEventListener('keydown',key,true);
    };
    const click=e=>{if(skipClick){e.preventDefault();e.stopPropagation();}};
    const hold=e=>{if(d&&d.on&&e.cancelable)e.preventDefault();};          // kart eldeyken sayfa parmakla kaymasın
    const menu=e=>{if(d&&d.touch)e.preventDefault();};
    const native=e=>e.preventDefault();                                   // fotoğrafın kendi sürüklemesi
    el.addEventListener('pointerdown',down);el.addEventListener('click',click,true);
    el.addEventListener('touchmove',hold,{passive:false});el.addEventListener('contextmenu',menu);el.addEventListener('dragstart',native);
    return()=>{end(false);
      el.removeEventListener('pointerdown',down);el.removeEventListener('click',click,true);
      el.removeEventListener('touchmove',hold);el.removeEventListener('contextmenu',menu);el.removeEventListener('dragstart',native);};
  },[]);

  const head=(p,n,all)=><div className="saha-h"><span className="t">{p} · <span className="n">{n}</span>{all!=null&&<span className="all">{all}</span>}</span></div>;
  const zone=(k,p,all)=><div className={`saha-z ${k}`} data-z={k}>{(k!=='r'||z.r.length>0)&&head(p,z[k].length,all)}
    <div className="saha-cs">{z[k].map(r=>card(r))}</div></div>;
  return(<div className="saha" ref={root}>
    <div className="saha-c">
      <svg className="saha-l top" viewBox="0 0 1500 200" aria-hidden="true"><path d="M570 0A180 180 0 0 0 930 0"/></svg>
      <svg className="saha-l bot" viewBox="0 500 1500 900" aria-hidden="true">
        <path className="key" d="M505 1400V820H995V1400"/>
        <circle cx="750" cy="820" r="180"/>
        <path d="M90 1400V1101A675 675 0 0 1 1410 1101V1400"/>
        <path d="M625 1280V1242.5A125 125 0 0 1 875 1242.5V1280"/>
        <path className="brd" d="M660 1280H840"/>
        <circle className="rim" cx="750" cy="1242.5" r="22.5"/>
      </svg>
      <div className="saha-g" data-z="g">{head('Guard',G.length)}
        {arcs.map((g,i)=><div key={i} className="saha-arc">{g.map((r,k)=>
          card(r,{'--drop':+Math.pow(Math.abs(k-(g.length-1)/2),1.76).toFixed(3)}))}</div>)}
      </div>
      <div className={`saha-f${Math.max(z.l.length,z.r.length,z.c.length)<=2?' one':''}`}>
        {zone('l','Forward',F)}{zone('c','Center')}{zone('r','Forward')}
      </div>
    </div>
    <div className="saha-lg">
      <span>{L('Halka rengi:','Ring colour:')} <b>{L('hazır oluş','readiness')}</b></span>
      <span className="ok">{L('4,0 ve üstü','4.0 and above')}</span>
      <span className="warn">{L('3,0 – 3,9','3.0 – 3.9')}</span>
      <span className="bad">{L('3,0 altı','below 3.0')}</span>
      <em>{L('Kartı sürükle: aynı pozisyonda yer değiştirir, başka bölgede pozisyonu da değişir','Drag a card: swaps places within a position, changes position in another zone')}</em>
    </div>
    {z.rest.length>0&&<div className="saha-rest">{head(L('Pozisyonu girilmemiş','No position set'),z.rest.length)}
      <div className="rt-grid">{z.rest.map(r=>card(r))}</div></div>}
  </div>);
}

