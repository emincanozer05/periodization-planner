/* The device media store is read into memory BEFORE the first paint: mediaSrc() resolves a
   `local:` handle synchronously inside render, and a store that is unreadable (private mode,
   blocked storage) simply leaves those slots empty rather than holding up the app. */
/* Kaldırılan S&C Asistanı'nın bu cihazda bıraktıkları (kişisel API anahtarı dahil) silinir. */
try{Object.keys(localStorage).filter(k=>/^coachos_(ai_byok|asst)_/.test(k)).forEach(k=>localStorage.removeItem(k));}catch(e){}
lmPersist();
lmPreload().finally(()=>ReactDOM.createRoot(document.getElementById('root')).render(<App/>));
