/* =========================================================
   TAKIM VERİLERİ → EXCEL ÇIKTISI
   ---------------------------------------------------------
   Takım Verileri açıkken sayfa başlığındaki "Excel Çıktısı Al" önce bir seçim penceresi açar
   (TdExcelDialog): çıktıya girecek test aşamaları (ilk / ara / son test), çıktıya girecek testler
   (metrikler), sayfalar ve testi alan antrenörün adı.
   Seçimden sonra ExcelJS ile (ihtiyaç anında yüklenir, loadLib) bir .xlsx üretilir:
     Özet            — başlık bandı (takım logosu, antrenör), dört gösterge, kategori kutucukları,
                       test test takımın değişimi (ilk/son ortalama, ortalama değişim %, gelişen/
                       aynı/gerileyen) ve hesabın nasıl yapıldığı.
     Gelişim Haritası — sporcu × test: ilk → son test % değişimi, ekrandaki ısı tonlarıyla; satır
                       sonunda sporcunun gelişim oranı, altta takım ortalaması.
     Sporcu Gelişimi — her sporcu için test test ilk / son değer, fark, değişim %, durum ve
                       yanında takımın ortalama değişimi.
     Test sayfaları  — seçilen her test için dört özet kutusu, sporcu sıralaması (ilk → son) ve
                       (sağ/sol, ara süre gibi parçaları olan testte) iki testin ayrıntısı.
     Ham Veri        — seçilen aşamaların kayıtları, süzülebilir uzun tablo.

   Rakamlar ekrandakiyle AYNI hesaptan gelir (tdBuild / tdHeadline / tdView, 337-team-data):
   sporcunun değişimi ilk → son test, yön düzeltilmiş (tdGain: sprintte süre düşerse artı);
   takımın değişimi o testte karşılaştırılabilen sporcuların değişimlerinin ortalaması; kategori,
   genel ve sporcu toplamları % ortalaması değil GELİŞEN ORANI. Test ve sporcu sayfalarındaki
   "Fark", "Değişim %" ve takım ortalaması hücreleri Excel formülüdür (sonucu da yazılı): koç
   hücreye tıklayıp hesabı görebilir. Formülün yuvarlaması (0,1 puan) ekranınkiyle aynıdır.

   Koç çıktıya girecek AŞAMALARI seçer (tdxStagePick): İlk test, Ara testler, Son test. Her
   sporcunun her ölçüdeki kendi serisi üçe ayrılır: ilk ölçüm, aradakiler, son ölçüm. Seçilen
   aşamalar tablolarda sütun olur (ara testler ay ay); değişim % seçilen en erken aşamadan en geç
   aşamaya (İlk + Son → ilk → son; İlk + Ara → ilk → son ara test; Ara + Son → ilk ara → son).
   İki ölçümü kalmayan sporcu değişime girmez; değeri tabloda görünür.

   Tasarım "kutucuk" dilinin yazdırmaya uygun açık hâli: BEYAZ zemin, köşesiz birleşik açık gri
   hücreler (aralarında beyaz ince çizgi), gelişme yeşil / gerileme kırmızı, tonlar ekranın ısı
   haritasıyla aynı basamaklarda (±2, ±5); öne çıkan limon. Bütün sayfalar yatay A4'e (genişliğe
   sığdırılarak) basılır. Başlık bandında TAKIMIN logosu; uygulamanın logosu ya da adı yer almaz.
   ========================================================= */
const TDX={page:'FFFFFF',panel:'F6F7F9',tile:'ECEEF1',tileH:'E2E5EA',head:'ECEEF1',
  text:'15171A',text2:'3B3F46',muted:'6B7079',dim:'A4A9B1',
  band:'ECEEF1',crest:'E2E5EA',accent:'1F6FB2',
  lime:'D4FF1A',limeD:'8FB300',ink:'0B0B0C',up:'1E8E3E',dn:'D93025',same:'9AA0A6'};
const TDX_FONT='Arial';
/* color-mix(a t, b): "yeşilin %30'u beyazın üstünde" tonu, düz renk olarak. */
const tdxMix=(a,b,t)=>{const p=h=>[0,2,4].map(i=>parseInt(h.slice(i,i+2),16));const A=p(a),B=p(b);
  return A.map((x,i)=>Math.round(B[i]+(x-B[i])*t).toString(16).padStart(2,'0')).join('').toUpperCase();};
const TDX_TIER={p1:tdxMix(TDX.up,TDX.page,.14),p2:tdxMix(TDX.up,TDX.page,.30),p3:tdxMix(TDX.up,TDX.page,.50),
  n1:tdxMix(TDX.dn,TDX.page,.14),n2:tdxMix(TDX.dn,TDX.page,.30),n3:tdxMix(TDX.dn,TDX.page,.50),
  z:tdxMix(TDX.same,TDX.page,.25),x:tdxMix(TDX.text,TDX.page,.06)};
const TDX_PCT='+0.0%;"−"0.0%;0.0%';
const TDX_DATE='dd.mm.yyyy';
const tdxFill=h=>({type:'pattern',pattern:'solid',fgColor:{argb:'FF'+h}});
const tdxFont=(o={})=>({name:TDX_FONT,size:o.sz||10,bold:!!o.b,italic:!!o.i,color:{argb:'FF'+(o.fc||TDX.text)}});
const TDX_EDGE={style:'medium',color:{argb:'FF'+TDX.page}};
const tdxRich=(...runs)=>({richText:runs.filter(r=>r&&r.text!=null&&r.text!=='').map(r=>({text:String(r.text),font:tdxFont(r)}))});
/* Excel sütun genişliği (karakter) → piksel, varsayılan yazı tipinde (en geniş rakam 7 px). */
const tdxPx=w=>Math.round(w*7);
const tdxDateOf=s=>{const[y,m,d]=String(s).split('-').map(Number);return new Date(Date.UTC(y,m-1,d));};
const tdxNumFmt=d=>d===0?'0':d===1?'0.0':'0.00';
const tdxSignFmt=d=>{const b=tdxNumFmt(d);return`+${b};"−"${b};${b}`;};
/* Ondalık: süre ve hız iki basamak (ekrandaki tdFmt), gerisi bir; hepsi tam sayıysa sıfır. */
function tdxDec(m,vals){
  if(m.u==='s'||m.u==='m/s')return 2;
  const v=vals.filter(x=>x!=null&&isFinite(x));
  return v.length&&v.every(x=>Math.abs(x-Math.round(x))<1e-9)?0:1;
}
const tdxMean=v=>v.length?v.reduce((t,x)=>t+x,0)/v.length:null;

/* ── hücre yazıcıları ──
   tdxPut: tek hücre. st: bg, fc, sz, b, i, al, va, wrap, ind, fmt; edges: hangi kenarlarda
   zemin renginde ayraç ('tlbr' — varsayılan dördü de; '' hiçbiri). Kutucuklar arasındaki
   2 px'lik aralık bu ayraçtır. */
function tdxPut(ws,r,c,v,st={}){
  const cell=ws.getCell(r,c);
  if(v!==undefined)cell.value=v;
  cell.font=tdxFont(st);
  cell.fill=tdxFill(st.bg||TDX.panel);
  cell.alignment={vertical:st.va||'middle',horizontal:st.al||'left',wrapText:!!st.wrap,indent:st.ind||0};
  if(st.fmt)cell.numFmt=st.fmt;
  const e=st.edges==null?'tlbr':st.edges;
  if(e){const b={};if(e.includes('t'))b.top=TDX_EDGE;if(e.includes('l'))b.left=TDX_EDGE;if(e.includes('b'))b.bottom=TDX_EDGE;if(e.includes('r'))b.right=TDX_EDGE;cell.border=b;}
  return cell;
}
/* Birleşik alan: önce birleştirilir (ExcelJS'te birleşen hücreler ana hücrenin biçimini paylaşır),
   sonra ana hücre yazılır — dolgu ve kenarlar bütün alana uyar. */
function tdxArea(ws,r1,c1,r2,c2,v,st={}){
  if(r1!==r2||c1!==c2)ws.mergeCells(r1,c1,r2,c2);
  return tdxPut(ws,r1,c1,v,st);
}
/* Sütunları [from..to] aralığında n bitişik gruba, toplam genişlikleri birbirine yakın olacak
   biçimde böler (kutucuk sıraları için). → [[c1,c2],…] (1 tabanlı). */
function tdxSpans(W,n,from=1,to=W.length){
  const cols=[];for(let c=from;c<=to;c++)cols.push(c);
  n=Math.max(1,Math.min(n,cols.length));
  const tot=cols.reduce((t,c)=>t+W[c-1],0);
  const out=[];let start=0,acc=0;
  for(let i=0;i<cols.length;i++){
    acc+=W[cols[i]-1];
    const left=n-out.length-1,rest=cols.length-i-1;
    if(left>0&&(acc>=tot*(out.length+1)/n-W[cols[i]-1]/2||rest===left)&&rest>=left){out.push([cols[start],cols[i]]);start=i+1;}
  }
  out.push([cols[start],cols[cols.length-1]]);
  return out;
}
/* Yeni sayfa: beyaz zemin (sütun biçimi olarak), ızgara çizgileri kapalı, yatay A4, genişliğe sığdır. */
function tdxSheet(wb,name,W,tab){
  const ws=wb.addWorksheet(name,{
    properties:{tabColor:{argb:'FF'+(tab||TDX.tileH)},defaultRowHeight:18},
    views:[{showGridLines:false}],
    pageSetup:{paperSize:9,orientation:'landscape',fitToPage:true,fitToWidth:1,fitToHeight:0,horizontalCentered:true,
      margins:{left:.25,right:.25,top:.35,bottom:.35,header:.15,footer:.15}}});
  const all=Math.max(W.length+24,48);
  for(let c=1;c<=all;c++){const col=ws.getColumn(c);col.width=c<=W.length?W[c-1]:10;col.fill=tdxFill(TDX.page);}
  ws._tdxW=W;
  return ws;
}
const tdxRow=(ws,r,h)=>{ws.getRow(r).height=h;};
/* Yatay A4'te basılabilir alan (pt): 297 × 210 mm, kenar boşlukları düşülmüş, alt bilgiye pay bırakılmış. */
const TDX_PAGE={w:800,h:525};
/* Sabit ölçek: sayfa genişliği ve verilen en uzun blok (satır aralığı listesi) tek A4 sayfasına
   sığsın. Elle konan sayfa sonları "sığdır" kipinde yok sayıldığı için bu sayfalarda ölçek elle. */
function tdxScale(ws,blocks){
  const wpt=ws._tdxW.reduce((t,w)=>t+tdxPx(w),0)*.75;
  const hpt=Math.max(1,...blocks.map(([a,b])=>{let t=0;for(let i=a;i<=b;i++)t+=ws.getRow(i).height||15;return t;}));
  ws.pageSetup.fitToPage=false;
  ws.pageSetup.scale=Math.max(40,Math.min(100,Math.floor(Math.min(TDX_PAGE.w/wpt,TDX_PAGE.h/hpt)*100)));
}
/* Satırdaki boşluk: zemin renginde, kenarsız. */
function tdxGapRow(ws,r,h){tdxRow(ws,r,h);for(let c=1;c<=ws._tdxW.length;c++)tdxPut(ws,r,c,null,{bg:TDX.page,edges:''});}
/* Alt bilgi (yazdırma): sol takım + sayfa adı, sağ sayfa numarası. */
function tdxFooter(ws,ctx,title){
  const q=s=>String(s||'').replace(/&/g,'&&');
  ws.headerFooter={oddFooter:`&L&8${q(ctx.team)} · ${q(title)}&R&8${q(ctx.L('Sayfa','Page'))} &P / &N`};
}

/* ── başlık bandı ──
   Üç kutucuk: takım logosu (sol), başlık (orta), testi alan antrenör ve tarih (sağ). */
function tdxBand(ws,ctx,{eyebrow,title,sub}){
  const W=ws._tdxW,n=W.length;
  let k=1,acc=W[0];while(k<n-2&&acc<13){acc+=W[k];k++;}
  let j=n,accR=0;while(j>k+1&&accR<25){accR+=W[j-1];j--;}
  /* Başlık kutucuğu dar kalırsa başlık küçülür, alt yazı satırlara kırılır (satır yüksekliği büyür). */
  const tpx=W.slice(k,j).reduce((t,w)=>t+tdxPx(w),0)-16;
  const tsz=Math.max(11,Math.min(17,Math.floor(tpx/(String(title).length*.62))));
  const subLines=Math.max(1,Math.ceil(String(sub||'').length*5.3/Math.max(80,tpx)));
  const H=[10,18,Math.max(24,tsz*1.75),Math.max(20,subLines*12.5+6),10];H.forEach((h,i)=>tdxRow(ws,1+i,h));
  tdxArea(ws,1,1,5,k,null,{bg:TDX.crest});
  const tEnd=j;
  const rows=[[null,{}],[eyebrow,{fc:TDX.accent,sz:8.5,b:true,va:'bottom'}],[title,{fc:TDX.text,sz:tsz,b:true}],[sub,{fc:TDX.muted,sz:9.5,va:'top',wrap:true}],[null,{}]];
  rows.forEach(([v,st],i)=>tdxArea(ws,1+i,k+1,1+i,tEnd,v,{...st,bg:TDX.band,ind:1,edges:i===0?'tl':i===4?'bl':'l'}));
  const cr=[[null,{}],[ctx.L('TESTİ ALAN ANTRENÖR','TEST ADMINISTERED BY'),{fc:TDX.accent,sz:8,b:true,va:'bottom'}],
    [ctx.coach||'—',{fc:TDX.text,sz:12.5,b:true}],[ctx.L(`Rapor tarihi: ${ctx.today}`,`Report date: ${ctx.today}`),{fc:TDX.muted,sz:9,va:'top'}],[null,{}]];
  cr.forEach(([v,st],i)=>tdxArea(ws,1+i,j+1,1+i,n,v,{...st,bg:TDX.band,ind:1,edges:i===0?'tlr':i===4?'blr':'lr'}));
  if(ctx.logo&&ctx.logoId!=null){
    const cw=W.slice(0,k).reduce((t,w)=>t+tdxPx(w),0),bh=H.reduce((t,h)=>t+h*4/3,0);
    const maxH=Math.min(bh-18,76),maxW=Math.max(24,cw-18);
    let h=maxH,w=h*ctx.logo.w/ctx.logo.h;if(w>maxW){w=maxW;h=w*ctx.logo.h/ctx.logo.w;}
    let x=(cw-w)/2,col=0;while(col<k-1&&x>tdxPx(W[col])){x-=tdxPx(W[col]);col++;}
    let y=(bh-h)/2,row=0;while(row<4&&y>H[row]*4/3){y-=H[row]*4/3;row++;}
    ws.addImage(ctx.logoId,{tl:{nativeCol:col,nativeColOff:Math.round(x*9525),nativeRow:row,nativeRowOff:Math.round(y*9525)},
      ext:{width:Math.round(w),height:Math.round(h)},editAs:'oneCell'});
  }
  tdxGapRow(ws,6,10);
  return 7;
}
/* Bölüm başlığı: limon kare + başlık; altında açıklama (verilirse). → sonraki satır. */
function tdxSection(ws,r,title,desc,c1=1,c2=ws._tdxW.length){
  tdxRow(ws,r,24);
  tdxArea(ws,r,c1,r,c2,tdxRich({text:'■  ',fc:TDX.limeD,sz:11,b:true},{text:title,fc:TDX.text,sz:12,b:true}),{bg:TDX.page,edges:'',va:'bottom'});
  r++;
  if(desc){
    const px=ws._tdxW.slice(c1-1,c2).reduce((t,w)=>t+tdxPx(w),0);
    const lines=Math.max(1,Math.ceil(desc.length*5.4/Math.max(200,px-16)));
    tdxRow(ws,r,Math.max(16,lines*12.5+4));
    tdxArea(ws,r,c1,r,c2,desc,{bg:TDX.page,fc:TDX.muted,sz:9,wrap:true,va:'top',edges:''});
    r++;
  }
  tdxGapRow(ws,r,6);
  return r+1;
}
/* Tablo başlık satırı. cols: [[c1,c2,metin,hizalama],…] */
function tdxHead(ws,r,cols,h=30){
  tdxRow(ws,r,h);
  cols.forEach(([c1,c2,t,al])=>tdxArea(ws,r,c1,r,c2,t,{bg:TDX.tile,fc:TDX.muted,sz:8,b:true,al:al||'center',wrap:true,ind:al==='left'?1:0}));
}
/* Gelişen / aynı / gerileyen payı, ekrandaki çubuğun yazıyla çizilmiş hâli (blok karakterler). */
function tdxBar(up,same,dn,len=30){
  const t=up+same+dn;
  if(!t)return tdxRich({text:'█'.repeat(len),fc:TDX.tileH,sz:6});
  const raw=[up,same,dn].map(x=>x/t*len);
  const n=raw.map((x,i)=>([up,same,dn][i]>0?Math.max(1,Math.floor(x)):0));
  let d=len-n.reduce((a,b)=>a+b,0);
  const ord=raw.map((x,i)=>[x-Math.floor(x),i]).sort((a,b)=>b[0]-a[0]);
  for(let i=0;d!==0&&i<12;i++){const k=ord[i%3][1];if(d>0&&[up,same,dn][k]>0){n[k]++;d--;}else if(d<0&&n[k]>1){n[k]--;d++;}}
  return tdxRich({text:'█'.repeat(n[0]),fc:TDX.up,sz:6},{text:'█'.repeat(n[1]),fc:TDX.same,sz:6},{text:'█'.repeat(n[2]),fc:TDX.dn,sz:6});
}
/* Gösterge kutucuğu: etiket, büyük değer, (çubuk), alt yazı — dört satır. */
function tdxTile(ws,r,c1,c2,{label,value,bar,sub,bg,vfc,lime}){
  const B=lime?TDX.lime:(bg||TDX.tile),fc=lime?TDX.ink:TDX.text,mu=lime?'3A4A00':TDX.muted;
  tdxArea(ws,r,c1,r,c2,label,{bg:B,fc:mu,sz:8,b:true,ind:1,va:'bottom',edges:'tlr'});
  tdxArea(ws,r+1,c1,r+1,c2,value,{bg:B,fc:vfc||fc,sz:20,b:true,ind:1,edges:'lr'});
  tdxArea(ws,r+2,c1,r+2,c2,bar||null,{bg:B,ind:1,edges:'lr',va:'top'});
  tdxArea(ws,r+3,c1,r+3,c2,sub||null,{bg:B,fc:mu,sz:9,ind:1,va:'top',wrap:true,edges:'blr'});
}
const tdxTileRows=(ws,r)=>{tdxRow(ws,r,20);tdxRow(ws,r+1,32);tdxRow(ws,r+2,10);tdxRow(ws,r+3,30);};
/* Büyük sayı + küçük ek ("71" + "%"). */
const tdxBig=(v,suf,fc,sz=22)=>tdxRich({text:v,fc:fc||TDX.text,sz,b:true},{text:suf,fc:TDX.muted,sz:Math.round(sz*.55),b:true});
/* Değişimin hücre tonu: ekranın tdTierOf'u (yönsüz ölçü nötr). */
const tdxTierBg=(m,g)=>g==null?TDX.panel:TDX_TIER[m.dir?tdTier(g):'x'];
/* Durum yazısı ve rengi. */
function tdxState(L,g,scored){
  if(g==null)return{t:'—',fc:TDX.muted};
  if(!scored)return g>0?{t:L('↑ Arttı','↑ Rose'),fc:TDX.text2}:g<0?{t:L('↓ Azaldı','↓ Fell'),fc:TDX.text2}:{t:L('● Aynı','● Same'),fc:TDX.muted};
  return g>0?{t:L('▲ Gelişti','▲ Improved'),fc:TDX.up}:g<0?{t:L('▼ Geriledi','▼ Declined'),fc:TDX.dn}:{t:L('● Aynı','● Same'),fc:TDX.muted};
}
const tdxDirTxt=(L,m)=>m.dir==='lo'?L('↓ Düşük daha iyi','↓ Lower is better'):m.dir?L('↑ Yüksek daha iyi','↑ Higher is better'):L('Yönü yok','No direction');
/* Bir değişimin formülü (sonucuyla): ROUND((son − ilk) / |ilk|, 3), düşük-iyi testte işaret çevrilir.
   0,001 = %0,1 — ekrandaki tdGain'in bir ondalık yuvarlamasıyla aynı. */
const tdxPctF=(m,fa,la,g)=>({formula:`ROUND(${m.dir==='lo'?'-':''}(${la}-${fa})/ABS(${fa}),3)`,result:g/100});
const tdxSheetName=(s,used)=>{
  const b=String(s||'').replace(/[\[\]*?\/\\:]/g,' ').replace(/\s+/g,' ').trim().replace(/^'+|'+$/g,'').slice(0,31)||'Test';
  let n=b,i=2;while(used.has(n.toLocaleLowerCase('tr'))){const suf=` (${i++})`;n=b.slice(0,31-suf.length)+suf;}
  used.add(n.toLocaleLowerCase('tr'));return n;
};

/* Takım logosu: uygulamanın bütün okuma yollarıyla (doğrudan, /api/crest, taze) PNG'ye çevrilir
   (readDrawable, 130-crest-week-image). Okunamazsa çıktı logosuz çıkar, hata vermez. */
async function tdxLogo(setup){
  const raw=(setup&&setup.logo)||teamLogo();
  if(!hasMedia(raw))return null;
  const src=mediaSrc(raw);
  if(!src||src===LM_BLANK)return null;
  const render=im=>{
    let w=im.naturalWidth,h=im.naturalHeight;const k=Math.min(1,360/Math.max(w,h));
    w=Math.max(1,Math.round(w*k));h=Math.max(1,Math.round(h*k));
    const c=document.createElement('canvas');c.width=w;c.height=h;
    const g=c.getContext('2d');g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';g.drawImage(im,0,0,w,h);
    return{url:c.toDataURL('image/png'),w,h};
  };
  try{const out=await readDrawable(src,render);return out&&out.url?out:null;}catch(e){return null;}
}

/* Aşama seçimi → tdBuild'in seri süzgeci. Her ölçünün serisi (eskiden yeniye) ilk / ara / son
   olarak etiketlenir (stg: F / I / L, n0: süzgeçten önceki ölçüm sayısı) ve yalnız seçilen
   aşamalar kalır. Tek ölçümü olan sporcunun ölçümü hem ilk hem son sayılır: kalır, değişimi yok. */
function tdxStagePick(stg){
  return s=>{const n=s.length;
    if(n<2)return s.map(e=>({...e,n0:n,stg:stg.L?'L':stg.F?'F':'I'}));
    return s.map((e,i)=>({...e,n0:n,stg:i===0?'F':i===n-1?'L':'I'})).filter(e=>stg[e.stg]);};
}
/* Pencere için aşamaların özeti: ilk / son ölçümün en sık tarihi, ara testlerin ayları. */
function tdxStageInfo(athletes){
  const F=new Map(),Lm=new Map(),I=new Set();let multi=0;
  (athletes||[]).forEach(a=>{const ds=[...new Set((a.tests||[]).filter(t=>t&&t.date).map(t=>t.date))].sort();
    if(!ds.length)return;if(ds.length>1)multi++;
    F.set(ds[0],(F.get(ds[0])||0)+1);if(ds.length>1)Lm.set(ds[ds.length-1],(Lm.get(ds[ds.length-1])||0)+1);
    ds.slice(1,-1).forEach(d=>I.add(d.slice(0,7)));});
  const top=m=>[...m.entries()].sort((a,b)=>b[1]-a[1])[0]?.[0]||null;
  return{first:top(F),last:top(Lm),mids:[...I].sort(),multi};
}

/* ═════════════ ÇIKTI ═════════════ */
async function tdExcelExport({athletes,setup,ids,sheets,coach,stg,Lx}){
  await needLibs('exceljs');
  const L=Lx,tr=Lx('tr','en')==='tr';
  const up=s=>String(s).toLocaleUpperCase(tr?'tr':'en');
  /* Mesafe adları ("20m", "0-5 m") büyük harfe çevrilmez: "M" metre okunmaz. */
  const uh=s=>/\d\s*m\b/i.test(String(s))?String(s):up(s);
  const uu=m=>m.u?` (${m.u})`:'';
  const ML=tr?MN_TR:MN_EN;
  const longDate=s=>{const[y,m,d]=s.split('-').map(Number);return`${d} ${ML[m-1]} ${y}`;};
  const team=setup.teamName||L('Takım','Team');
  const sel=new Set(ids);
  const stages=['F','I','L'].filter(k=>stg&&stg[k]);
  if(stages.length<2)throw new Error(L('Değişim için en az iki aşama seç (ilk, ara, son test).','Pick at least two stages (first, mid, latest test) for a change.'));
  const roster=[...athletes].sort(byAthleteName);
  const model=tdBuild(roster,tdItems().filter(m=>sel.has(m.id)),tdxStagePick(stg));
  const moLbl=mo=>{const[y,m]=mo.split('-').map(Number);return`${ML[m-1]} ${y}`;};
  const moOf=d=>String(d||'').slice(0,7);
  const ddot=d=>fd(d).replace(/\//g,'.');
  /* Değişimin iki ucu: seçilen en erken ve en geç aşama. */
  const sA=stages[0],sB=stages[stages.length-1];
  const STN={F:L('İlk test','First test'),I:L('Ara test','Mid test'),L:L('Son test','Latest test')};
  const nameA=sA==='I'?L('İlk ara test','First mid test'):STN[sA],nameB=sB==='I'?L('Son ara test','Last mid test'):STN[sB];
  const chain=stages.map(k=>k==='I'?L('Ara testler','Mid tests'):STN[k]).join(' → ');
  /* Satır, değişimin son ucunda ölçülmüş mü (sıralamaya girer) — yoksa en altta. */
  const atEnd=rr=>rr.s.length>=2||rr.last.stg===sB||rr.last.n0<2;
  /* Değer sütunları: seçilen aşamalar; ara testler ay ay. Bütün satırlar aynı tarihteyse başlıkta tarih. */
  const colsFor=es=>{const c=[];
    if(stg.F)c.push({k:'F'});
    if(stg.I)[...new Set(es.filter(e=>e.stg==='I').map(e=>moOf(e.d)))].sort().forEach(mo=>c.push({k:'I',mo}));
    if(stg.L)c.push({k:'L'});
    c.forEach(x=>{const ds=[...new Set(es.filter(e=>e.stg===x.k&&(x.k!=='I'||moOf(e.d)===x.mo)).map(e=>e.d))];x.date=ds.length===1?ds[0]:null;});
    return c;};
  const colIx=(cols,e)=>cols.findIndex(x=>x.k===e.stg&&(x.k!=='I'||x.mo===moOf(e.d)));
  const colHead=x=>x.k==='I'?L(`ARA TEST\n${moLbl(x.mo)}`,`MID TEST\n${moLbl(x.mo)}`)
    :(x.k==='F'?L('İLK TEST','FIRST TEST'):L('SON TEST','LATEST TEST'))+(x.date?`\n${ddot(x.date)}`:'');
  /* Değişimi olmayan satırın durumu. */
  const stTxt=(rr,sc)=>{
    if(rr.g!=null)return tdxState(L,rr.g,sc);
    if(rr.s.length>=2)return{t:L('İlk değer 0 · % yok','First value 0 · no %'),fc:TDX.muted};
    if(rr.last.n0<2)return{t:L('Tek test','Single test'),fc:TDX.muted};
    return{t:rr.last.stg===sA?L(`${nameB} yok`,`No ${nameB.toLowerCase()}`):L(`${nameA} yok`,`No ${nameA.toLowerCase()}`),fc:TDX.muted};};
  const M=model.M.filter(x=>x.n>0);
  if(!M.length)throw new Error(L('Seçilen testlerde ölçüm yok.','The selected tests have no measurements.'));
  const hl=tdHeadline(model);
  const cats=model.cats.filter(c=>c.ms.some(x=>x.n>0));
  const catOf=id=>cats.find(c=>c.g.id===id);
  const catLbl=g=>L(g.tr,g.en);
  const nm=m=>L(m.tr,m.en);
  const span=(()=>{const ds=model.M.flatMap(X=>X.per.flatMap(r=>r.s.map(e=>e.d))).sort();
    return ds.length?`${chain}  ·  ${moLbl(moOf(ds[0]))} → ${moLbl(moOf(ds[ds.length-1]))}`:chain;})();
  /* Her testin ondalığı ve karşılaştırılan sporcuların ilk / son ortalaması. */
  const info=new Map(M.map(X=>{
    const vals=X.per.flatMap(r=>r.s.map(x=>x.v)),dec=tdxDec(X.m,vals);
    const gs=X.per.filter(r=>r.g!=null);
    const fAvg=tdxMean(gs.map(r=>r.first.v)),lAvg=tdxMean(gs.map(r=>r.last.v));
    return[X.m.id,{dec,adec:Math.max(dec,1),gs,fAvg,lAvg,same:X.cmp-X.up-X.dn}];}));

  const wb=new ExcelJS.Workbook();
  wb.creator=coach||team;wb.lastModifiedBy=coach||team;wb.created=new Date();wb.modified=new Date();
  wb.title=`${team} · ${L('Takım Verileri','Team Data')}`;wb.company=setup.clubName||team;
  const ctx={L,team,coach,today:longDate(fmt(today)),logo:await tdxLogo(setup),logoId:null};
  if(ctx.logo)ctx.logoId=wb.addImage({base64:ctx.logo.url,extension:'png'});
  const eyebrow=x=>up([L('Takım Verileri','Team Data'),team,x].filter(Boolean).join(' · '));
  const used=new Set();
  
  /* ─── 1 · ÖZET ─── */
  {
    const W=[30,8,17,10,14,11,11,11,13,10,9,11,12];
    const ws=tdxSheet(wb,tdxSheetName(L('Özet','Summary'),used),W,TDX.lime);
    const n=W.length;
    let r=tdxBand(ws,ctx,{eyebrow:eyebrow(''),title:L(`Takımın gelişimi · ${nameA} → ${nameB}`,`How the squad developed · ${nameA} → ${nameB}`),
      sub:[span,L(`${M.length} test seçildi`,`${M.length} tests selected`)].filter(Boolean).join('  ·  ')});
    /* Dört gösterge */
    const sp=tdxSpans(W,4);tdxTileRows(ws,r);
    const best=hl.bestCat,weak=hl.weakCat&&hl.weakCat!==hl.bestCat?hl.weakCat:null;
    tdxTile(ws,r,sp[0][0],sp[0][1],{label:L('GELİŞEN ÖLÇÜM','IMPROVED MEASURES'),lime:true,
      value:hl.allPct==null?'—':tdxRich({text:hl.allPct,fc:TDX.ink,sz:22,b:true},{text:'%',fc:'3A4A00',sz:12,b:true}),
      bar:tdxBar(model.up,model.same,model.dn),
      sub:model.cmp?L(`${model.up} gelişti · ${model.same} aynı · ${model.dn} geriledi`,`${model.up} up · ${model.same} same · ${model.dn} down`):L('ikinci test girilince hesaplanır','needs a second test')});
    tdxTile(ws,r,sp[1][0],sp[1][1],{label:L('EN GÜÇLÜ ALAN','STRONGEST AREA'),value:best?tdxRich({text:catLbl(best.g),sz:15,b:true}):'—',
      sub:best?L(`%${best.pct} gelişen · ${best.up}/${best.cmp} karşılaştırma`,`${best.pct}% improved · ${best.up}/${best.cmp} comparisons`):'—'});
    tdxTile(ws,r,sp[2][0],sp[2][1],{label:L('GELİŞİM ALANI','AREA TO DEVELOP'),value:weak?tdxRich({text:catLbl(weak.g),sz:15,b:true}):'—',
      sub:weak?L(`%${weak.pct} gelişen · ${weak.up}/${weak.cmp} karşılaştırma`,`${weak.pct}% improved · ${weak.up}/${weak.cmp} comparisons`):L('tek kategoride veri var','one category has data')});
    tdxTile(ws,r,sp[3][0],sp[3][1],{label:L('EN ÇOK GELİŞEN','MOST IMPROVED'),value:hl.topAth?tdxRich({text:hl.topAth.a.name||'—',sz:15,b:true}):'—',
      sub:hl.topAth?L(`${hl.topAth.up}/${hl.topAth.cmp} ölçümde gelişti · %${Math.round(hl.topAth.up/hl.topAth.cmp*100)}`,`improved in ${hl.topAth.up} of ${hl.topAth.cmp} measures · ${Math.round(hl.topAth.up/hl.topAth.cmp*100)}%`):'—'});
    r+=4;tdxGapRow(ws,r++,8);
    /* Kategori kutucukları */
    const cs=tdxSpans(W,cats.length);tdxTileRows(ws,r);
    cats.forEach((c,i)=>{const[c1,c2]=cs[i];
      tdxTile(ws,r,c1,c2,{label:up(catLbl(c.g)),
        value:c.scored?(c.pct==null?tdxRich({text:'—',sz:20,b:true}):tdxRich({text:c.pct,sz:20,b:true},{text:'%',fc:TDX.muted,sz:11,b:true},{text:'  '+L('gelişen','improved'),fc:TDX.muted,sz:9,b:true}))
          :tdxRich({text:c.ath,sz:20,b:true},{text:'  '+L('sporcu ölçüldü','measured'),fc:TDX.muted,sz:9,b:true}),
        bar:c.scored?tdxBar(c.up,c.same,c.dn,16):null,
        sub:c.scored?(c.cmp?L(`${c.ms.length} test · ${c.up}/${c.cmp} karşılaştırma`,`${c.ms.length} tests · ${c.up}/${c.cmp} comparisons`):L('ikinci test bekleniyor','awaiting a second test'))
          :L(`${c.ms.length} ölçü · toplama girmez`,`${c.ms.length} measures · not in totals`)});});
    r+=4;tdxGapRow(ws,r++,14);
    /* Test test takımın değişimi */
    r=tdxSection(ws,r,L('Test özeti · takımın değişimi','Test summary · how the squad changed'),
      L(`Her satır bir test. ${nameA} / ${nameB} ortalaması: iki uçta da ölçülen (karşılaştırılabilen) sporcuların ortalaması. Takım değişimi: bu sporcuların kendi ${nameA.toLocaleLowerCase('tr')} → ${nameB.toLocaleLowerCase('tr')} değişimlerinin ortalaması, yön düzeltilmiş (artı her zaman gelişme). Ekrandaki "Takım ort. değişim" ile aynı sayıdır.`,
        `One row per test. ${nameA} / ${nameB} average: mean of the athletes measured at both ends (comparable). Squad change: the mean of those athletes\' own ${nameA.toLowerCase()} → ${nameB.toLowerCase()} changes, direction-corrected (plus is always improvement). Same number as "Team avg. change" on screen.`));
    tdxHead(ws,r,[[1,1,L('TEST','TEST'),'left'],[2,2,L('BİRİM','UNIT')],[3,3,L('YÖN','DIRECTION')],[4,4,L('ÖLÇÜLEN','MEASURED')],[5,5,L('KARŞILAŞTIRMA','COMPARED')],
      [6,6,`${up(nameA)} ${L('ORT.','AVG')}`],[7,7,`${up(nameB)} ${L('ORT.','AVG')}`],[8,8,L('FARK','DIFFERENCE')],[9,9,L('TAKIM DEĞİŞİMİ','SQUAD CHANGE')],
      [10,10,L('GELİŞEN','IMPROVED')],[11,11,L('AYNI','SAME')],[12,12,L('GERİLEYEN','DECLINED')],[13,13,L('GELİŞEN ORANI','IMPROVED RATE')]],34);
    ws.getCell(r,9).fill=tdxFill(TDX.lime);ws.getCell(r,9).font=tdxFont({fc:TDX.ink,sz:8,b:true});
    r++;
    cats.forEach(c=>{
      tdxRow(ws,r,22);
      tdxArea(ws,r,1,r,8,up(catLbl(c.g)),{bg:TDX.tileH,fc:TDX.text,sz:9,b:true,ind:1});
      tdxArea(ws,r,9,r,n,c.scored?(c.cmp?L(`%${c.pct} gelişen · ${c.up}/${c.cmp} karşılaştırma`,`${c.pct}% improved · ${c.up}/${c.cmp} comparisons`):L('ikinci test bekleniyor','awaiting a second test'))
        :L(`${c.ath} sporcu ölçüldü · gelişim toplamına girmez`,`${c.ath} athletes measured · not in improvement totals`),{bg:TDX.tileH,fc:TDX.muted,sz:9,al:'right',ind:1});
      r++;
      c.ms.filter(X=>X.n>0).forEach(X=>{const m=X.m,I=info.get(m.id),cmp=X.cmp>0,sc=!!m.dir;
        tdxRow(ws,r,21);
        tdxPut(ws,r,1,nm(m)+(m.note?`  (${L(m.note[0],m.note[1])})`:''),{b:true,ind:1,sz:9.5});
        if(m.note){const cell=ws.getCell(r,1);cell.value=tdxRich({text:nm(m),b:true,sz:9.5},{text:`  ${L(m.note[0],m.note[1])}`,fc:TDX.muted,sz:8});}
        tdxPut(ws,r,2,m.u||'—',{al:'center',fc:TDX.text2,sz:9});
        tdxPut(ws,r,3,tdxDirTxt(L,m),{al:'center',fc:m.dir?TDX.text2:TDX.muted,sz:8.5});
        tdxPut(ws,r,4,X.n,{al:'center'});
        tdxPut(ws,r,5,X.cmp,{al:'center',fc:cmp?TDX.text:TDX.muted});
        tdxPut(ws,r,6,cmp?I.fAvg:'—',{al:'center',fmt:tdxNumFmt(I.adec),fc:TDX.text2});
        tdxPut(ws,r,7,cmp?I.lAvg:'—',{al:'center',fmt:tdxNumFmt(I.adec),b:true});
        tdxPut(ws,r,8,cmp?I.lAvg-I.fAvg:'—',{al:'center',fmt:tdxSignFmt(I.adec),fc:TDX.text2});
        tdxPut(ws,r,9,cmp?X.avg/100:'—',{al:'center',fmt:TDX_PCT,b:true,bg:cmp?tdxTierBg(m,X.avg):TDX.panel,fc:cmp?TDX.text:TDX.muted});
        tdxPut(ws,r,10,sc&&cmp?X.up:'—',{al:'center',fc:sc&&X.up?TDX.up:TDX.muted,b:sc&&X.up>0});
        tdxPut(ws,r,11,sc&&cmp?I.same:'—',{al:'center',fc:TDX.muted});
        tdxPut(ws,r,12,sc&&cmp?X.dn:'—',{al:'center',fc:sc&&X.dn?TDX.dn:TDX.muted,b:sc&&X.dn>0});
        tdxPut(ws,r,13,sc&&cmp?X.up/X.cmp:'—',{al:'center',fmt:'0%',b:true,fc:sc&&cmp?TDX.text:TDX.muted});
        r++;});
    });
    /* Genel toplam */
    tdxRow(ws,r,24);
    tdxArea(ws,r,1,r,9,L('Bütün seçilen testler · gelişim toplamına girenler (yönü olan, antropometri hariç)','All selected tests · those counted towards development (with a direction, anthropometry excluded)'),{bg:TDX.tile,fc:TDX.text2,sz:9,b:true,ind:1});
    tdxPut(ws,r,10,model.cmp?model.up:'—',{bg:TDX.tile,al:'center',b:true,fc:TDX.up});
    tdxPut(ws,r,11,model.cmp?model.same:'—',{bg:TDX.tile,al:'center',fc:TDX.muted});
    tdxPut(ws,r,12,model.cmp?model.dn:'—',{bg:TDX.tile,al:'center',b:true,fc:TDX.dn});
    tdxPut(ws,r,13,model.cmp?model.up/model.cmp:'—',{bg:TDX.lime,al:'center',b:true,fc:TDX.ink,fmt:'0%'});
    r++;tdxGapRow(ws,r++,16);
    /* Hesap notları */
    r=tdxSection(ws,r,L('Yüzdeler nasıl hesaplandı?','How the percentages are calculated'));
    [L(`Değişim % = (son − ilk) ÷ |ilk| × 100, sporcunun kendi ${nameA.toLocaleLowerCase('tr')} ile ${nameB.toLocaleLowerCase('tr')} arasında (bu çıktının aşamaları: ${chain}). İlk test sporcunun o ölçüdeki ilk kaydı, son test en son kaydı, ara testler aradakilerdir.`+' Düşük değerin daha iyi olduğu testlerde (sprint ve çeviklik süreleri, fark / asimetri, yağ oranı) işaret çevrilir: artı her zaman gelişme, eksi gerilemedir.',
       `Change % = (end − start) ÷ |start| × 100, between the athlete\'s own ${nameA.toLowerCase()} and ${nameB.toLowerCase()} (stages in this export: ${chain}). The first test is the athlete\'s first record of that measure, the latest their most recent, mid tests the ones between.`+' Where lower is better (sprint and agility times, gaps / asymmetry, body fat) the sign is flipped: plus is always improvement, minus is decline.'),
     L('Takım değişimi = o testte iki uçta da ölçülen sporcuların değişim yüzdelerinin ortalaması. Tek ölçümü kalan sporcu değişime girmez; değeri tabloda görünür.',
       'Squad change = the mean of the change percentages of the athletes measured at both ends. An athlete left with a single value is not in the change; the value still shows in the tables.'),
     L('Gelişen oranı = gelişen karşılaştırma ÷ karşılaştırılabilen ölçüm. Kategori, genel ve sporcu toplamlarında % ortalaması yerine bu oran kullanılır: 3 üzerinden puanlanan bir testte 2 → 3 = +%50 olur ve yüzdelerin ortalamasını şişirir; "kaç ölçümde gelişti" her testte aynı anlamı taşır.',
       'Improved rate = improved comparisons ÷ comparable measures. Category, overall and athlete totals use this rate instead of an average of percentages: on a test scored out of 3, 2 → 3 is +50% and inflates an average; "in how many measures did it improve" means the same on every test.'),
     L('Antropometri ölçüleri (boy, kilo, kulaç…) gelişim toplamlarına girmez; değişimleri nötr gösterilir. Yüzdeler ekrandaki gibi 0,1 puana yuvarlanır; test ve sporcu sayfalarında "Fark" ve "Değişim %" hücreleri formüldür, tıklayıp hesabı görebilirsiniz.',
       'Anthropometry (height, weight, wingspan…) is not counted in development totals; its changes are shown neutral. Percentages are rounded to 0.1 as on screen; on the test and athlete sheets the "Difference" and "Change %" cells are formulas you can click to see the calculation.')]
      .forEach((t,i)=>{const px=W.reduce((a,w)=>a+tdxPx(w),0);const lines=Math.ceil(t.length*5.5/(px-40));tdxRow(ws,r,lines*12.5+8);
        tdxArea(ws,r,1,r,n,tdxRich({text:`${i+1}   `,fc:TDX.limeD,b:true,sz:9},{text:t,fc:TDX.text2,sz:9}),{bg:TDX.panel,wrap:true,ind:1});r++;});
    ws.pageSetup.printArea=`A1:${ws.getColumn(n).letter}${r-1}`;
    tdxFooter(ws,ctx,L('Özet','Summary'));
  }

  /* ─── 2 · GELİŞİM HARİTASI ─── */
  if(sheets.map){
    const tw=M.length<=4?16:M.length<=6?14:M.length<=10?12:10.5;
    const W=[26,...M.map(()=>tw),11,11];
    /* Birkaç testlik seçimde sayfa dar kalmasın: başlık bandı için sağa boş bir sütun. */
    const wsum=W.reduce((t,w)=>t+w,0);if(wsum<112)W.push(112-wsum);
    const ws=tdxSheet(wb,tdxSheetName(L('Gelişim Haritası','Development Map'),used),W,TDX.up);
    const n=W.length,cG=M.length+2,cR=M.length+3;
    let r=tdxBand(ws,ctx,{eyebrow:eyebrow(''),title:L('Gelişim haritası · sporcu × test','Development map · athlete × test'),
      sub:L(`Hücre: sporcunun ${nameA.toLocaleLowerCase('tr')} → ${nameB.toLocaleLowerCase('tr')} değişimi, yön düzeltilmiş — artı her zaman gelişme.`,`Cell: the athlete\'s ${nameA.toLowerCase()} → ${nameB.toLowerCase()} change, direction-corrected — plus is always improvement.`)});
    /* Lejant */
    tdxRow(ws,r,20);
    tdxArea(ws,r,1,r,n,tdxRich({text:L('geriledi  ','declined  '),fc:TDX.muted,sz:8.5},
      {text:'██',fc:TDX_TIER.n3,sz:9},{text:'██',fc:TDX_TIER.n2,sz:9},{text:'██',fc:TDX_TIER.n1,sz:9},{text:'██',fc:TDX_TIER.z,sz:9},
      {text:'██',fc:TDX_TIER.p1,sz:9},{text:'██',fc:TDX_TIER.p2,sz:9},{text:'██',fc:TDX_TIER.p3,sz:9},{text:L('  gelişti','  improved'),fc:TDX.muted,sz:8.5},
      {text:L('      ton büyüklük: %2 ve %5 eşikleri   ·   gri italik: ','      shade is size: 2% and 5% steps   ·   grey italic: '),fc:TDX.dim,sz:8.5},
      {text:L('tek ölçümü kalan değer ya da ilk değeri 0','single remaining value, or first value 0'),fc:TDX.muted,sz:8.5,i:true},
      {text:L('   ·   antropometri nötr','   ·   anthropometry neutral'),fc:TDX.dim,sz:8.5}),{bg:TDX.page,edges:''});
    r++;tdxGapRow(ws,r++,6);
    /* Kategori satırı + test başlıkları */
    const hc=r;tdxRow(ws,r,cats.some(ct=>ct.ms.filter(x=>x.n>0).length===1)?28:20);
    tdxPut(ws,r,1,null,{bg:TDX.tile});
    let c=2;cats.forEach(ct=>{const k=ct.ms.filter(x=>x.n>0).length;if(!k)return;
      tdxArea(ws,r,c,r,c+k-1,up(catLbl(ct.g)),{bg:TDX.tileH,fc:TDX.text2,sz:8,b:true,al:'center',wrap:true});c+=k;});
    tdxArea(ws,r,cG,r,cR,L('SPORCU TOPLAMI','ATHLETE TOTAL'),{bg:TDX.lime,fc:TDX.ink,sz:8,b:true,al:'center',wrap:true});
    /* Test adı ve birimi ayrı satırlarda (birim küçük, gri). */
    r++;tdxRow(ws,r,36);tdxRow(ws,r+1,15);
    tdxArea(ws,r,1,r+1,1,L('SPORCU','ATHLETE'),{bg:TDX.tile,fc:TDX.muted,sz:8,b:true,ind:1,va:'bottom'});
    M.forEach((X,i)=>{tdxPut(ws,r,2+i,nm(X.m),{bg:TDX.tile,fc:TDX.text,sz:8.5,b:true,al:'center',va:'bottom',wrap:true,edges:'tlr'});
      tdxPut(ws,r+1,2+i,X.m.u||'',{bg:TDX.tile,fc:TDX.muted,sz:7.5,al:'center',va:'top',edges:'blr'});});
    tdxArea(ws,r,cG,r+1,cG,L('GELİŞEN','IMPROVED'),{bg:TDX.tile,fc:TDX.muted,sz:8,b:true,al:'center',va:'bottom',wrap:true});
    tdxArea(ws,r,cR,r+1,cR,L('GELİŞİM ORANI','IMPROVED RATE'),{bg:TDX.tile,fc:TDX.muted,sz:8,b:true,al:'center',va:'bottom',wrap:true});
    r+=2;
    const hdr=r-1;
    const rows=roster.filter(a=>M.some(X=>X.by.has(a.id)));
    const athOf=new Map(model.ath.map(x=>[x.a.id,x]));
    const top=hl.topAth&&hl.topAth.a.id;
    rows.forEach(a=>{tdxRow(ws,r,21);
      tdxPut(ws,r,1,tdxRich({text:a.name||'—',b:true,sz:9.5},{text:a.number?`  #${a.number}`:'',fc:TDX.muted,sz:8.5}),{ind:1});
      M.forEach((X,i)=>{const rr=X.by.get(a.id),col=2+i,dec=info.get(X.m.id).dec;
        if(!rr)return tdxPut(ws,r,col,'·',{al:'center',fc:TDX.dim});
        if(rr.g==null)return tdxPut(ws,r,col,rr.last.v,{al:'center',fmt:tdxNumFmt(dec),fc:TDX.muted,i:true,sz:9});
        tdxPut(ws,r,col,rr.g/100,{al:'center',fmt:TDX_PCT,bg:tdxTierBg(X.m,rr.g),b:Math.abs(rr.g)>=5&&!!X.m.dir});});
      const s=athOf.get(a.id)||{cmp:0,up:0};
      tdxPut(ws,r,cG,s.cmp?`${s.up}/${s.cmp}`:'—',{al:'center',fc:s.cmp?TDX.text:TDX.muted,bg:TDX.tile});
      const isTop=a.id===top;
      tdxPut(ws,r,cR,s.cmp?s.up/s.cmp:'—',{al:'center',fmt:'0%',b:true,bg:isTop?TDX.lime:s.cmp?tdxMix(TDX.up,TDX.page,.10+.40*(s.up/s.cmp)):TDX.tile,fc:isTop?TDX.ink:s.cmp?TDX.text:TDX.muted});
      r++;});
    /* Takım satırları */
    const foot=(label,fn)=>{tdxRow(ws,r,22);tdxPut(ws,r,1,label,{bg:TDX.tileH,b:true,sz:9,ind:1});M.forEach((X,i)=>fn(X,2+i));};
    foot(L('Takım ort. değişim','Team avg. change'),(X,col)=>X.cmp
      ?tdxPut(ws,r,col,X.avg/100,{al:'center',fmt:TDX_PCT,b:true,bg:tdxTierBg(X.m,X.avg)})
      :tdxPut(ws,r,col,'—',{al:'center',bg:TDX.tileH,fc:TDX.muted}));
    tdxArea(ws,r,cG,r,cR,L('genel','overall'),{bg:TDX.tileH,fc:TDX.muted,sz:8,b:true,al:'center'});r++;
    foot(L('Gelişen sporcu','Athletes improving'),(X,col)=>tdxPut(ws,r,col,X.m.dir&&X.cmp?`${X.up}/${X.cmp}`:'—',{al:'center',bg:TDX.tileH,fc:X.m.dir&&X.cmp?TDX.text:TDX.muted}));
    tdxPut(ws,r,cG,model.cmp?`${model.up}/${model.cmp}`:'—',{al:'center',bg:TDX.tileH,b:true});
    tdxPut(ws,r,cR,model.cmp?model.up/model.cmp:'—',{al:'center',fmt:'0%',bg:TDX.lime,fc:TDX.ink,b:true});r++;
    foot(L('Ölçülen sporcu','Athletes measured'),(X,col)=>tdxPut(ws,r,col,X.n,{al:'center',bg:TDX.tileH,fc:TDX.text2}));
    tdxPut(ws,r,cG,null,{bg:TDX.tileH});tdxPut(ws,r,cR,null,{bg:TDX.tileH});r++;
    tdxGapRow(ws,r++,8);
    tdxRow(ws,r,30);
    tdxArea(ws,r,1,r,n,L('Gelişen: sporcunun iki testte de ölçülen (karşılaştırılabilen) ölçümlerinden kaçında geliştiği (antropometri hariç). Gelişim oranı bunun yüzdesidir; limon hücre en çok gelişen sporcu.',
      'Improved: in how many of the athlete\'s comparable measures they improved (anthropometry excluded). Improved rate is that as a percentage; the lime cell is the most improved athlete.'),{bg:TDX.page,fc:TDX.muted,sz:8.5,wrap:true,edges:'',va:'top'});
    ws.views=[{state:'frozen',xSplit:1,ySplit:hdr,showGridLines:false}];
    ws.pageSetup.printArea=`A1:${ws.getColumn(n).letter}${r}`;
    ws.pageSetup.printTitlesRow=`${hc}:${hdr}`;
    tdxFooter(ws,ctx,L('Gelişim Haritası','Development Map'));
  }

  /* ─── 3 · SPORCU GELİŞİMİ ─── */
  if(sheets.ath){
    const AC=colsFor(M.flatMap(X=>X.per.flatMap(r=>r.s)));
    const nv=AC.length,cV=3,cD=cV+nv,cP=cD+1,cS=cP+1,cT=cS+1;
    const W=[28,7,...AC.map(()=>nv>4?11:13),11,12,15,13];
    const ws=tdxSheet(wb,tdxSheetName(L('Sporcu Gelişimi','Athlete Progress'),used),W,TDX.accent);
    const n=W.length;
    let r=tdxBand(ws,ctx,{eyebrow:eyebrow(''),title:L(`Sporcu gelişimi · ${chain}`,`Athlete progress · ${chain}`),
      sub:L(`Her sporcu için seçilen testlerde ${chain.toLocaleLowerCase('tr')} değerleri, ${nameA.toLocaleLowerCase('tr')} → ${nameB.toLocaleLowerCase('tr')} farkı ve değişim yüzdesi, yanında takımın aynı testteki ortalama değişimi.`,
        `For each athlete: ${chain.toLowerCase()} values, the ${nameA.toLowerCase()} → ${nameB.toLowerCase()} difference and change %, and the squad's average change on the same test.`)});
    const athOf=new Map(model.ath.map(x=>[x.a.id,x]));
    /* Her sporcu yeni sayfada başlar (sporcuya tek sayfa verilebilsin); ölçek en uzun sayfaya göre. */
    const blocks=[];
    roster.forEach(a=>{
      const mine=M.filter(X=>X.by.has(a.id));if(!mine.length)return;
      const s=athOf.get(a.id)||{cmp:0,up:0,dn:0};
      const ds=[...new Set((a.tests||[]).filter(t=>t&&t.date).map(t=>t.date))].sort();
      if(blocks.length)ws.getRow(r-1).addPageBreak();
      const b0=r;
      tdxRow(ws,r,28);
      tdxArea(ws,r,1,r,cD-1,tdxRich({text:up(a.name||'—'),b:true,sz:13},{text:[a.number?`   #${a.number}`:'',a.position?`  ·  ${POS_FULL[posOf(a.position)]||a.position}`:''].join(''),fc:TDX.muted,sz:9.5}),
        {bg:TDX.tileH,ind:1});
      tdxArea(ws,r,cD,r,cP,L('GELİŞEN ÖLÇÜM','IMPROVED'),{bg:TDX.tileH,fc:TDX.muted,sz:8,b:true,al:'right',ind:1});
      tdxPut(ws,r,cS,s.cmp?`${s.up} / ${s.cmp}`:'—',{bg:TDX.tileH,al:'center',b:true,sz:11});
      tdxPut(ws,r,cT,s.cmp?s.up/s.cmp:'—',{bg:s.cmp?TDX.lime:TDX.tileH,fc:s.cmp?TDX.ink:TDX.muted,al:'center',b:true,sz:12,fmt:'0%'});
      r++;tdxRow(ws,r,17);
      tdxArea(ws,r,1,r,n,[L(`${ds.length} test kaydı`,`${ds.length} test records`),ds.length?L(`ilk ${ddot(ds[0])}`,`first ${ddot(ds[0])}`):'',ds.length>1?L(`son ${ddot(ds[ds.length-1])}`,`latest ${ddot(ds[ds.length-1])}`):'',
        s.cmp?L(`${s.up} gelişti · ${s.cmp-s.up-s.dn} aynı · ${s.dn} geriledi`,`${s.up} up · ${s.cmp-s.up-s.dn} same · ${s.dn} down`):''].filter(Boolean).join('   ·   '),{bg:TDX.tile,fc:TDX.muted,sz:8.5,ind:1});
      r++;
      tdxHead(ws,r,[[1,1,L('TEST','TEST'),'left'],[2,2,L('BİRİM','UNIT')],...AC.map((x,i)=>[cV+i,cV+i,colHead(x)]),
        [cD,cD,L('FARK','DIFF.')],[cP,cP,L('DEĞİŞİM %','CHANGE %')],[cS,cS,L('DURUM','STATUS')],[cT,cT,L('TAKIM ORT. DEĞİŞİM','SQUAD AVG CHANGE')]],30);
      r++;
      mine.forEach(X=>{const m=X.m,rr=X.by.get(a.id),I=info.get(m.id),st=stTxt(rr,!!m.dir);
        tdxRow(ws,r,20);
        tdxPut(ws,r,1,nm(m),{ind:1,sz:9.5});
        tdxPut(ws,r,2,m.u||'—',{al:'center',fc:TDX.muted,sz:9});
        AC.forEach((x,i)=>tdxPut(ws,r,cV+i,null,{al:'center',fmt:tdxNumFmt(I.dec),fc:TDX.text2}));
        rr.s.forEach(e=>{const ci=colIx(AC,e);if(ci<0)return;const isEnd=e===rr.last&&rr.s.length>1;
          tdxPut(ws,r,cV+ci,e.v,{al:'center',fmt:tdxNumFmt(I.dec),b:isEnd,fc:isEnd?TDX.text:TDX.text2});});
        const ra=`${ws.getColumn(cV+colIx(AC,rr.first)).letter}${r}`,rb=`${ws.getColumn(cV+colIx(AC,rr.last)).letter}${r}`;
        const two=rr.s.length>=2;
        tdxPut(ws,r,cD,two?{formula:`${rb}-${ra}`,result:rr.last.v-rr.first.v}:null,{al:'center',fmt:tdxSignFmt(I.dec),fc:TDX.text2});
        tdxPut(ws,r,cP,rr.g==null?null:tdxPctF(m,ra,rb,rr.g),{al:'center',fmt:TDX_PCT,b:true,bg:tdxTierBg(m,rr.g)});
        tdxPut(ws,r,cS,st.t,{al:'center',fc:st.fc,sz:rr.g==null?8.5:9,b:rr.g!=null});
        tdxPut(ws,r,cT,X.cmp?X.avg/100:'—',{al:'center',fmt:TDX_PCT,fc:X.cmp?TDX.text2:TDX.muted,sz:9});
        r++;});
      blocks.push([blocks.length?b0:1,r-1]);
      tdxGapRow(ws,r++,14);
    });
    tdxScale(ws,blocks);
    ws.pageSetup.printArea=`A1:${ws.getColumn(n).letter}${r-2}`;
    tdxFooter(ws,ctx,L('Sporcu Gelişimi','Athlete Progress'));
  }

  /* ─── 4 · TEST SAYFALARI ─── */
  if(sheets.tests)M.forEach(X=>{
    const m=X.m,I=info.get(m.id),view=tdView(X,'level'),sc=!!m.dir,unit=m.u?` ${m.u}`:'';
    const parts=view.parts;
    const TC=colsFor(X.per.flatMap(r=>r.s));
    const nv=TC.length,cV=3,cD=cV+nv,cP=cD+1,cS=cP+1;
    const W=[6,28,...TC.map(()=>nv>3?12:15),12,13,20];
    while(W.length<3+parts.length)W.push(12);
    const ws=tdxSheet(wb,tdxSheetName(nm(m),used),W,TDX.tileH);
    const n=W.length;
    const ct=catOf(m.g);
    /* Değişimin son ucunda ölçülenler değere göre (en iyi üstte), ötekiler en altta. */
    const atL=view.rows.filter(atEnd),atF=view.rows.filter(rr=>!atEnd(rr));
    const rows=[...atL,...atF];
    const lastVals=atL.map(rr=>rr.last.v),firstVals=X.per.filter(rr=>rr.s.length>=2||rr.first.stg===sA).map(rr=>rr.first.v);
    const lastAvg=tdxMean(lastVals),firstAvg=tdxMean(firstVals);
    const best=atL[0]||null;
    const nOne=X.per.filter(rr=>rr.s.length<2).length,nZero=X.n-X.cmp-nOne;
    let r=tdxBand(ws,ctx,{eyebrow:eyebrow(ct?catLbl(ct.g):''),title:`${nm(m)}${m.u?`  (${m.u})`:''}`,
      sub:[m.dir==='lo'?L('Düşük değer daha iyi.','Lower is better.'):m.dir?L('Yüksek değer daha iyi.','Higher is better.'):L('Yönü olmayan ölçü: artış ya da azalış gelişim sayılmaz.','No better direction: a rise or fall is not counted as improvement.'),
        m.note?L(`Ana değer: ${m.note[0]}.`,`Main value: ${m.note[1]}.`):'',
        L(`${chain}. ${X.n} sporcunun ölçümü var, ${X.cmp} sporcu karşılaştırılabiliyor.`,`${chain}. ${X.n} athletes measured, ${X.cmp} comparable.`)].filter(Boolean).join(' ')});
    /* Dört özet kutusu */
    const sp=tdxSpans(W,4);tdxTileRows(ws,r);
    const num=(v,d)=>Number(v).toFixed(d).replace('.',tr?',':'.');
    tdxTile(ws,r,sp[0][0],sp[0][1],{label:`${L('TAKIM ORTALAMASI','TEAM AVERAGE')} · ${up(nameB)}`,
      value:lastAvg==null?'—':tdxBig(num(lastAvg,I.adec),unit),
      sub:[L(`${lastVals.length} sporcu`,`${lastVals.length} athletes`),firstAvg!=null?`${nameA.toLocaleLowerCase(tr?'tr':'en')} ${L('ort.','avg')} ${num(firstAvg,I.adec)}${unit}`:''].filter(Boolean).join('  ·  ')});
    tdxTile(ws,r,sp[1][0],sp[1][1],{label:L('ORTALAMA DEĞİŞİM','AVERAGE CHANGE'),lime:sc&&X.cmp>0,
      value:X.cmp?tdxRich({text:(X.avg>0?'+':X.avg<0?'−':'')+String(Math.abs(X.avg)).replace('.',tr?',':'.')+'%',sz:22,b:true,fc:sc?TDX.ink:TDX.text}):'—',
      sub:L(`${nameA} → ${nameB} · ${X.cmp} sporcu`,`${nameA} → ${nameB} · ${X.cmp} athletes`)});
    tdxTile(ws,r,sp[2][0],sp[2][1],{label:sc?L('GELİŞEN / GERİLEYEN','IMPROVED / DECLINED'):L('ARTAN / AZALAN','ROSE / FELL'),
      value:X.cmp?tdxRich({text:X.up,sz:22,b:true,fc:sc?TDX.up:TDX.text},{text:'  /  ',sz:14,fc:TDX.muted},{text:X.dn,sz:22,b:true,fc:sc?TDX.dn:TDX.text}):'—',
      bar:sc?tdxBar(X.up,I.same,X.dn,22):null,
      sub:[L(`${I.same} aynı`,`${I.same} same`),nOne?L(`${nOne} tek ölçüm`,`${nOne} single value`):'',nZero?L(`${nZero} ilk değer 0`,`${nZero} first value 0`):''].filter(Boolean).join(' · ')});
    tdxTile(ws,r,sp[3][0],sp[3][1],{label:`${sc?L('EN İYİ DEĞER','BEST VALUE'):L('EN YÜKSEK DEĞER','HIGHEST VALUE')} · ${up(nameB)}`,
      value:best?tdxBig(num(best.last.v,I.dec),unit):'—',sub:best?(best.a.name||'—'):'—'});
    r+=4;tdxGapRow(ws,r++,14);
    /* Sporcu sıralaması */
    r=tdxSection(ws,r,L(`Sporcu sıralaması · ${chain}`,`Athlete ranking · ${chain}`),
      L(`${nameB} değerine göre sıralı, en iyi üstte${sc?'':' (yüksekten düşüğe)'}; ${nameB.toLocaleLowerCase('tr')} değeri olmayanlar en altta. Fark ve Değişim % (${nameA.toLocaleLowerCase('tr')} → ${nameB.toLocaleLowerCase('tr')}) formüldür; değişim yön düzeltilmiştir: ${m.dir==='lo'?'bu testte değer düştükçe artı (gelişme) yazar.':m.dir?'artı gelişme, eksi gerilemedir.':'bu ölçüde artış artı, azalış eksi yazar.'}`,
        `Sorted by ${nameB.toLowerCase()} value, best first${sc?'':' (highest first)'}; athletes without one are at the bottom. Difference and Change % (${nameA.toLowerCase()} → ${nameB.toLowerCase()}) are formulas; the change is direction-corrected: ${m.dir==='lo'?'on this test a lower value reads as plus (improvement).':m.dir?'plus is improvement, minus is decline.':'a rise reads plus, a fall minus.'}`),1,cS);
    tdxHead(ws,r,[[1,1,'#'],[2,2,L('SPORCU','ATHLETE'),'left'],...TC.map((x,i)=>[cV+i,cV+i,colHead(x)]),
      [cD,cD,L('FARK','DIFF.')],[cP,cP,L('DEĞİŞİM %','CHANGE %')],[cS,cS,L('DURUM','STATUS')]],30);
    ws.getCell(r,cP).fill=tdxFill(TDX.lime);ws.getCell(r,cP).font=tdxFont({fc:TDX.ink,sz:8,b:true});
    r++;
    const r0=r;
    rows.forEach((rr,i)=>{const st=stTxt(rr,sc),end=atEnd(rr),lead=i===0&&end;
      tdxRow(ws,r,21);
      tdxPut(ws,r,1,end?i+1:'–',{al:'center',b:lead,bg:lead?TDX.lime:TDX.tile,fc:lead?TDX.ink:TDX.muted,sz:9});
      tdxPut(ws,r,2,tdxRich({text:rr.a.name||'—',b:true,sz:9.5},{text:rr.a.number?`  #${rr.a.number}`:'',fc:TDX.muted,sz:8.5}),{ind:1});
      TC.forEach((x,k)=>tdxPut(ws,r,cV+k,null,{al:'center',fmt:tdxNumFmt(I.dec),fc:TDX.text2}));
      rr.s.forEach(e=>{const ci=colIx(TC,e);if(ci<0)return;const isEnd=e===rr.last&&end;
        tdxPut(ws,r,cV+ci,e.v,{al:'center',fmt:tdxNumFmt(I.dec),b:isEnd,fc:isEnd?TDX.text:TDX.text2});});
      const ra=`${ws.getColumn(cV+colIx(TC,rr.first)).letter}${r}`,rb=`${ws.getColumn(cV+colIx(TC,rr.last)).letter}${r}`;
      tdxPut(ws,r,cD,rr.s.length>=2?{formula:`${rb}-${ra}`,result:rr.last.v-rr.first.v}:null,{al:'center',fmt:tdxSignFmt(I.dec),fc:TDX.text2});
      tdxPut(ws,r,cP,rr.g==null?null:tdxPctF(m,ra,rb,rr.g),{al:'center',fmt:TDX_PCT,b:true,bg:tdxTierBg(m,rr.g)});
      tdxPut(ws,r,cS,st.t,{al:'center',fc:st.fc,sz:rr.g==null?8.5:9,b:rr.g!=null});
      r++;});
    const r1=r-1;
    const pL=ws.getColumn(cP).letter;
    /* Takım satırları: karşılaştırılan sporcular (her sütunun ortalaması, fark, ortalama değişim) ve
       her sütunda ölçülen herkesin ortalaması. */
    tdxRow(ws,r,22);
    const cmpN=X.cmp>0;
    tdxArea(ws,r,1,r,2,tdxRich({text:L('Takım · karşılaştırılan sporcular','Squad · comparable athletes'),b:true,sz:9},{text:L(`   ${X.cmp} sporcu`,`   ${X.cmp} athletes`),fc:TDX.muted,sz:8.5}),{bg:TDX.tileH,ind:1});
    TC.forEach((x,k)=>{const cl=ws.getColumn(cV+k).letter;
      const v=rows.filter(rr=>rr.g!=null).map(rr=>rr.s.find(e=>colIx(TC,e)===k)).filter(Boolean).map(e=>e.v);
      tdxPut(ws,r,cV+k,cmpN&&v.length?{formula:`AVERAGEIF(${pL}${r0}:${pL}${r1},"<>",${cl}${r0}:${cl}${r1})`,result:tdxMean(v)}:'—',
        {bg:TDX.tileH,al:'center',fmt:tdxNumFmt(I.adec),b:x.k===sB,fc:x.k===sB?TDX.text:TDX.text2});});
    tdxPut(ws,r,cD,cmpN?I.lAvg-I.fAvg:'—',{bg:TDX.tileH,al:'center',fmt:tdxSignFmt(I.adec),fc:TDX.text2});
    tdxPut(ws,r,cP,cmpN?{formula:`ROUND(AVERAGE(${pL}${r0}:${pL}${r1}),3)`,result:X.avg/100}:'—',{al:'center',fmt:TDX_PCT,b:true,bg:cmpN?tdxTierBg(m,X.avg):TDX.tileH});
    tdxPut(ws,r,cS,L('ort. değişim','avg change'),{bg:TDX.tileH,al:'center',fc:TDX.muted,sz:8.5});
    r++;tdxRow(ws,r,22);
    tdxArea(ws,r,1,r,2,tdxRich({text:L('Takım · o testte ölçülen herkes','Squad · everyone measured in that test'),b:true,sz:9}),{bg:TDX.tileH,ind:1});
    TC.forEach((x,k)=>{const cl=ws.getColumn(cV+k).letter;
      const v=rows.map(rr=>rr.s.find(e=>colIx(TC,e)===k)).filter(Boolean).map(e=>e.v);
      tdxPut(ws,r,cV+k,v.length?{formula:`AVERAGE(${cl}${r0}:${cl}${r1})`,result:tdxMean(v)}:'—',{bg:TDX.tileH,al:'center',fmt:tdxNumFmt(I.adec),b:x.k===sB,fc:x.k===sB?TDX.text:TDX.text2});});
    tdxArea(ws,r,cD,r,cS,L('her sütunun kendi ortalaması (sporcu sayısı farklı olabilir)','each column\'s own average (athlete counts may differ)'),{bg:TDX.tileH,al:'center',fc:TDX.muted,sz:8.5});
    r++;
    /* Sıralama ilk sayfada tek parça; parça ayrıntısı yeni sayfada başlar. */
    const blocks=[[1,r-1]];
    /* Parça ayrıntısı · seçilen aşamalar */
    if(parts.length){
      ws.getRow(r-1).addPageBreak();
      const d0=r;
      const pdec=p=>tdxDec(p.m,X.per.flatMap(rr=>rr.s.map(e=>tdVal(p.m,e.t))));
      r=tdxSection(ws,r,L(`Ayrıntı · ${chain}`,`Detail · ${chain}`),
        L('Her sporcunun seçilen aşamalardaki ana değeri ve parçaları (sağ / sol, fark, ara süreler); satırlar eskiden yeniye.','Each athlete\'s main value and its parts (right / left, gap, splits) in the selected stages; rows oldest first.'),1,n);
      tdxHead(ws,r,[[1,2,L('SPORCU · TEST','ATHLETE · TEST'),'left'],[3,3,uh(m.st?L(m.st,m.se):nm(m))+uu(m)],...parts.map((p,k)=>[4+k,4+k,uh(L(p.tr,p.en))+uu(p.m)])],30);r++;
      const SL={F:L('ilk','first'),I:L('ara','mid'),L:L('son','latest')};
      rows.forEach(rr=>{rr.s.forEach((e,k)=>{tdxRow(ws,r,18);
        const isL=e===rr.last&&rr.s.length>1,ed=ddot(e.d),one=rr.s.length<2;
        tdxArea(ws,r,1,r,2,tdxRich({text:k===0?(rr.a.name||'—'):'',b:true,sz:9.5},{text:(k===0?'  ':'')+`${SL[e.stg]} · ${ed}`,fc:TDX.muted,sz:8}),{ind:1,edges:one?'tlbr':k===0?'tlr':k===rr.s.length-1?'lrb':'lr'});
        tdxPut(ws,r,3,e.v,{al:'center',b:isL,fmt:tdxNumFmt(I.dec),fc:isL?TDX.text:TDX.text2});
        parts.forEach((p,q)=>{const v=tdVal(p.m,e.t);tdxPut(ws,r,4+q,v==null?'—':v,{al:'center',fmt:tdxNumFmt(pdec(p)),fc:v==null?TDX.muted:isL?TDX.text:TDX.text2});});
        r++;});});
      blocks.push([d0,r-1]);
    }
    tdxScale(ws,blocks);
    ws.pageSetup.printArea=`A1:${ws.getColumn(n).letter}${r-1}`;
    tdxFooter(ws,ctx,nm(m));
  });

  /* ─── 5 · HAM VERİ ─── */
  if(sheets.raw){
    const W=[24,6,12,11,10,14,16,20,26,10,8];
    const ws=tdxSheet(wb,tdxSheetName(L('Ham Veri','Raw Data'),used),W,TDX.dim);
    const n=W.length;
    let r=tdxBand(ws,ctx,{eyebrow:eyebrow(''),title:L(`Ham veri · ${chain}`,`Raw data · ${chain}`),
      sub:L('Her satır bir ölçüm: ana değer ve parçaları (sağ / sol, fark, ara süreler). Süzgeç başlıklarla filtrelenebilir.','One row per measurement: the main value and its parts (right / left, gap, splits). Filter with the header buttons.')});
    const periodLbl=p=>{const x=TEST_PERIODS.find(q=>q.id===p);return x?L(x.short,x.label):(p||'');};
    tdxHead(ws,r,[[1,1,L('SPORCU','ATHLETE'),'left'],[2,2,'NO'],[3,3,L('POZİSYON','POSITION')],[4,4,L('TARİH','DATE')],[5,5,L('AŞAMA','STAGE')],[6,6,L('DÖNEM','PERIOD')],
      [7,7,L('KATEGORİ','CATEGORY'),'left'],[8,8,L('TEST','TEST'),'left'],[9,9,L('ÖLÇÜM','MEASURE'),'left'],[10,10,L('DEĞER','VALUE')],[11,11,L('BİRİM','UNIT')]],26);
    const hr=r;r++;
    /* Yalnız seçilen aşamalardaki kayıtlar; her satırda o ölçüm için aşaması (ilk / ara / son). */
    const SN={F:L('İlk test','First test'),I:L('Ara test','Mid test'),L:L('Son test','Latest test')};
    roster.forEach(a=>{
      const ts=(a.tests||[]).filter(t=>t&&t.date).sort((x,y)=>x.date.localeCompare(y.date));
      ts.forEach(t=>M.forEach(X=>{const m=X.m,rr=X.by.get(a.id),e=rr&&rr.s.find(q=>q.t===t);if(!e)return;
        const v=e.v,I=info.get(m.id),ct=catOf(m.g),stL=e.n0<2?L('Tek test','Single test'):SN[e.stg];
        const line=(label,val,u,dec,main)=>{tdxRow(ws,r,18);
          tdxPut(ws,r,1,a.name||'—',{ind:1,sz:9,b:main});
          tdxPut(ws,r,2,a.number?String(a.number):'',{al:'center',fc:TDX.muted,sz:9});
          tdxPut(ws,r,3,a.position?(POS_FULL[posOf(a.position)]||a.position):'',{fc:TDX.muted,sz:9,ind:1});
          tdxPut(ws,r,4,tdxDateOf(t.date),{al:'center',fmt:TDX_DATE,sz:9});
          tdxPut(ws,r,5,stL,{fc:TDX.text2,sz:9,ind:1});
          tdxPut(ws,r,6,periodLbl(t.period),{fc:TDX.muted,sz:9,ind:1});
          tdxPut(ws,r,7,ct?catLbl(ct.g):'',{fc:TDX.text2,sz:9,ind:1});
          tdxPut(ws,r,8,nm(m),{sz:9,ind:1,b:main});
          tdxPut(ws,r,9,label,{sz:9,ind:1,fc:main?TDX.text:TDX.text2});
          tdxPut(ws,r,10,val,{al:'center',fmt:tdxNumFmt(dec),b:main,sz:9});
          tdxPut(ws,r,11,u||'',{al:'center',fc:TDX.muted,sz:9});
          r++;};
        line(m.note?L(`Ana değer · ${m.note[0]}`,`Main value · ${m.note[1]}`):L('Ana değer','Main value'),v,m.u,I.dec,true);
        (m.parts||[]).forEach(p=>{const pv=tdVal(p.m,t);if(pv==null)return;line(L(p.tr,p.en),pv,p.m.u,tdxDec(p.m,[pv]),false);});
      }));
    });
    ws.autoFilter={from:{row:hr,column:1},to:{row:r-1,column:n}};
    ws.views=[{state:'frozen',xSplit:0,ySplit:hr,showGridLines:false}];
    ws.pageSetup.printArea=`A1:${ws.getColumn(n).letter}${r-1}`;
    ws.pageSetup.printTitlesRow=`${hr}:${hr}`;
    tdxFooter(ws,ctx,L('Ham Veri','Raw Data'));
  }

  wb.views=[{x:0,y:0,width:20000,height:12000,firstSheet:0,activeTab:0,visibility:'visible'}];
  const buf=await wb.xlsx.writeBuffer();
  const blob=new Blob([buf],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
  /* Dosya adı ASCII: Türkçe harfli ad bazı tarayıcı/işletim sistemi bileşimlerinde reddedilip
     dosya "download" adıyla iniyor. */
  const TRA={ı:'i',İ:'I',ş:'s',Ş:'S',ğ:'g',Ğ:'G',ü:'u',Ü:'U',ö:'o',Ö:'O',ç:'c',Ç:'C'};
  const safe=s=>String(s).replace(/[ıİşŞğĞüÜöÖçÇ]/g,ch=>TRA[ch]).normalize('NFKD').replace(/[^\x20-\x7e]/g,'')
    .replace(/[\\/:*?"<>|]+/g,' ').replace(/\s+/g,' ').trim()||'Team';
  const name=`${safe(`${team} - ${L('Takım Verileri','Team Data')} - ${fmt(today)}`)}.xlsx`;
  const url=URL.createObjectURL(blob);
  const a=document.createElement('a');a.href=url;a.download=name;
  document.body.appendChild(a);a.click();document.body.removeChild(a);
  setTimeout(()=>URL.revokeObjectURL(url),4000);
  return{name,size:blob.size,blob};
}

/* ═════════════ SEÇİM PENCERESİ ═════════════
   Metrikler kategori kategori kutucuklar (seçili limon); verisi olmayan test seçilemez.
   Sayfalar da kutucuk; Özet her zaman çıktıda. Seçim, sayfalar ve antrenörün adı bu cihazda
   hatırlanır (bir sonraki çıktı aynı seçimle açılır). Antrenör adı zorunlu: çıktının başlığında
   "Testi alan antrenör" olarak yazar; ekip listesindeki adlar öneri olarak gelir. */
const TDX_STORE='coachos_tdx_v1';
const tdxLoad=()=>{try{return JSON.parse(localStorage.getItem(TDX_STORE)||'null')||{};}catch(e){return{};}};
const TDX_SHEETS=[
  {id:'map',tr:'Gelişim Haritası',en:'Development Map',dtr:'Sporcu × test ısı tablosu',den:'Athlete × test heat table'},
  {id:'ath',tr:'Sporcu Gelişimi',en:'Athlete Progress',dtr:'Her sporcunun test test gelişimi',den:'Each athlete, test by test'},
  {id:'tests',tr:'Test Sayfaları',en:'Test Sheets',dtr:'Her test için sıralama ve ayrıntı',den:'Ranking and detail for each test'},
  {id:'raw',tr:'Ham Veri',en:'Raw Data',dtr:'Seçilen aşamaların kayıtları, süzülebilir',den:'Records of the selected stages, filterable'}];
function TdExcelDialog({athletes,setup,staff,Lx,onClose}){
  const sinfo=useMemo(()=>tdxStageInfo(athletes),[athletes]);
  const[stg,setStg]=useState(()=>{const x=tdxLoad().stg;return x&&typeof x==='object'?{F:!!x.F,I:!!x.I,L:!!x.L}:{F:true,I:true,L:true};});
  /* Ara testi olmayan takımda "Ara testler" seçilemez; seçili kalsa da sayılmaz. */
  const eff=useMemo(()=>({...stg,I:!!stg.I&&sinfo.mids.length>0}),[stg,sinfo]);
  const nStg=['F','I','L'].filter(k=>eff[k]).length;
  const okDates=nStg>=2;
  const roster=useMemo(()=>[...athletes].sort(byAthleteName),[athletes]);
  const model=useMemo(()=>tdBuild(roster,tdItems(),tdxStagePick(eff)),[roster,eff]);
  const avail=useMemo(()=>new Set(model.M.filter(x=>x.n>0).map(x=>x.m.id)),[model]);
  const saved=useMemo(tdxLoad,[]);
  const[sel,setSel]=useState(()=>{const s=Array.isArray(saved.ids)?saved.ids.filter(id=>avail.has(id)):[];return new Set(s.length?s:[...avail]);});
  const ML=Lx('tr','en')==='tr'?MN_TR:MN_EN;
  const moL=mo=>{const[y,m]=mo.split('-').map(Number);return`${ML[m-1]} ${y}`;};
  const dd=d=>d?fd(d).replace(/\//g,'.'):'';
  const STAGES=[
    {k:'F',t:Lx('İlk test','First test'),d:sinfo.first?Lx(`Her sporcunun ilk ölçümü · çoğu ${dd(sinfo.first)}`,`Each athlete's first record · mostly ${dd(sinfo.first)}`):Lx('Her sporcunun ilk ölçümü','Each athlete\'s first record')},
    {k:'I',t:Lx('Ara testler','Mid tests'),d:sinfo.mids.length?Lx(`İlk ile son arasındakiler · ${sinfo.mids.map(moL).join(', ')}`,`Those between first and latest · ${sinfo.mids.map(moL).join(', ')}`):Lx('Ara test yok','No mid tests'),off:!sinfo.mids.length},
    {k:'L',t:Lx('Son test','Latest test'),d:sinfo.last?Lx(`Her sporcunun en son ölçümü · çoğu ${dd(sinfo.last)}`,`Each athlete's latest record · mostly ${dd(sinfo.last)}`):Lx('Her sporcunun en son ölçümü','Each athlete\'s latest record')}];
  const[sheets,setSheets]=useState(()=>({map:true,ath:true,tests:true,raw:true,...(saved.sheets||{})}));
  const names=useMemo(()=>[...new Set((staff||[]).map(s=>(s&&s.name||'').trim()).filter(Boolean))],[staff]);
  const[coach,setCoach]=useState(()=>{
    if(typeof saved.coach==='string'&&saved.coach.trim())return saved.coach;
    const by=r=>(staff||[]).find(s=>s&&s.role===r&&(s.name||'').trim());
    const p=by('performance')||by('head');return p?p.name.trim():'';});
  const[busy,setBusy]=useState(false);
  const[err,setErr]=useState('');
  useEffect(()=>{const k=e=>{if(e.key==='Escape'&&!busy)onClose();};window.addEventListener('keydown',k);return()=>window.removeEventListener('keydown',k);},[busy,onClose]);
  const toggle=id=>{if(!avail.has(id))return;setSel(p=>{const n=new Set(p);n.has(id)?n.delete(id):n.add(id);return n;});};
  const setMany=(ids,on)=>setSel(p=>{const n=new Set(p);ids.filter(id=>avail.has(id)).forEach(id=>on?n.add(id):n.delete(id));return n;});
  const nSel=[...sel].filter(id=>avail.has(id)).length;
  const okCoach=coach.trim().length>0;
  const nSheets=1+TDX_SHEETS.filter(s=>sheets[s.id]).length;
  const run=async()=>{
    if(!nSel||!okCoach||!okDates||busy)return;
    setBusy(true);setErr('');
    const ids=[...sel].filter(id=>avail.has(id));
    try{localStorage.setItem(TDX_STORE,JSON.stringify({ids,sheets,coach:coach.trim(),stg}));}catch(e){}
    try{await tdExcelExport({athletes,setup,ids,sheets,coach:coach.trim(),stg:eff,Lx});onClose();}
    catch(e){console.error(e);setErr(String((e&&e.message)||e));setBusy(false);}
  };
  const meta=x=>!x.n?Lx('veri yok','no data'):x.cmp?Lx(`${x.n} sporcu · ${x.cmp} karşılaştırma`,`${x.n} athletes · ${x.cmp} compared`):Lx(`${x.n} sporcu · tek test`,`${x.n} athletes · single test`);
  return(<div className="modal-bg" onClick={()=>!busy&&onClose()}>
    <div className="modal tdx-modal" role="dialog" aria-modal="true" aria-labelledby="tdx-title" onClick={e=>e.stopPropagation()}>
      <div className="modal-head tdx-head">
        <div className="tdx-head-t">
          <div className="tdx-eyebrow">{Lx('Takım Verileri','Team Data')} · {setup.teamName}</div>
          <h2 id="tdx-title">{Lx('Excel Çıktısı Al','Export to Excel')}</h2>
          <p>{Lx('Çıktıya girecek test aşamalarını (ilk, ara, son test) ve metrikleri seç. Her sporcunun ve takımın değişim yüzdesi, gelişim oranları ve test sıralamaları hazırlanır.','Pick the test stages (first, mid, latest test) and the metrics. Each athlete\'s and the squad\'s change percentages, development rates and test rankings are prepared.')}</p>
        </div>
        <button type="button" className="x-btn" onClick={onClose} disabled={busy} aria-label={Lx('Kapat','Close')}>✕</button>
      </div>
      <div className="tdx-body">
        <section className="tdx-sec">
          <div className="tdx-sec-h"><h3>{Lx('Test aşamaları','Test stages')}<span>{nStg}/3</span></h3></div>
          {sinfo.multi<1?<div className="tdx-err" role="alert">{Lx('Karşılaştırma için en az bir sporcunun iki farklı tarihte test kaydı olmalı.','A comparison needs at least one athlete with tests on two different dates.')}</div>
          :<div className="tdx-grid tdx-grid3">{STAGES.map(x=>{const is=!!eff[x.k];
            return(<button key={x.k} type="button" className={'tdx-t'+(is?' on':'')} disabled={busy||x.off} aria-pressed={is}
              onClick={()=>setStg(o=>({...o,[x.k]:!o[x.k]}))}><span className="tdx-t-c" aria-hidden="true"/>
              <span className="tdx-t-n">{x.t}</span><span className="tdx-t-m">{x.d}</span></button>);})}</div>}
          <div className="tdx-hint">{Lx(`Seçilen aşamalar tablolarda sütun olur (ara testler ay ay). Değişim % seçilen ilk aşamadan son aşamaya hesaplanır. ${model.multi} sporcunun birden çok test kaydı var.`,`The selected stages become table columns (mid tests month by month). Change % runs from the earliest to the latest selected stage. ${model.multi} athletes have more than one test record.`)}</div>
        </section>
        <div className="tdx-tools">
          <button type="button" onClick={()=>setSel(new Set(avail))} disabled={busy}>{Lx('Tümünü seç','Select all')}</button>
          <button type="button" onClick={()=>setSel(new Set())} disabled={busy}>{Lx('Temizle','Clear')}</button>
          <span className="tdx-count">{Lx(`${nSel} / ${avail.size} metrik seçili`,`${nSel} / ${avail.size} metrics selected`)}</span>
        </div>
        {model.cats.map(c=>{const ids=c.ms.map(x=>x.m.id),on=ids.filter(id=>sel.has(id)&&avail.has(id)).length,av=ids.filter(id=>avail.has(id)).length;
          return(<section key={c.g.id} className="tdx-sec">
            <div className="tdx-sec-h">
              <h3>{Lx(c.g.tr,c.g.en)}<span>{on}/{av}</span></h3>
              {av>0&&<button type="button" className="tdx-all" disabled={busy} onClick={()=>setMany(ids,on<av)}>{on<av?Lx('Hepsini seç','Select all'):Lx('Hiçbiri','None')}</button>}
            </div>
            <div className="tdx-grid">{c.ms.map(x=>{const id=x.m.id,ok=avail.has(id),is=ok&&sel.has(id);
              return(<button key={id} type="button" className={'tdx-t'+(is?' on':'')} disabled={!ok||busy} aria-pressed={is} onClick={()=>toggle(id)}
                title={`${Lx(x.m.tr,x.m.en)}${x.m.u?' · '+x.m.u:''}`}>
                <span className="tdx-t-c" aria-hidden="true"/>
                <span className="tdx-t-n">{Lx(x.m.tr,x.m.en)}{x.m.u&&<em>{x.m.u}</em>}</span>
                <span className="tdx-t-m">{meta(x)}</span>
              </button>);})}</div>
          </section>);})}
        <section className="tdx-sec">
          <div className="tdx-sec-h"><h3>{Lx('Sayfalar','Sheets')}<span>{nSheets}</span></h3></div>
          <div className="tdx-grid">
            <button type="button" className="tdx-t on" disabled aria-pressed="true"><span className="tdx-t-c" aria-hidden="true"/>
              <span className="tdx-t-n">{Lx('Özet','Summary')}</span><span className="tdx-t-m">{Lx('Göstergeler ve test test takım değişimi · her zaman','Indicators and squad change per test · always')}</span></button>
            {TDX_SHEETS.map(s=><button key={s.id} type="button" className={'tdx-t'+(sheets[s.id]?' on':'')} disabled={busy} aria-pressed={!!sheets[s.id]}
              onClick={()=>setSheets(o=>({...o,[s.id]:!o[s.id]}))}><span className="tdx-t-c" aria-hidden="true"/>
              <span className="tdx-t-n">{Lx(s.tr,s.en)}</span><span className="tdx-t-m">{Lx(s.dtr,s.den)}</span></button>)}
          </div>
        </section>
        <section className="tdx-sec">
          <div className="tdx-sec-h"><h3>{Lx('Testi alan antrenör','Test administered by')}</h3></div>
          <input className="tdx-in" list="tdx-staff" value={coach} onChange={e=>setCoach(e.target.value)} disabled={busy}
            placeholder={Lx('Ad Soyad','Full name')} aria-label={Lx('Testi alan antrenör','Test administered by')} aria-invalid={!okCoach} maxLength={80}/>
          <datalist id="tdx-staff">{names.map(n=><option key={n} value={n}/>)}</datalist>
          <div className="tdx-hint">{Lx('Çıktının başlığında takım logosunun yanında yazar.','Shown in the export header next to the team crest.')}</div>
        </section>
        {err&&<div className="tdx-err" role="alert">{err}</div>}
      </div>
      <div className="modal-foot tdx-foot">
        <span className="tdx-sum">{!okDates?Lx('Değişim için en az iki aşama seç.','Pick at least two stages for a change.'):!nSel?Lx('En az bir metrik seç.','Pick at least one metric.'):!okCoach?Lx('Testi alan antrenörün adını yaz.','Enter the name of the coach who ran the tests.')
          :Lx(`${nSel} metrik · ${nSheets} bölüm${sheets.tests?` + ${nSel} test sayfası`:''}`,`${nSel} metrics · ${nSheets} sections${sheets.tests?` + ${nSel} test sheets`:''}`)}</span>
        <div className="tdx-foot-b">
          <button type="button" className="btn sec" onClick={onClose} disabled={busy}>{Lx('Vazgeç','Cancel')}</button>
          <button type="button" className="btn tdx-go" onClick={run} disabled={!nSel||!okCoach||!okDates||busy}>
            {busy?Lx('Hazırlanıyor…','Preparing…'):<><TdxIcon/>{Lx('Excel\'i indir','Download Excel')}</>}</button>
        </div>
      </div>
    </div>
  </div>);
}
/* Tablo + aşağı ok: "Excel Çıktısı Al" düğmesinin simgesi. */
const TdxIcon=()=>(<svg className="tdx-ic" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" aria-hidden="true">
  <path d="M4 3h11l5 5v13H4z"/><path d="M8 12h8M8 16h8M12 9v10"/></svg>);
