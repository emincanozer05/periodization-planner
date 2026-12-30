/* ═══════════════════════════════════════════════════════════════════════════
   CLAUDE DUET BAĞLANTISI — izin sayfası (/api/mcp/oauth/authorize)

   Koç Atletron hesabıyla (Google ya da e-posta) girer, Claude'un verisini OKUMASINA
   izin verir ya da reddeder. Firebase ID token sayfadan sunucuya gider; sunucu onu
   doğrular ve hesabın izinli listede olduğuna bakar. Sayfa Vercel alan adında açılır
   (Firebase Auth'un yetkili alan adı), uygulamanın kendi Firebase yapılandırmasıyla.
   ═══════════════════════════════════════════════════════════════════════════ */
const FIREBASE = {
  apiKey: 'AIzaSyAwMvuHeiTmH3Y01d39kMgnzzV41SGk5cs',
  authDomain: 'periodization-planner.firebaseapp.com',
  projectId: 'periodization-planner',
  appId: '1:225598184270:web:a2b812983e298441df1c1f',
};
const SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';

const CSP = [
  "default-src 'none'",
  "script-src 'unsafe-inline' https://www.gstatic.com https://apis.google.com",
  "style-src 'unsafe-inline'",
  "img-src data: https:",
  "connect-src 'self' https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://www.googleapis.com",
  'frame-src https://periodization-planner.firebaseapp.com https://accounts.google.com https://apis.google.com',
  "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'",
].join('; ');

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const STYLE = `
body{margin:0;font:15px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#0f1115;color:#e8eaed;display:flex;min-height:100vh;align-items:center;justify-content:center}
.card{background:#171a21;border:1px solid #2a2f3a;border-radius:14px;padding:28px;max-width:420px;width:calc(100% - 32px);box-sizing:border-box}
h1{font-size:20px;margin:0 0 6px}p{margin:8px 0;color:#b8bec9}.muted{color:#8a91a0;font-size:13px}
ul{padding-left:18px;color:#b8bec9;margin:8px 0}button{font:inherit;border:0;border-radius:10px;padding:11px 14px;cursor:pointer;width:100%;margin-top:10px}
.pri{background:#3b6ef5;color:#fff}.sec{background:#262b36;color:#e8eaed}.err{color:#f87171}
input{font:inherit;width:100%;box-sizing:border-box;padding:10px;border-radius:10px;border:1px solid #2a2f3a;background:#0f1115;color:#e8eaed;margin-top:8px}
code{background:#0f1115;padding:2px 6px;border-radius:6px;user-select:all;word-break:break-all}.hide{display:none}`;

function errorPage(message) {
  return `<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Atletron · Claude bağlantısı</title><style>${STYLE}</style></head><body><div class="card"><h1>Bağlantı kurulamadı</h1>
<p class="err">${esc(message)}</p><p class="muted">Bu pencereyi kapatıp Claude'da bağlantıyı yeniden başlat.</p></div></body></html>`;
}

function consentPage(params, clientName) {
  const p = JSON.stringify(params).replace(/</g, '\\u003c');
  const cfg = JSON.stringify(FIREBASE);
  return `<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer"><title>Atletron · Claude bağlantısı</title><style>${STYLE}</style>
<script src="${SDK}firebase-app-compat.js"></script><script src="${SDK}firebase-auth-compat.js"></script></head>
<body><div class="card">
<h1>Claude, Atletron'a bağlanmak istiyor</h1>
<p><b>${esc(clientName)}</b> şunları yapabilecek:</p>
<ul><li>Takımlarını, sporcularını, testlerini ve programlarını <b>okumak</b></li>
<li>sRPE, wellness, ağrı, uyku ve Polar verisini <b>okumak</b></li></ul>
<p class="muted">Hiçbir şeyi değiştiremez, silemez, sporcularına mesaj gönderemez. Bağlantıyı Claude'da istediğin an kaldırabilirsin.</p>
<div id="login">
  <button class="pri" id="g">Google ile giriş yap</button>
  <input id="em" type="email" placeholder="E-posta" autocomplete="email"><input id="pw" type="password" placeholder="Şifre" autocomplete="current-password">
  <button class="sec" id="e">E-posta ile giriş yap</button>
</div>
<div id="ok" class="hide"><p>Giriş: <b id="who"></b></p>
  <button class="pri" id="allow">İzin ver</button><button class="sec" id="deny">Reddet</button>
  <button class="sec" id="out">Başka hesapla gir</button></div>
<p id="msg" class="err"></p>
</div>
<script>
(function(){
  var P=${p};
  firebase.initializeApp(${cfg});
  var auth=firebase.auth(),$=function(i){return document.getElementById(i);};
  var say=function(t){$('msg').textContent=t||'';};
  auth.onAuthStateChanged(function(u){
    var real=u&&!u.isAnonymous;
    $('login').className=real?'hide':'';$('ok').className=real?'':'hide';
    if(real)$('who').textContent=u.email||u.displayName||u.uid;
  });
  $('g').onclick=function(){say('');auth.signInWithPopup(new firebase.auth.GoogleAuthProvider()).catch(function(e){say('Giriş olmadı: '+(e.code||e.message));});};
  $('e').onclick=function(){say('');auth.signInWithEmailAndPassword($('em').value.trim(),$('pw').value).catch(function(e){say('Giriş olmadı: '+(e.code||e.message));});};
  $('out').onclick=function(){auth.signOut();};
  function send(decision){
    say('');$('allow').disabled=$('deny').disabled=true;
    var u=auth.currentUser;
    (decision==='deny'?Promise.resolve(''):u.getIdToken(true)).then(function(t){
      var body=Object.assign({},P,{decision:decision,idToken:t});
      return fetch(location.pathname,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),credentials:'omit'});
    }).then(function(r){return r.json().then(function(j){return{ok:r.ok,j:j};});}).then(function(x){
      if(x.ok&&x.j.redirect){location.replace(x.j.redirect);return;}
      var m=(x.j&&x.j.error_description)||'Bir hata oldu.';
      if(x.j&&x.j.uid)m+=' Hesap kimliğin: '+x.j.uid+' — Firebase konsolunda config/mcp belgesinin allowedUids listesine ekle.';
      say(m);$('allow').disabled=$('deny').disabled=false;
    }).catch(function(){say('Ağ hatası. Tekrar dene.');$('allow').disabled=$('deny').disabled=false;});
  }
  $('allow').onclick=function(){send('allow');};
  $('deny').onclick=function(){send('deny');};
})();
</script></body></html>`;
}

module.exports = { consentPage, errorPage, CSP, FIREBASE };
