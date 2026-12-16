const{useState,useEffect,useLayoutEffect,useMemo,useRef,useCallback,useSyncExternalStore}=React;

/* Dışa aktarma kütüphaneleri İHTİYAÇ ANINDA. Eskiden <head>'de senkron yükleniyorlardı:
   her açılışta ~900 KB, ilk çizimi bekleten indirme — oysa yalnızca PDF/görsel dışa
   aktarırken ve FMS PDF'i yüklerken lazımlar. Sıralı yükleniyor (autotable jsPDF'e takılır).
   Uygulama açıldıktan sonra boşta bir kez arka planda ÇEKİLİYOR (çalıştırılmadan): service
   worker kopyasını saklıyor, yani dışa aktarma çevrimdışıyken de çalışıyor ve ilk tıklamada
   beklenmiyor. pdf.js: yüklenen FMS puan kâğıdı bir PDF; sayfaları yüklemede resme çevrilip
   rapora o resimler basılıyor. ExcelJS: Takım Verileri'nin Excel çıktısı (338-team-data-excel). */
const LIB_SRC={
  jspdf:'https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js',
  autotable:'https://cdn.jsdelivr.net/npm/jspdf-autotable@3.7.1/dist/jspdf.plugin.autotable.min.js',
  html2canvas:'https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js',
  pdfjs:'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js',
  exceljs:'https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js',
};
const LIB_READY={jspdf:()=>!!window.jspdf,autotable:()=>!!(window.jspdf&&window.jspdf.jsPDF&&window.jspdf.jsPDF.API&&window.jspdf.jsPDF.API.autoTable),
  html2canvas:()=>typeof window.html2canvas==='function',pdfjs:()=>!!window.pdfjsLib,
  exceljs:()=>!!(window.ExcelJS&&window.ExcelJS.Workbook)};
const _libLoading={};
function loadLib(key){
  if(LIB_READY[key]())return Promise.resolve();
  return _libLoading[key]||(_libLoading[key]=new Promise((res,rej)=>{
    const s=document.createElement('script');s.src=LIB_SRC[key];s.async=true;
    s.onload=()=>res();
    s.onerror=()=>{delete _libLoading[key];s.remove();
      rej(new Error(L(`Gerekli bileşen yüklenemedi (${key}) — bağlantını kontrol edip tekrar dene.`,`A required component could not load (${key}) — check your connection and try again.`)));};
    document.head.appendChild(s);
  }));
}
async function needLibs(...keys){for(const k of keys)await loadLib(k);}
// Boşta bir kez arka planda çek (çalıştırmadan): kopya service worker'da, ilk tıklama beklemesin.
window.addEventListener('load',()=>{
  const go=()=>{try{const c=navigator.connection;if(c&&c.saveData)return;
    Object.values(LIB_SRC).forEach(u=>fetch(u,{mode:'cors',credentials:'omit'}).catch(()=>{}));}catch(e){}};
  setTimeout(()=>(window.requestIdleCallback||setTimeout)(go,{timeout:8000}),6000);
});

/* SAYFA ÖLÇEĞİ (%90) — masaüstünde sayfa CSS `zoom` ile %90 çiziliyor (19zzzz-ui-scale.css).
   Fare konumu (clientX/Y), getBoundingClientRect ve innerWidth/innerHeight EKRAN pikseli verir;
   `style.left/top` ise sayfanın ölçeksiz pikseli bekler. Ekrandan alınıp konum olarak yazılan her
   değer `unZ` ile çevrilir, pencere ölçüsü `vpW`/`vpH` ile okunur. Ölçek yokken (telefon,
   tablet, eski tarayıcı) uiZoom() 1 döner ve hiçbir şey değişmez. */
function uiZoom(){try{const z=parseFloat(getComputedStyle(document.documentElement).zoom);return z>0&&isFinite(z)?z:1;}catch(e){return 1;}}
const unZ=v=>v/uiZoom();
const zRect=el=>{const r=el.getBoundingClientRect(),z=uiZoom();
  return{left:r.left/z,top:r.top/z,right:r.right/z,bottom:r.bottom/z,width:r.width/z,height:r.height/z};};
const vpW=()=>(window.innerWidth||0)/uiZoom();
const vpH=()=>(window.innerHeight||0)/uiZoom();

/* KINEXON ÇIKTI KATMANI — bütün yazdırma/PDF belgelerinde RPT_FONT ile gelir (her belge onu
   <style>'ının başına koyuyor; kurallar !important olduğu için belgenin kendi kurallarından sonra
   da geçerli). Beyaz kâğıt üstünde uygulamanın Kinexon görünümü: tablo başlık satırı koyu kömür
   grisi + açık mavi sütun adları, bölüm başlıkları Kinexon mavisi, arka plan renkleri basılır.
   Vurgu rengi (#1f7cc2) ve keskin köşeler belgelerin kendi CSS'inde. */
const KX_PRINT=`*{-webkit-print-color-adjust:exact !important;print-color-adjust:exact !important}
thead th{background:#2c2c2c !important;color:#9fd2f7 !important;border-color:#2c2c2c !important}
.sh .st,.section-h,.sec-h .t,.sub-h,.mono-h,.ath-tbl-h{color:#1f7cc2 !important}
.hd .ttl,.hdr .ttl{color:#6ab8ef !important}`;

/* Report/print/PDF font — Google Sans, served from this site's own fonts/ folder (Latin
   subset, OFL) so exported outputs look the same offline and in print windows. Uses an
   absolute URL so the font resolves in both print windows (window.open) and offscreen iframes. */
const RPT_FONT=`@font-face{font-family:'Google Sans';src:url('${location.origin}/fonts/GoogleSans-Regular.ttf') format('truetype');font-weight:400;font-style:normal;font-display:swap}
@font-face{font-family:'Google Sans';src:url('${location.origin}/fonts/GoogleSans-Medium.ttf') format('truetype');font-weight:500;font-style:normal;font-display:swap}
@font-face{font-family:'Google Sans';src:url('${location.origin}/fonts/GoogleSans-SemiBold.ttf') format('truetype');font-weight:600;font-style:normal;font-display:swap}
@font-face{font-family:'Google Sans';src:url('${location.origin}/fonts/GoogleSans-Bold.ttf') format('truetype');font-weight:700;font-style:normal;font-display:swap}
*{font-family:'Google Sans','Segoe UI',system-ui,sans-serif !important;font-style:normal !important}
h1,h2,h3,h4,h5,h6{font-weight:700 !important}
`+KX_PRINT;

