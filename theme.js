/* TEMA — üç baskın renkten bütün uygulamanın, formların ve çıktıların renkleri.

   Antrenör Ayarlar → Tema Seç'te üç renk seçer:
     a  Ana renk     — seçili sekme ve düğmeler, bağlantılar, vurgular
     g  Zemin rengi  — kartlar, paneller, çıktıların başlık bandı
     s  İkinci renk  — çizgiler, ikincil düğmeler, başlık çizgisi
   Seçim takımın verisinde durur (`data.theme`), cihazda da saklanır (ilk çizim beklemesin) ve
   check-in formlarına `checkin_links` dokümanıyla gider. Tema seçilmemişse sayfaların kendi CSS'i
   geçerlidir: oradaki değerler `derive(DEF).vars` ile aynıdır (theme-test.js denetler).

   Renkler olduğu gibi basılmaz, okunur kalacak biçimde yerleştirilir: zemin koyu tutulur, vurgu
   koyu zeminde ve beyaz kâğıtta yazı olarak okunana kadar açılır / koyulaştırılır.

   Çıktılar (yazdırma, PDF, Excel, paylaşılan görsel) varsayılan paletin onaltılık değerleriyle
   yazılır; `doc()` belge pencereye yazılmadan önce bunları seçilen temaya çevirir. */
(function(root){
  'use strict';
  var DEF={a:'#d5af6f',g:'#1e1e1e',s:'#4a4a4a'},KEY='atletron_palette';
  var isHex=function(v){return typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v);};
  function rgb(h){return[1,3,5].map(function(i){return parseInt(h.slice(i,i+2),16);});}
  function hex(c){return'#'+c.map(function(v){v=Math.max(0,Math.min(255,Math.round(v)));return(v<16?'0':'')+v.toString(16);}).join('');}
  function hsl(h){
    var c=rgb(h).map(function(v){return v/255;}),mx=Math.max(c[0],c[1],c[2]),mn=Math.min(c[0],c[1],c[2]),l=(mx+mn)/2,d=mx-mn,s=0,k=0;
    if(d){s=l>.5?d/(2-mx-mn):d/(mx+mn);
      k=mx===c[0]?(c[1]-c[2])/d+(c[1]<c[2]?6:0):mx===c[1]?(c[2]-c[0])/d+2:(c[0]-c[1])/d+4;k*=60;}
    return[k,s,l];}
  function of(h,s,l){
    var a=s*Math.min(l,1-l),f=function(n){var k=(n+h/30)%12;return 255*(l-a*Math.max(-1,Math.min(k-3,9-k,1)));};
    return hex([f(0),f(8),f(4)]);}
  function lum(h){var c=rgb(h).map(function(v){v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4);});
    return .2126*c[0]+.7152*c[1]+.0722*c[2];}
  function contrast(a,b){var x=lum(a),y=lum(b);return(Math.max(x,y)+.05)/(Math.min(x,y)+.05);}
  var clamp=function(v,a,b){return Math.max(a,Math.min(b,v));};
  /* Rengi, zeminde istenen karşıtlığa ulaşana kadar açar (dir>0) ya da koyulaştırır. */
  function until(h,bg,min,dir){var c=hsl(h),n=0;
    while(contrast(h,bg)<min&&n++<60){c[2]=clamp(c[2]+dir*.015,0,1);h=of(c[0],c[1],c[2]);}
    return h;}

  function norm(t){
    if(!t||typeof t!=='object')return null;
    var o={a:isHex(t.a)?t.a.toLowerCase():DEF.a,g:isHex(t.g)?t.g.toLowerCase():DEF.g,s:isHex(t.s)?t.s.toLowerCase():DEF.s};
    return o.a===DEF.a&&o.g===DEF.g&&o.s===DEF.s?null:o;}

  function derive(t){
    t=norm(t)||DEF;
    var G=hsl(t.g),gh=G[0],gs=Math.min(G[1],.62),gl=clamp(G[2],.1,.17),
        g=function(d){return of(gh,gs,clamp(gl+d,0,.4));};
    var card=g(0),canvas=G[1]<.04?'#000000':of(gh,gs,.028);
    var S=hsl(t.s),ss=S[1],sl=clamp(S[2],.24,.36),s=function(d){return of(S[0],Math.min(ss,.55),clamp(sl+d,.1,.6));};
    var a=until(t.a,card,3.3,1),A=hsl(a),a2=of(A[0],A[1],clamp(A[2]+(1-A[2])*.38,0,.93));
    var ink=contrast('#000000',a)>=contrast('#ffffff',a)?'#000000':'#ffffff';
    var bar=until(t.s,g(0),1.8,1);
    var ac=rgb(a).join(','),paper=until(t.a,'#ffffff',4.9,-1),P=hsl(paper);
    return{t:t,
      vars:{
        '--sel':a,'--sel-2':a2,'--sel-ink':ink,'--ac':ac,
        '--accent':a,'--accent2':a2,'--accent-bg':'rgba('+ac+',.13)','--on-accent':ink,'--grad':a,'--grad-soft':'rgba('+ac+',.13)','--ring':a,
        '--sec':bar,'--srf':card,'--srf-2':g(-.024),'--srf-h':g(.05),'--srf-line':s(-.06),'--seg':g(-.06),
        '--num':'#dcdcdc','--num-dim':'#6a6a6a','--lbl':'#a3a3a3',
        '--s-shell':canvas,'--s-canvas':canvas,'--s-canvas-line':g(.02),
        '--bg':canvas,'--bg2':g(-.075),'--panel':g(-.042),'--elevated':card,'--hover':g(.05),
        '--border':g(.05),'--border2':s(-.04),
        '--text':'#f5f5f5','--text2':'#d0d0d0','--muted':until('#a0a0a0',card,4.6,1),'--dim':until('#858585',card,3.4,1),
        '--k-line':card,'--k-ctl':g(-.06),'--k-ctl-line':s(-.08),
        '--k-panel-line':g(.03),'--k-th-bg':card,'--k-th-t':'#a8a8a8','--k-td-line':g(.03),
        '--k-card':g(-.012),'--k-card-line':g(.055),'--k-chip':g(.02),
        '--k-btn':a,'--k-btn-h':a2,'--k-btn-t':ink,
        '--k-btn2':g(-.012),'--k-btn2-line':s(-.04),'--k-btn2-t':'#f5f5f5','--k-btn2-h':g(.05),'--k-btn2-hl':s(.06),
        '--k-inp':g(-.07),'--k-inp-line':s(-.05),
        '--k-seg':g(-.06),'--k-seg-line':g(.03),'--k-seg-on':s(-.05),'--k-seg-on-line':s(.02),
        '--k-empty':'rgba(255,255,255,.02)','--k-empty-line':s(-.06),
        '--s-nav-t':'#d0d0d0','--s-nav-ic':'#9a9a9a','--s-nav-on':card,'--s-nav-on-line':s(-.04)
      },
      out:{'#d5af6f':a,'#ecd9b4':a2,'#b98f45':of(A[0],A[1],clamp(A[2]*.8,.3,.75)),
        '#8f6c2f':paper,'#6f5220':of(P[0],P[1],P[2]*.76),
        '#f7f1e6':of(A[0],Math.min(A[1],.5),.955),'#efe2c8':of(A[0],Math.min(A[1],.55),.88),
        '#1e1e1e':of(gh,Math.min(G[1],.75),clamp(G[2],.08,.26)),'#4a4a4a':of(S[0],ss,clamp(S[2],.2,.5))}
    };}

  /* Ayrı sayfalar (uyarılar, ağırlık odası, formlar) aynı adları başka yüzeylere vermiş; onlara yalnız
     çekirdek değişkenler yazılır (`<script src="theme.js" data-core>`), kendi adlarını bunlardan türetirler. */
  var CORE=['--sel','--sel-2','--sel-ink','--ac','--sec','--srf','--srf-2','--srf-h','--srf-line','--seg','--s-canvas'],
      coreOnly=!!(root.document&&root.document.currentScript&&root.document.currentScript.hasAttribute('data-core'));
  var cur=null,D=null;
  function read(){try{return norm(JSON.parse(localStorage.getItem(KEY)||'null'));}catch(e){return null;}}
  function set(t){cur=norm(t);D=cur?derive(cur):null;return cur;}
  function paint(el){
    el=el||(root.document&&root.document.documentElement);if(!el)return;
    var v=(D||derive(null)).vars;
    (coreOnly?CORE:Object.keys(v)).forEach(function(k){if(D)el.style.setProperty(k,v[k]);else el.style.removeProperty(k);});
    try{var m=root.document.querySelector('meta[name="theme-color"]');if(m)m.content=v['--s-shell'];}catch(e){}
  }
  /* Uygula: ekran + (istenirse) bu cihaz. Aynı tema yeniden gelirse hiçbir şey yazılmaz. */
  function apply(t,keep){
    var n=norm(t),same=JSON.stringify(n)===JSON.stringify(cur);
    if(!same){set(n);paint();}
    if(keep)try{if(cur)localStorage.setItem(KEY,JSON.stringify(cur));else localStorage.removeItem(KEY);}catch(e){}
    return!same;}
  var RX=null;
  function doc(html){
    if(!D||typeof html!=='string')return html;
    if(!RX){var ks=Object.keys(D.out);
      RX=new RegExp('(#|%23)('+ks.map(function(k){return k.slice(1);}).join('|')+')(?![0-9a-f])|(rgba?\\(\\s*)('+ks.map(function(k){return rgb(k).join('\\s*,\\s*');}).join('|')+')(?=\\s*[,)])','gi');}
    return html.replace(RX,function(m,p,h,f,c){
      return h?p+D.out['#'+h.toLowerCase()].slice(1):f+rgb(D.out[hex(c.split(',').map(Number))]).join(',');});}

  var api={DEF:DEF,CORE:CORE,KEY:KEY,norm:norm,derive:derive,contrast:contrast,apply:apply,doc:doc,get:function(){return cur;}};
  root.ATL_THEME=api;
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root.document){set(read());if(cur)paint();}
})(typeof window!=='undefined'?window:globalThis);
