/* =========================================================
   TAKIM VERİLERİ → EXCEL ÇIKTISI
   ---------------------------------------------------------
   Takım Verileri açıkken sayfa başlığındaki "Excel Çıktısı Al" önce bir seçim penceresi açar
   (TdExcelDialog): çıktıya girecek testler (metrikler), sayfalar ve testi alan antrenörün adı.
   Seçimden sonra ExcelJS ile (ihtiyaç anında yüklenir, loadLib) bir .xlsx üretilir:
     Özet             — başlık bandı, dört gösterge, kategori kartları, test test takımın
                        değişimi (ilk/son ortalama, takım değişimi, gelişen/aynı/gerileyen) ve
                        hesabın nasıl yapıldığı.
     Gelişim Haritası — sporcu × test: ilk → son test % değişimi, ısı tonlarıyla; satır sonunda
                        sporcunun gelişim oranı, altta takım satırları.
     Sporcu Gelişimi  — her sporcu kendi sayfasında: test test ilk / son değer, fark, değişim %,
                        durum ve takımın aynı testteki ortalama değişimi.
     Testler          — seçilen testler tek sayfada: sporcu × test, her testte İLK TEST / SON TEST
                        / DEĞİŞİM %; kategori kategori, yatay A4'e sığan bantlar, takım satırları.
     Ham Veri         — sezon aralığındaki bütün kayıtlar (karşılaştırmaya girmeyen ara testler
                        dahil), aşamasıyla; süzülebilir uzun tablo.

   İLK VE SON TEST — SEZON ARALIĞI (tdxSeason / tdxPick): Sezon sekmesindeki faz tarihleri
   referanstır; sezon ilk fazın başlangıcından (Genel Hazırlık) son fazın bitişine (Geçiş) kadar
   sürer. Her sporcunun her ölçüsünde bu aralıkta yapılmış İLK test ile SON test karşılaştırılır
   (antropometride test kayıtlarıyla birlikte Ölçümler defteri — athlete.measurements — da okunur:
   boy, kilo, yağ oranı, kulaç çoğu zaman testten bağımsız oraya girilir; tdRecords, 337);
   aralığın dışındaki kayıtlar (önceki sezon, gelecek tarih) çıktıya girmez. Aralıkta tek test
   günü olan sporcunun değeri İlk test sütununda görünür, değişime girmez. Faz tarihi yoksa bütün
   kayıtlar kullanılır (pencere bunu söyler).

   YALNIZ SON TEST (mode:'last'): pencerede "Yalnız son test" seçilirse aynı sezon aralığından her
   sporcunun her ölçüdeki yalnız SON kaydı alınır (tek testi olanın o testi). İlk test, fark ve
   değişim hiçbir sayfada yer almaz: Özet takım ortalaması / en düşük / en yüksek, Testler test
   başına tek sütun, Sporcu Sonuçları değer + takım ortalaması + sıra, Ham Veri yalnız bu kayıtlar;
   Gelişim Haritası üretilmez.

   Rakamlar ekrandakiyle aynı hesaptan gelir (tdBuild / tdHeadline, 337-team-data): takımın
   değişimi o testte karşılaştırılabilen sporcuların değişimlerinin ortalaması; kategori, genel ve
   sporcu toplamları % ortalaması değil GELİŞEN ORANI (antropometri toplamlara girmez). Değişim %
   GERÇEK değişimdir: (son − ilk) ÷ |ilk|, işareti çevrilmez (yağ oranı 25,3 → 18,1 = −%28,5).
   "İyi mi kötü mü" rengi söyler: yeşil gelişme, kırmızı gerileme; ↓ işaretli testte düşüş
   gelişmedir, antropometride (boy, kilo, kulaç) artış yeşildir. Ton sürekli: koyuluk değişimin
   büyüklüğü, en koyu ton testin ölçeğinde (tdxCap: en az %5, değişimleri büyük testte olağan
   değişimin 1,5 katı). "Fark", "Değişim %" ve takım ortalaması hücreleri Excel formülüdür
   (sonucu da yazılı); yuvarlama ekrandaki gibi 0,1 puan.

   Tasarım: koyu başlık bandı (solda takım logosu, ortada altın başlık, sağda "Testi alan
   antrenör" kutusu), koyu tablo başlıkları, gri aşama başlıkları ve açık altın DEĞİŞİM % sütunu;
   beyaz satırlar (bir açık bir beyaz), ince gri satır çizgisi, siyah kalın son değer, gri ilk
   değer. Sütunun aylarından farklı bir tarihte alınmış değer italiktir ve notunda tarihi yazar;
   sporcu adının notunda sezondaki test günleri. A sütunu ve 1. satır kenar boşluğu.
   Bütün sayfalar yatay A4'e basılır. Uygulamanın logosu ya da adı çıktıda yer almaz.
   ========================================================= */
const TDX={page:'FFFFFF',ink:'1E1E1E',green:'D5AF6F',coach:'4A4A4A',onInk:'FFFFFF',onInk2:'C6C6C6',
  sub:'E8E8E8',hi:'ECD9B4',navy:'1C1C1C',text2:'4F4F4F',muted:'707070',dim:'A3A3A3',
  line:'E2E2E2',zebra:'F8F8F8',soft:'F1F1F1',up:'1E8E3E',dn:'C62828',same:'B8BDC4',
  posF:'9FD3AE',negF:'F2B8B8'};
/* Palet rengi → seçilen temadaki karşılığı (Tema Seç), Excel'in ARGB biçiminde. */
const tdxA=h=>'FF'+thc('#'+h).slice(1).toUpperCase();
const TDX_FONT='Aptos';
/* color-mix(a t, b): "a'nın %t'si b'nin üstünde" tonu, düz renk olarak. */
const tdxMix=(a,b,t)=>{const p=h=>[0,2,4].map(i=>parseInt(h.slice(i,i+2),16));const A=p(a),B=p(b);
  return A.map((x,i)=>Math.round(B[i]+(x-B[i])*t).toString(16).padStart(2,'0')).join('').toUpperCase();};
const TDX_PCT='+0.0%;-0.0%;0.0%';
const TDX_DATE='dd.mm.yyyy';
const TDX_M=1.6;  // A sütunu: sol kenar boşluğu
const tdxFill=h=>({type:'pattern',pattern:'solid',fgColor:{argb:tdxA(h)}});
const tdxFont=(o={})=>({name:TDX_FONT,size:o.sz||10,bold:!!o.b,italic:!!o.i,color:{argb:tdxA((o.fc||TDX.navy))}});
const TDX_GAP={style:'medium',color:{argb:tdxA(TDX.page)}};
const TDX_RULE={style:'thin',color:{argb:tdxA(TDX.line)}};
const TDX_INKRULE={style:'thin',get color(){return{argb:tdxA(TDX.ink)};}};
const tdxRich=(...runs)=>({richText:runs.filter(r=>r&&r.text!=null&&r.text!=='').map(r=>({text:String(r.text),font:tdxFont(r)}))});
/* Excel sütun genişliği (karakter) → piksel, varsayılan yazı tipinde (en geniş rakam 7 px). */
const tdxPx=w=>Math.round(w*7);
const tdxDateOf=s=>{const[y,m,d]=String(s).split('-').map(Number);return new Date(Date.UTC(y,m-1,d));};
const tdxNumFmt=d=>d===0?'0':d===1?'0.0':'0.00';
const tdxSignFmt=d=>{const b=tdxNumFmt(d);return`+${b};-${b};${b}`;};
/* Ondalık: süre ve hız iki basamak (ekrandaki tdFmt), gerisi bir; hepsi tam sayıysa sıfır. */
function tdxDec(m,vals){
  if(m.u==='s'||m.u==='m/s')return 2;
  const v=vals.filter(x=>x!=null&&isFinite(x));
  return v.length&&v.every(x=>Math.abs(x-Math.round(x))<1e-9)?0:1;
}
const tdxMean=v=>v.length?v.reduce((t,x)=>t+x,0)/v.length:null;
/* Gerçek değişim: model yön düzeltilmiş tutar (tdGain), çıktı işareti geri çevirir. */
const tdxRaw=(m,g)=>g==null?null:(m.dir==='lo'&&g?-g:g);
/* Isı tonunun ölçeği: en koyu ton bu yüzdede dolar. En az %5 (ekrandaki üst basamak); yağ oranı
   gibi değişimleri büyük testte olağan (ortanca) değişimin 1,5 katı — yoksa her hücre en koyu. */
function tdxCap(gs){
  const a=gs.map(g=>Math.abs(g)).sort((x,y)=>x-y),n=a.length;
  const med=n?(a[(n-1)>>1]+a[n>>1])/2:0;
  return Math.max(5,Math.round(med*1.5*2)/2);
}
/* Hücrenin tonu: g iyiye göre (artı gelişme), taban satırın zemini; yeşil / kırmızı, sürekli. */
const tdxHeat=(g,cap,base=TDX.page)=>g==null||!g?base:tdxMix(g>0?TDX.posF:TDX.negF,base,Math.min(1,Math.abs(g)/cap));
const tdxZebra=i=>i%2?TDX.zebra:TDX.page;

/* ── hücre yazıcıları ──
   tdxPut: tek hücre. st: bg, fc, sz, b, i, al, va, wrap, ind, fmt, note;
   edges: hangi kenarlarda beyaz ayraç ('tlbr' — varsayılan dördü de; '' hiçbiri) — kartlar
   arasındaki aralık; rule: altta ince gri satır çizgisi; top: üst kenar (ör. koyu çizgi). */
function tdxPut(ws,r,c,v,st={}){
  const cell=ws.getCell(r,c);
  if(v!==undefined)cell.value=v;
  cell.font=tdxFont(st);
  cell.fill=tdxFill(st.bg||TDX.page);
  cell.alignment={vertical:st.va||'middle',horizontal:st.al||'left',wrapText:!!st.wrap,indent:st.ind||0};
  if(st.fmt)cell.numFmt=st.fmt;
  const e=st.edges==null?'tlbr':st.edges,b={};
  if(e.includes('t'))b.top=TDX_GAP;if(e.includes('l'))b.left=TDX_GAP;if(e.includes('b'))b.bottom=TDX_GAP;if(e.includes('r'))b.right=TDX_GAP;
  if(st.rule)b.bottom=TDX_RULE;
  if(st.top)b.top=st.top;
  cell.border=b;
  if(st.note)cell.note={texts:[{font:{name:TDX_FONT,size:9,color:{argb:tdxA(TDX.ink)}},text:st.note}],margins:{insetmode:'auto'}};
  return cell;
}
/* Veri satırı hücresi: yanlarda beyaz ayraç, altta gri çizgi. */
const TDX_D={edges:'lr',rule:true};
/* Birleşik alan: önce birleştirilir (ExcelJS'te birleşen hücreler ana hücrenin biçimini paylaşır),
   sonra ana hücre yazılır — dolgu ve kenarlar bütün alana uyar. */
function tdxArea(ws,r1,c1,r2,c2,v,st={}){
  if(r1!==r2||c1!==c2)ws.mergeCells(r1,c1,r2,c2);
  return tdxPut(ws,r1,c1,v,st);
}
/* Sütunları [from..to] aralığında n bitişik gruba, toplam genişlikleri birbirine yakın olacak
   biçimde böler (kart sıraları için). → [[c1,c2],…] (1 tabanlı; A kenar boşluğu dışarıda). */
function tdxSpans(W,n,from=2,to=W.length){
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
/* Yeni sayfa: W'nin ilki A kenar boşluğu. Beyaz zemin (sütun biçimi olarak), ızgara çizgileri
   kapalı, yatay A4, genişliğe sığdır; 1. satır üst kenar boşluğu. */
function tdxSheet(wb,name,W,tab){
  const ws=wb.addWorksheet(name,{
    properties:{tabColor:{argb:tdxA((tab||TDX.ink))},defaultRowHeight:18},
    views:[{showGridLines:false}],
    pageSetup:{paperSize:9,orientation:'landscape',fitToPage:true,fitToWidth:1,fitToHeight:0,horizontalCentered:true,
      margins:{left:.25,right:.25,top:.35,bottom:.35,header:.15,footer:.15}}});
  const all=Math.max(W.length+24,48);
  for(let c=1;c<=all;c++){const col=ws.getColumn(c);col.width=c<=W.length?W[c-1]:10;col.fill=tdxFill(TDX.page);}
  ws._tdxW=W;
  ws.getRow(1).height=8;
  return ws;
}
const tdxRow=(ws,r,h)=>{ws.getRow(r).height=h;};
/* Yatay A4'te basılabilir alan (pt): 297 × 210 mm, kenar boşlukları düşülmüş, alt bilgiye pay bırakılmış. */
const TDX_PAGE={w:800,h:525};
/* Sabit ölçek: sayfa genişliği ve verilen en uzun blok (satır aralığı listesi) tek A4 sayfasına
   sığsın. Elle konan sayfa sonları "sığdır" kipinde yok sayıldığı için bu sayfalarda ölçek elle. */
function tdxScale(ws,blocks){
  /* Sütun başına ~5 px hücre dolgusu (Excel / LibreOffice genişliği karakter × 7 + 5 px çizer). */
  const wpt=ws._tdxW.reduce((t,w)=>t+tdxPx(w)+5,0)*.75;
  const hpt=Math.max(1,...blocks.map(([a,b])=>{let t=0;for(let i=a;i<=b;i++)t+=ws.getRow(i).height||15;return t;}));
  ws.pageSetup.fitToPage=false;
  ws.pageSetup.scale=Math.max(35,Math.min(100,Math.floor(Math.min(TDX_PAGE.w/wpt,TDX_PAGE.h/hpt)*100)));
}
/* Satırdaki boşluk: zemin renginde, kenarsız. */
function tdxGapRow(ws,r,h){tdxRow(ws,r,h);for(let c=1;c<=ws._tdxW.length;c++)tdxPut(ws,r,c,null,{bg:TDX.page,edges:''});}
/* Alt bilgi (yazdırma): sol takım + sayfa adı, sağ sayfa numarası. */
function tdxFooter(ws,ctx,title){
  const q=s=>String(s||'').replace(/&/g,'&&');
  ws.headerFooter={oddFooter:`&L&8${q(ctx.team)} · ${q(title)}&R&8${q(ctx.L('Sayfa','Page'))} &P / &N`};
}
const tdxFreeze=(ws,x,y)=>{ws.views=[{state:'frozen',xSplit:x,ySplit:y,showGridLines:false}];};

/* ── başlık bandı ──
   Koyu bant üç bölüm: takım logosu (sol, B sütunu), açık mavi başlık (orta), "Testi alan
   antrenör" kutusu (sağ, beyaz yazı). Satır 2–5; 6. satır boşluk; tablo 7. satırda başlar. */
function tdxBand(ws,ctx,{eyebrow,title,sub}){
  const W=ws._tdxW,n=W.length;
  let k=2,acc=W[1];while(k<n-2&&acc<16){acc+=W[k];k++;}
  let j=n,accR=0;while(j>k+1&&accR<30){accR+=W[j-1];j--;}
  /* Başlık kutucuğu dar kalırsa başlık küçülür, alt yazı satırlara kırılır (satır yüksekliği büyür). */
  const tpx=W.slice(k,j).reduce((t,w)=>t+tdxPx(w),0)-20;
  const tsz=Math.max(13,Math.min(22,Math.floor(tpx/(String(title).length*.58))));
  const subLines=Math.max(1,Math.ceil(String(sub||'').length*5.6/Math.max(80,tpx)));
  const H=[24,Math.max(30,tsz*1.65),Math.max(22,subLines*13.5+6),12];H.forEach((h,i)=>tdxRow(ws,2+i,h));
  tdxArea(ws,2,2,5,k,null,{bg:TDX.ink,edges:''});
  const rows=[[eyebrow,{sz:9,b:true,va:'bottom'}],[title,{sz:tsz,b:true}],[sub,{sz:10,va:'top',wrap:true}],[null,{}]];
  rows.forEach(([v,st],i)=>tdxArea(ws,2+i,k+1,2+i,j,v,{...st,fc:TDX.green,bg:TDX.ink,ind:1,edges:''}));
  const cr=[[ctx.L('TESTİ ALAN ANTRENÖR','TEST ADMINISTERED BY'),{sz:9,b:true,va:'bottom'}],
    [ctx.coach||'—',{sz:15,b:true}],[ctx.L(`Rapor tarihi: ${ctx.today}`,`Report date: ${ctx.today}`),{sz:9.5,va:'top'}],[null,{}]];
  cr.forEach(([v,st],i)=>tdxArea(ws,2+i,j+1,2+i,n,v,{...st,fc:TDX.onInk,bg:TDX.coach,ind:1,edges:'l'}));
  if(ctx.logo&&ctx.logoId!=null){
    const cw=W.slice(1,k).reduce((t,w)=>t+tdxPx(w),0),bh=H.reduce((t,h)=>t+h*4/3,0);
    const maxH=Math.min(bh-16,92),maxW=Math.max(24,cw-20);
    let h=maxH,w=h*ctx.logo.w/ctx.logo.h;if(w>maxW){w=maxW;h=w*ctx.logo.h/ctx.logo.w;}
    let x=(cw-w)/2,col=1;while(col<k-1&&x>tdxPx(W[col])){x-=tdxPx(W[col]);col++;}
    let y=(bh-h)/2,row=0;while(row<3&&y>H[row]*4/3){y-=H[row]*4/3;row++;}
    ws.addImage(ctx.logoId,{tl:{nativeCol:col,nativeColOff:Math.round(x*9525),nativeRow:1+row,nativeRowOff:Math.round(y*9525)},
      ext:{width:Math.round(w),height:Math.round(h)},editAs:'oneCell'});
  }
  tdxGapRow(ws,6,12);
  return 7;
}
/* Bölüm başlığı: yeşil kare + lacivert başlık; altında açıklama (verilirse). → sonraki satır. */
function tdxSection(ws,r,title,desc,c1=2,c2=ws._tdxW.length){
  tdxRow(ws,r,24);
  tdxArea(ws,r,c1,r,c2,tdxRich({text:'■  ',fc:TDX.green,sz:11,b:true},{text:title,fc:TDX.navy,sz:12,b:true}),{bg:TDX.page,edges:'',va:'bottom'});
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
/* Tablo başlık satırı. cols: [[c1,c2,metin,hizalama,tür],…] — tür: koyu (varsayılan), 'sub' gri,
   'key' açık mavi (DEĞİŞİM % gibi asıl sütun). */
const TDX_HK={ink:{bg:TDX.ink,fc:TDX.onInk},sub:{bg:TDX.sub,fc:TDX.ink},key:{bg:TDX.hi,fc:TDX.ink}};
function tdxHead(ws,r,cols,h=30){
  tdxRow(ws,r,h);
  cols.forEach(([c1,c2,t,al,kind])=>{const k=TDX_HK[kind||'ink'];
    tdxArea(ws,r,c1,r,c2,t,{bg:k.bg,fc:k.fc,sz:8.5,b:true,al:al||'center',wrap:true,ind:al==='left'?1:0});});
}
/* Gelişen / aynı / gerileyen payı, ekrandaki çubuğun yazıyla çizilmiş hâli (blok karakterler). */
function tdxBar(up,same,dn,len=30){
  const t=up+same+dn;
  if(!t)return tdxRich({text:'█'.repeat(len),fc:TDX.sub,sz:6});
  const raw=[up,same,dn].map(x=>x/t*len);
  const n=raw.map((x,i)=>([up,same,dn][i]>0?Math.max(1,Math.floor(x)):0));
  let d=len-n.reduce((a,b)=>a+b,0);
  const ord=raw.map((x,i)=>[x-Math.floor(x),i]).sort((a,b)=>b[0]-a[0]);
  for(let i=0;d!==0&&i<12;i++){const k=ord[i%3][1];if(d>0&&[up,same,dn][k]>0){n[k]++;d--;}else if(d<0&&n[k]>1){n[k]--;d++;}}
  return tdxRich({text:'█'.repeat(n[0]),fc:TDX.up,sz:6},{text:'█'.repeat(n[1]),fc:TDX.same,sz:6},{text:'█'.repeat(n[2]),fc:TDX.dn,sz:6});
}
/* Gösterge kartı: koyu (asıl göstergede açık mavi) etiket şeridi, büyük değer, (çubuk), alt yazı. */
function tdxTile(ws,r,c1,c2,{label,value,bar,sub,key}){
  tdxArea(ws,r,c1,r,c2,label,{bg:key?TDX.hi:TDX.ink,fc:key?TDX.ink:TDX.onInk,sz:8.5,b:true,ind:1,edges:'tlr'});
  tdxArea(ws,r+1,c1,r+1,c2,value,{bg:TDX.soft,sz:20,b:true,ind:1,edges:'lr'});
  tdxArea(ws,r+2,c1,r+2,c2,bar||null,{bg:TDX.soft,ind:1,edges:'lr',va:'top'});
  tdxArea(ws,r+3,c1,r+3,c2,sub||null,{bg:TDX.soft,fc:TDX.muted,sz:9,ind:1,va:'top',wrap:true,edges:'blr'});
}
const tdxTileRows=(ws,r)=>{tdxRow(ws,r,22);tdxRow(ws,r+1,34);tdxRow(ws,r+2,10);tdxRow(ws,r+3,30);};
/* Lejant: ısı tonlarının şeridi (kırmızı ← → yeşil) ve açıklama koşuları. */
const tdxHeatKey=(L)=>[{text:L('geriledi  ','declined  '),fc:TDX.muted,sz:8.5},
  ...[1,.6,.3].map(t=>({text:'██',fc:tdxMix(TDX.negF,TDX.page,t),sz:9})),{text:'██',fc:TDX.zebra,sz:9},
  ...[.3,.6,1].map(t=>({text:'██',fc:tdxMix(TDX.posF,TDX.page,t),sz:9})),{text:L('  gelişti','  improved'),fc:TDX.muted,sz:8.5}];
/* Durum yazısı ve rengi. */
function tdxState(L,g,scored){
  if(g==null)return{t:'—',fc:TDX.muted};
  if(!scored)return g>0?{t:L('↑ Arttı','↑ Rose'),fc:TDX.text2}:g<0?{t:L('↓ Azaldı','↓ Fell'),fc:TDX.text2}:{t:L('● Aynı','● Same'),fc:TDX.muted};
  return g>0?{t:L('▲ Gelişti','▲ Improved'),fc:TDX.up}:g<0?{t:L('▼ Geriledi','▼ Declined'),fc:TDX.dn}:{t:L('● Aynı','● Same'),fc:TDX.muted};
}
const tdxDirTxt=(L,m)=>m.dir==='lo'?L('↓ Düşük daha iyi','↓ Lower is better'):m.dir?L('↑ Yüksek daha iyi','↑ Higher is better'):L('Yönü yok','No direction');
/* Bir değişimin formülü (sonucuyla): ROUND((son − ilk) / |ilk|, 3) — gerçek değişim, işaret
   çevrilmez. 0,001 = %0,1 — ekrandaki tdGain'in bir ondalık yuvarlamasıyla aynı. */
const tdxPctF=(fa,la,raw)=>({formula:`ROUND((${la}-${fa})/ABS(${fa}),3)`,result:raw/100});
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

/* Sezon aralığı: Sezon sekmesindeki fazların en erken başlangıcı → en geç bitişi (getPeriods:
   koçun düzenlediği fazlar, yoksa sezon tarihlerinden kurulanlar); faz yoksa sezon tarihleri.
   → {a,b} (YYYY-AA-GG) ya da null (tarih yok: bütün kayıtlar kullanılır). */
function tdxSeason(setup){
  const s=setup||{};
  let ps=[];try{ps=((Array.isArray(s.periods)&&s.periods.length?s.periods:getPeriods({...s,competitions:s.competitions||[]}))||[]).filter(p=>p&&p.start&&p.end);}catch(e){ps=[];}
  const a=ps.length?ps.map(p=>p.start).sort()[0]:s.seasonStart||null;
  const b=ps.length?ps.map(p=>p.end).sort().slice(-1)[0]:s.seasonEnd||null;
  return a&&b&&a<=b?{a,b}:null;
}
/* Pencerede seçilen ilk / son ay ('YYYY-AA' ya da '': sezonun kendi ucu) → çıktının aralığı.
   İkisi de boşsa sezon aralığı aynen döner. Seçilen ay ilk gününden son gününe kadar sayılır.
   custom: çıktının yazıları "sezon" yerine "dönem" der (tdxPeriodL). */
function tdxRange(base,from,to,months){
  if(!from&&!to)return base;
  const edge=(m,end)=>{const[y,mo]=m.split('-').map(Number);return fmt(end?new Date(y,mo,0):new Date(y,mo-1,1));};
  const a=from?edge(from):base?base.a:edge(months[0].k),b=to?edge(to,true):base?base.b:edge(months[months.length-1].k,true);
  return a<=b?{a,b,custom:true}:base;
}
/* Seçilebilen aylar: sezonun ve bütün test kayıtlarının kapsadığı aylar; n: o ay testi olan sporcu. */
function tdxMonths(athletes,base){
  const by=new Map();
  (athletes||[]).forEach(a=>new Set(tdRecords(a,true).map(t=>String(t.date).slice(0,7)).filter(k=>/^20\d\d-(0[1-9]|1[0-2])$/.test(k)))
    .forEach(k=>by.set(k,(by.get(k)||0)+1)));
  const ks=[...by.keys(),...(base?[base.a.slice(0,7),base.b.slice(0,7)]:[])].sort();
  if(!ks.length)return[];
  const out=[],end=ks[ks.length-1];let[y,m]=ks[0].split('-').map(Number);
  for(;;){const k=`${y}-${String(m).padStart(2,'0')}`;if(k>end)break;out.push({k,n:by.get(k)||0});if(++m>12){m=1;y++;}}
  return out;
}
const TDX_PERIOD_TXT=[
  [/Sezon sekmesindeki faz tarihlerinin belirlediği sezon aralığından/g,'seçilen dönemden'],
  [/sezon aralığındaki \(Sezon sekmesi, faz tarihleri\)/g,'seçilen dönemdeki'],
  [/önceki sezon ya da ileri tarih/g,'öncesi ya da sonrası'],[/sezon aralığında/g,'seçilen dönemde'],
  [/Sezon başı testi/g,'İlk test'],[/Sezon dışı/g,'Dönem dışı'],[/sezon dışı/g,'dönem dışı'],
  [/Sezonda/g,'Dönemde'],[/sezonda/g,'dönemde'],[/^Sezon (?=\d)/,'Seçilen dönem '],
  [/the season window set by the phase dates on the Season tab/g,'the selected period'],
  [/the season window \(Season tab, phase dates\)/g,'the selected period'],
  [/an earlier season or a future date/g,'earlier or later'],[/the season window/g,'the selected period'],
  [/Season's first test/g,'First test'],[/this season/g,'in this period'],[/the season/g,'the period'],[/^Season (?=\d)/,'Selected period ']];
const tdxPeriodL=(Lx,win)=>win&&win.custom?(t,e)=>TDX_PERIOD_TXT.reduce((s,[re,to])=>s.replace(re,to),String(Lx(t,e))):Lx;

/* tdBuild'in seri süzgeci: sezon aralığındaki ölçümlerden İLK ve SON test (stg F / L; n0: aralıktaki
   farklı test günü sayısı). Aynı günün birden çok kaydı tek test günü sayılır (günün son kaydı);
   aralıkta tek test günü olan sporcunun değeri ilk test olarak kalır, değişimi yok.
   last: yalnız son test — tek kayıt, her zaman stg L. */
function tdxPick(win,last){
  return s=>{
    const w=win?s.filter(e=>e.d>=win.a&&e.d<=win.b):s;
    if(!w.length)return[];
    const nd=new Set(w.map(e=>e.d)).size,a=w[0],b=w[w.length-1];
    if(last)return[{...b,n0:nd,stg:'L'}];
    if(nd<2)return[{...b,n0:1,stg:'F'}];
    return[{...a,n0:nd,stg:'F'},{...b,n0:nd,stg:'L'}];};
}
/* Bir sporcunun sezon aralığındaki test / ölçüm günleri (Ölçümler defteri dahil) ve aralık dışında
   kalan kayıt sayısı. */
function tdxDays(a,win){
  const all=tdRecords(a,true);
  const inn=all.filter(t=>!win||(t.date>=win.a&&t.date<=win.b));
  return{ds:[...new Set(inn.map(t=>t.date))].sort(),out:all.length-inn.length};
}
/* Pencere için özet: ilk / son test gününün en sık tarihi, iki test günü olan sporcu, aralık dışı kayıt. */
function tdxSeasonInfo(athletes,win){
  const F=new Map(),Lm=new Map();let multi=0,any=0,out=0,inn=0;
  (athletes||[]).forEach(a=>{const{ds,out:o}=tdxDays(a,win);out+=o;inn+=ds.length;
    if(!ds.length)return;any++;if(ds.length>1)multi++;
    F.set(ds[0],(F.get(ds[0])||0)+1);if(ds.length>1)Lm.set(ds[ds.length-1],(Lm.get(ds[ds.length-1])||0)+1);});
  const top=m=>[...m.entries()].sort((a,b)=>b[1]-a[1])[0]?.[0]||null;
  return{first:top(F),last:top(Lm),multi,any,out,inn};
}

/* ═════════════ YALNIZ SON TEST ═════════════
   Özet, Sporcu Sonuçları ve Testler sayfalarının karşılaştırmasız hâli (Ham Veri ortak). Model
   tdxPick(win,true) ile kurulmuştur: her sporcunun serisinde tek kayıt, son test. */
function tdxLatestSheets({wb,ctx,L,M,cats,sheets,info,rowsAll,used,eyebrow,seasonTxt,span,nm,catLbl,up,tag,athCell,athNote,colsFor,offNote,noteRow}){
  const T=L('Son test','Latest test');
  const vals=X=>X.per.map(r=>r.last.v);
  /* En iyiler (eşitlikte hepsi) ve sıra yalnız yönü olan testlerde; antropometride sıralama yok. */
  const bestOf=X=>{const v=vals(X);return X.m.dir==='lo'?Math.min(...v):Math.max(...v);};
  const rank=(X,v)=>1+vals(X).filter(x=>X.m.dir==='lo'?x<v:x>v).length;
  const dirName=(m,sz)=>m.dir==='lo'?tdxRich({text:nm(m),sz,b:true},{text:'  ↓',fc:TDX.muted,sz:sz-1,b:true}):nm(m);

  /* ─── ÖZET ─── */
  {
    const W=[TDX_M,32,9,18,11,14,12,12,40];
    const ws=tdxSheet(wb,tdxSheetName(L('Özet','Summary'),used),W,TDX.hi),n=W.length;
    let r=tdxBand(ws,ctx,{eyebrow,title:L('Son test sonuçları','Latest test results'),
      sub:[seasonTxt,span,L(`${M.length} test · ${rowsAll.length} sporcu`,`${M.length} tests · ${rowsAll.length} athletes`)].filter(Boolean).join('  ·  ')});
    tdxHead(ws,r,[[2,2,L('TEST','TEST'),'left'],[3,3,L('BİRİM','UNIT')],[4,4,L('YÖN','DIRECTION')],[5,5,L('ÖLÇÜLEN','MEASURED')],
      [6,6,L('TAKIM ORT.','SQUAD AVG'),null,'key'],[7,7,L('EN DÜŞÜK','LOWEST'),null,'sub'],[8,8,L('EN YÜKSEK','HIGHEST'),null,'sub'],[9,9,L('EN İYİ SPORCU','BEST ATHLETE'),'left','sub']],30);
    const hr=r;r++;
    cats.forEach(c=>{
      tdxRow(ws,r,22);tdxArea(ws,r,2,r,n,up(catLbl(c.g)),{bg:TDX.sub,fc:TDX.ink,sz:9,b:true,ind:1});r++;
      c.ms.filter(X=>X.n>0).forEach((X,i)=>{const m=X.m,I=info.get(m.id),D={...TDX_D,bg:tdxZebra(i)},v=vals(X);
        const b=X.cnt?bestOf(X):null,who=X.cnt?X.per.filter(q=>q.last.v===b).map(q=>q.a.name||'—'):[];
        tdxRow(ws,r,22);
        tdxPut(ws,r,2,m.note?tdxRich({text:nm(m),b:true,sz:10},{text:`  ${L(m.note[0],m.note[1])}`,fc:TDX.dim,sz:8}):nm(m),{...D,b:true,ind:1});
        tdxPut(ws,r,3,m.u||'—',{...D,al:'center',fc:TDX.text2,sz:9});
        tdxPut(ws,r,4,tdxDirTxt(L,m),{...D,al:'center',fc:m.dir?TDX.text2:TDX.dim,sz:8.5});
        tdxPut(ws,r,5,X.n,{...D,al:'center'});
        tdxPut(ws,r,6,tdxMean(v),{...D,al:'center',fmt:tdxNumFmt(I.adec),b:true});
        tdxPut(ws,r,7,Math.min(...v),{...D,al:'center',fmt:tdxNumFmt(I.dec),fc:TDX.text2});
        tdxPut(ws,r,8,Math.max(...v),{...D,al:'center',fmt:tdxNumFmt(I.dec),fc:TDX.text2});
        tdxPut(ws,r,9,!who.length?'—':who.length>3?L(`${who.length} sporcu eşit`,`${who.length} athletes tied`):who.join(', '),{...D,ind:1,fc:who.length?TDX.navy:TDX.dim,sz:9.5});
        r++;});
    });
    tdxGapRow(ws,r++,8);
    noteRow(ws,r,L('Her sporcunun o ölçüdeki yalnız son testi kullanılır; önceki testler ve değişim bu çıktıda yer almaz. Antropometride (boy, kilo, kulaç…) en iyi sporcu gösterilmez.',
      'Only each athlete\'s latest test of a measure is used; earlier tests and change are not in this export. No best athlete is shown for anthropometry (height, weight, wingspan…).'));
    tdxFreeze(ws,0,hr);
    ws.pageSetup.printArea=`A1:${ws.getColumn(n).letter}${r}`;
    ws.pageSetup.printTitlesRow=`${hr}:${hr}`;
    tdxFooter(ws,ctx,L('Özet','Summary'));
  }

  /* ─── SPORCU SONUÇLARI ─── her sporcu kendi basılı sayfasında. */
  if(sheets.ath){
    const W=[TDX_M,36,10,16,16,16,18];
    const ws=tdxSheet(wb,tdxSheetName(L('Sporcu Sonuçları','Athlete Results'),used),W,TDX.navy),n=W.length;
    let r=tdxBand(ws,ctx,{eyebrow,title:L('Sporcu sonuçları · Son test','Athlete results · Latest test'),
      sub:[L('Son test değeri, takım ortalaması ve takımdaki sıra','Latest value, squad average and rank in the squad'),seasonTxt].join('  ·  ')});
    const blocks=[];
    rowsAll.forEach(a=>{
      const mine=M.filter(X=>X.by.has(a.id));
      if(blocks.length)ws.getRow(r-1).addPageBreak();
      const b0=r;
      tdxRow(ws,r,32);
      tdxArea(ws,r,2,r,n,tdxRich({text:up(a.name||'—'),b:true,sz:14,fc:TDX.onInk},{text:tag(a)?`    ${tag(a)}`:'',fc:TDX.green,sz:10.5,b:true}),{bg:TDX.ink,ind:1});
      r++;
      tdxHead(ws,r,[[2,2,L('TEST','TEST'),'left','sub'],[3,3,L('BİRİM','UNIT'),null,'sub'],[4,4,L('TEST TARİHİ','TEST DATE'),null,'sub'],
        [5,5,L('SON TEST','LATEST TEST'),null,'key'],[6,6,L('TAKIM ORT.','SQUAD AVG'),null,'sub'],[7,7,L('TAKIMDA SIRA','SQUAD RANK'),null,'sub']],28);
      r++;
      const multiCat=new Set(mine.map(X=>X.m.g)).size>1;
      let lastG=null,zi=0;
      mine.forEach(X=>{const m=X.m,e=X.by.get(a.id).last,I=info.get(m.id);
        if(multiCat&&m.g!==lastG){lastG=m.g;zi=0;const ct=cats.find(c=>c.g.id===m.g);tdxRow(ws,r,17);
          tdxArea(ws,r,2,r,n,up(ct?catLbl(ct.g):''),{bg:TDX.page,fc:TDX.muted,sz:8,b:true,ind:1,edges:'',rule:true});r++;}
        const D={...TDX_D,bg:tdxZebra(zi++)};
        tdxRow(ws,r,21);
        tdxPut(ws,r,2,dirName(m,10),{...D,ind:1,sz:10,b:true});
        tdxPut(ws,r,3,m.u||'—',{...D,al:'center',fc:TDX.muted,sz:9});
        tdxPut(ws,r,4,tdxDateOf(e.d),{...D,al:'center',fmt:TDX_DATE,fc:TDX.text2,sz:9});
        tdxPut(ws,r,5,e.v,{...D,al:'center',fmt:tdxNumFmt(I.dec),b:true,sz:11});
        tdxPut(ws,r,6,tdxMean(vals(X)),{...D,al:'center',fmt:tdxNumFmt(I.adec),fc:TDX.text2});
        tdxPut(ws,r,7,X.cnt&&X.n>1?`${rank(X,e.v)} / ${X.n}`:'—',{...D,al:'center',fc:X.cnt&&X.n>1?TDX.navy:TDX.dim});
        r++;});
      blocks.push([blocks.length?b0:1,r-1]);
      tdxGapRow(ws,r++,14);
    });
    noteRow(ws,r,L('Sıra: 1 = takımın en iyisi (↓ testlerde en düşük değer). Eşit değerler aynı sırayı alır.','Rank: 1 = best in the squad (lowest value on ↓ tests). Equal values share a rank.'));
    blocks[blocks.length-1][1]=r;
    tdxScale(ws,blocks);
    ws.pageSetup.printArea=`A1:${ws.getColumn(n).letter}${r}`;
    tdxFooter(ws,ctx,L('Sporcu Sonuçları','Athlete Results'));
  }

  /* ─── TESTLER ─── sporcu × test, test başına tek sütun; en çok 9 testlik bantlar, üstte kategori. */
  if(sheets.tests){
    const k=Math.ceil(M.length/9),sz=Math.ceil(M.length/k),bands=[];
    for(let i=0;i<M.length;i+=sz)bands.push(M.slice(i,i+sz).map(X=>({X,col:colsFor(X.per.flatMap(q=>q.s))[0]})));
    const W=[TDX_M,32,...Array(sz).fill(Math.max(13,Math.min(18,112/sz)))];
    const wsum=W.reduce((t,w)=>t+w,0);if(wsum<118)W.push(118-wsum);
    const ws=tdxSheet(wb,tdxSheetName(L('Testler','Tests'),used),W,TDX.ink),n=W.length;
    let r=tdxBand(ws,ctx,{eyebrow,title:`${L('Testler','Tests')} · ${T}`,
      sub:[cats.map(c=>catLbl(c.g)).join(', '),span,L(`${rowsAll.length} sporcu`,`${rowsAll.length} athletes`)].filter(Boolean).join(' · ')});
    const blocks=[];let b0=1,hdr=null;
    bands.forEach((gs,bi)=>{
      if(bi){ws.getRow(r-1).addPageBreak();b0=r;}
      tdxRow(ws,r,18);tdxRow(ws,r+1,40);tdxRow(ws,r+2,20);
      tdxArea(ws,r,2,r+2,2,L('SPORCU','ATHLETE'),{bg:TDX.ink,fc:TDX.onInk,sz:13,b:true,i:true,al:'center'});
      for(let i=0;i<gs.length;){let j=i;while(j+1<gs.length&&gs[j+1].X.m.g===gs[i].X.m.g)j++;
        const ct=cats.find(c=>c.g.id===gs[i].X.m.g);
        tdxArea(ws,r,3+i,r,3+j,up(ct?catLbl(ct.g):''),{bg:TDX.hi,fc:TDX.ink,sz:8.5,b:true,al:'center'});i=j+1;}
      gs.forEach(({X,col},i)=>{const m=X.m;
        tdxPut(ws,r+1,3+i,tdxRich({text:nm(m),b:true,sz:10,fc:TDX.onInk},{text:m.u?`  ${m.u}`:'',fc:TDX.onInk2,sz:9},{text:m.dir==='lo'?' ↓':'',fc:TDX.onInk2,sz:9,b:true}),{bg:TDX.ink,al:'center',wrap:true});
        tdxPut(ws,r+2,3+i,col.lbl,{bg:TDX.sub,fc:TDX.ink,sz:8,b:true,al:'center'});});
      r+=3;if(hdr==null)hdr=r-1;
      const r0=r;
      rowsAll.forEach((a,ri)=>{tdxRow(ws,r,24);const D={...TDX_D,bg:tdxZebra(ri)};
        tdxPut(ws,r,2,athCell(a,12),{...D,ind:1,note:athNote(a)});
        gs.forEach(({X,col},i)=>{const rr=X.by.get(a.id),e=rr&&rr.last,nt=e?offNote(col,e):null;
          tdxPut(ws,r,3+i,e?e.v:null,{...D,al:'center',fmt:tdxNumFmt(info.get(X.m.id).dec),b:true,i:!!nt,sz:11,note:nt});});
        r++;});
      tdxRow(ws,r,24);
      tdxPut(ws,r,2,L('Takım ortalaması','Squad average'),{bg:TDX.soft,b:true,sz:9,ind:1,edges:'lr',rule:true,top:TDX_INKRULE});
      gs.forEach(({X},i)=>{const cl=ws.getColumn(3+i).letter;
        tdxPut(ws,r,3+i,{formula:`AVERAGE(${cl}${r0}:${cl}${r-1})`,result:tdxMean(vals(X))},{bg:TDX.soft,al:'center',b:true,sz:10,edges:'lr',rule:true,top:TDX_INKRULE,fmt:tdxNumFmt(info.get(X.m.id).adec)});});
      r++;blocks.push([b0,r-1]);tdxGapRow(ws,r++,10);
    });
    noteRow(ws,r,L('Her hücre sporcunun o ölçüdeki son testidir. ↓ düşük değer daha iyi. İtalik: sütun başlığındaki aylardan farklı bir günde alınan değer, tarihi notunda.',
      'Each cell is the athlete\'s latest test of that measure. ↓ lower is better. Italic: a value taken on a day outside the column header\'s months, date in its note.'));
    blocks[blocks.length-1][1]=r;
    tdxScale(ws,blocks);
    tdxFreeze(ws,2,bands.length===1?hdr:0);
    ws.pageSetup.printArea=`A1:${ws.getColumn(n).letter}${r}`;
    tdxFooter(ws,ctx,L('Testler','Tests'));
  }
}

/* ═════════════ ÇIKTI ═════════════ */
async function tdExcelExport({athletes,setup,ids,sheets,coach,mode,win:range,Lx}){
  const win=range===undefined?tdxSeason(setup):range;
  const last=mode==='last';
  await needLibs('exceljs');
  const L=tdxPeriodL(Lx,win),tr=Lx('tr','en')==='tr';
  const up=s=>String(s).toLocaleUpperCase(tr?'tr':'en');
  const low=s=>String(s).toLocaleLowerCase(tr?'tr':'en');
  const ML=tr?MN_TR:MN_EN,MS=tr?_MN_TR_S:_MN_EN_S;
  const longDate=s=>{const[y,m,d]=s.split('-').map(Number);return`${d} ${ML[m-1]} ${y}`;};
  const team=setup.teamName||L('Takım','Team');
  const sel=new Set(ids);
  const roster=[...athletes].sort(byAthleteName);
  const model=tdBuild(roster,tdItems().filter(m=>sel.has(m.id)),tdxPick(win,last),true);
  const moLong=mo=>{const[y,m]=mo.split('-').map(Number);return`${ML[m-1]} ${y}`;};
  const moOf=d=>String(d||'').slice(0,7);
  const ddot=d=>fd(d).replace(/\//g,'.');
  const nameA=L('İlk test','First test'),nameB=L('Son test','Latest test');
  const M=model.M.filter(x=>x.n>0);
  if(!M.length)throw new Error(win?L('Seçilen testlerde sezon aralığında ölçüm yok.','The selected tests have no measurements in the season window.')
    :L('Seçilen testlerde ölçüm yok.','The selected tests have no measurements.'));
  /* Sütun başlığının tarihi: hepsi aynı günse o gün; değilse sütunun ağırlıklı ayları (girişlerin en
     az beşte biri; tek sporcunun sayfasında yarısı) "Tem/Ağu 2026" biçiminde. O ayların dışında kalan
     değer italik ve notlu yazılır. */
  const colMeta=(es,share=.2)=>{
    if(!es.length)return{lbl:'',keep:new Set()};
    const ds=[...new Set(es.map(e=>e.d))];
    const cnt=new Map();es.forEach(e=>{const mo=moOf(e.d);cnt.set(mo,(cnt.get(mo)||0)+1);});
    let keep=[...cnt.entries()].filter(([,c])=>c>=es.length*share).map(([mo])=>mo).sort();
    if(!keep.length)keep=[[...cnt.entries()].sort((a,b)=>b[1]-a[1])[0][0]];
    if(ds.length===1)return{lbl:ddot(ds[0]),keep:new Set(keep)};
    const ym=keep.map(mo=>mo.split('-').map(Number));
    let lbl;
    if(ym.length>3)lbl=ym[0][0]===ym[ym.length-1][0]?`${MS[ym[0][1]-1]}–${MS[ym[ym.length-1][1]-1]} ${ym[0][0]}`
      :`${MS[ym[0][1]-1]} ${ym[0][0]}–${MS[ym[ym.length-1][1]-1]} ${ym[ym.length-1][0]}`;
    else{const ys=[...new Set(ym.map(x=>x[0]))];
      lbl=ys.map(y=>`${ym.filter(x=>x[0]===y).map(x=>MS[x[1]-1]).join('/')} ${y}`).join(' / ');}
    return{lbl,keep:new Set(keep)};};
  const colsFor=(es,share)=>(last?['L']:['F','L']).map(k=>({k,...colMeta(es.filter(e=>e.stg===k),share)}));
  const colIx=(cols,e)=>cols.findIndex(x=>x.k===e.stg);
  const colHead=x=>(x.k==='F'?L('İLK TEST','FIRST TEST'):L('SON TEST','LATEST TEST'))+(x.lbl?`\n${x.lbl}`:'');
  const offNote=(col,e)=>col.keep.size&&!col.keep.has(moOf(e.d))
    ?L(`Ölçüm tarihi: ${ddot(e.d)}\nSütunun aylarından farklı bir günde alındı.`,`Measured on ${ddot(e.d)}\nA different day from the column's months.`):null;
  /* Değişimi olmayan satırın durumu. */
  const stTxt=(rr,sc)=>{
    if(rr.g!=null)return tdxState(L,rr.g,sc);
    if(rr.s.length>=2)return{t:L('İlk değer 0 · % yok','First value 0 · no %'),fc:TDX.muted};
    return{t:L('Sezonda tek test','One test this season'),fc:TDX.muted};};
  const hl=tdHeadline(model);
  const cats=model.cats.filter(c=>c.ms.some(x=>x.n>0));
  const catOf=id=>cats.find(c=>c.g.id===id);
  const catLbl=g=>L(g.tr,g.en);
  const nm=m=>L(m.tr,m.en);
  const allDates=model.M.flatMap(X=>X.per.flatMap(r=>r.s.map(e=>e.d))).sort();
  const span=allDates.length?(moOf(allDates[0])===moOf(allDates[allDates.length-1])?moLong(moOf(allDates[0]))
    :`${moLong(moOf(allDates[0]))} → ${moLong(moOf(allDates[allDates.length-1]))}`):'';
  const seasonTxt=win?L(`Sezon ${longDate(win.a)} → ${longDate(win.b)}`,`Season ${longDate(win.a)} → ${longDate(win.b)}`)
    :L('Sezon tarihi yok · bütün kayıtlar','No season dates · all records');
  /* Her testin ondalığı, karşılaştırılan sporcuların ilk / son ortalaması ve ısı ölçeği. */
  const info=new Map(M.map(X=>{
    const vals=X.per.flatMap(r=>r.s.map(x=>x.v)),dec=tdxDec(X.m,vals);
    const gs=X.per.filter(r=>r.g!=null);
    const fAvg=tdxMean(gs.map(r=>r.first.v)),lAvg=tdxMean(gs.map(r=>r.last.v));
    return[X.m.id,{dec,adec:Math.max(dec,1),gs,fAvg,lAvg,same:X.cmp-X.up-X.dn,cap:tdxCap(gs.map(r=>r.g)),
      avgRaw:tdxRaw(X.m,X.avg)}];}));
  const athOf=new Map(model.ath.map(x=>[x.a.id,x]));
  const rowsAll=roster.filter(a=>M.some(X=>X.by.has(a.id)));
  /* Sporcu adı (lacivert kalın) + forma no ve pozisyon (gri); notunda sezondaki test günleri. */
  const tag=a=>[a.number!=null&&a.number!==''?`#${a.number}`:'',a.position||''].filter(Boolean).join(' ');
  const athCell=(a,sz=11.5)=>tdxRich({text:a.name||'—',b:true,sz},{text:tag(a)?`  ${tag(a)}`:'',fc:TDX.dim,sz:sz-1});
  const athNote=a=>{const{ds,out}=tdxDays(a,win);
    return[a.name||'—',L(`Sezondaki test / ölçüm günü: ${ds.length}`,`Test / measurement days this season: ${ds.length}`),
      ds.length&&!last?L(`İlk test: ${ddot(ds[0])}`,`First test: ${ddot(ds[0])}`):'',
      ds.length>(last?0:1)?L(`Son test: ${ddot(ds[ds.length-1])}`,`Latest test: ${ddot(ds[ds.length-1])}`):'',
      out?L(`Sezon dışı ${out} kayıt çıktıya girmedi.`,`${out} records outside the season are not included.`):''].filter(Boolean).join('\n');};

  const wb=new ExcelJS.Workbook();
  wb.creator=coach||team;wb.lastModifiedBy=coach||team;wb.created=new Date();wb.modified=new Date();
  wb.title=`${team} · ${L('Takım Verileri','Team Data')}`;wb.company=setup.clubName||team;
  const ctx={L,team,coach,today:longDate(fmt(today)),logo:await tdxLogo(setup),logoId:null};
  if(ctx.logo)ctx.logoId=wb.addImage({base64:ctx.logo.url,extension:'png'});
  const eyebrow=up([L('Takım Verileri','Team Data'),team].filter(Boolean).join(' · '));
  const used=new Set();
  const legendRow=(ws,r,runs,h=20)=>{tdxRow(ws,r,h);tdxArea(ws,r,2,r,ws._tdxW.length,tdxRich(...runs),{bg:TDX.page,edges:'',wrap:true});};
  const noteRow=(ws,r,t)=>{const px=ws._tdxW.slice(1).reduce((a,w)=>a+tdxPx(w),0);
    tdxRow(ws,r,Math.max(18,Math.ceil(t.length*5.3/Math.max(200,px-20))*12.5+6));
    tdxArea(ws,r,2,r,ws._tdxW.length,t,{bg:TDX.page,fc:TDX.muted,sz:8.5,wrap:true,edges:'',va:'top'});};
  const heatTxt=L('ton: değişimin büyüklüğü, en koyusu %5 (değişimi büyük testte olağan değişimin 1,5 katı)','shade: size of the change, darkest at 5% (on tests with large changes 1.5× the typical change)');

  if(last)tdxLatestSheets({wb,ctx,L,M,cats,sheets,info,rowsAll,used,eyebrow,seasonTxt,span,nm,catLbl,up,tag,athCell,athNote,colsFor,offNote,noteRow});

  /* ─── 1 · ÖZET ─── */
  if(!last){
    const W=[TDX_M,30,8,16,10,14,11,11,11,13,10,9,11,12];
    const ws=tdxSheet(wb,tdxSheetName(L('Özet','Summary'),used),W,TDX.hi);
    const n=W.length;
    let r=tdxBand(ws,ctx,{eyebrow,title:L(`Takımın gelişimi · ${nameA} → ${nameB}`,`How the squad developed · ${nameA} → ${nameB}`),
      sub:[seasonTxt,span,L(`${M.length} test · ${rowsAll.length} sporcu`,`${M.length} tests · ${rowsAll.length} athletes`)].filter(Boolean).join('  ·  ')});
    /* Dört gösterge */
    const sp=tdxSpans(W,4);tdxTileRows(ws,r);
    const best=hl.bestCat,weak=hl.weakCat&&hl.weakCat!==hl.bestCat?hl.weakCat:null;
    tdxTile(ws,r,sp[0][0],sp[0][1],{label:L('GELİŞEN ÖLÇÜM','IMPROVED MEASURES'),key:true,
      value:hl.allPct==null?'—':tdxRich({text:hl.allPct,sz:22,b:true},{text:'%',fc:TDX.muted,sz:12,b:true}),
      bar:tdxBar(model.up,model.same,model.dn),
      sub:model.cmp?L(`${model.up} gelişti · ${model.same} aynı · ${model.dn} geriledi`,`${model.up} up · ${model.same} same · ${model.dn} down`):L('ikinci test girilince hesaplanır','needs a second test')});
    tdxTile(ws,r,sp[1][0],sp[1][1],{label:L('EN GÜÇLÜ ALAN','STRONGEST AREA'),value:best?tdxRich({text:catLbl(best.g),sz:15,b:true}):'—',
      sub:best?L(`%${best.pct} gelişen · ${best.up}/${best.cmp} karşılaştırma`,`${best.pct}% improved · ${best.up}/${best.cmp} comparisons`):'—'});
    tdxTile(ws,r,sp[2][0],sp[2][1],{label:L('GELİŞİM ALANI','AREA TO DEVELOP'),value:weak?tdxRich({text:catLbl(weak.g),sz:15,b:true}):'—',
      sub:weak?L(`%${weak.pct} gelişen · ${weak.up}/${weak.cmp} karşılaştırma`,`${weak.pct}% improved · ${weak.up}/${weak.cmp} comparisons`):L('tek kategoride veri var','one category has data')});
    tdxTile(ws,r,sp[3][0],sp[3][1],{label:L('EN ÇOK GELİŞEN','MOST IMPROVED'),value:hl.topAth?tdxRich({text:hl.topAth.a.name||'—',sz:15,b:true}):'—',
      sub:hl.topAth?L(`${hl.topAth.up}/${hl.topAth.cmp} ölçümde gelişti · %${Math.round(hl.topAth.up/hl.topAth.cmp*100)}`,`improved in ${hl.topAth.up} of ${hl.topAth.cmp} measures · ${Math.round(hl.topAth.up/hl.topAth.cmp*100)}%`):'—'});
    r+=4;tdxGapRow(ws,r++,8);
    /* Kategori kartları */
    const cs=tdxSpans(W,cats.length);tdxTileRows(ws,r);
    cats.forEach((c,i)=>{const[c1,c2]=cs[i];
      tdxTile(ws,r,c1,c2,{label:up(catLbl(c.g)),
        value:c.scored?(c.pct==null?tdxRich({text:'—',sz:20,b:true}):tdxRich({text:c.pct,sz:20,b:true},{text:'%',fc:TDX.muted,sz:11,b:true},{text:'  '+L('gelişen','improved'),fc:TDX.muted,sz:9,b:true}))
          :tdxRich({text:c.ath,sz:20,b:true},{text:'  '+L('sporcu ölçüldü','measured'),fc:TDX.muted,sz:9,b:true}),
        bar:c.scored?tdxBar(c.up,c.same,c.dn,16):null,
        sub:c.scored?(c.cmp?L(`${c.ms.filter(x=>x.n>0).length} test · ${c.up}/${c.cmp} karşılaştırma`,`${c.ms.filter(x=>x.n>0).length} test${c.ms.filter(x=>x.n>0).length===1?'':'s'} · ${c.up}/${c.cmp} comparisons`):L('ikinci test bekleniyor','awaiting a second test'))
          :L(`${c.ms.filter(x=>x.n>0).length} ölçü · toplama girmez`,`${c.ms.filter(x=>x.n>0).length} measures · not in totals`)});});
    r+=4;tdxGapRow(ws,r++,14);
    /* Test test takımın değişimi */
    r=tdxSection(ws,r,L('Test özeti · takımın değişimi','Test summary · how the squad changed'),
      L(`Her satır bir test. ${nameA} / ${nameB} ortalaması: sezon aralığında iki testi de olan (karşılaştırılabilen) sporcuların ortalaması. Takım değişimi: bu sporcuların kendi ilk → son test değişimlerinin ortalaması; gerçek değişimdir, rengi gelişmeyi (yeşil) ya da gerilemeyi (kırmızı) gösterir.`,
        `One row per test. ${nameA} / ${nameB} average: mean of the athletes with both tests in the season window (comparable). Squad change: the mean of those athletes' own first → latest changes; it is the actual change, its colour shows improvement (green) or decline (red).`));
    tdxHead(ws,r,[[2,2,L('TEST','TEST'),'left'],[3,3,L('BİRİM','UNIT')],[4,4,L('YÖN','DIRECTION')],[5,5,L('ÖLÇÜLEN','MEASURED')],[6,6,L('KARŞILAŞTIRMA','COMPARED')],
      [7,7,`${up(nameA)} ${L('ORT.','AVG')}`,null,'sub'],[8,8,`${up(nameB)} ${L('ORT.','AVG')}`,null,'sub'],[9,9,L('FARK','DIFFERENCE'),null,'sub'],[10,10,L('TAKIM DEĞİŞİMİ','SQUAD CHANGE'),null,'key'],
      [11,11,L('GELİŞEN','IMPROVED')],[12,12,L('AYNI','SAME')],[13,13,L('GERİLEYEN','DECLINED')],[14,14,L('GELİŞEN ORANI','IMPROVED RATE')]],36);
    r++;
    cats.forEach(c=>{
      tdxRow(ws,r,22);
      tdxArea(ws,r,2,r,9,up(catLbl(c.g)),{bg:TDX.sub,fc:TDX.ink,sz:9,b:true,ind:1});
      tdxArea(ws,r,10,r,n,c.scored?(c.cmp?L(`%${c.pct} gelişen · ${c.up}/${c.cmp} karşılaştırma`,`${c.pct}% improved · ${c.up}/${c.cmp} comparisons`):L('ikinci test bekleniyor','awaiting a second test'))
        :L(`${c.ath} sporcu ölçüldü · gelişim toplamına girmez`,`${c.ath} athletes measured · not in improvement totals`),{bg:TDX.sub,fc:TDX.text2,sz:9,al:'right',ind:1});
      r++;
      c.ms.filter(X=>X.n>0).forEach((X,i)=>{const m=X.m,I=info.get(m.id),cmp=X.cmp>0,sc=!!m.dir,bg=tdxZebra(i),D={...TDX_D,bg};
        tdxRow(ws,r,22);
        tdxPut(ws,r,2,m.note?tdxRich({text:nm(m),b:true,sz:10},{text:`  ${L(m.note[0],m.note[1])}`,fc:TDX.dim,sz:8}):nm(m),{...D,b:true,ind:1});
        tdxPut(ws,r,3,m.u||'—',{...D,al:'center',fc:TDX.text2,sz:9});
        tdxPut(ws,r,4,tdxDirTxt(L,m),{...D,al:'center',fc:m.dir?TDX.text2:TDX.dim,sz:8.5});
        tdxPut(ws,r,5,X.n,{...D,al:'center'});
        tdxPut(ws,r,6,X.cmp,{...D,al:'center',fc:cmp?TDX.navy:TDX.dim});
        tdxPut(ws,r,7,cmp?I.fAvg:'—',{...D,al:'center',fmt:tdxNumFmt(I.adec),fc:TDX.text2});
        tdxPut(ws,r,8,cmp?I.lAvg:'—',{...D,al:'center',fmt:tdxNumFmt(I.adec),b:true});
        tdxPut(ws,r,9,cmp?I.lAvg-I.fAvg:'—',{...D,al:'center',fmt:tdxSignFmt(I.adec),fc:TDX.text2});
        tdxPut(ws,r,10,cmp?I.avgRaw/100:'—',{...D,al:'center',fmt:TDX_PCT,b:true,bg:cmp?tdxHeat(X.avg,I.cap,bg):bg,fc:cmp?TDX.ink:TDX.dim});
        tdxPut(ws,r,11,sc&&cmp?X.up:'—',{...D,al:'center',fc:sc&&X.up?TDX.up:TDX.dim,b:sc&&X.up>0});
        tdxPut(ws,r,12,sc&&cmp?I.same:'—',{...D,al:'center',fc:TDX.muted});
        tdxPut(ws,r,13,sc&&cmp?X.dn:'—',{...D,al:'center',fc:sc&&X.dn?TDX.dn:TDX.dim,b:sc&&X.dn>0});
        tdxPut(ws,r,14,sc&&cmp?X.up/X.cmp:'—',{...D,al:'center',fmt:'0%',b:true,bg:sc&&cmp?tdxMix(TDX.posF,bg,X.up/X.cmp*.8):bg,fc:sc&&cmp?TDX.ink:TDX.dim});
        r++;});
    });
    /* Genel toplam — koyu şerit */
    tdxRow(ws,r,26);
    tdxArea(ws,r,2,r,10,L('Bütün seçilen testler · gelişim toplamına girenler (yönü olan, antropometri hariç)','All selected tests · those counted towards development (with a direction, anthropometry excluded)'),{bg:TDX.ink,fc:TDX.onInk,sz:9,b:true,ind:1});
    tdxPut(ws,r,11,model.cmp?model.up:'—',{bg:TDX.ink,al:'center',b:true,fc:TDX.green});
    tdxPut(ws,r,12,model.cmp?model.same:'—',{bg:TDX.ink,al:'center',fc:TDX.onInk2});
    tdxPut(ws,r,13,model.cmp?model.dn:'—',{bg:TDX.ink,al:'center',b:true,fc:TDX.negF});
    tdxPut(ws,r,14,model.cmp?model.up/model.cmp:'—',{bg:TDX.hi,al:'center',b:true,fc:TDX.ink,fmt:'0%'});
    r++;
    legendRow(ws,r++,[...tdxHeatKey(L),{text:`   ·   ${heatTxt}`,fc:TDX.dim,sz:8.5}]);
    tdxGapRow(ws,r++,12);
    /* Hesap notları */
    r=tdxSection(ws,r,L('Yüzdeler nasıl hesaplandı?','How the percentages are calculated'));
    const notes=[
      win?L(`İlk ve son test, Sezon sekmesindeki faz tarihlerinin belirlediği sezon aralığından (${longDate(win.a)} → ${longDate(win.b)}) alınır: sporcunun o ölçüdeki aralık içindeki ilk kaydı ilk test, en son kaydı son testtir. Antropometride (boy, kilo, yağ oranı, kulaç…) test kayıtlarıyla birlikte Ölçümler defterindeki kayıtlar da okunur. Aralık dışındaki kayıtlar (önceki sezon ya da ileri tarih) çıktıya girmez; aralıkta tek test günü olan sporcunun değeri yalnız İlk test sütununda görünür.`,
          `The first and latest test are taken from the season window set by the phase dates on the Season tab (${longDate(win.a)} → ${longDate(win.b)}): the athlete's first record of the measure inside the window is the first test, the most recent the latest. For anthropometry (height, weight, body fat, wingspan…) the Measurements log is read along with the test records. Records outside the window (an earlier season or a future date) are left out; an athlete with a single test day in the window shows only in the First test column.`)
        :L('Sezon sekmesinde faz tarihi olmadığı için bütün test kayıtları kullanıldı: sporcunun o ölçüdeki ilk kaydı ilk test, en son kaydı son testtir.','The Season tab has no phase dates, so every test record was used: the athlete\'s first record of the measure is the first test, the most recent the latest.'),
      L('Değişim % = (son − ilk) ÷ |ilk| × 100 — gerçek değişimdir, işareti çevrilmez (yağ oranı 25,3 → 18,1 = −%28,5). Renk yönü söyler: yeşil gelişme, kırmızı gerileme. Düşük değerin daha iyi olduğu (↓) testlerde — sprint ve çeviklik süreleri, fark / asimetri, yağ oranı — düşüş yeşildir; boy, kilo ve kulaçta artış yeşil gösterilir. Tonun koyuluğu değişimin büyüklüğüdür: en koyu ton %5\'te dolar, değişimleri büyük testlerde (yağ oranı gibi) testin olağan değişiminin 1,5 katında.',
        'Change % = (latest − first) ÷ |first| × 100 — the actual change, its sign is not flipped (body fat 25.3 → 18.1 = −28.5%). The colour gives the direction: green improvement, red decline. Where lower is better (↓) — sprint and agility times, gaps / asymmetry, body fat — a fall is green; for height, weight and wingspan a rise shows green. The shade is the size of the change: darkest at 5%, or on tests with large changes (like body fat) at 1.5× the test\'s typical change.'),
      L('Takım değişimi = o testte iki testi de olan sporcuların değişim yüzdelerinin ortalaması. Tek test günü olan sporcu değişime girmez; değeri tablolarda görünür.',
        'Squad change = the mean of the change percentages of the athletes with both tests. An athlete with a single test day is not in the change; the value still shows in the tables.'),
      L('Gelişen oranı = gelişen karşılaştırma ÷ karşılaştırılabilen ölçüm. Kategori, genel ve sporcu toplamlarında % ortalaması yerine bu oran kullanılır: 3 üzerinden puanlanan bir testte 2 → 3 = +%50 olur ve yüzdelerin ortalamasını şişirir; "kaç ölçümde gelişti" her testte aynı anlamı taşır.',
        'Improved rate = improved comparisons ÷ comparable measures. Category, overall and athlete totals use this rate instead of an average of percentages: on a test scored out of 3, 2 → 3 is +50% and inflates an average; "in how many measures did it improve" means the same on every test.'),
      L('Antropometri ölçüleri (boy, kilo, kulaç…) gelişim toplamlarına girmez. Yüzdeler ekrandaki gibi 0,1 puana yuvarlanır; test ve sporcu sayfalarında "Fark", "Değişim %" ve takım ortalaması hücreleri formüldür, tıklayıp hesabı görebilirsiniz. İtalik değer sütunun aylarından farklı bir günde alınmıştır (notunda tarihi); sporcu adının notunda sezondaki test günleri yazar.',
        'Anthropometry (height, weight, wingspan…) is not counted in development totals. Percentages are rounded to 0.1 as on screen; on the test and athlete sheets the "Difference", "Change %" and squad average cells are formulas you can click to see the calculation. An italic value was taken on a day outside the column\'s months (its note gives the date); the note on an athlete\'s name lists their test days this season.')];
    const px=W.slice(1).reduce((a,w)=>a+tdxPx(w),0);
    notes.forEach((t,i)=>{tdxRow(ws,r,Math.ceil(t.length*5.5/(px-40))*12.5+10);
      tdxArea(ws,r,2,r,n,tdxRich({text:`${i+1}   `,fc:TDX.green,b:true,sz:9.5},{text:t,fc:TDX.text2,sz:9}),{bg:i%2?TDX.page:TDX.soft,wrap:true,ind:1,edges:'',rule:true});r++;});
    tdxFreeze(ws,0,0);
    ws.pageSetup.printArea=`A1:${ws.getColumn(n).letter}${r-1}`;
    tdxFooter(ws,ctx,L('Özet','Summary'));
  }

  /* ─── 2 · GELİŞİM HARİTASI ─── */
  if(sheets.map&&!last){
    const tw=M.length<=4?16:M.length<=6?14:M.length<=10?12:10.5;
    const W=[TDX_M,30,...M.map(()=>tw),11,13];
    /* Birkaç testlik seçimde sayfa dar kalmasın: başlık bandı için sağa boş bir sütun. */
    const wsum=W.reduce((t,w)=>t+w,0);if(wsum<118)W.push(118-wsum);
    const ws=tdxSheet(wb,tdxSheetName(L('Gelişim Haritası','Development Map'),used),W,TDX.green);
    const n=W.length,cG=M.length+3,cR=M.length+4;
    let r=tdxBand(ws,ctx,{eyebrow,title:L('Gelişim haritası · sporcu × test','Development map · athlete × test'),
      sub:[L('Hücre: sporcunun ilk → son test değişimi','Cell: the athlete\'s first → latest test change'),seasonTxt,L(`${rowsAll.length} sporcu`,`${rowsAll.length} athletes`)].join('  ·  ')});
    /* Kategori satırı (koyu) + test başlıkları (gri: ad, birim, yön) */
    const hc=r;tdxRow(ws,r,cats.some(ct=>ct.ms.filter(x=>x.n>0).length===1)?30:24);
    tdxArea(ws,r,2,r+1,2,L('SPORCU','ATHLETE'),{bg:TDX.ink,fc:TDX.onInk,sz:12,b:true,i:true,al:'center'});
    let c=3;cats.forEach(ct=>{const k=ct.ms.filter(x=>x.n>0).length;if(!k)return;
      tdxArea(ws,r,c,r,c+k-1,up(catLbl(ct.g)),{bg:TDX.ink,fc:TDX.onInk,sz:8.5,b:true,al:'center',wrap:true});c+=k;});
    tdxArea(ws,r,cG,r,cR,L('SPORCU TOPLAMI','ATHLETE TOTAL'),{bg:TDX.ink,fc:TDX.onInk,sz:8.5,b:true,al:'center',wrap:true});
    r++;tdxRow(ws,r,44);
    M.forEach((X,i)=>tdxPut(ws,r,3+i,tdxRich({text:nm(X.m)+(X.m.u||X.m.dir==='lo'?'\n':''),b:true,sz:8.5,fc:TDX.ink},{text:`${X.m.u||''}${X.m.dir==='lo'?' ↓':''}`.trim(),fc:TDX.muted,sz:8}),
      {bg:TDX.sub,al:'center',wrap:true}));
    tdxPut(ws,r,cG,L('GELİŞEN','IMPROVED'),{bg:TDX.sub,fc:TDX.ink,sz:8.5,b:true,al:'center',wrap:true});
    tdxPut(ws,r,cR,L('GELİŞİM\nORANI','IMPROVED\nRATE'),{bg:TDX.hi,fc:TDX.ink,sz:8.5,b:true,al:'center',wrap:true});
    r++;
    const hdr=r-1;
    const top=hl.topAth&&hl.topAth.a.id;
    rowsAll.forEach((a,ri)=>{tdxRow(ws,r,22);const bg=tdxZebra(ri),D={...TDX_D,bg};
      tdxPut(ws,r,2,athCell(a,10.5),{...D,ind:1,note:athNote(a)});
      M.forEach((X,i)=>{const rr=X.by.get(a.id),col=3+i,I=info.get(X.m.id);
        if(!rr)return tdxPut(ws,r,col,'·',{...D,al:'center',fc:TDX.dim});
        if(rr.g==null)return tdxPut(ws,r,col,rr.last.v,{...D,al:'center',fmt:tdxNumFmt(I.dec),fc:TDX.dim,i:true,sz:9});
        tdxPut(ws,r,col,tdxRaw(X.m,rr.g)/100,{...D,al:'center',fmt:TDX_PCT,bg:tdxHeat(rr.g,I.cap,bg),b:true,fc:TDX.ink});});
      const s=athOf.get(a.id)||{cmp:0,up:0};
      tdxPut(ws,r,cG,s.cmp?`${s.up}/${s.cmp}`:'—',{...D,al:'center',fc:s.cmp?TDX.navy:TDX.dim});
      const isTop=a.id===top;
      tdxPut(ws,r,cR,s.cmp?s.up/s.cmp:'—',{...D,al:'center',fmt:'0%',b:true,bg:isTop?TDX.hi:s.cmp?tdxMix(TDX.posF,bg,s.up/s.cmp*.85):bg,fc:s.cmp?TDX.ink:TDX.dim});
      r++;});
    /* Takım satırları */
    const foot=(label,first)=>{tdxRow(ws,r,22);tdxPut(ws,r,2,label,{bg:TDX.soft,b:true,sz:9,ind:1,edges:'lr',rule:true,top:first?TDX_INKRULE:undefined});};
    const FS=first=>({bg:TDX.soft,al:'center',edges:'lr',rule:true,top:first?TDX_INKRULE:undefined});
    foot(L('Takım ort. değişim','Team avg. change'),true);
    M.forEach((X,i)=>{const I=info.get(X.m.id);X.cmp
      ?tdxPut(ws,r,3+i,I.avgRaw/100,{...FS(true),fmt:TDX_PCT,b:true,bg:tdxHeat(X.avg,I.cap,TDX.soft),fc:TDX.ink})
      :tdxPut(ws,r,3+i,'—',{...FS(true),fc:TDX.dim});});
    tdxArea(ws,r,cG,r,cR,L('genel','overall'),{...FS(true),fc:TDX.muted,sz:8,b:true});r++;
    foot(L('Gelişen sporcu','Athletes improving'));
    M.forEach((X,i)=>tdxPut(ws,r,3+i,X.m.dir&&X.cmp?`${X.up}/${X.cmp}`:'—',{...FS(),fc:X.m.dir&&X.cmp?TDX.navy:TDX.dim}));
    tdxPut(ws,r,cG,model.cmp?`${model.up}/${model.cmp}`:'—',{...FS(),b:true});
    tdxPut(ws,r,cR,model.cmp?model.up/model.cmp:'—',{...FS(),fmt:'0%',bg:TDX.hi,fc:TDX.ink,b:true});r++;
    foot(L('Ölçülen sporcu','Athletes measured'));
    M.forEach((X,i)=>tdxPut(ws,r,3+i,X.n,{...FS(),fc:TDX.text2}));
    tdxPut(ws,r,cG,null,FS());tdxPut(ws,r,cR,null,FS());r++;
    tdxGapRow(ws,r++,8);
    legendRow(ws,r++,[...tdxHeatKey(L),{text:`   ·   ${heatTxt}`,fc:TDX.dim,sz:8.5},
      {text:L('   ·   gri italik: sezonda tek test (değeri) ya da ilk değeri 0','   ·   grey italic: one test this season (its value) or first value 0'),fc:TDX.muted,sz:8.5,i:true}],30);
    noteRow(ws,r,L('Gelişen: sporcunun iki testi de olan (karşılaştırılabilen) ölçümlerinden kaçında geliştiği (antropometri hariç). Gelişim oranı bunun yüzdesidir; açık mavi hücre en çok gelişen sporcu. Değişim gerçek yüzdedir (↓ testlerde düşüş gelişmedir, yeşil); adın notunda sporcunun sezondaki test günleri yazar.',
      'Improved: in how many of the athlete\'s comparable measures they improved (anthropometry excluded). Improved rate is that as a percentage; the light-blue cell is the most improved athlete. Change is the actual percentage (on ↓ tests a fall is improvement, green); the note on a name lists the athlete\'s test days this season.'));
    tdxFreeze(ws,2,hdr);
    ws.pageSetup.printArea=`A1:${ws.getColumn(n).letter}${r}`;
    ws.pageSetup.printTitlesRow=`${hc}:${hdr}`;
    tdxFooter(ws,ctx,L('Gelişim Haritası','Development Map'));
  }

  /* ─── 3 · SPORCU GELİŞİMİ ───
     Her sporcu kendi basılı sayfasında: koyu ad şeridi (gelişen ölçüm, açık mavi oran), gri bilgi
     satırı, aşama başlıkları (sporcunun kendi test tarihleriyle) ve kategori kategori testleri. */
  if(sheets.ath&&!last){
    const cV=4,cD=6,cP=7,cS=8,cT=9;
    const W=[TDX_M,30,8,14,14,11,12,15,14];
    const ws=tdxSheet(wb,tdxSheetName(L('Sporcu Gelişimi','Athlete Progress'),used),W,TDX.navy);
    const n=W.length;
    let r=tdxBand(ws,ctx,{eyebrow,title:L(`Sporcu gelişimi · ${nameA} → ${nameB}`,`Athlete progress · ${nameA} → ${nameB}`),
      sub:[L('İlk ve son test, fark, değişim %, takım ortalaması','First and latest test, difference, change %, squad average'),seasonTxt].join('  ·  ')});
    /* Her sporcu yeni sayfada başlar (sporcuya tek sayfa verilebilsin); ölçek en uzun sayfaya göre. */
    const blocks=[];
    rowsAll.forEach(a=>{
      const mine=M.filter(X=>X.by.has(a.id));if(!mine.length)return;
      const s=athOf.get(a.id)||{cmp:0,up:0,dn:0};
      const{ds,out}=tdxDays(a,win);
      const AC=colsFor(mine.map(X=>X.by.get(a.id)).flatMap(rr=>rr.s),.5);
      if(blocks.length)ws.getRow(r-1).addPageBreak();
      const b0=r;
      tdxRow(ws,r,32);
      tdxArea(ws,r,2,r,cD-1,tdxRich({text:up(a.name||'—'),b:true,sz:14,fc:TDX.onInk},{text:tag(a)?`    ${tag(a)}`:'',fc:TDX.green,sz:10.5,b:true}),{bg:TDX.ink,ind:1});
      tdxArea(ws,r,cD,r,cP,L('GELİŞEN ÖLÇÜM','IMPROVED'),{bg:TDX.ink,fc:TDX.onInk2,sz:8.5,b:true,al:'right',ind:1});
      tdxPut(ws,r,cS,s.cmp?`${s.up} / ${s.cmp}`:'—',{bg:TDX.ink,fc:TDX.onInk,al:'center',b:true,sz:12});
      tdxPut(ws,r,cT,s.cmp?s.up/s.cmp:'—',{bg:s.cmp?TDX.hi:TDX.coach,fc:s.cmp?TDX.ink:TDX.onInk,al:'center',b:true,sz:13,fmt:'0%'});
      r++;tdxRow(ws,r,19);
      tdxArea(ws,r,2,r,n,[L(`Sezonda ${ds.length} test / ölçüm günü`,`${ds.length} test / measurement days this season`),ds.length?L(`ilk ${ddot(ds[0])}`,`first ${ddot(ds[0])}`):'',ds.length>1?L(`son ${ddot(ds[ds.length-1])}`,`latest ${ddot(ds[ds.length-1])}`):'',
        s.cmp?L(`${s.up} gelişti · ${s.cmp-s.up-s.dn} aynı · ${s.dn} geriledi`,`${s.up} up · ${s.cmp-s.up-s.dn} same · ${s.dn} down`):'',
        out?L(`sezon dışı ${out} kayıt hariç`,`${out} records outside the season left out`):''].filter(Boolean).join('   ·   '),{bg:TDX.soft,fc:TDX.text2,sz:8.5,ind:1});
      r++;
      tdxHead(ws,r,[[2,2,L('TEST','TEST'),'left','sub'],[3,3,L('BİRİM','UNIT'),null,'sub'],...AC.map((x,i)=>[cV+i,cV+i,colHead(x),null,'sub']),
        [cD,cD,L('FARK','DIFF.'),null,'sub'],[cP,cP,L('DEĞİŞİM %','CHANGE %'),null,'key'],[cS,cS,L('DURUM','STATUS'),null,'sub'],[cT,cT,L('TAKIM ORT. DEĞİŞİM','SQUAD AVG CHANGE'),null,'sub']],32);
      r++;
      const multiCat=new Set(mine.map(X=>X.m.g)).size>1;
      let lastG=null,zi=0;
      mine.forEach(X=>{const m=X.m,rr=X.by.get(a.id),I=info.get(m.id),st=stTxt(rr,!!m.dir);
        if(multiCat&&m.g!==lastG){lastG=m.g;zi=0;const ct=catOf(m.g);tdxRow(ws,r,17);
          tdxArea(ws,r,2,r,n,up(ct?catLbl(ct.g):''),{bg:TDX.page,fc:TDX.muted,sz:8,b:true,ind:1,edges:'',rule:true});r++;}
        const bg=tdxZebra(zi++),D={...TDX_D,bg};
        tdxRow(ws,r,21);
        tdxPut(ws,r,2,m.dir==='lo'?tdxRich({text:nm(m),sz:10,b:true},{text:'  ↓',fc:TDX.muted,sz:9,b:true}):nm(m),{...D,ind:1,sz:10,b:true});
        tdxPut(ws,r,3,m.u||'—',{...D,al:'center',fc:TDX.muted,sz:9});
        AC.forEach((x,i)=>tdxPut(ws,r,cV+i,null,{...D,al:'center',fmt:tdxNumFmt(I.dec),fc:TDX.text2}));
        rr.s.forEach(e=>{const ci=colIx(AC,e);if(ci<0)return;const isEnd=e.stg==='L',nt=offNote(AC[ci],e);
          tdxPut(ws,r,cV+ci,e.v,{...D,al:'center',fmt:tdxNumFmt(I.dec),b:isEnd,i:!!nt,fc:isEnd?TDX.navy:TDX.text2,note:nt});});
        const two=rr.s.length>=2;
        const ra=`${ws.getColumn(cV+colIx(AC,rr.first)).letter}${r}`,rb=`${ws.getColumn(cV+colIx(AC,rr.last)).letter}${r}`;
        tdxPut(ws,r,cD,two?{formula:`${rb}-${ra}`,result:rr.last.v-rr.first.v}:null,{...D,al:'center',fmt:tdxSignFmt(I.dec),fc:TDX.text2});
        tdxPut(ws,r,cP,rr.g==null?null:tdxPctF(ra,rb,tdxRaw(m,rr.g)),{...D,al:'center',fmt:TDX_PCT,b:true,fc:TDX.ink,bg:tdxHeat(rr.g,I.cap,bg)});
        tdxPut(ws,r,cS,st.t,{...D,al:'center',fc:st.fc,sz:rr.g==null?8.5:9,b:rr.g!=null});
        tdxPut(ws,r,cT,X.cmp?I.avgRaw/100:'—',{...D,al:'center',fmt:TDX_PCT,fc:X.cmp?TDX.text2:TDX.dim,sz:9});
        r++;});
      blocks.push([blocks.length?b0:1,r-1]);
      tdxGapRow(ws,r++,14);
    });
    legendRow(ws,r,[...tdxHeatKey(L),{text:L('   ·   kalın: son test   ·   italik: sütunun aylarından farklı gün (notunda tarih)   ·   ↓ düşük değer daha iyi','   ·   bold: latest test   ·   italic: a day outside the column\'s months (date in its note)   ·   ↓ lower is better'),fc:TDX.dim,sz:8.5}],30);
    blocks[blocks.length-1][1]=r;
    tdxScale(ws,blocks);
    ws.pageSetup.printArea=`A1:${ws.getColumn(n).letter}${r}`;
    tdxFooter(ws,ctx,L('Sporcu Gelişimi','Athlete Progress'));
  }

  /* ─── 4 · TESTLER (tek sayfa) ───
     Seçilen testler tek çalışma sayfasında: satırlar sporcular, her test bir sütun grubu
     (İLK TEST · SON TEST · DEĞİŞİM %). Gruplar kategori kategori, yatay A4 genişliğine sığan
     bantlara bölünür; her bant yeni basılı sayfada başlar ve sporcu sütununu yineler. */
  if(sheets.tests&&!last){
    const grp=M.map(X=>({X,TC:colsFor(X.per.flatMap(rr=>rr.s))}));
    /* Bant başına en çok MAXC veri sütunu (5 test); bir bant tek kategoridir. */
    const MAXC=15;
    const bands=[];
    cats.forEach(ct=>{const gs=grp.filter(g=>g.X.m.g===ct.g.id);if(!gs.length)return;
      const per=Math.max(1,Math.floor(MAXC/3)),k=Math.ceil(gs.length/per),sz=Math.ceil(gs.length/k);
      for(let i=0;i<gs.length;i+=sz)bands.push({ct,gs:gs.slice(i,i+sz),part:k>1?[i/sz+1,k]:null});});
    const wide=Math.max(...bands.map(b=>b.gs.length*3));
    const DW=Math.max(10.5,Math.min(14,96/wide));
    const W=[TDX_M,32,...Array(wide).fill(DW)];
    /* Az testlik seçimde başlık bandı dar kalmasın: sağa boş bir sütun. */
    const wsum=W.reduce((t,w)=>t+w,0);if(wsum<118)W.push(118-wsum);
    const ws=tdxSheet(wb,tdxSheetName(L('Testler','Tests'),used),W,TDX.ink);
    const n=W.length;
    const one=cats.length===1;
    /* Alt başlık: tek kategoride testlerin adları ("Boy, kilo, yağ oranı, kulaç"), çokta kategoriler. */
    const lowW=s=>String(s).split(' ').map(w=>/^\p{Lu}[\p{Ll}]+$/u.test(w)?low(w):w).join(' ');
    const what=one?M.map((X,i)=>i?lowW(nm(X.m)):nm(X.m)).join(', '):cats.map((c,i)=>i?lowW(catLbl(c.g)):catLbl(c.g)).join(', ');
    let r=tdxBand(ws,ctx,{eyebrow,title:`${one?catLbl(cats[0].g):L('Testler','Tests')} · ${nameA} → ${nameB}`,
      sub:[what,L('Sezon başı testi → son test','Season\'s first test → latest test'),span,L(`${rowsAll.length} sporcu`,`${rowsAll.length} athletes`)].filter(Boolean).join(' · ')});
    const blocks=[];let b0=1,hdr0=null;
    bands.forEach((band,bi)=>{
      if(bi){ws.getRow(r-1).addPageBreak();b0=r;}
      /* Birden çok kategoride her bandın üstünde kategori adı. */
      if(!one){r=tdxSection(ws,r,catLbl(band.ct.g)+(band.part?`  (${band.part[0]}/${band.part[1]})`:''));}
      /* Test başlıkları (koyu: ad · birim · yön) ve aşama sütunları (gri; DEĞİŞİM % açık mavi) */
      tdxRow(ws,r,30);tdxRow(ws,r+1,34);
      tdxArea(ws,r,2,r+1,2,L('SPORCU','ATHLETE'),{bg:TDX.ink,fc:TDX.onInk,sz:13,b:true,i:true,al:'center'});
      let c=3;
      band.gs.forEach(g=>{const m=g.X.m;g.c0=c;g.cP=c+g.TC.length;
        tdxArea(ws,r,c,r,g.cP,tdxRich({text:nm(m),b:true,sz:12,fc:TDX.onInk},{text:m.u?`  ${m.u}`:'',fc:TDX.onInk2,sz:11},
          {text:m.dir==='lo'?' ↓':'',fc:TDX.onInk2,sz:11,b:true}),{bg:TDX.ink,al:'center'});
        g.TC.forEach((x,k)=>tdxPut(ws,r+1,c+k,colHead(x),{bg:TDX.sub,fc:TDX.ink,sz:8.5,b:true,al:'center',wrap:true}));
        tdxPut(ws,r+1,g.cP,L('DEĞİŞİM %','CHANGE %'),{bg:TDX.hi,fc:TDX.ink,sz:8.5,b:true,al:'center',wrap:true});
        c=g.cP+1;});
      r+=2;
      if(hdr0==null)hdr0=r-1;
      const r0=r;
      rowsAll.forEach((a,ri)=>{tdxRow(ws,r,24);const bg=tdxZebra(ri),D={...TDX_D,bg};
        tdxPut(ws,r,2,athCell(a,12),{...D,ind:1,note:athNote(a)});
        band.gs.forEach(g=>{const m=g.X.m,I=info.get(m.id),rr=g.X.by.get(a.id);
          g.TC.forEach((x,k)=>tdxPut(ws,r,g.c0+k,null,{...D,al:'center',fmt:tdxNumFmt(I.dec),fc:TDX.text2,sz:11}));
          if(!rr||!rr.s.length){tdxPut(ws,r,g.cP,null,D);return;}
          rr.s.forEach(e=>{const ci=colIx(g.TC,e);if(ci<0)return;const isEnd=e.stg==='L',nt=offNote(g.TC[ci],e);
            tdxPut(ws,r,g.c0+ci,e.v,{...D,al:'center',fmt:tdxNumFmt(I.dec),b:isEnd,i:!!nt,sz:11,fc:isEnd?TDX.navy:TDX.text2,note:nt});});
          const ra=`${ws.getColumn(g.c0+colIx(g.TC,rr.first)).letter}${r}`,rb=`${ws.getColumn(g.c0+colIx(g.TC,rr.last)).letter}${r}`;
          tdxPut(ws,r,g.cP,rr.g==null?null:tdxPctF(ra,rb,tdxRaw(m,rr.g)),{...D,al:'center',fmt:TDX_PCT,b:true,sz:11,fc:TDX.ink,bg:tdxHeat(rr.g,I.cap,bg)});});
        r++;});
      const r1=r-1;
      /* Takım satırları: karşılaştırılan sporcuların ortalaması ve ortalama değişim; her sütunda
         ölçülen herkesin ortalaması; gelişen / aynı / gerileyen sayısı. */
      const foot=(label,first)=>{tdxRow(ws,r,22);tdxPut(ws,r,2,label,{bg:TDX.soft,b:true,sz:9,ind:1,wrap:true,edges:'lr',rule:true,top:first?TDX_INKRULE:undefined});};
      const FS=(first,x)=>({bg:TDX.soft,al:'center',sz:10,edges:'lr',rule:true,top:first?TDX_INKRULE:undefined,b:x&&x.k==='L',fc:x&&x.k==='L'?TDX.navy:TDX.text2});
      foot(L('Takım ortalaması · iki testi olanlar','Squad average · both tests'),true);
      band.gs.forEach(g=>{const X=g.X,I=info.get(X.m.id),pL=ws.getColumn(g.cP).letter,cmp=X.cmp>0;
        g.TC.forEach((x,k)=>{const cl=ws.getColumn(g.c0+k).letter;
          const v=rowsAll.map(a=>g.X.by.get(a.id)).filter(rr=>rr&&rr.g!=null).map(rr=>rr.s.find(e=>colIx(g.TC,e)===k)).filter(Boolean).map(e=>e.v);
          tdxPut(ws,r,g.c0+k,cmp&&v.length?{formula:`AVERAGEIF(${pL}${r0}:${pL}${r1},"<>",${cl}${r0}:${cl}${r1})`,result:tdxMean(v)}:'—',
            {...FS(true,x),fmt:tdxNumFmt(I.adec)});});
        tdxPut(ws,r,g.cP,cmp?{formula:`ROUND(AVERAGE(${pL}${r0}:${pL}${r1}),3)`,result:I.avgRaw/100}:'—',
          {...FS(true),fmt:TDX_PCT,b:true,bg:cmp?tdxHeat(X.avg,I.cap,TDX.soft):TDX.soft,fc:cmp?TDX.ink:TDX.dim});});
      r++;foot(L('Takım ortalaması · ölçülen herkes','Squad average · everyone measured'));
      band.gs.forEach(g=>{const I=info.get(g.X.m.id);
        g.TC.forEach((x,k)=>{const cl=ws.getColumn(g.c0+k).letter;
          const v=rowsAll.map(a=>g.X.by.get(a.id)).filter(Boolean).map(rr=>rr.s.find(e=>colIx(g.TC,e)===k)).filter(Boolean).map(e=>e.v);
          tdxPut(ws,r,g.c0+k,v.length?{formula:`AVERAGE(${cl}${r0}:${cl}${r1})`,result:tdxMean(v)}:'—',{...FS(false,x),fmt:tdxNumFmt(I.adec)});});
        tdxPut(ws,r,g.cP,null,FS());});
      r++;foot(L('Gelişen · aynı · geriledi','Improved · same · declined'));
      band.gs.forEach(g=>{const X=g.X,I=info.get(X.m.id),ok=X.cmp>0;
        tdxArea(ws,r,g.c0,r,g.cP,ok?tdxRich({text:`${X.up} ${X.m.dir?'▲':'↑'}`,fc:TDX.up,b:true,sz:10},{text:`    ${I.same} ●    `,fc:TDX.muted,sz:10},{text:`${X.dn} ${X.m.dir?'▼':'↓'}`,fc:TDX.dn,b:true,sz:10})
          :L('karşılaştırma yok','no comparison'),{...FS(),fc:TDX.muted,sz:9});});
      r++;
      blocks.push([b0,r-1]);
      tdxGapRow(ws,r++,10);
    });
    /* Lejant ve açıklama */
    legendRow(ws,r++,[...tdxHeatKey(L),{text:`   ·   ${heatTxt}`,fc:TDX.dim,sz:8.5}],20);
    noteRow(ws,r,L('İlk / son test: sezon aralığındaki (Sezon sekmesi, faz tarihleri) ilk ve son ölçüm. Değişim % gerçek değişimdir ve formüldür; ↓ testlerde düşüş gelişmedir (yeşil), boy / kilo / kulaçta artış yeşildir. Kalın: son test. İtalik: sütun başlığındaki aylardan farklı bir günde alınan değer — notunda tarihi. Sporcu adının notunda sezondaki test günleri. Boş % hücresi: sezonda tek test ya da ilk değer 0. Parçalar (sağ / sol, ara süreler) Ham Veri sayfasında.',
      'First / latest test: the first and last measurement in the season window (Season tab, phase dates). Change % is the actual change and a formula; on ↓ tests a fall is improvement (green), for height / weight / wingspan a rise is green. Bold: latest test. Italic: a value taken on a day outside the column header\'s months — date in its note. The note on an athlete\'s name lists their test days this season. Empty % cell: one test this season or first value 0. Parts (right / left, splits) are on the Raw Data sheet.'));
    blocks[blocks.length-1][1]=r;
    tdxScale(ws,blocks);
    tdxFreeze(ws,2,bands.length===1&&hdr0?hdr0:0);
    ws.pageSetup.printArea=`A1:${ws.getColumn(n).letter}${r}`;
    tdxFooter(ws,ctx,L('Testler','Tests'));
  }

  /* ─── 5 · HAM VERİ ───
     Sezon aralığındaki bütün kayıtlar: karşılaştırmaya giren ilk / son test ve aradaki testler;
     her satır bir ölçüm (ana değer ve parçaları). Süzgeç başlıklarda. */
  if(sheets.raw){
    const W=[TDX_M,24,6,11,11,13,13,16,20,26,10,8];
    const ws=tdxSheet(wb,tdxSheetName(L('Ham Veri','Raw Data'),used),W,TDX.dim);
    const n=W.length;
    let r=tdxBand(ws,ctx,{eyebrow,title:last?L('Ham veri · yalnız son test','Raw data · latest test only'):L('Ham veri · sezondaki bütün kayıtlar','Raw data · every record this season'),
      sub:[last?L('Her satır bir ölçüm: ana değer ve parçaları (sağ / sol, fark, ara süreler). Yalnız sporcunun o ölçüdeki son testi.','One row per measurement: the main value and its parts (right / left, gap, splits). Only the athlete\'s latest test of each measure.'):L('Her satır bir ölçüm: ana değer ve parçaları (sağ / sol, fark, ara süreler). Aşama: karşılaştırmaya giren ilk / son test ya da ara test.','One row per measurement: the main value and its parts (right / left, gap, splits). Stage: the first / latest test in the comparison, or a mid test.'),seasonTxt].join('  ·  ')});
    const periodLbl=p=>{const x=TEST_PERIODS.find(q=>q.id===p);return x?L(x.short,x.label):(p||'');};
    tdxHead(ws,r,[[2,2,L('SPORCU','ATHLETE'),'left'],[3,3,'NO'],[4,4,L('POZİSYON','POSITION')],[5,5,L('TARİH','DATE')],[6,6,L('AŞAMA','STAGE'),null,'key'],[7,7,L('DÖNEM','PERIOD')],
      [8,8,L('KATEGORİ','CATEGORY'),'left'],[9,9,L('TEST','TEST'),'left'],[10,10,L('ÖLÇÜM','MEASURE'),'left'],[11,11,L('DEĞER','VALUE')],[12,12,L('BİRİM','UNIT')]],28);
    const hr=r;r++;
    const SN={F:nameA,L:nameB};
    let zi=0;
    roster.forEach(a=>{
      /* Test kayıtları ve Ölçümler defteri (yalnız antropometri) birlikte, tarih sırasıyla. */
      const own=new Set(a.tests||[]);
      const ts=tdRecords(a,true).filter(t=>!win||(t.date>=win.a&&t.date<=win.b)).sort((x,y)=>x.date.localeCompare(y.date));
      ts.forEach(t=>M.forEach(X=>{const m=X.m,rr=X.by.get(a.id),isM=!own.has(t);if(isM&&m.g!=='anthro')return;
        const v=tdVal(m,t);if(!rr||v==null)return;
        const pick=rr.s.find(q=>q.t===t);if(last&&!pick)return;
        const stL=pick?(rr.s.length<2&&!last?L('Tek test','Single test'):SN[pick.stg]):(t.date===rr.first.d||t.date===rr.last.d)?L('Aynı gün kaydı','Same-day record'):L('Ara test','Mid test');
        const I=info.get(m.id),ct=catOf(m.g),bg=tdxZebra(zi++),D={...TDX_D,bg};
        const line=(label,val,u,dec,main)=>{tdxRow(ws,r,18);
          tdxPut(ws,r,2,a.name||'—',{...D,ind:1,sz:9,b:main});
          tdxPut(ws,r,3,a.number!=null&&a.number!==''?String(a.number):'',{...D,al:'center',fc:TDX.muted,sz:9});
          tdxPut(ws,r,4,a.position?(POS_FULL[posOf(a.position)]||a.position):'',{...D,fc:TDX.muted,sz:9,ind:1});
          tdxPut(ws,r,5,tdxDateOf(t.date),{...D,al:'center',fmt:TDX_DATE,sz:9});
          tdxPut(ws,r,6,stL,{...D,fc:pick?TDX.navy:TDX.muted,b:!!pick&&main,sz:9,ind:1,i:!pick});
          tdxPut(ws,r,7,isM?L('Ölçüm defteri','Measurement log'):periodLbl(t.period),{...D,fc:TDX.muted,sz:9,ind:1,i:isM});
          tdxPut(ws,r,8,ct?catLbl(ct.g):'',{...D,fc:TDX.text2,sz:9,ind:1});
          tdxPut(ws,r,9,nm(m),{...D,sz:9,ind:1,b:main});
          tdxPut(ws,r,10,label,{...D,sz:9,ind:1,fc:main?TDX.navy:TDX.text2});
          tdxPut(ws,r,11,val,{...D,al:'center',fmt:tdxNumFmt(dec),b:main,sz:9,fc:main?TDX.navy:TDX.text2});
          tdxPut(ws,r,12,u||'',{...D,al:'center',fc:TDX.muted,sz:9});
          r++;};
        line(m.note?L(`Ana değer · ${m.note[0]}`,`Main value · ${m.note[1]}`):L('Ana değer','Main value'),v,m.u,I.dec,true);
        (m.parts||[]).forEach(p=>{const pv=tdVal(p.m,t);if(pv==null)return;line(L(p.tr,p.en),pv,p.m.u,tdxDec(p.m,[pv]),false);});
      }));
    });
    ws.autoFilter={from:{row:hr,column:2},to:{row:Math.max(hr,r-1),column:n}};
    tdxFreeze(ws,0,hr);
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
  const name=`${safe(`${team} - ${L('Takım Verileri','Team Data')}${last?` - ${L('Son Test','Latest Test')}`:''} - ${fmt(today)}`)}.xlsx`;
  const url=URL.createObjectURL(blob);
  const a=document.createElement('a');a.href=url;a.download=name;
  document.body.appendChild(a);a.click();document.body.removeChild(a);
  setTimeout(()=>URL.revokeObjectURL(url),4000);
  return{name,size:blob.size,blob};
}

/* ═════════════ SEÇİM PENCERESİ ═════════════
   En üstte ilk ve son ay seçimi (varsayılan: Sezon sekmesindeki faz tarihleri — çıktının ilk / son testi bu aralıktan
   alınır), altında metrikler kategori kategori kartlar (seçili mavi); sezon aralığında verisi
   olmayan test seçilemez. Sayfalar da kart; Özet her zaman çıktıda. Seçim, sayfalar ve
   antrenörün adı bu cihazda hatırlanır (bir sonraki çıktı aynı seçimle açılır). Antrenör adı
   zorunlu: çıktının başlığında "Testi alan antrenör" olarak yazar; ekip listesindeki adlar öneri
   olarak gelir. */
const TDX_STORE='coachos_tdx_v1';
const tdxLoad=()=>{try{return JSON.parse(localStorage.getItem(TDX_STORE)||'null')||{};}catch(e){return{};}};
const TDX_SHEETS=[
  {id:'map',tr:'Gelişim Haritası',en:'Development Map',dtr:'Sporcu × test ısı tablosu',den:'Athlete × test heat table',cmp:true},
  {id:'ath',tr:'Sporcu Gelişimi',en:'Athlete Progress',dtr:'Her sporcunun test test gelişimi',den:'Each athlete, test by test',
    last:{tr:'Sporcu Sonuçları',en:'Athlete Results',dtr:'Değer, takım ortalaması ve sıra',den:'Value, squad average and rank'}},
  {id:'tests',tr:'Testler',en:'Tests',dtr:'Seçilen bütün testler tek sayfada',den:'All selected tests on one sheet'},
  {id:'raw',tr:'Ham Veri',en:'Raw Data',dtr:'Sezondaki bütün kayıtlar, süzülebilir',den:'Every record this season, filterable',
    last:{tr:'Ham Veri',en:'Raw Data',dtr:'Yalnız son test kayıtları, süzülebilir',den:'Latest test records only, filterable'}}];
function TdExcelDialog({athletes,setup,staff,Lx,onClose}){
  const base=useMemo(()=>tdxSeason(setup),[setup]);
  const months=useMemo(()=>tdxMonths(athletes,base),[athletes,base]);
  const[from,setFrom]=useState('');   // seçilen ilk / son ay; '' = sezonun kendi ucu
  const[to,setTo]=useState('');
  const win=useMemo(()=>tdxRange(base,from,to,months),[base,from,to,months]);
  const Lp=tdxPeriodL(Lx,win);
  /* Seçili uçlar; biri öbürünü geçerse öbürü de aynı aya gelir. */
  const mA=win?win.a.slice(0,7):months.length?months[0].k:'',mB=win?win.b.slice(0,7):months.length?months[months.length-1].k:'';
  const pickFrom=k=>{setFrom(k);if(k>mB)setTo(k);};
  const pickTo=k=>{setTo(k);if(k<mA)setFrom(k);};
  const sinfo=useMemo(()=>tdxSeasonInfo(athletes,win),[athletes,win]);
  const roster=useMemo(()=>[...athletes].sort(byAthleteName),[athletes]);
  const model=useMemo(()=>tdBuild(roster,tdItems(),tdxPick(win),true),[roster,win]);
  const avail=useMemo(()=>new Set(model.M.filter(x=>x.n>0).map(x=>x.m.id)),[model]);
  const saved=useMemo(tdxLoad,[]);
  const[sel,setSel]=useState(()=>{const s=Array.isArray(saved.ids)?saved.ids.filter(id=>avail.has(id)):[];return new Set(s.length?s:[...avail]);});
  const dd=d=>d?fd(d).replace(/\//g,'.'):'';
  const ML=Lx('tr','en')==='tr'?MN_TR:MN_EN;
  const dl=s=>{if(!s)return'—';const[y,m,d]=s.split('-').map(Number);return`${d} ${ML[m-1]} ${y}`;};
  const mName=k=>`${ML[Number(k.slice(5))-1]} ${k.slice(0,4)}`;
  const[sheets,setSheets]=useState(()=>({map:true,ath:true,tests:true,raw:true,...(saved.sheets||{})}));
  const[mode,setMode]=useState(saved.mode==='last'?'last':'cmp');
  const last=mode==='last';
  const shown=TDX_SHEETS.filter(s=>!(last&&s.cmp)).map(s=>last&&s.last?{...s,...s.last}:s);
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
  const nSheets=1+shown.filter(s=>sheets[s.id]).length;
  const run=async()=>{
    if(!nSel||!okCoach||busy)return;
    setBusy(true);setErr('');
    const ids=[...sel].filter(id=>avail.has(id));
    try{localStorage.setItem(TDX_STORE,JSON.stringify({ids,sheets,mode,coach:coach.trim()}));}catch(e){}
    try{await tdExcelExport({athletes,setup,ids,sheets,mode,coach:coach.trim(),win,Lx});onClose();}
    catch(e){console.error(e);setErr(String((e&&e.message)||e));setBusy(false);}
  };
  const meta=x=>!x.n?Lp(win?'sezonda veri yok':'veri yok',win?'no data this season':'no data'):last?Lx(`${x.n} sporcu`,`${x.n} athletes`):x.cmp?Lx(`${x.n} sporcu · ${x.cmp} karşılaştırma`,`${x.n} athletes · ${x.cmp} compared`):Lx(`${x.n} sporcu · tek test`,`${x.n} athletes · single test`);
  return(<div className="modal-bg" onClick={()=>!busy&&onClose()}>
    <div className="modal tdx-modal" role="dialog" aria-modal="true" aria-labelledby="tdx-title" onClick={e=>e.stopPropagation()}>
      <div className="modal-head tdx-head">
        <div className="tdx-head-t">
          <div className="tdx-eyebrow">{Lx('Takım Verileri','Team Data')} · {setup.teamName}</div>
          <h2 id="tdx-title">{Lx('Excel Çıktısı Al','Export to Excel')}</h2>
          <p>{last?Lx('Çıktıya girecek metrikleri seç. Her sporcunun yalnız son test sonucu yazılır; önceki testler ve değişim yüzdeleri çıktıya girmez.','Pick the metrics. Only each athlete\'s latest result is written; earlier tests and change percentages are left out.'):Lx('Çıktıya girecek metrikleri seç. Her sporcunun seçilen dönemdeki ilk ve son testi karşılaştırılır; sporcunun ve takımın değişim yüzdesi ve gelişim oranları hazırlanır.','Pick the metrics. Each athlete\'s first and latest test of the chosen period are compared; the athlete\'s and the squad\'s change percentages and development rates are prepared.')}</p>
        </div>
        <button type="button" className="x-btn" onClick={onClose} disabled={busy} aria-label={Lx('Kapat','Close')}>✕</button>
      </div>
      <div className="tdx-body">
        <section className="tdx-sec">
          <div className="tdx-sec-h"><h3>{Lx('Hangi testler?','Which tests?')}</h3></div>
          <div className="tdx-grid" role="group" aria-label={Lx('Hangi testler?','Which tests?')}>
            {[['cmp',Lx('İlk ve son test','First and latest test'),Lx('Karşılaştırma ve değişim yüzdesi','Comparison and change %')],
              ['last',Lx('Yalnız son test','Latest test only'),Lx('Önceki test ve değişim olmadan','No earlier test, no change')]].map(([id,t,d])=>
              <button key={id} type="button" className={'tdx-t'+(mode===id?' on':'')} disabled={busy} aria-pressed={mode===id} onClick={()=>setMode(id)}>
                <span className="tdx-t-c" aria-hidden="true"/><span className="tdx-t-n">{t}</span><span className="tdx-t-m">{d}</span></button>)}
          </div>
        </section>
        <section className="tdx-sec">
          <div className="tdx-sec-h"><h3>{last?Lx('Dönem · Son test','Period · Latest test'):Lx('Dönem · İlk test → Son test','Period · First test → Latest test')}</h3>
            {(from||to)&&<button type="button" className="tdx-all" disabled={busy} onClick={()=>{setFrom('');setTo('');}}>{base?Lx('Sezon tarihlerine dön','Back to season dates'):Lx('Bütün kayıtlar','All records')}</button>}</div>
          <div className="tdx-season">
            {[[Lx('İlk ay','First month'),mA,pickFrom,win&&win.a],[Lx('Son ay','Last month'),mB,pickTo,win&&win.b]].map(([lb,v,pick,day])=>
              <label key={lb} className="tdx-sz tdx-mo"><span>{lb}</span><b>{v?mName(v):'—'}</b><small>{day?dl(day):Lx('bütün kayıtlar','all records')}</small>
                <select value={v} disabled={busy||!months.length} aria-label={lb} onChange={e=>pick(e.target.value)}>
                  {months.map(m=><option key={m.k} value={m.k}>{mName(m.k)}{m.n?Lx(` · ${m.n} sporcunun testi var`,` · ${m.n} athletes tested`):''}</option>)}
                </select></label>)}
            <div className="tdx-sz"><span>{last?Lx('Testi olan','With a test'):Lx('İki testi olan','With two tests')}</span><b>{last?sinfo.any:sinfo.multi}<em>{Lx('sporcu','athletes')}</em></b></div>
          </div>
          {!win?<div className="tdx-err" role="status">{Lx('Sezon sekmesinde faz tarihleri yok: bütün test kayıtları kullanılır. İlk ve son ayı yukarıdan seçebilirsin.','The Season tab has no phase dates: every test record is used. You can pick the first and last month above.')}</div>
          :last?<div className="tdx-hint">{Lx(`Her sporcunun bu aralıktaki son testi alınır; bir ölçü son testte yapılmadıysa o ölçünün en son kaydı yazılır.${sinfo.out?` Aralık dışındaki ${sinfo.out} kayıt çıktıya girmez.`:''}`,
            `Each athlete's latest test in this window is used; if a measure was not taken at the latest test, its most recent record is written.${sinfo.out?` ${sinfo.out} records outside the window are left out.`:''}`)}</div>
          :sinfo.multi<1?<div className="tdx-err" role="alert">{Lx('Bu dönemde iki farklı tarihte test kaydı olan sporcu yok: değişim hesaplanamaz, yalnız ilk test değerleri çıkar.','No athlete has tests on two different dates within this period: no change can be calculated, only first-test values are exported.')}</div>
          :<div className="tdx-hint">{Lx(`${from||to?'Seçtiğin aylar':'Sezon sekmesindeki faz tarihleri'} referans alınır: her sporcunun bu aralıktaki ilk testi${sinfo.first?` (çoğu ${dd(sinfo.first)})`:''} ile son testi${sinfo.last?` (çoğu ${dd(sinfo.last)})`:''} karşılaştırılır.${sinfo.out?` Aralık dışındaki ${sinfo.out} kayıt çıktıya girmez.`:''}`,
            `${from||to?'The months you picked':'The phase dates on the Season tab'} are the reference: each athlete's first test in this window${sinfo.first?` (mostly ${dd(sinfo.first)})`:''} is compared with their latest${sinfo.last?` (mostly ${dd(sinfo.last)})`:''}.${sinfo.out?` ${sinfo.out} records outside the window are left out.`:''}`)}</div>}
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
              <span className="tdx-t-n">{Lx('Özet','Summary')}</span><span className="tdx-t-m">{last?Lx('Test test takım ortalaması ve en iyiler · her zaman','Squad average and best per test · always'):Lx('Göstergeler ve test test takım değişimi · her zaman','Indicators and squad change per test · always')}</span></button>
            {shown.map(s=><button key={s.id} type="button" className={'tdx-t'+(sheets[s.id]?' on':'')} disabled={busy} aria-pressed={!!sheets[s.id]}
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
        <span className="tdx-sum">{!nSel?Lx('En az bir metrik seç.','Pick at least one metric.'):!okCoach?Lx('Testi alan antrenörün adını yaz.','Enter the name of the coach who ran the tests.')
          :Lx(`${nSel} metrik · ${nSheets} sayfa`,`${nSel} metrics · ${nSheets} sheets`)}</span>
        <div className="tdx-foot-b">
          <button type="button" className="btn sec" onClick={onClose} disabled={busy}>{Lx('Vazgeç','Cancel')}</button>
          <button type="button" className="btn tdx-go" onClick={run} disabled={!nSel||!okCoach||busy}>
            {busy?Lx('Hazırlanıyor…','Preparing…'):<><TdxIcon/>{Lx('Excel\'i indir','Download Excel')}</>}</button>
        </div>
      </div>
    </div>
  </div>);
}
/* Tablo + aşağı ok: "Excel Çıktısı Al" düğmesinin simgesi. */
const TdxIcon=()=>(<svg className="tdx-ic" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" aria-hidden="true">
  <path d="M4 3h11l5 5v13H4z"/><path d="M8 12h8M8 16h8M12 9v10"/></svg>);
