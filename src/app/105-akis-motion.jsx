/* =========================================================
   AKIŞ — SEÇİMİN KAYMASI
   =========================================================
   Sekme yuvalarında ve kenar menüsünde seçili hap, tıklanınca eski düğmenin yerinden yenisine kayar.
   Bileşenler bundan habersiz: tek bir dinleyici tıklamadan ÖNCE seçili düğmenin yerini not eder,
   React çizdikten sonra yeni seçilenin `::before`unu (19zzzz-akis.css) oradan yerine getirir.
   Yalnız transform oynar. Az hareket istenmişse ya da tarayıcı desteklemiyorsa seçim yerinde değişir. */
const AK_SEG='.lb-seg,.calm-seg,.ath-seg,.atc-seg,.rlang-seg,.ev2-vt,.rost-view,.ath-tabs,.ath-tabs2,.sp-seg,.pm-seg,.th-seg,.rost-tabs,.pg-seg,.rsf-tabs,.ex-subtabs,.dr-tabs,.dr-mtabs,.atp-xtabs,.atp-pick-tabs,.sp-tabs,.sk-kx-tabs,.mt-months,.rp-months,.arp-tabs,.ldx-seg,.srg-seg,.plyo-range,.fmr-pick,.spd-switch';
const akSelected=box=>box.matches('.sidebar')?box.querySelector('.nav-item.active')
  :Array.from(box.children).find(b=>b.classList.contains('on')||b.getAttribute('aria-pressed')==='true')||null;
function akGlide(box,from){
  const to=akSelected(box);
  if(!to||!to.offsetWidth)return false;
  const b=to.getBoundingClientRect();
  if(Math.abs(b.left-from.left)<1&&Math.abs(b.top-from.top)<1)return false;
  const zoom=b.width/to.offsetWidth||1;   // html{zoom} açıkken ekran pikseli ≠ CSS pikseli
  const dx=(from.left-b.left)/zoom,dy=(from.top-b.top)/zoom;
  to.animate([{transform:`translate(${dx}px,${dy}px) scale(${from.width/b.width},${from.height/b.height})`},{transform:'none'}],
    {duration:Math.min(460,300+Math.hypot(dx,dy)*.25),easing:'cubic-bezier(.3,1.12,.4,1)',pseudoElement:'::before'});
  return true;
}
function akInstallGlide(){
  if(typeof document==='undefined'||!window.Element||!Element.prototype.animate)return;
  const still=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)');
  document.addEventListener('click',e=>{
    const t=e.target;
    if((still&&still.matches)||!t||!t.closest)return;
    const btn=t.closest('button');if(!btn)return;
    const box=btn.matches('.sidebar .nav-item')?btn.closest('.sidebar'):btn.parentElement;
    if(!box||!(box.matches(AK_SEG)||box.matches('.sidebar')))return;
    const old=akSelected(box);
    if(!old||old===btn)return;
    const from=old.getBoundingClientRect();
    if(!from.width)return;
    // İlk kare çoğu zaman yeter; ağır bir görünüm açılıyorsa birkaç kare daha beklenir.
    let left=6;
    const tick=()=>{try{
      if(!box.isConnected||akSelected(box)===old){if(--left>0&&box.isConnected)requestAnimationFrame(tick);return;}
      akGlide(box,from);
    }catch(err){}};
    requestAnimationFrame(tick);
  },true);
}
akInstallGlide();
