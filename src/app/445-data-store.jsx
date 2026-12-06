/* =========================================================
   UYGULAMA VERİSİNİN DEPOSU (senkron analizi S1, docs/senkron-kalici-cozum-analizi.md §5.2a)
   =========================================================
   Hesabın verisi (`data`) React durumunda değil, burada durur; ekran useSyncExternalStore ile okur (690).
   Fark tek: setData(fn) fn'i O ANDA en güncel veriye uygular. React durumunda güncelleme bir sonraki çizime
   kadar kuyrukta bekliyordu; o arada gelen bir bulut olayı ekrandaki eski hâli görüp kuyruktaki düzenlemeyi
   siliyordu (#801'deki yeniden tabanlama v2'de bunun yamasıydı; eski senkronda yaması yoktu). Artık senkronun
   okuduğu hâl (get) her zaman ekrana giden son hâldir.
   Anlam useState'inkiyle aynı: aynı değer bir şey değiştirmez; fn bir öncekinin sonucunu alır.
   Bu parça JSX içermez: sync-test.js 440–460'ı düz JS çalıştırır. */
function createDataStore(init){
  let cur=init;
  const subs=new Set();
  const get=()=>cur;
  const set=u=>{
    const next=typeof u==='function'?u(cur):u;
    if(Object.is(next,cur))return;
    cur=next;
    subs.forEach(f=>{try{f();}catch(e){console.error('data store',e);}});
  };
  const subscribe=f=>{subs.add(f);return()=>{subs.delete(f);};};
  return{get,set,subscribe};
}
