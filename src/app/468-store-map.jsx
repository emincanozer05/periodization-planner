/* =========================================================
   KAYIT BAZLI SENKRON — EŞLEME (senkron Faz 2, docs/veri-modeli.md)
   =========================================================
   smToDocs(data, prev?) → { yol: belge }  bugünkü tek JSON'u belgelere böler
   smFromDocs(docs)      → data            belgelerden aynı JSON'u geri kurar
   smDiff(prev, next)    → yazım listesi   iki belge kümesi arasındaki en küçük fark (alan düzeyinde)
   smApply(docs, ops)                      Firestore'un set/update/delete anlamını taklit eder (testler için)
   smCheckDocs(docs)                       Firestore'a yazılabilir mi (boyut, iç içe dizi, ayrılmış ad)

   SAF bir parça: ağ yok, React yok, global durum yok. store-map-test.js gidiş-dönüşün BİREBİR
   aynı olduğunu ve iki cihazın aynı anda yaptığı düzenlemelerin birbirini silmediğini sınar.

   Yollar çalışma alanına göredir: '' = workspaces/{ws} belgesinin kendisi,
   'teams/T1/tests/t9' = workspaces/{ws}/teams/T1/tests/t9.

   İki cihazın aynı anda yazması için kurallar:
   • LİSTE BELGESİ YOK. Takımın sporcuları, kütüphanenin egzersizleri gibi üyelikler bir dizide
     tutulmaz; koleksiyonun kendisinden okunur. İki cihaz aynı anda farklı sporcu eklerse ikisi kalır.
   • SIRA KESİRLİ. Her kaydın `_o` sıra değeri vardır. Önceki belgeler verilirse (prev) yeri
     değişmeyen kayıtlar değerini korur; yeni ya da taşınan kayıt iki komşusunun arasından değer alır.
     Kütüphanenin başına egzersiz eklemek YALNIZCA o egzersizin belgesini yazar.
   • ALT KAYITLAR TAKIM DÜZEYİNDE. Test, sakatlık, ölçüm, sporcu takvimi ve günlükler takımın düz
     koleksiyonlarında durur; sahibini `_a` alanı söyler. Takım başına ~10 dinleyici yeter.
   • GÜNLÜK KAYITLARI ANAHTARLI. Ay kovasında her kayıt kendi anahtarında: kimliği varsa k_<kimlik>,
     yoksa içeriğinin özeti h_<özet>. Kimliksiz iki yeni kayıt aynı anda eklenirse ikisi de kalır.
   • Bir dizi ancak BÜTÜN elemanları geçerli ve (takım içinde) benzersiz kimlik taşıyorsa bölünür;
     değilse olduğu gibi üst belgede kalır. Hiçbir şey kaybolmaz, kimlik uydurulmaz.
   • BELGE İÇİNDEKİ LİSTELER ANAHTARLI. Kimlikli nesnelerden ya da birbirinden farklı yazılardan
     oluşan dizi {_kl:{k_<kimlik>|s_<özet>:{v,_o}}} olarak yazılır (bkz. smEnc): iki cihaz aynı listeye
     aynı anda farklı eleman eklerse ikisi de kalır.
   • Firestore dizi içinde dizi kabul etmez: iç diziler {_arr:[…]} olarak sarılır, geri açılır.
   • Cihaza ait alan (activeTeamId) yazılmaz. */

/* <store-map> — store-map-test.js bu bölümü Node'da aynen çalıştırır; yalnızca düz JavaScript. */
var SM_VERSION=2;
/* Belge BİÇİMİ (kök belgede `_fmt`): eşlemenin yazdığı biçim değişince artar (2: anahtarlı listeler).
   SM_VERSION'dan ayrı: o, çalışma alanının yeni yapıda olduğunu söyler ve kurallar/etkinleştirme ona
   bakar. Daha yeni biçimi gören eski bir uygulama yazmaz (bkz. smController), yoksa okuyamadığı
   alanları bozardı. _fmt'si olmayan kök belge biçim 1'dir. */
var SM_FORMAT=2;
var SM_WS_COLS=['exercises','templates','customTests','tryouts','researches'];
var SM_ATH_SUBS=['tests','injuries','measurements'];
var SM_ATH_LOGS={srpeLog:'srpe',wellness:'wellness',nightLog:'night',liftLog:'lift'};
var SM_DOC_LIMIT=900*1024;   // Firestore sınırı 1 MiB; pay bırakılır
var SM_GAP=1024;

function smValidId(id){
  return typeof id==='string'&&id.length>0&&id.length<=200&&id.indexOf('/')<0
    &&id!=='.'&&id!=='..'&&!/^__.*__$/.test(id);
}
function smIsObj(x){return !!x&&typeof x==='object'&&!Array.isArray(x);}
/* Dizi bölünebilir mi: her eleman nesne, kimliği geçerli, kendi içinde ve `used`'da benzersiz. */
function smSplittable(arr,used){
  if(!Array.isArray(arr))return false;
  var seen={};
  for(var i=0;i<arr.length;i++){
    var x=arr[i];
    if(!smIsObj(x)||!smValidId(x.id)||seen[x.id]||(used&&used[x.id]))return false;
    seen[x.id]=1;
  }
  return true;
}
function smMark(arr,used){arr.forEach(function(x){used[x.id]=1;});}
function smOmit(o,keys){
  var r={};for(var k in o){if(Object.prototype.hasOwnProperty.call(o,k)&&keys.indexOf(k)<0)r[k]=o[k];}
  return r;
}
/* undefined, eski senkronun JSON'unda olduğu gibi ele alınır: nesnede alan atılır, dizide null olur.
   Firestore undefined'ı reddeder (ignoreUndefinedProperties kapalı) ve bütün paketi düşürür;
   ekranda `{...x, ad: y||undefined}` gibi değerler olağan (ör. sezon adı silinince). */
/* ANAHTARLI LİSTE. Belgenin içindeki bir dizi (takımın `staff`/`seasons`'ı, sezonun Aylık Takvim
   türleri/lokasyonları/kutucukları, seansın sporcuları…) Firestore'da tek bir değerdir: iki cihaz aynı
   anda farklı bir eleman eklerse son yazan öbürünü silerdi. Elemanlar kimlikle eşlenebiliyorsa dizi
   {_kl:{anahtar:{v:eleman,_o:sıra}}} haritası olarak yazılır; ekleme, silme ve düzenleme yalnızca kendi
   anahtarına düşer, sıra kesirli `_o`'dan gelir (önceki belgedeki değer korunur, bkz. smOrder).
   Anahtar: kimlikli nesnede k_<kimlik>; birbirinden farklı yazılarda s_<özet> (yazının kimliği
   kendisidir). Kimliksiz nesne, tekrarlanan değer, sayı ya da karışık dizi olduğu gibi kalır
   (konumu anlamlı olabilir: [x, y], ['', '', 'diz']). */
function smListKeys(arr){
  var keys=[],seen={},objs=arr.length&&smIsObj(arr[0]);
  for(var i=0;i<arr.length;i++){
    var x=arr[i],k;
    if(objs){if(!smIsObj(x)||!smValidId(x.id))return null;k='k_'+x.id;}
    else{if(typeof x!=='string')return null;k='s_'+smHash(x);}
    if(seen[k])return null;
    seen[k]=1;keys.push(k);
  }
  return keys;
}
function smIsKl(v){return smIsObj(v)&&Object.keys(v).length===1&&smIsObj(v._kl);}
/* Eleman anahtarıyla tutarlı mı: başka cihazın sildiği elemana düşen bir düzenleme yarım bir
   girdi ({v} ya da {_o}) bırakabilir; o girdi okunmaz (ayrı belgedeki kayıtta olduğu gibi silme kalır). */
function smKlEntryOk(k,e){
  if(!smIsObj(e)||typeof e._o!=='number')return false;
  return k.slice(0,2)==='k_'?smIsObj(e.v)&&'k_'+e.v.id===k:typeof e.v==='string'&&'s_'+smHash(e.v)===k;
}
/* Günlük kovasındaki kayıt için aynı denetim: bir cihaz kaydı silerken öbürü onun bir alanını
   düzenlerse ({v:{scRPE}}) ya da sırasını değiştirirse ({_o}) yarım bir kayıt kalır; okunmaz. */
function smLogEntryOk(k,e){
  if(!smIsObj(e)||typeof e._o!=='number'||!('v'in e))return false;
  return k.slice(0,2)!=='k_'||(smIsObj(e.v)&&'k_'+e.v.id===k);
}
function smEncArr(a){return a.map(function(x){return x===undefined?null:Array.isArray(x)?{_arr:smEncArr(x)}:smEnc(x);});}
/* p: aynı yerdeki önceki (kodlanmış) değer; anahtarlı listelerin sırası ondan korunur. */
function smEnc(v,p){
  if(Array.isArray(v)){
    var keys=smListKeys(v);
    if(!keys)return smEncArr(v);
    var pk=smIsKl(p)?p._kl:null,prevO={};
    if(pk)keys.forEach(function(k){var e=pk[k];if(smIsObj(e)&&typeof e._o==='number')prevO[k]=e._o;});
    var o=smOrder(keys,prevO),m={};
    v.forEach(function(x,i){var e=pk&&pk[keys[i]];m[keys[i]]={v:smEnc(x,smIsObj(e)?e.v:undefined),_o:o[i]};});
    return{_kl:m};
  }
  if(v&&typeof v==='object'){
    var r={},pp=smIsObj(p)?p:null;
    for(var k in v)if(v[k]!==undefined)r[k]=smEnc(v[k],pp?pp[k]:undefined);
    return r;
  }
  return v;
}
function smDec(v){
  if(Array.isArray(v))return v.map(function(x){
    return smIsObj(x)&&Object.keys(x).length===1&&Array.isArray(x._arr)?smDec(x._arr):smDec(x);});
  if(smIsKl(v)){
    var rows=[];
    for(var key in v._kl){var e=v._kl[key];if(smKlEntryOk(key,e))rows.push({o:e._o,k:key,v:e.v});}
    return rows.sort(smByOrder).map(function(r){return smDec(r.v);});
  }
  if(v&&typeof v==='object'){var r={};for(var k in v)r[k]=smDec(v[k]);return r;}
  return v;
}
function smMonth(date){return typeof date==='string'&&/^\d{4}-\d{2}/.test(date)?date.slice(0,7):'nodate';}
/* Alan sırasından bağımsız kanonik JSON (anahtarlar sıralı); undefined JSON'daki gibi (bkz. smEnc). */
function smCanon(v){
  if(Array.isArray(v))return '['+v.map(function(x){return x===undefined?'null':smCanon(x);}).join(',')+']';
  if(v&&typeof v==='object')return '{'+Object.keys(v).filter(function(k){return v[k]!==undefined;}).sort().map(function(k){return JSON.stringify(k)+':'+smCanon(v[k]);}).join(',')+'}';
  return JSON.stringify(v);
}
/* Kısa, kararlı özet (FNV-1a, iki tur): kimliksiz kaydın anahtarı. */
function smHash(s){
  var h1=0x811c9dc5,h2=0x01000193;
  for(var i=0;i<s.length;i++){var c=s.charCodeAt(i);h1=Math.imul(h1^c,16777619)>>>0;h2=Math.imul(h2^c,2246822507)>>>0;}
  return ('0000000'+h1.toString(16)).slice(-8)+('0000000'+h2.toString(16)).slice(-8);
}

/* ── kesirli sıra ─────────────────────────────────────────────────────────
   keys: yeni sıradaki anahtarlar; prevO: anahtar → önceki _o (yoksa undefined).
   Önceki değerlerden artan en uzun alt dizi yerinde kalır, gerisi komşuları arasından değer alır. */
function smOrder(keys,prevO){
  var n=keys.length,o=new Array(n),p=keys.map(function(k){var v=prevO&&prevO[k];return typeof v==='number'&&isFinite(v)?v:undefined;});
  // artan en uzun alt dizi (yalnızca önceki değeri olanlar)
  var tails=[],tailIdx=[],par=new Array(n);
  for(var i=0;i<n;i++){
    if(p[i]===undefined)continue;
    var lo=0,hi=tails.length;
    while(lo<hi){var mid=(lo+hi)>>1;if(tails[mid]<p[i])lo=mid+1;else hi=mid;}
    tails[lo]=p[i];tailIdx[lo]=i;par[i]=lo>0?tailIdx[lo-1]:-1;
  }
  var keep={};
  if(tails.length){var j=tailIdx[tails.length-1];while(j>=0&&j!==undefined){keep[j]=1;j=par[j];}}
  for(i=0;i<n;i++)if(keep[i])o[i]=p[i];
  // boşlukları doldur
  var ok=true;
  for(i=0;i<n;){
    if(keep[i]){i++;continue;}
    var s=i;while(i<n&&!keep[i])i++;
    var left=s>0?o[s-1]:undefined,right=i<n?o[i]:undefined,cnt=i-s;
    for(var k=0;k<cnt;k++){
      var v=left===undefined&&right===undefined?(s+k)*SM_GAP
        :left===undefined?right-(cnt-k)*SM_GAP
        :right===undefined?left+(k+1)*SM_GAP
        :left+(right-left)*(k+1)/(cnt+1);
      o[s+k]=v;
    }
    if(left!==undefined&&right!==undefined&&(right-left)/(cnt+1)<1e-6)ok=false;
  }
  if(!ok)for(i=0;i<n;i++)o[i]=i*SM_GAP;   // sıkıştı: baştan numarala
  return o;
}
function smPrevO(prev,paths){var r={};if(!prev)return r;paths.forEach(function(x){var d=prev[x[1]];if(d&&typeof d._o==='number')r[x[0]]=d._o;});return r;}

/* ── data → belgeler ─────────────────────────────────────────────────────── */
/* EZBERLEME (memo, senkron hız planı R3). memo verilirse her belge için onu kuran girdiler (kaynak nesnelerin
   KİMLİĞİ + küçük bağlam değerleri: sıra, tarih, sezon, sahip, bölme kararları) saklanır. Girdiler aynıysa ve
   önceki çıktı (prev[yol]) hâlâ bu fonksiyonun o belge için ürettiği nesneyse belge yeniden kurulmaz, KODLANMAZ:
   aynı nesne döner. smDiff aynı nesneyi metne çevirmeden geçer. Böylece bir düzenlemenin maliyeti hesabın
   değil, değişen kayıtların büyüklüğüyle orantılı olur.
   Varsayım: ekran verisi değişmez nesnelerle güncellenir (değişen kayıt yeni nesne). Yerinde değiştirilen bir
   kaynak ezberden eski belgeyi döndürür; denetleyici bunun için gölgede tam eşlemeyle karşılaştırır ve boşta
   tam uzlaşma yapar (bkz. smController). memo verilmezse davranış ezberlemesiz eşlemeyle birebir aynıdır. */
function smDepsEq(a,b){if(!a||!b||a.length!==b.length)return false;for(var i=0;i<a.length;i++)if(a[i]!==b[i])return false;return true;}
/* smOmit ile aynı alanlar: kaynaktaki (atlananlar dışındaki) her alanın adı ve değeri (kimlik). */
function smEntries(o,skip){var r=[];for(var k in o){if(Object.prototype.hasOwnProperty.call(o,k)&&(!skip||skip.indexOf(k)<0))r.push(k,o[k]);}return r;}
/* Önceki belge (prev[yol]) ezberdeki çıktıyla AYNI İÇERİKTE mi. Denetleyici gelen veriyi işleyince önceki hâl
   Firestore'dan gelen nesnelerdir (içerikçe aynı, nesne olarak farklı); eşitlik bir kez metne çevrilerek
   doğrulanır ve nesne bazında hatırlanır (memo['\u0001eq'], WeakMap): aynı gelen nesne bir daha çevrilmez. */
function smMemoEq(memo){var e=memo['\u0001eq'];if(!e){e=typeof WeakMap!=='undefined'?new WeakMap():null;Object.defineProperty(memo,'\u0001eq',{value:e,enumerable:false,writable:true});}return e;}
function smPrevSame(memo,pv,mo){
  if(pv===mo)return true;
  if(!pv||typeof pv!=='object')return false;
  var e=smMemoEq(memo);
  if(e&&e.get(pv)===mo)return true;
  if(smCanon(pv)===smCanon(mo)){if(e)e.set(pv,mo);return true;}
  return false;
}
/* Eşleme bağlamı: put(yol, bağımlılıklar(), kur()) belgeyi out'a koyar. memo varsa ve bağımlılıklar aynıysa, önceki
   belge de ezberdeki çıktıyla aynıysa (aynı nesne ya da doğrulanmış aynı içerik) eski belge aynen. */
function smCtx(prev,memo){
  var out={},seen=memo?{}:null;
  var put=function(path,deps,build){
    if(memo){
      var dp=deps(),m=memo[path];
      seen[path]=1;
      if(m&&prev&&smDepsEq(m.deps,dp)&&smPrevSame(memo,prev[path],m.out)){out[path]=m.out;return;}
      var enc=smEnc(build(),prev&&prev[path]);
      memo[path]={deps:dp,out:enc};out[path]=enc;return;
    }
    out[path]=smEnc(build(),prev&&prev[path]);
  };
  return{put:put,prev:prev,memo:memo,seen:seen,out:out};
}
/* Kütüphane koleksiyonu c bölünebiliyorsa her kaydı bir belge; bölündü mü döner. */
function smColToDocs(data,c,ctx){
  if(!(c in data)||!smSplittable(data[c]))return false;
  var o=smOrder(data[c].map(function(x){return x.id;}),smPrevO(ctx.prev,data[c].map(function(x){return [x.id,c+'/'+x.id];})));
  data[c].forEach(function(x,i){ctx.put(c+'/'+x.id,function(){return [x,o[i]];},function(){return Object.assign({},x,{_o:o[i]});});});
  return true;
}
/* Takımların kesirli sırası (önceki belgelerdeki sıra korunur). */
function smTeamsOrder(data,prev){
  return smOrder(data.teams.map(function(t){return t.id;}),smPrevO(prev,data.teams.map(function(t){return [t.id,'teams/'+t.id];})));
}
/* Kök belge (state/root): verinin üst düzey alanları; bölünmüş koleksiyonlar ve takımlar yalnızca işaret olarak. */
function smRootToDocs(data,ctx,split,hasTeams){
  var rootSkip=['activeTeamId','teams'].concat(split);
  ctx.put('',function(){return smEntries(data,rootSkip).concat([split.join('\u0001'),hasTeams,'teams'in data,hasTeams?null:data.teams]);},function(){
    var ws=smOmit(data,['activeTeamId','teams'].concat(SM_WS_COLS));
    ws.schemaVersion=SM_VERSION;
    ws._fmt=SM_FORMAT;
    SM_WS_COLS.forEach(function(c){if(c in data&&split.indexOf(c)<0)ws[c]=data[c];});
    ws._split=split;
    if('teams'in data){if(hasTeams)ws._hasTeams=true;else ws.teams=data.teams;}
    return ws;
  });
}
function smToDocs(data,prev,memo){
  var ctx=smCtx(prev,memo),split=[];
  SM_WS_COLS.forEach(function(c){if(smColToDocs(data,c,ctx))split.push(c);});
  var hasTeams='teams'in data&&smSplittable(data.teams);
  if(hasTeams){
    var to=smTeamsOrder(data,prev);
    data.teams.forEach(function(t,i){smTeamToDocs(t,'teams/'+t.id,to[i],ctx);});
  }
  smRootToDocs(data,ctx,split,hasTeams);
  if(memo)for(var k in memo)if(!ctx.seen[k])delete memo[k];
  return ctx.out;
}

function smDaysSplittable(days){
  if(!smIsObj(days))return false;
  return Object.keys(days).every(function(dk){return smValidId(dk)&&smIsObj(days[dk]);});
}
/* Günler: her gün bir belge; seanslar kimlikleri uygunsa ayrı belge (gün içinde kesirli sıra).
   owner: sporcu kimliği (sporcu takvimi) ya da null (takım takvimi). */
/* only (isteğe bağlı): yalnızca bu günler { gün: 1 } (kapsamlı fark). */
function smDaysToDocs(days,base,season,owner,used,ctx,only){
  var put=ctx.put,prev=ctx.prev;
  var dayCol=owner==null?'days':'athleteDays',sesCol=owner==null?'sessions':'athleteSessions';
  Object.keys(days).forEach(function(dk){
    if(only&&!only[dk])return;
    var day=days[dk],ses=day.sessions;
    var ok=smSplittable(ses,used);
    if(ok){
      smMark(ses,used);
      var o=smOrder(ses.map(function(s){return s.id;}),smPrevO(prev,ses.map(function(s){return [s.id,base+'/'+sesCol+'/'+s.id];})));
      ses.forEach(function(s,i){
        put(base+'/'+sesCol+'/'+s.id,function(){return [s,dk,season,o[i],owner];},function(){
          var sd=Object.assign({},s,{_date:dk,_season:season,_o:o[i]});if(owner!=null)sd._a=owner;return sd;
        });
      });
    }
    var key=owner!=null?owner+'_'+dk:(season!=null?season+'_':'')+dk;
    put(base+'/'+dayCol+'/'+key,function(){return smEntries(day,ok?['sessions']:null).concat([dk,season,owner,ok]);},function(){
      var dd=Object.assign({},ok?smOmit(day,['sessions']):day,{_key:dk,_season:season});
      if(owner!=null)dd._a=owner;
      if(ok)dd._sessions=true;
      return dd;
    });
  });
}

/* opt (kapsamlı fark; verilmezse takımın tamamı): { noAth: sporcular kurulmaz, noHead: takım ve sezon belgeleri
   kurulmaz, days: { sezon: { gün: 1 } } yalnızca bu günler (ve seansları) }. */
function smTeamToDocs(t,base,order,ctx,opt){
  var put=opt&&opt.noHead?function(){}:ctx.put,prev=ctx.prev;
  var dsel=opt&&opt.days,only=function(s){return dsel?(dsel[s]||{}):null;};
  var used={sessions:{},athleteSessions:{},tests:{},injuries:{},measurements:{}};
  var sid=t.activeSeasonId!=null?String(t.activeSeasonId):'_active';
  var sidOk=smValidId(sid),daysSplit=false;
  if(sidOk){
    if('days'in t&&smDaysSplittable(t.days)){daysSplit=true;smDaysToDocs(t.days,base,sid,null,used.sessions,ctx,only(sid));}
    put(base+'/seasons/'+sid,function(){return ['setup'in t,t.setup,'weekOverrides'in t,t.weekOverrides,'days'in t,daysSplit,daysSplit?null:t.days];},function(){
      var act={_active:true};
      if('setup'in t)act.setup=t.setup;
      if('weekOverrides'in t)act.weekOverrides=t.weekOverrides;
      if('days'in t){if(daysSplit)act._hasDays=true;else act.days=t.days;}
      return act;
    });
  }
  var sdObj='seasonData'in t&&smIsObj(t.seasonData);
  if(sdObj){
    Object.keys(t.seasonData).forEach(function(k){
      var sl=t.seasonData[k];
      if(!smValidId(k)||k===sid||!smIsObj(sl))return;
      var sdSplit='days'in sl&&smDaysSplittable(sl.days);
      if(sdSplit)smDaysToDocs(sl.days,base,k,null,used.sessions,ctx,only(k));
      put(base+'/seasons/'+k,function(){return smEntries(sl,['days']).concat(['days'in sl,sdSplit,sdSplit?null:sl.days]);},function(){
        var sd=smOmit(sl,['days']);
        if('days'in sl){if(sdSplit)sd._hasDays=true;else sd.days=sl.days;}
        return sd;
      });
    });
  }
  var athSplit='athletes'in t&&smSplittable(t.athletes);
  if(athSplit&&!(opt&&opt.noAth)){
    var ao=smOrder(t.athletes.map(function(a){return a.id;}),smPrevO(prev,t.athletes.map(function(a){return [a.id,base+'/athletes/'+a.id];})));
    t.athletes.forEach(function(a,i){smAthleteToDocs(a,base,ao[i],used,ctx);});
  }
  var tdSkip=['athletes','days','setup','weekOverrides','seasonData'];
  put(base,function(){
    return smEntries(t,tdSkip).concat([order,sidOk,sidOk?null:t.setup,sidOk?null:t.weekOverrides,sidOk?null:t.days,
      'seasonData'in t,t.seasonData,'athletes'in t,athSplit,athSplit?null:t.athletes]);
  },function(){
    var td=smOmit(t,tdSkip);
    td._o=order;
    if(!sidOk)['setup','weekOverrides','days'].forEach(function(k){if(k in t)td[k]=t[k];});
    if('seasonData'in t){
      if(sdObj){
        td._hasSeasonData=true;
        Object.keys(t.seasonData).forEach(function(k){
          var sl=t.seasonData[k];
          if(!smValidId(k)||k===sid||!smIsObj(sl))(td._seasonDataRaw=td._seasonDataRaw||{})[k]=sl;
        });
      }else td.seasonData=t.seasonData;
    }
    if('athletes'in t){if(athSplit)td._hasAthletes=true;else td.athletes=t.athletes;}
    return td;
  });
}

/* Kimliksiz günlük kaydının anahtarı: içeriğin özeti; aynı içerikten iki kayıt varsa sayaç. */
function smLogKeys(arr){
  var ids={},keyed=arr.every(function(x){if(!smIsObj(x)||!smValidId(x.id)||ids[x.id])return false;ids[x.id]=1;return true;});
  var seen={};
  return arr.map(function(x){
    if(keyed)return 'k_'+x.id;
    var h='h_'+smHash(smCanon(x));
    seen[h]=(seen[h]||0)+1;
    return seen[h]>1?h+'_'+seen[h]:h;
  });
}

function smAthleteToDocs(a,teamBase,order,used,ctx){
  var put=ctx.put,prev=ctx.prev,memo=ctx.memo;
  var aid=a.id,base=teamBase+'/athletes/'+aid;
  var splitList=[];
  SM_ATH_SUBS.forEach(function(c){
    if(!(c in a))return;
    if(smSplittable(a[c],used[c])){
      smMark(a[c],used[c]);splitList.push(c);
      var o=smOrder(a[c].map(function(x){return x.id;}),smPrevO(prev,a[c].map(function(x){return [x.id,teamBase+'/'+c+'/'+x.id];})));
      a[c].forEach(function(x,i){put(teamBase+'/'+c+'/'+x.id,function(){return [x,aid,o[i]];},function(){return Object.assign({},x,{_a:aid,_o:o[i]});});});
    }
  });
  // günlükler: ay kovası teams/T/logs/{sporcu}_{YYYY-MM}
  var logList=[],logArrs=[];
  Object.keys(SM_ATH_LOGS).forEach(function(c){if(c in a&&Array.isArray(a[c])){logList.push(c);logArrs.push(a[c]);}});
  /* Ezber: sporcunun günlük dizileri (kimlikleriyle) aynıysa ve kovalar önceki çıktıysa anahtarlar (kimliksiz
     kayıtlarda içerik özeti — pahalı) ve kovalar hiç hesaplanmaz. */
  var lkey='\u0001logs:'+teamBase+'/'+aid,lm=memo&&memo[lkey],ldeps=memo?[aid].concat(logList,logArrs):null;
  var reuse=lm&&smDepsEq(lm.deps,ldeps)&&lm.paths.every(function(p){var m=memo[p];return m&&prev&&smPrevSame(memo,prev[p],m.out);});
  if(reuse){
    lm.paths.forEach(function(p){ctx.out[p]=memo[p].out;ctx.seen[p]=1;});
    ctx.seen[lkey]=1;
  }else{
    var buckets={};
    logList.forEach(function(c,ci){
      var arr=logArrs[ci];
      var f=SM_ATH_LOGS[c],keys=smLogKeys(arr);
      var prevO={};
      if(prev)arr.forEach(function(x,i){var m=smMonth(x&&x.date),b=prev[teamBase+'/logs/'+aid+'_'+m];var e=b&&b[f]&&b[f][keys[i]];if(e&&typeof e._o==='number')prevO[keys[i]]=e._o;});
      var o=smOrder(keys,prevO);
      arr.forEach(function(x,i){
        var m=smMonth(x&&x.date);
        var b=buckets[m]||(buckets[m]={_a:aid,_m:m});
        (b[f]||(b[f]={}))[keys[i]]={v:x,_o:o[i]};
      });
    });
    var bpaths=[];
    Object.keys(buckets).forEach(function(m){
      var bp=teamBase+'/logs/'+aid+'_'+m;bpaths.push(bp);
      put(bp,function(){return ldeps.concat([m]);},function(){return buckets[m];});
    });
    if(memo){memo[lkey]={deps:ldeps,paths:bpaths};ctx.seen[lkey]=1;}
  }
  var daysSplit='days'in a&&smDaysSplittable(a.days);
  if(daysSplit)smDaysToDocs(a.days,teamBase,null,aid,used.athleteSessions,ctx);
  var adSkip=SM_ATH_SUBS.concat(Object.keys(SM_ATH_LOGS),['days']);
  put(base,function(){
    var d=smEntries(a,adSkip).concat([order,splitList.join('\u0001'),logList.join('\u0001'),daysSplit,daysSplit?null:a.days,'days'in a]);
    SM_ATH_SUBS.forEach(function(c){if(c in a&&splitList.indexOf(c)<0)d.push(c,a[c]);});
    Object.keys(SM_ATH_LOGS).forEach(function(c){if(c in a&&logList.indexOf(c)<0)d.push(c,a[c]);});
    return d;
  },function(){
    var ad=smOmit(a,adSkip);
    ad._o=order;ad._split=splitList.slice();ad._logs=logList.slice();
    SM_ATH_SUBS.forEach(function(c){if(c in a&&splitList.indexOf(c)<0)ad[c]=a[c];});
    Object.keys(SM_ATH_LOGS).forEach(function(c){if(c in a&&logList.indexOf(c)<0)ad[c]=a[c];});
    if('days'in a){if(daysSplit)ad._hasDays=true;else ad.days=a.days;}
    return ad;
  });
}

/* ── belgeler → data ─────────────────────────────────────────────────────── */
function smByOrder(a,b){return (a.o-b.o)||(a.k<b.k?-1:a.k>b.k?1:0);}
function smFromDocs(docs){
  var D={};for(var p in docs)D[p]=smDec(docs[p]);
  // koleksiyon → [ {id, doc} ] (doğrudan çocuklar)
  var cols={};
  for(var path in D){
    if(path==='')continue;
    var i=path.lastIndexOf('/');
    (cols[path.slice(0,i)]||(cols[path.slice(0,i)]=[])).push({id:path.slice(i+1),doc:D[path]});
  }
  var col=function(c){return cols[c]||[];};
  var sorted=function(list){return list.map(function(e){return{o:e.doc._o||0,k:e.id,e:e};}).sort(smByOrder).map(function(x){return x.e;});};
  var ws=D['']||{};
  var data=smOmit(ws,['schemaVersion','_fmt','_split','_hasTeams']);
  (ws._split||[]).forEach(function(c){data[c]=sorted(col(c)).map(function(e){return smOmit(e.doc,['_o']);});});
  if(ws._hasTeams)data.teams=sorted(col('teams')).map(function(e){return smTeamFromDocs(e.id,'teams/'+e.id,e.doc,col,sorted);});
  return data;
}

function smDaysFromDocs(col,sorted,base,season,owner){
  var dayCol=owner==null?'days':'athleteDays',sesCol=owner==null?'sessions':'athleteSessions';
  var match=function(d){return owner==null?d._season===season:d._a===owner;};
  return smDaysBuild(col(base+'/'+dayCol).filter(function(e){return match(e.doc);}),
    sorted(col(base+'/'+sesCol).filter(function(e){return match(e.doc);})));
}
/* Bir takvimin günleri: dayDocs (çözülmüş gün belgeleri, [{id, doc}]) ve sıralı seans belgeleri. */
function smDaysBuild(dayDocs,sesSorted){
  var days={},bySes={};
  sesSorted.forEach(function(e){(bySes[e.doc._date]||(bySes[e.doc._date]=[])).push(e.doc);});
  dayDocs.forEach(function(e){var d=e.doc;days[d._key]=smDayBuild(d,bySes[d._key]||[]);});
  return days;
}
/* Tek gün: gün belgesi ve o günün (sıralı, çözülmüş) seans belgeleri. */
function smDayBuild(d,ses){
  var day=smOmit(d,['_key','_season','_sessions','_a']);
  if(d._sessions)day.sessions=ses.map(function(x){return smOmit(x,['_date','_season','_o','_a']);});
  return day;
}

function smTeamFromDocs(id,base,td,col,sorted){
  return smTeamBuild(td,col(base+'/seasons'),function(sid){return smDaysFromDocs(col,sorted,base,sid,null);},function(){
    var subs={};
    SM_ATH_SUBS.forEach(function(c){
      sorted(col(base+'/'+c)).forEach(function(e){(subs[c+'|'+e.doc._a]||(subs[c+'|'+e.doc._a]=[])).push(e);});
    });
    var logs={};col(base+'/logs').forEach(function(e){(logs[e.doc._a]||(logs[e.doc._a]=[])).push(e);});
    return sorted(col(base+'/athletes')).map(function(e){
      var aid=e.id;
      return smAthBuild(e.doc,function(c){return subs[c+'|'+aid]||[];},logs[aid]||[],function(){return smDaysFromDocs(col,sorted,base,null,aid);});
    });
  });
}
/* Takım: td (çözülmüş takım belgesi), seasons ([{id, doc}] sezon belgeleri), daysOf(sezon) → o sezonun günleri,
   aths() → sporcular. Artımlı okuma (smReadInc) günleri ve sporcuları ekrandakinden verebilir. */
function smTeamBuild(td,seasons,daysOf,aths){
  var t=smOmit(td,['_o','_hasSeasonData','_seasonDataRaw','_hasAthletes']);
  var restore=function(s,sid){
    var o=smOmit(s,['_active','_hasDays']);
    if(s._hasDays)o.days=daysOf(sid);
    return o;
  };
  seasons.forEach(function(e){if(e.doc._active){var o=restore(e.doc,e.id);for(var k in o)t[k]=o[k];}});
  if(td._hasSeasonData){
    t.seasonData={};
    seasons.forEach(function(e){if(!e.doc._active)t.seasonData[e.id]=restore(e.doc,e.id);});
    if(td._seasonDataRaw)for(var k in td._seasonDataRaw)t.seasonData[k]=td._seasonDataRaw[k];
  }
  if(td._hasAthletes)t.athletes=aths();
  return t;
}
/* Sporcu: ad (çözülmüş sporcu belgesi), subs(koleksiyon) → sıralı [{id, doc}], logs: günlük kovaları [{id, doc}]
   (sıraları kimlikle sabitlenir: eşit sıralı girdilerde sonuç belge haritasının sırasına bağlı kalmasın), days() → takvimi. */
function smAthBuild(ad,subs,logs,days){
  var a=smOmit(ad,['_o','_split','_logs','_hasDays']);
  (ad._split||[]).forEach(function(c){a[c]=subs(c).map(function(e){return smOmit(e.doc,['_a','_o']);});});
  if((ad._logs||[]).length){
    var bs=logs.slice().sort(function(x,y){return x.id<y.id?-1:x.id>y.id?1:0;});
    ad._logs.forEach(function(c){
      var f=SM_ATH_LOGS[c],rows=[];
      bs.forEach(function(e){var m=e.doc[f];if(m)for(var k in m)if(smLogEntryOk(k,m[k]))rows.push({o:m[k]._o,k:k,v:m[k].v});});
      a[c]=rows.sort(smByOrder).map(function(r){return r.v;});
    });
  }
  if(ad._hasDays)a.days=days();
  return a;
}

/* ── yazım farkı ──────────────────────────────────────────────────────────
   Belge yoksa/yenilenmişse set, kaybolduysa delete, değiştiyse update. update alan yolları
   dizi olarak verilir (['srpe','k_r1']); diziler bütün değer, nesneler en fazla SM_DIFF_DEPTH
   derinliğe kadar inilerek yazılır. Silinen alan { del: true }.
   Anahtarlı listede (smEnc) `_kl` ve girdinin `v`'si derinlik saymaz; `_kl`'ye her zaman inilir —
   boşalan bir liste bütün değer olarak yazılsaydı öbür cihazın o sırada eklediğini silerdi. */
var SM_DIFF_DEPTH=6;
function smDiffFields(a,b,path,depth,out,mode){   // mode: undefined | 'kl' (girdiler) | 'entry' ({v,_o})
  var keys={},k;
  for(k in a)keys[k]=1;for(k in b)keys[k]=1;
  for(k in keys){
    var p=path.concat([k]);
    if(!(k in b)){out.push({path:p,del:true});continue;}
    if(!(k in a)){out.push({path:p,value:b[k]});continue;}
    if(smCanon(a[k])===smCanon(b[k]))continue;
    var both=smIsObj(a[k])&&smIsObj(b[k]);
    if(both&&!mode&&k==='_kl'&&smIsKl(a)&&smIsKl(b))smDiffFields(a[k],b[k],p,depth,out,'kl');
    else if(both&&mode==='entry'&&k==='v'&&Object.keys(b[k]).length)smDiffFields(a[k],b[k],p,depth,out);
    else if(both&&depth<SM_DIFF_DEPTH&&(mode==='kl'||Object.keys(b[k]).length))smDiffFields(a[k],b[k],p,depth+1,out,mode==='kl'?'entry':undefined);
    else out.push({path:p,value:b[k]});
  }
}
/* memo (isteğe bağlı): smToDocs'un ezberi; içerik eşitliği doğrulanmış önceki/sonraki çiftleri de metne
   çevirmeden geçer (bkz. smPrevSame). */
function smDiff(prev,next,memo){
  var ops=[],p,eq=memo?smMemoEq(memo):null;
  prev=prev||{};
  for(p in next){
    if(!(p in prev)){ops.push({op:'set',path:p,data:next[p]});continue;}
    if(prev[p]===next[p])continue;   // aynı nesne (ezber, R3): metne çevirmeye gerek yok
    if(eq&&prev[p]&&typeof prev[p]==='object'&&eq.get(prev[p])===next[p])continue;
    if(smCanon(prev[p])===smCanon(next[p]))continue;
    var fields=[];smDiffFields(prev[p],next[p],[],0,fields);
    if(fields.length)ops.push({op:'update',path:p,fields:fields});
  }
  for(p in prev)if(!(p in next))ops.push({op:'delete',path:p});
  return ops;
}
/* Firestore anlamı: update var olmayan belgeye uygulanamaz (NOT_FOUND) → atlanır ve bildirilir. */
/* Yazılmayan belgeler aynı nesne olarak kalır (belgeler değişmez kabul edilir; artımlı okuma değişeni kimlikten tanır),
   yazılan belge kopyalanıp öyle değiştirilir. */
function smApply(docs,ops){
  var r={},failed=[],own={};for(var p in docs)r[p]=docs[p];
  ops.forEach(function(op){
    if(op.op==='set'){r[op.path]=JSON.parse(JSON.stringify(op.data));own[op.path]=1;}
    else if(op.op==='delete'){delete r[op.path];delete own[op.path];}
    else if(op.op==='update'){
      if(!(op.path in r)){failed.push(op.path);return;}
      if(!own[op.path]){r[op.path]=JSON.parse(JSON.stringify(r[op.path]));own[op.path]=1;}
      op.fields.forEach(function(f){
        var o=r[op.path];
        for(var i=0;i<f.path.length-1;i++){if(!smIsObj(o[f.path[i]]))o[f.path[i]]={};o=o[f.path[i]];}
        var last=f.path[f.path.length-1];
        if(f.del)delete o[last];else o[last]=JSON.parse(JSON.stringify(f.value));
      });
    }
  });
  return{docs:r,failed:failed};
}

/* ── yazılabilirlik denetimi ─────────────────────────────────────────────── */
function smCheckDocs(docs){
  var issues=[],sizes=[];
  var walk=function(v,path,inArr){
    if(Array.isArray(v)){if(inArr)issues.push({path:path,kind:'nested-array'});v.forEach(function(x,i){walk(x,path+'['+i+']',true);});return;}
    if(v===undefined){issues.push({path:path,kind:'undefined'});return;}
    if(v&&typeof v==='object'){for(var k in v){if(/^__.*__$/.test(k)||k==='')issues.push({path:path+'.'+k,kind:'reserved-key'});walk(v[k],path+'.'+k,false);}}
  };
  Object.keys(docs).forEach(function(p){
    var z=JSON.stringify(docs[p]).length;
    sizes.push([z,p]);
    if(z>SM_DOC_LIMIT)issues.push({path:p,kind:'too-large',bytes:z});
    walk(docs[p],p,false);
  });
  sizes.sort(function(a,b){return b[0]-a[0];});
  return{count:sizes.length,total:sizes.reduce(function(s,x){return s+x[0];},0),largest:sizes.slice(0,5),issues:issues};
}

/* KİŞİYE AİT SEZON (senkron analizi K6, karar D2, adım S0).
   Ekranlar çalışılan sezonu hep team.setup / team.days / team.weekOverrides'ta okur; öbür sezonlar
   team.seasonData'da "park" edilir (070 → switchTeamSeason). Buluttaki takım belgesindeki activeSeasonId ve
   sezon belgesindeki _active işareti ise ORTAK: eskiden bir antrenörün sezon değiştirmesi herkesin ekranını
   değiştiriyordu. Artık bulut yalnızca "varsayılan sezonu" tutar; her kişi kendi seçtiği sezonu görür:
     okurken  smSeasonView(veri, kişininSeçimi)  → kişinin sezonu yerine konur (yalnızca bu cihazda),
     yazarken smSeasonShared(veri, ortakSezon)   → veri buluttaki varsayılana geri çevrilir, sonra eşlenir.
   İkisi birbirinin tersi olduğu için sezon değiştirmek buluta hiçbir şey yazmaz; o sezonda yapılan düzenleme ise
   kendi belgesine gider (park edilmiş sezonun belgeleri, aktif olanınkilerle aynı yerde: seasons/{id}, sessions).
   Saf: girdiyi değiştirmez; değişiklik yoksa aynı nesneyi döner. */
function smSeasonSwap(t,id){
  if(!smIsObj(t)||id==null||t.activeSeasonId==null||String(id)===String(t.activeSeasonId))return t;
  var sd=smIsObj(t.seasonData)?t.seasonData:null,nx=sd?sd[id]:undefined;
  if(!smIsObj(nx))return t;
  var store={},k;
  for(k in sd)if(k!==String(id))store[k]=sd[k];
  store[t.activeSeasonId]={setup:t.setup,days:t.days||{},weekOverrides:t.weekOverrides||{}};
  var o={};for(k in t)o[k]=t[k];
  o.seasonData=store;o.activeSeasonId=id;o.setup=nx.setup;o.days=nx.days||{};o.weekOverrides=nx.weekOverrides||{};
  return o;
}
function smSeasonMap(data,pick){
  if(!smIsObj(data)||!Array.isArray(data.teams))return data;
  var ch=false,teams=data.teams.map(function(t){
    var want=smIsObj(t)?pick(t):null,nt=want==null?t:smSeasonSwap(t,want);
    if(nt!==t)ch=true;return nt;
  });
  if(!ch)return data;
  var o={};for(var k in data)o[k]=data[k];o.teams=teams;return o;
}
/* sidFor(teamId) → kişinin bu takımda seçtiği sezon (yoksa null). Seçilen sezon artık yoksa ortak kalır. */
function smSeasonView(data,sidFor){return smSeasonMap(data,function(t){return sidFor(t.id);});}
/* shared: { teamId: buluttaki activeSeasonId }. O sezon takımda hâlâ varsa (aktif ya da park) veri ona çevrilir;
   yoksa (bu kişi onu sildi) olduğu gibi kalır ve yeni varsayılan yazılır. */
function smSeasonShared(data,shared){return smSeasonMap(data,function(t){var s=shared&&shared[t.id];return s==null?null:s;});}
/* Buluttan kurulan verideki ortak sezonlar: { teamId: activeSeasonId }. */
function smSeasonOf(data){
  var r={};
  if(smIsObj(data)&&Array.isArray(data.teams))data.teams.forEach(function(t){if(smIsObj(t)&&t.id!=null&&t.activeSeasonId!=null)r[t.id]=t.activeSeasonId;});
  return r;
}
/* ── KAPSAMLI FARK (senkron analizi S2, §5.2b) ──────────────────────────────
   Bir düzenleme hesabın çok küçük bir parçasını değiştirir: tek sporcu, takvimin bir günü, bir kütüphane.
   Ekran verisi değişmez nesnelerle güncellendiği için (değişen kayıt yeni nesne, gerisi aynı nesne) neyin
   değiştiği, önceki ve sonraki veri yalnızca NESNE KİMLİĞİYLE karşılaştırılarak bulunur: smScope. Sonra yalnızca o
   parçanın belgeleri kurulur ve yalnızca onlar karşılaştırılır: smScopeDocs. Sonuç tam eşlemeyle (smToDocs +
   smDiff) aynı olmalıdır; denetleyici bunu bayrak kapalıyken her düzenlemede gölgede sınar.
   Parçalar (birimler) ve belgeleri:
     'r'                       kök belge (state/root)
     'c␁<koleksiyon>'          kütüphane kayıtları (exercises/…)
     't␁<takım>'               takım belgesi ve sezon belgeleri
     'd␁<takım>␁<sezon>␁<gün>'  takım takviminin bir günü ve o günün seansları
     'a␁<takım>␁<sporcu>'      sporcu belgesi, testleri, sakatlıkları, ölçümleri, günlük kovaları, takvimi ve seansları
   Kapsam çıkarılamazsa (takım eklendi/silindi/sırası değişti, bölünemeyen yapı) null döner: tam yol yürür. */
var SM_ATH_COLS={tests:1,injuries:1,measurements:1,logs:1,athleteDays:1,athleteSessions:1};
var SM_US='\u0001';
function smUnitOf(p,doc){
  if(p==='')return 'r';
  var s=p.split('/');
  if(s[0]!=='teams')return 'c'+SM_US+s[0];
  var T=s[1];
  if(s.length===2)return 't'+SM_US+T;
  var c=s[2];
  if(c==='athletes')return 'a'+SM_US+T+SM_US+s[3];
  if(SM_ATH_COLS[c]){if(doc&&doc._a!=null)return 'a'+SM_US+T+SM_US+doc._a;return 't'+SM_US+T;}
  if(c==='days'&&doc&&doc._season!=null&&doc._key!=null)return 'd'+SM_US+T+SM_US+doc._season+SM_US+doc._key;
  if(c==='sessions'&&doc&&doc._season!=null&&doc._date!=null)return 'd'+SM_US+T+SM_US+doc._season+SM_US+doc._date;
  return 't'+SM_US+T;
}
/* NORMALLEŞTİRME YERELDE KALIR (senkron analizi S3b). Ekran = belgelerin normalleştirilmiş hâli. a → b farkının dokunduğu
   birimler (a, b: aynı eşlemeyle kurulmuş belge haritaları) ve bir yazım listesinin yalnızca o birimlere düşen kısmı. */
function smUnitsChanged(a,b){
  var u={};
  smDiff(a,b).forEach(function(x){u[smUnitOf(x.path,b[x.path]||a[x.path])]=1;});
  return u;
}
/* Bağımlı birimler de eklenir (okuyucunun izlediği bağımlılığın yazım tarafı): sporcunun normalleştirilmesi takımın etkin
   takvimine ve şablon temizliği işaretine bağlıdır (070 → migrateTeamAthlete). Bunlar değişince takımın bekleyen yazımı
   olan sporcuları da gider; etkin sezon değişince o sezonların günleri de (park edilen sezon normalleştirilmez: ekranda
   normalleştirilmiş hâliyle kalır, bulutta da öyle olmalı). Aksi hâlde okuyan cihaz eski ayıklamayı geri getirirdi.
   noDep: bağımlı birimler eklenmez (kapsam gölgesinin karşılaştırması: kapsamlı yol gün düzenlemesinde sporcuları kurmaz;
   o nadir durumu — sporcunun bekleyen, takvime bağlı normalleştirmesi — onarım ağı toplar). */
function smKeepUnits(ops,U,a,b,noDep){
  var doc=function(p){return (b&&b[p])||(a&&a[p]);};
  var unit=function(x){return smUnitOf(x.path,doc(x.path));};
  var kept=ops.filter(function(x){return !!U[unit(x)];});
  var dayT={},actS={},any=false,f=function(p,k){return smCanon(a&&a[p]&&a[p][k])!==smCanon(b&&b[p]&&b[p][k]);};
  kept.forEach(function(x){
    var s=x.path.split('/');
    if(s[0]!=='teams')return;
    if(s.length===2){if(f(x.path,'tplIndivAutoCleanup')){dayT[s[1]]=1;any=true;}return;}
    if(s[2]==='days'||s[2]==='sessions'){dayT[s[1]]=1;any=true;return;}
    if(s[2]==='seasons'&&s.length===4){
      if(f(x.path,'_active')){actS[s[1]+'/'+s[3]]=1;dayT[s[1]]=1;any=true;}
      else if(f(x.path,'days')){dayT[s[1]]=1;any=true;}
    }
  });
  if(!any||noDep)return kept;
  var V={},more=false,k;for(k in U)V[k]=U[k];
  ops.forEach(function(x){
    var u=unit(x);
    if(V[u])return;
    var s=x.path.split('/');
    if(s[0]!=='teams'||!dayT[s[1]])return;
    var d=doc(x.path);
    if(u.charAt(0)==='a'||((s[2]==='days'||s[2]==='sessions')&&d&&d._season!=null&&actS[s[1]+'/'+d._season])){V[u]=1;more=true;}
  });
  return more?ops.filter(function(x){return !!V[unit(x)];}):kept;
}
/* BAĞLI BİRİMLER. Bir parçanın ayrı belgelerde mi yoksa üst belgenin içinde mi durduğunu üst belge söyler (kök: _split,
   _hasTeams; takım: _hasAthletes; sezon: _hasDays). Eski biçimli bir hesapta normalleştirme bu temsili de değiştirebilir
   (ör. kimliksiz egzersizler kökün içindeydi, kimlik alınca ayrı belgelere geçer). O zaman üst belge ile alt belgeler
   birlikte yazılmalıdır; yalnızca biri yazılırsa okuyan cihaz parçayı kaybeder ya da eski hâlini görür. smCoupled bunu
   ops içinde arar: var olan bir üst belgenin temsili değişiyorsa ya da bir alt belgenin üstü (yazımdan önceki hâliyle) onu
   ayrı belge olarak tanımıyorsa (ve üst belge aynı yazımda kurulmuyorsa) true. Bu durumda gönderim süzülmez (bir kez). */
function smShapeOf(p,d){
  if(!d)return null;
  if(p===''){var sp=smDec(d._split);return smCanon([Array.isArray(sp)?sp.slice().sort():[],!!d._hasTeams,'teams'in d].concat(SM_WS_COLS.map(function(c){return c in d;})));}
  var s=p.split('/');
  if(s[0]!=='teams')return null;
  if(s.length===2)return smCanon([!!d._hasAthletes,'athletes'in d,!!d._hasSeasonData,'seasonData'in d,'days'in d,'setup'in d]);
  if(s.length===4&&s[2]==='seasons')return smCanon([!!d._hasDays,'days'in d]);
  return null;
}
function smParentOf(p,d){
  if(p==='')return null;
  var s=p.split('/');
  if(s[0]!=='teams'||s.length===2)return '';
  if((s[2]==='days'||s[2]==='sessions')&&d&&d._season!=null)return 'teams/'+s[1]+'/seasons/'+d._season;
  return 'teams/'+s[1];
}
function smDeclares(pd,p,d){
  var s=p.split('/');
  if(s[0]!=='teams'){var sp=smDec(pd._split);return Array.isArray(sp)&&sp.indexOf(s[0])>=0;}
  if(s.length===2)return !!pd._hasTeams;
  var c=s[2];
  if(c==='athletes'||SM_ATH_COLS[c])return !!pd._hasAthletes;
  if((c==='days'||c==='sessions')&&d&&d._season!=null)return !!pd._hasDays;
  return true;
}
function smCoupled(ops,a,b){
  var inOps={};ops.forEach(function(x){inOps[x.path]=1;});
  return ops.some(function(x){
    var p=x.path,d=b[p]||a[p],sa=smShapeOf(p,a[p]);
    if(sa!==null&&b[p]&&sa!==smShapeOf(p,b[p]))return true;
    var par=smParentOf(p,d);
    if(par===null)return false;
    if(!a[par])return !inOps[par];
    return !smDeclares(a[par],p,d);
  });
}
/* Belge haritası → birim dizini: { u: {birim: {yol:1}}, tu: {takım: {birim:1}} }. */
function smOwnIndex(docs){
  var idx={u:{},tu:{}};
  for(var p in docs)smOwnAdd(idx,p,docs[p]);
  return idx;
}
function smOwnAdd(idx,p,doc){
  var k=smUnitOf(p,doc);
  (idx.u[k]||(idx.u[k]={}))[p]=1;
  var c=k.charAt(0);
  if(c==='t'||c==='a'||c==='d'){var T=k.split(SM_US)[1];(idx.tu[T]||(idx.tu[T]={}))[k]=1;}
}
/* Kapsamlı farkın sonucunu dizine işler: düşen birimler silinir, yeni belgeler eklenir. */
function smOwnApply(idx,drop,add){
  drop.forEach(function(k){
    delete idx.u[k];
    var c=k.charAt(0);
    if(c==='t'||c==='a'||c==='d'){var m=idx.tu[k.split(SM_US)[1]];if(m)delete m[k];}
  });
  for(var p in add)smOwnAdd(idx,p,add[p]);
}
function smKeysDiffer(a,b,skip){
  var k;
  for(k in a){if(skip&&skip[k])continue;if(!(k in b)||a[k]!==b[k])return true;}
  for(k in b){if(skip&&skip[k])continue;if(!(k in a))return true;}
  return false;
}
/* Önceki (a) ve sonraki (b) ekran verisi arasında değişen parçalar, yalnızca nesne kimliğiyle:
   { root, rcols, cols, teams: { takım: smTeamScope } } ya da null (kapsam çıkarılamadı). */
function smScope(a,b){
  if(!smIsObj(a)||!smIsObj(b))return null;
  var sc={root:false,rcols:[],cols:[],teams:{}};
  if(a===b)return sc;
  var k,keys={};for(k in a)keys[k]=1;for(k in b)keys[k]=1;
  for(k in keys){
    if(k==='teams'||k==='activeTeamId')continue;
    var ia=k in a,ib=k in b;
    if(ia===ib&&a[k]===b[k])continue;
    var col=SM_WS_COLS.indexOf(k)>=0;
    if(col&&ia&&ib&&smSplittable(a[k])&&smSplittable(b[k]))sc.cols.push(k);
    else{sc.root=true;if(col)sc.rcols.push(k);}
  }
  if(a.teams===b.teams)return sc;
  if(!Array.isArray(a.teams)||!Array.isArray(b.teams)||a.teams.length!==b.teams.length||!smSplittable(a.teams)||!smSplittable(b.teams))return null;
  for(var i=0;i<b.teams.length;i++){
    var ta=a.teams[i],tb=b.teams[i];
    if(ta.id!==tb.id)return null;
    if(ta!==tb)sc.teams[tb.id]=smTeamScope(ta,tb);
  }
  return sc;
}
/* Gün nesneleri değişen günler: { gün: 1 } ya da null (günler bölünemiyor → takımın tamamı). */
function smDaysScope(da,db){
  if(!smDaysSplittable(da)||!smDaysSplittable(db))return null;
  var r={},k;
  for(k in da)if(da[k]!==db[k])r[k]=1;
  for(k in db)if(!(k in da))r[k]=1;
  return r;
}
/* Bir takımda değişen: takımın ve sezonlarının kendi alanları (team), takvim günleri (days: {sezon: {gün:1}}),
   sporcular (aths: sıraları) ya da yapı (full: sezon değişti/eklendi/silindi, sporcu eklendi/silindi/sıra değişti,
   bölünemeyen yapı ya da sporcuların çoğu değişti → takımın tamamı yeniden eşlenir). */
function smTeamScope(ta,tb){
  var r={team:false,days:{},full:false,aths:[],gone:[]};
  var full=function(){r.full=true;r.team=false;r.days={};r.aths=[];r.gone=[];return r;};
  if(ta.activeSeasonId!==tb.activeSeasonId)return full();
  var sid=tb.activeSeasonId!=null?String(tb.activeSeasonId):'_active';
  if(!smValidId(sid))return smKeysDiffer(ta,tb,{athletes:1})?full():smTeamAths(ta,tb,r);
  r.team=smKeysDiffer(ta,tb,{athletes:1,days:1,seasonData:1});
  if(ta.days!==tb.days){
    if(('days'in ta)!==('days'in tb))return full();
    var ds=smDaysScope(ta.days,tb.days);if(!ds)return full();
    if(Object.keys(ds).length)r.days[sid]=ds;
  }
  if(ta.seasonData!==tb.seasonData){
    var A=ta.seasonData,B=tb.seasonData;
    if(!smIsObj(A)||!smIsObj(B)||('seasonData'in ta)!==('seasonData'in tb))return full();
    var k,keys={};for(k in A)keys[k]=1;for(k in B)keys[k]=1;
    for(k in keys){
      var sa=A[k],sb=B[k];
      if(sa===sb)continue;
      if(!smIsObj(sa)||!smIsObj(sb)||!smValidId(k)||k===sid)return full();
      if(smKeysDiffer(sa,sb,{days:1}))r.team=true;
      if(sa.days!==sb.days){
        if(('days'in sa)!==('days'in sb))return full();
        var dk=smDaysScope(sa.days,sb.days);if(!dk)return full();
        if(Object.keys(dk).length)r.days[k]=dk;
      }
    }
  }
  return smTeamAths(ta,tb,r);
}
/* Sporcular kimlikle eşleştirilir: değişen ya da yeni gelen (aths: yeni listedeki sıraları) ve çıkan (gone: kimlikler).
   Sıradaki kayma (_o) smScopeDocs'ta denetlenir. */
function smTeamAths(ta,tb,r){
  var A=ta.athletes,B=tb.athletes;
  r.gone=[];
  if(A===B)return r;
  var full=function(){r.full=true;r.team=false;r.days={};r.aths=[];r.gone=[];return r;};
  if(!Array.isArray(A)||!Array.isArray(B)||!smSplittable(A)||!smSplittable(B))return full();
  var was={},now={};
  A.forEach(function(a){was[a.id]=a;});
  B.forEach(function(b,j){now[b.id]=1;if(was[b.id]!==b)r.aths.push(j);});
  A.forEach(function(a){if(!now[a.id])r.gone.push(a.id);});
  if(B.length>4&&(r.aths.length+r.gone.length)*2>B.length)return full();
  return r;
}
/* Eşlemede bir kaydın ayrı belge olup olmayacağı, kimliğinin takım içinde başka yerde geçmemesine bağlıdır
   (smTeamToDocs → used: seanslar takvimin bütün günlerinde, sporcu kayıtları bütün sporcularda). Kapsamdaki
   parçaların (eski ya da yeni hâlleriyle) bir kimliği kapsam DIŞINDAKİ bir parçada da geçiyorsa, o parçanın
   eşlemesi değişebilir: takımın tamamı yeniden eşlenir. Kapsam içindeki tekrarlar sorun değil: kapsam aynı sırayla
   ve ortak bir `used` ile eşlenir. */
function smAthIds(a,f){
  if(!smIsObj(a))return;
  SM_ATH_SUBS.forEach(function(c){if(Array.isArray(a[c]))a[c].forEach(function(x){if(smIsObj(x)&&x.id!=null)f(c+SM_US+x.id);});});
  if(smIsObj(a.days))for(var dk in a.days){var d=a.days[dk],ses=smIsObj(d)?d.sessions:null;
    if(Array.isArray(ses))ses.forEach(function(x){if(smIsObj(x)&&x.id!=null)f('s'+SM_US+x.id);});}
}
function smAthCollide(ot,t,idxs,gone){
  var mine={},sel={},hit=false,was={};
  ot.athletes.forEach(function(a){was[a.id]=a;});
  var mark=function(k){mine[k]=1;};
  idxs.forEach(function(i){sel[i]=1;var a=t.athletes[i];smAthIds(was[a.id],mark);smAthIds(a,mark);});
  gone.forEach(function(id){smAthIds(was[id],mark);});
  t.athletes.forEach(function(a,j){if(!sel[j]&&!hit)smAthIds(a,function(k){if(mine[k])hit=true;});});
  return hit;
}
/* Takımın takvimleri: [[sezon, günler]] — çalışılan sezon ve park edilmiş sezonlar. */
function smTeamCals(t){
  var r=[],sid=t.activeSeasonId!=null?String(t.activeSeasonId):'_active';
  if(smIsObj(t.days))r.push([sid,t.days]);
  if(smIsObj(t.seasonData))for(var k in t.seasonData){var sl=t.seasonData[k];if(k!==sid&&smIsObj(sl)&&smIsObj(sl.days))r.push([k,sl.days]);}
  return r;
}
function smDayCollide(ot,t,dsel){
  var mine={},hit=false;
  var ses=function(day,f){var s=smIsObj(day)?day.sessions:null;if(Array.isArray(s))s.forEach(function(x){if(smIsObj(x)&&x.id!=null)f(x.id);});};
  [ot,t].forEach(function(tt){smTeamCals(tt).forEach(function(e){var sel=dsel[e[0]];if(sel)for(var dk in sel)ses(e[1][dk],function(id){mine[id]=1;});});});
  smTeamCals(t).forEach(function(e){var sel=dsel[e[0]]||{};for(var dk in e[1])if(!sel[dk]&&!hit)ses(e[1][dk],function(id){if(mine[id])hit=true;});});
  return hit;
}
/* Kapsamlı eşleme ve fark. pd: buluta gidecek veri (prep edilmiş, sonraki); prev: önceki belgeler (tam);
   sc: smScope(old, ham sonraki); old: önceki ham veri (prep sporculara dokunmaz; sezonu değişen takım tam eşlenir);
   idx: smOwnIndex(prev). Döner: { ops, next: tam belge haritası (prev'in kapsam dışı belgeleri aynen), drop: düşen
   birimler, add: kapsamdaki yeni belgeler } ya da null (kapsam güvenle sınırlanamadı → tam yol).
   Saf: prev ve idx'i değiştirmez. */
function smScopeDocs(pd,prev,sc,old,idx){
  if(!sc||!prev||!idx||!smIsObj(pd))return null;
  var ctx=smCtx(prev,null),units=[];
  var hasTeams='teams'in pd&&smSplittable(pd.teams);
  if(sc.root||sc.cols.length){
    var split=[];
    SM_WS_COLS.forEach(function(c){
      if(sc.cols.indexOf(c)>=0||sc.rcols.indexOf(c)>=0){units.push('c'+SM_US+c);if(smColToDocs(pd,c,ctx))split.push(c);}
      else if(c in pd&&smSplittable(pd[c]))split.push(c);
    });
    if(sc.root){units.push('r');smRootToDocs(pd,ctx,split,hasTeams);}
  }
  var tids=Object.keys(sc.teams);
  if(tids.length){
    if(!hasTeams||!old||!Array.isArray(old.teams)||old.teams.length!==pd.teams.length)return null;
    var to=smTeamsOrder(pd,prev);
    for(var i=0;i<pd.teams.length;i++){
      var t=pd.teams[i],ts=sc.teams[t.id];
      if(!ts)continue;
      var ot=old.teams[i];
      if(!ot||ot.id!==t.id)return null;
      var base='teams/'+t.id,T=SM_US+t.id,dsel=ts.days,hasDays=Object.keys(dsel).length>0;
      var aths=ts.aths.slice(),ao=null;
      /* Etkin sezon ya da şablon temizliği işareti değişince sporcuların ve sezon günlerinin normalleştirilmesi de değişir
         (bkz. smKeepUnits): kapsam bunu kurmaz, tam yol kurar. */
      if(ts.team&&(smCanon(ot.activeSeasonId)!==smCanon(t.activeSeasonId)||!!ot.tplIndivAutoCleanup!==!!t.tplIndivAutoCleanup))return null;
      if(!ts.full&&(aths.length||ts.gone.length)){
        /* Sıra: bir sporcu eklenince/çıkınca öbürlerinin _o'su çoğunlukla aynı kalır; kayan olursa o da kapsama girer. */
        var ab=base+'/athletes/';
        ao=smOrder(t.athletes.map(function(a){return a.id;}),smPrevO(prev,t.athletes.map(function(a){return [a.id,ab+a.id];})));
        var inS={};aths.forEach(function(j){inS[j]=1;});
        t.athletes.forEach(function(a,j){if(!inS[j]){var d=prev[ab+a.id];if(!d||d._o!==ao[j])aths.push(j);}});
        aths.sort(function(x,y){return x-y;});
      }
      var full=ts.full||(t.athletes&&t.athletes.length>4&&(aths.length+ts.gone.length)*2>t.athletes.length)
        ||((aths.length||ts.gone.length)&&smAthCollide(ot,t,aths,ts.gone))||(hasDays&&smDayCollide(ot,t,dsel));
      if(full){
        units.push('t'+T);
        Object.keys(idx.tu[t.id]||{}).forEach(function(k){if(k!=='t'+T)units.push(k);});
        smTeamToDocs(t,base,to[i],ctx);
        continue;
      }
      if(ts.team||hasDays){
        if(ts.team)units.push('t'+T);
        for(var sn in dsel)for(var dk in dsel[sn])units.push('d'+T+SM_US+sn+SM_US+dk);
        smTeamToDocs(t,base,to[i],ctx,{noAth:true,noHead:!ts.team,days:dsel});
      }
      ts.gone.forEach(function(id){units.push('a'+T+SM_US+id);});
      if(aths.length){
        var used=smUsedNew();
        aths.forEach(function(ai){
          var a=t.athletes[ai];
          units.push('a'+T+SM_US+a.id);
          smAthleteToDocs(a,base,ao[ai],used,ctx);
        });
      }
    }
  }
  var add=ctx.out,owned={},prevSub={},p;
  units.forEach(function(k){var m=idx.u[k];if(m)for(var q in m)owned[q]=1;});
  for(p in owned){if(!(p in prev))return null;prevSub[p]=prev[p];}           // dizin bu belgelere ait değil
  for(p in add)if(p in prev&&!owned[p])return null;                          // kapsam dışı bir birimin belgesine yazardı
  var next={};
  for(p in prev)if(!owned[p])next[p]=prev[p];
  for(p in add)next[p]=add[p];
  return{ops:smDiff(prevSub,add),next:next,drop:units,add:add};
}
function smUsedNew(){return{sessions:{},athleteSessions:{},tests:{},injuries:{},measurements:{}};}
/* ── TOPLU SİLME SİGORTASI (senkron analizi K2, §5.2d) ───────────────────────
   Bir gönderim, üst kaydı hâlâ duran SM_DEL_GUARD ya da daha fazla ana kaydı birden siliyorsa (bir ekran hatası bir
   listeyi kısaltmış olabilir) denetleyici gönderimi tutar ve kişiye sorar. Ana kayıt: takım, sporcu, takım/sporcu
   seansı, test, sakatlık, ölçüm, kütüphane kaydı. Üst kaydıyla birlikte silinen sayılmaz: takım silinince içindeki her
   şey, sporcu silinince testleri ve seansları, sezon silinince seansları. */
var SM_DEL_GUARD=10;
var SM_DEL_PRIMARY={athletes:1,sessions:1,athleteSessions:1,tests:1,injuries:1,measurements:1};
function smDelGuard(ops,prev,next){
  var n=0,sample=[];
  var hit=function(p){n++;if(sample.length<5)sample.push(p);};
  ops.forEach(function(op){
    if(op.op!=='delete')return;
    var p=op.path,s=p.split('/'),d=prev&&prev[p];
    if(s[0]!=='teams'){if(s.length===2&&SM_WS_COLS.indexOf(s[0])>=0)hit(p);return;}
    var T='teams/'+s[1];
    if(s.length===2){hit(p);return;}
    if(!(T in next))return;
    var c=s[2];
    if(!SM_DEL_PRIMARY[c])return;
    if(c==='athletes'){hit(p);return;}
    if(c==='sessions'){if(d&&d._season!=null&&!((T+'/seasons/'+d._season)in next))return;hit(p);return;}
    if(d&&d._a!=null&&!((T+'/athletes/'+d._a)in next))return;
    hit(p);
  });
  return{n:n,sample:sample};
}
/* ── ARTIMLI OKUMA (senkron analizi S3, §5.3) ──────────────────────────────────
   Buluttan bir değişiklik gelince bütün veriyi belgelerden kurmak (smFromDocs + migrate) hesap kadar iş: büyük hesapta
   yüzlerce ms. Burada yalnızca değişen belgelerin BİRİMLERİ (smUnitOf: kök, kütüphane, takım başı, takvim günü, sporcu)
   belgelerden kurulur, normalleştirilir ve EKRANDAKİ veriye (base: buluta gidecek hâli, prep) yamanır; geri kalan her şey
   aynı nesne kalır. Sonuç tam kurulumla (normalleştirilmiş smFromDocs) aynı olmalıdır; denetleyici bunu bayrak
   kapalıyken her olayda gölgede sınar.
   mig: normalleştirme parçaları (uygulamada 070 → migrate'in parçaları; testte kimlik):
     root(kök, bitmiş)  col(ad, dizi)  head(takım)  day(takım, gün, gün nesnesi)  ath(sporcu, takım, günler, temizle)
     team(takım)  clean(ham takım) → bool  compact(dal)  (bkz. smMigId)
   Bir şey güvenle yamanamıyorsa (takım eklendi/silindi/sırası değişti, kökün yapısı değişti…) null: tam yol yürür. */
/* Kimlik normalleştirmesi (testler ve normalleştirmesiz kullanım): okunan ham veri olduğu gibi. */
var smMigId={root:function(r){return r;},col:function(c,a){return a;},head:function(t){return t;},day:function(tid,k,d){return d;},
  ath:function(a){return a;},team:function(t){return t;},clean:function(){return false;},compact:function(){}};
/* İçerik eşitliği (smCanon ile aynı anlam: tanımsız alan yok sayılır, dizideki tanımsız null), ama aynı nesneye
   rastlayınca inmeden: yamada değişmeyen dallar aynı nesne olduğundan karşılaştırma değişenle orantılıdır. */
function smEqId(a,b){
  if(a===b)return true;
  if(Array.isArray(a)){
    if(!Array.isArray(b)||a.length!==b.length)return false;
    for(var i=0;i<a.length;i++){var x=a[i]===undefined?null:a[i],y=b[i]===undefined?null:b[i];if(!smEqId(x,y))return false;}
    return true;
  }
  if(a&&typeof a==='object'){
    if(!b||typeof b!=='object'||Array.isArray(b))return false;
    var n=0,k;
    for(k in a){if(a[k]===undefined)continue;if(b[k]===undefined||!smEqId(a[k],b[k]))return false;n++;}
    for(k in b)if(b[k]!==undefined)n--;
    return n===0;
  }
  if(typeof a==='number'&&typeof b==='number')return JSON.stringify(a)===JSON.stringify(b);
  return false;
}
/* İlk farklı yol (gölge uyuşmazlığının tanısı için; yalnızca fark bulunduğunda çağrılır). */
function smWhere(a,b,p){
  p=p||'';
  if(smEqId(a,b))return '';
  if(!smIsObj(a)&&!Array.isArray(a)||!smIsObj(b)&&!Array.isArray(b))return p||'/';
  var k,keys={};for(k in a)keys[k]=1;for(k in b)keys[k]=1;
  for(k in keys){var w=smWhere(a[k],b[k],p+'/'+k);if(w)return w;}
  return p||'/';
}
/* Okuma dizini: { u: {birim: {yol:1}}, tu: {takım: {birim: yol sayısı}}, adk: {takım: {gün: {sporcu: n}}} (sporcu takvim
   günleri), inl: {takım: {sporcu:1}} (takvimi sporcu belgesinin içinde duran sporcular), ath: {takım: {sporcu:1}} }. */
function smReadIdx(docs){var idx={u:{},tu:{},adk:{},inl:{},ath:{}};for(var p in docs)smReadIdxAdd(idx,p,docs[p]);return idx;}
function smReadIdxAdd(idx,p,doc){smReadIdxEdit(idx,p,doc,1);}
function smReadIdxDel(idx,p,doc){smReadIdxEdit(idx,p,doc,-1);}
function smReadIdxEdit(idx,p,doc,d){
  var k=smUnitOf(p,doc),m=idx.u[k];
  if(d>0)(m||(m=idx.u[k]={}))[p]=1;else if(m){delete m[p];for(var q in m){m=null;break;}if(m)delete idx.u[k];}
  var s=p.split('/');
  if(s[0]!=='teams'||s.length<2)return;
  var T=s[1],tu=idx.tu[T]||(idx.tu[T]={});
  tu[k]=(tu[k]||0)+d;if(tu[k]<=0)delete tu[k];
  var bump=function(o,key){o[key]=(o[key]||0)+d;if(o[key]<=0)delete o[key];};
  if(s.length===4&&s[2]==='athletes'){
    bump(idx.ath[T]||(idx.ath[T]={}),s[3]);
    if(smIsObj(doc)&&'days'in doc&&!doc._hasDays)bump(idx.inl[T]||(idx.inl[T]={}),s[3]);
  }
  if(s.length===4&&s[2]==='athleteDays'&&smIsObj(doc)&&doc._a!=null&&doc._key!=null){
    var a=idx.adk[T]||(idx.adk[T]={}),g=a[doc._key]||(a[doc._key]={});
    bump(g,String(doc._a));
  }
}
/* Takımın yapısı (bu değişirse takımın tamamı yeniden kurulur): sezonlar, hangisinin çalışıldığı, günlerin ve sporcuların
   ayrı belgede olup olmadığı, şablon temizliği. paths: takımın başına ait yollar (takım ve sezon belgeleri). */
function smTeamSig(docs,T,paths,mig){
  var td=docs['teams/'+T];if(!td)return null;
  var se=[],pre='teams/'+T+'/seasons/';
  paths.forEach(function(p){var d=docs[p];if(d&&p.indexOf(pre)===0)se.push([p.slice(pre.length),!!d._active,!!d._hasDays,'days'in d]);});
  se.sort(function(x,y){return x[0]<y[0]?-1:x[0]>y[0]?1:0;});
  return smCanon([td.activeSeasonId,!!td._hasAthletes,!!td._hasSeasonData,smIsObj(td._seasonDataRaw)?Object.keys(td._seasonDataRaw).sort():null,
    'setup'in td,'days'in td,!!mig.clean(smDec(td)),se]);
}
/* base: ekrandaki verinin buluta gidecek hâli (prep; activeTeamId yok); prev/docs: önceki ve şimdiki belgeler; trig: yeniden
   kurulacak belgelerin yolları (değişen ya da onayı gelen); idx: docs'a göre güncel okuma dizini. Döner: yamanmış veri, base'in
   aynısı (hiçbir şey değişmedi) ya da null (tam yol). Saf: base'i, belgeleri ve dizini değiştirmez. */
function smReadInc(base,prev,docs,trig,idx,mig){
  if(!smIsObj(base)||!idx||!docs||!docs['']||!Array.isArray(base.teams))return null;
  mig=mig||smMigId;
  var D=function(p){return smDec(docs[p]);};
  var root=docs[''];
  if(!root._hasTeams)return null;
  var pr=prev&&prev[''];
  var splitOf=function(r){var x=smDec(r._split);return Array.isArray(x)?x:[];};
  var split=splitOf(root),isSplit={};split.forEach(function(c){isSplit[c]=1;});
  if(pr&&pr!==root&&(!pr._hasTeams||smCanon(splitOf(pr))!==smCanon(split)))return null;   // kökün yapısı değişti
  // değişen birimler (belgenin eski ve yeni hâline göre)
  var U={r:false,cols:{},teams:{}},headPaths={};
  var team=function(T){return U.teams[T]||(U.teams[T]={head:false,days:{},aths:{}});};
  var mark=function(p,doc){
    var k=smUnitOf(p,doc),s=k.split(SM_US),c=s[0];
    if(c==='r')U.r=true;
    else if(c==='c')U.cols[s[1]]=1;
    else if(c==='t'){team(s[1]).head=true;(headPaths[s[1]]||(headPaths[s[1]]={}))[p]=1;}
    else if(c==='d'){var dd=team(s[1]).days;(dd[s[2]]||(dd[s[2]]={}))[s[3]]=1;}
    else if(c==='a')team(s[1]).aths[s[2]]=1;
  };
  for(var i=0;i<trig.length;i++){var p=trig[i];if(prev&&prev[p]!==undefined)mark(p,prev[p]);if(docs[p]!==undefined)mark(p,docs[p]);}
  var out=null,o=function(){if(!out){out={};for(var k in base)out[k]=base[k];}return out;};
  // kök alanları (bölünmemiş koleksiyonlar dahil)
  if(U.r){
    var raw=smOmit(D(''),['schemaVersion','_fmt','_split','_hasTeams']);
    var rr=mig.root(raw,isSplit)||raw;
    var keys={},k;for(k in rr)keys[k]=1;for(k in base)if(k!=='teams'&&!isSplit[k])keys[k]=1;
    for(k in keys){
      if(k==='teams'||isSplit[k])continue;
      if(!(k in rr)){if(k in base)delete o()[k];continue;}
      if(!smEqId(base[k],rr[k]))o()[k]=rr[k];
    }
  }
  // kütüphane koleksiyonları
  for(var c in U.cols){
    if(!isSplit[c])continue;
    var list=[],m=idx.u['c'+SM_US+c]||{};
    for(var q in m)list.push({o:docs[q]._o||0,k:q.slice(c.length+1),p:q});
    list.sort(smByOrder);
    var arr=mig.col(c,list.map(function(e){return smOmit(D(e.p),['_o']);}))||[];
    if(!smEqId(base[c],arr))o()[c]=arr;
  }
  // takımlar
  var tids=Object.keys(U.teams);
  if(tids.length){
    var bt=base.teams,at={};
    bt.forEach(function(t,j){if(smIsObj(t))at[t.id]=j;});
    var anyHead=false;
    for(var ti=0;ti<tids.length;ti++){
      var T=tids[ti];
      if(!(T in at)){if(docs['teams/'+T])return null;delete U.teams[T];continue;}   // yeni takım → tam yol; takımsız artık belge → yok sayılır
      if(!docs['teams/'+T])return null;                                          // takım silindi → tam yol
      if(U.teams[T].head)anyHead=true;
    }
    if(anyHead){   // takımların sırası (_o) değişmediyse
      var ord=bt.map(function(t){return{o:docs['teams/'+t.id]?(docs['teams/'+t.id]._o||0):0,k:t.id};}).sort(smByOrder);
      for(var oi=0;oi<ord.length;oi++)if(ord[oi].k!==bt[oi].id)return null;
    }
    var nt=null;
    for(var tj=0;tj<tids.length;tj++){
      var TT=tids[tj];if(!U.teams[TT])continue;
      var r=smReadTeam(bt[at[TT]],TT,U.teams[TT],headPaths[TT]||{},prev,docs,idx,mig,D);
      if(r===null)return null;
      if(r!==bt[at[TT]]){if(!nt)nt=bt.slice();nt[at[TT]]=r;}
    }
    if(nt)o().teams=nt;
  }
  return out||base;
}
/* Bir takımın yaması: tb ekrandaki (buluta gidecek) takım; u: {head, days: {sezon: {gün:1}}, aths: {sporcu:1}}. */
function smReadTeam(tb,T,u,hp,prev,docs,idx,mig,D){
  var base='teams/'+T,units=idx.tu[T]||{};
  var td=D(base);
  var paths=function(k){return Object.keys(idx.u[k]||{});};
  var headList=paths('t'+SM_US+T);
  /* Yapı değiştiyse ya da yamaya elverişli değilse takımın tamamı (yalnızca bu takımın belgelerinden) kurulur. */
  var full=!td._hasAthletes||!smIsObj(tb)||!Array.isArray(tb.athletes);
  var seasons=[],act=null;
  headList.forEach(function(p){if(p.indexOf(base+'/seasons/')===0){var e={id:p.slice(base.length+9),doc:D(p)};seasons.push(e);if(e.doc._active){if(act)full=true;act=e;}}});
  if(!act||!smValidId(act.id)||String(td.activeSeasonId)!==act.id||!act.doc._hasDays||'days'in act.doc)full=true;
  if(!full&&u.head){
    var hl=headList.concat(Object.keys(hp).filter(function(p){return headList.indexOf(p)<0;}));
    if(smTeamSig(prev,T,hl,mig)!==smTeamSig(docs,T,hl,mig))full=true;
  }
  if(full){
    var cols={};
    for(var k in units)paths(k).forEach(function(p){var i=p.lastIndexOf('/');(cols[p.slice(0,i)]||(cols[p.slice(0,i)]=[])).push({id:p.slice(i+1),doc:D(p)});});
    var col=function(c){return cols[c]||[];};
    var sorted=function(list){return list.map(function(e){return{o:e.doc._o||0,k:e.id,e:e};}).sort(smByOrder).map(function(x){return x.e;});};
    var ft=mig.team(smTeamFromDocs(T,base,td,col,sorted));
    mig.compact(ft);
    return smEqId(tb,ft)?tb:ft;
  }
  var A=act.id,clean=!!mig.clean(td);
  var sdr=smIsObj(td._seasonDataRaw)?td._seasonDataRaw:{};
  var t=tb,own=false,w=function(){if(!own){var c={};for(var k in t)c[k]=t[k];t=c;own=true;}return t;};
  // takımın kendi alanları ve sezon belgeleri: günler ve sporcular ekrandakinden (yapı aynı → normalleştirmeleri değişmez)
  if(u.head){
    var h=smTeamBuild(td,seasons,function(sid){return sid===A?tb.days:(smIsObj(tb.seasonData)&&smIsObj(tb.seasonData[sid])?tb.seasonData[sid].days:undefined);},function(){return tb.athletes;});
    h=mig.head(h)||h;
    for(var hk in h){
      if(hk==='days'||hk==='athletes')continue;
      if(hk==='seasonData'&&smIsObj(h.seasonData)){for(var sk in h.seasonData){var sl=h.seasonData[sk];if(smIsObj(sl))for(var fk in sl)if(fk!=='days'||!(smIsObj(tb.seasonData)&&smIsObj(tb.seasonData[sk])&&sl.days===tb.seasonData[sk].days))mig.compact(sl[fk]);}continue;}
      mig.compact(h[hk]);
    }
    if(!smEqId(tb,h)){t=h;own=true;}
  }
  // takvim günleri
  var dep={},dayCh=false;
  for(var sid in u.days){
    if(sid!==A&&(sdr[sid]!==undefined))continue;
    var sdoc=null;seasons.forEach(function(e){if(e.id===sid)sdoc=e.doc;});
    if(!sdoc||!sdoc._hasDays)continue;
    var isA=sid===A,cur=isA?t.days:(smIsObj(t.seasonData)&&smIsObj(t.seasonData[sid])?t.seasonData[sid].days:null);
    if(!smIsObj(cur))return null;
    var nd=null;
    for(var dk in u.days[sid]){
      var dd=null,ses=[];
      paths('d'+SM_US+T+SM_US+sid+SM_US+dk).forEach(function(p){
        var doc=docs[p],s=p.split('/');
        if(s[2]==='days'&&doc._season===sid&&doc._key===dk)dd={id:s[3],doc:D(p)};
        else if(s[2]==='sessions'&&doc._season===sid&&doc._date===dk)ses.push({o:doc._o||0,k:s[3],e:{id:s[3],doc:D(p)}});
      });
      var val;
      if(dd){
        ses.sort(smByOrder);
        val=smDayBuild(dd.doc,ses.map(function(x){return x.e.doc;}));
        if(isA)val=mig.day(T,dk,val)||val;
        mig.compact(val);
      }
      var had=dk in cur;
      if(!dd&&!had)continue;
      if(dd&&had&&smEqId(cur[dk],val))continue;
      if(!nd){nd={};for(var x in cur)nd[x]=cur[x];}
      if(dd)nd[dk]=val;else delete nd[dk];
      if(isA){dayCh=true;dep[dk]=1;}
    }
    if(!nd)continue;
    if(isA)w().days=nd;
    else{var sd={};for(var y in t.seasonData)sd[y]=t.seasonData[y];var ns={};for(var z in sd[sid])ns[z]=sd[sid][z];ns.days=nd;sd[sid]=ns;w().seasonData=sd;}
  }
  // sporcular: değişenler + takvim günü değişen günlerde kendi takvimi olanlar (takımın seansına bağlı kopyalar)
  var aths={},ax;
  for(ax in u.aths)aths[ax]=1;
  if(dayCh){
    var adk=idx.adk[T]||{};
    for(var dd2 in dep)for(ax in (adk[dd2]||{}))aths[ax]=1;
    for(ax in (idx.inl[T]||{}))aths[ax]=1;
  }
  var aid=Object.keys(aths);
  if(aid.length){
    var byId={};t.athletes.forEach(function(a){if(smIsObj(a))byId[a.id]=a;});
    var rebuilt={},ach=false;
    aid.forEach(function(id){
      var ap=base+'/athletes/'+id;
      if(!docs[ap])return;
      var subs={},logs=[],dD=[],dS=[];
      paths('a'+SM_US+T+SM_US+id).forEach(function(p){
        if(p===ap)return;
        var s=p.split('/'),c=s[2],e={id:s[3],doc:D(p)};
        if(c==='logs')logs.push(e);
        else if(c==='athleteDays')dD.push(e);
        else if(c==='athleteSessions')dS.push(e);
        else if(SM_ATH_SUBS.indexOf(c)>=0)(subs[c]||(subs[c]=[])).push(e);
      });
      var srt=function(l){return l.map(function(e){return{o:e.doc._o||0,k:e.id,e:e};}).sort(smByOrder).map(function(x){return x.e;});};
      var a=smAthBuild(D(ap),function(c){return srt(subs[c]||[]);},logs,function(){return smDaysBuild(dD,srt(dS));});
      a=mig.ath(a,T,t.days,clean)||a;
      mig.compact(a);
      rebuilt[id]=byId[id]&&smEqId(byId[id],a)?byId[id]:a;
    });
    var ord=[];
    for(ax in (idx.ath[T]||{}))ord.push({o:docs[base+'/athletes/'+ax]._o||0,k:ax});
    ord.sort(smByOrder);
    var na=ord.map(function(e){return e.k in rebuilt?rebuilt[e.k]:byId[e.k];});
    if(na.some(function(a){return a===undefined;}))return null;   // ekranda olmayan bir sporcu kurulmadı
    if(na.length!==t.athletes.length)ach=true;
    else for(var ai=0;ai<na.length;ai++)if(na[ai]!==t.athletes[ai]){ach=true;break;}
    if(ach)w().athletes=na;
  }
  return t;
}
/* Okuyucu: belge haritasının son hâlini ve okuma dizinini tutar. read(base, docs, trig) bir yama (ya da null) döner;
   sync(docs) yalnızca durumu ilerletir (tam yol yürüdüğünde). trig verilmezse değişen bütün belgeler. */
function smReader(mig){
  var prev=null,idx=null;
  var move=function(docs){
    var ch=[],p;
    if(!idx){idx=smReadIdx(docs);prev=docs;return null;}
    for(p in prev)if(docs[p]!==prev[p]){ch.push(p);smReadIdxDel(idx,p,prev[p]);if(docs[p]!==undefined)smReadIdxAdd(idx,p,docs[p]);}
    for(p in docs)if(!(p in prev)){ch.push(p);smReadIdxAdd(idx,p,docs[p]);}
    return ch;
  };
  return{
    sync:function(docs){if(prev!==docs){move(docs);prev=docs;}},
    read:function(base,docs,trig){
      var p0=prev,ch=move(docs);
      prev=docs;
      if(!ch)return null;
      return smReadInc(base,p0,docs,trig||ch,idx,mig);
    },
    reset:function(){prev=null;idx=null;},
  };
}
/* </store-map> */

/* <store-io> — Firestore bağlantısı. rules-test/test/store-io.test.js bu bölümü emulator'de, gerçek
   Firestore'a karşı iki ayrı istemciyle (iki cihaz gibi) çalıştırır. Yalnızca düz JavaScript.
   fs: firebase.firestore() (compat), K: { FieldPath, FieldValue, uid } — uygulama ve test kendi
   firebase ad alanından verir. wsPath: 'workspaces/<ws>'. */
var SM_META=['_at','_by'];         // yazarken eklenir, okurken atılır (fark hesabına girmez)
var SM_BATCH=400;

/* Eşlemedeki '' (verinin üst düzey alanları) çalışma alanı belgesinin kendisine DEĞİL,
   state/root'a yazılır: workspaces/{ws} yalnızca kimlik bilgisini (name, ownerUid…) taşır ve
   kurallar sahipliğin değiştirilmesine izin vermez. */
var SM_ROOT='state/root';
function smRef(fs,wsPath,rel){return fs.doc(wsPath+'/'+(rel===''?SM_ROOT:rel));}
/* ── ÇÖP KUTUSU (yumuşak silme, senkron analizi S4 §5.4, K7) ─────────────────
   Çöpteki belge `_delG` taşır (grup kimliği; `_del` sunucu zamanıdır, yazım onaylanana kadar null okunur — işaret olarak
   `_delG` kullanılır). Okuyan HER cihaz (bayrak kapalı olsa da) böyle bir belgeyi yokmuş gibi okur; çöp kutusu ekranı onları
   gruplar hâlinde gösterir. 30 günü geçenleri sunucu siler (functions/trash.js → purgeTrash). */
var SM_DEL_KEYS=['_del','_delBy','_delG'];
var SM_TRASH_DAYS=30;
function smGid(){return Date.now().toString(36)+Math.random().toString(36).slice(2,8);}
function smIsDel(d){return !!(d&&d._delG!=null);}
/* İçerik taşımayan çöp belgesi (yalnızca silme ve damga alanları): başka cihazın önceden kaldırdığı belgeye düşen yumuşak silme
   böyle bir koçan bırakır. Geri alınmaz, kaldırılır (boş belge ekrana bozuk kayıt olarak dönerdi). */
function smTrashStub(d){for(var k in d)if(SM_META.indexOf(k)<0&&SM_DEL_KEYS.indexOf(k)<0)return false;return true;}
var SM_TRASH_RANK={team:0,athletes:1,seasons:2,sessions:3,tests:4,injuries:4,measurements:4,athleteSessions:5,athleteDays:6,logs:6,days:7};
function smTrashKind(p){var s=p.split('/');if(s[0]!=='teams')return s[0];return s.length===2?'team':s[2];}
/* trash verilirse takımın adı çöpteki etkin sezon belgesinden okunur (takım adı sezonun setup'ında durur). */
function smTrashLabel(p,d,trash){
  var v=d&&(d.name||d.title||d.teamName||(d.setup&&d.setup.teamName)||d.label||d.date||d._date||d._key);
  if(v==null&&trash&&/^teams\/[^/]+$/.test(p)){
    var pre=p+'/seasons/';
    for(var q in trash){var s=trash[q];if(q.indexOf(pre)===0&&s&&s._active&&s.setup&&s.setup.teamName){v=s.setup.teamName;break;}}
  }
  return typeof v==='string'||typeof v==='number'?String(v):p.split('/').pop();
}
function smMillis(v){return v&&typeof v.toMillis==='function'?v.toMillis():(typeof v==='number'?v:(v instanceof Date?v.getTime():null));}
/* trash: yol → ham belge (smListen). Gruplar, en yeni silme önce: { g, at (ms | null: onay bekliyor), by, n, items:[{path,kind,label}] }
   items önemine göre sıralı (takım, sporcu, sezon…); koçanlar sayılmaz. */
function smTrashGroups(trash){
  var G={},out=[];
  Object.keys(trash||{}).forEach(function(p){
    var d=trash[p],g=d._delG;if(g==null)return;
    var x=G[g]||(G[g]={g:g,at:null,by:d._delBy||null,n:0,items:[],paths:[]});
    x.paths.push(p);
    var t=smMillis(d._del);if(t!=null&&(x.at==null||t<x.at))x.at=t;
    if(smTrashStub(d))return;
    x.n++;x.items.push({path:p,kind:smTrashKind(p),label:smTrashLabel(p,d,trash)});
  });
  for(var g in G){
    var x=G[g];
    x.items.sort(function(a,b){var ra=SM_TRASH_RANK[a.kind],rb=SM_TRASH_RANK[b.kind];ra=ra==null?8:ra;rb=rb==null?8:rb;return ra-rb||(a.path<b.path?-1:a.path>b.path?1:0);});
    out.push(x);
  }
  out.sort(function(a,b){if(a.at==null)return b.at==null?0:-1;if(b.at==null)return 1;return b.at-a.at;});
  return out;
}

/* Yazım listesini Firestore'a uygular. Toplu yazım (batch) atomiktir: içindeki bir update var
   olmayan belgeye düşerse (başka cihaz silmiş) bütün paket reddedilir. O zaman paketin işlemleri
   tek tek yeniden denenir; yalnızca düşen update'ler `failed`'a yazılır, gerisi kalır.
   Yetki ya da ağ hatası olduğu gibi yukarı çıkar (çağıran yeniden dener / kullanıcıya söyler). */
/* opts.noRetry (pipeWrite): paket "silinmiş belgeye düzenleme" ile reddedilirse işlemler tek tek ESKİ
   değerleriyle yeniden denenmez — arkasından daha yeni bir yazım çoktan gitmiş olabilir, eski değer onu ezerdi.
   Reddedilen paket ve sonrası `retry` olarak döner; çağıran (denetleyici) o yolları EN GÜNCEL hâlden yeniden yazar. */
/* opts.soft (softDel, senkron analizi S4 §5.4): silme belgeyi kaldırmaz, çöpe atar — `_del` (sunucu zamanı), `_delBy`, `_delG`
   (bu çağrının silme grubu: birlikte silinenler birlikte geri alınır) birleştirilerek yazılır. Belge durduğu için ona düşen
   düzenleme (başka cihaz) reddedilmez, çöpteki kayda işlenir; geri alınınca son hâliyle döner. */
async function smWrite(fs,wsPath,ops,K,opts){
  var meta=function(){var m={_at:K.FieldValue.serverTimestamp()};if(K.uid)m._by=K.uid;return m;};
  var soft=!!(opts&&opts.soft),g=soft?smGid():null;
  var one=function(b,op){
    var ref=smRef(fs,wsPath,op.path);
    /* Yeni belge (bu cihaz onu yok biliyor). opts.inTrash verilince (denetleyici) birleştirerek yazılır: deterministik kimlikli
       belgeyi (sporcunun ay kovası, takvim günü) iki cihaz aynı anda ilk kez yazarsa ikincisi birincinin girdilerini
       silmesin (senkron S6: çevrimdışı cihazın wellness kovası öbürününkini eziyordu). Bu cihazın çöpte bildiği belge düz
       yazılır: çöpteki eski içerik (ör. boşaltılmış ayın girdileri) yeni belgeye karışıp geri gelmesin. */
    if(op.op==='set'){var mg=!!(opts&&opts.inTrash)&&!opts.inTrash(op.path);var sd=Object.assign({},op.data,meta());if(mg)b.set(ref,sd,{merge:true});else b.set(ref,sd);}
    else if(op.op==='delete'){
      if(soft){var m=meta();m._del=K.FieldValue.serverTimestamp();m._delG=g;if(K.uid)m._delBy=K.uid;b.set(ref,m,{merge:true});}
      else b.delete(ref);
    }
    else{
      var args=[];
      op.fields.forEach(function(f){args.push(new (Function.prototype.bind.apply(K.FieldPath,[null].concat(f.path)))(),f.del?K.FieldValue.delete():f.value);});
      var m=meta();Object.keys(m).forEach(function(k){args.push(k,m[k]);});
      b.update.apply(b,[ref].concat(args));
    }
  };
  var failed=[],written=0;
  /* Ardışık gönderimde (noRetry) paketlerin HEPSİ aynı anda Firestore'a verilir: Firestore onları sırasıyla işler ve cihazın
     deposuna yazar. Sonraki paket öncekinin SUNUCU onayını bekleseydi, çevrimdışı yapılan büyük bir değişikliğin (400+ kayıt)
     kalanı yalnızca bellekte durur, uygulama kapanınca kaybolurdu. Reddedilen paketin işlemleri `retry` olarak döner. */
  if(opts&&opts.noRetry&&ops.length>SM_BATCH){
    var parts=[];
    for(var pi=0;pi<ops.length;pi+=SM_BATCH)parts.push(ops.slice(pi,pi+SM_BATCH));
    var res=await Promise.all(parts.map(function(c){
      var pb=fs.batch();c.forEach(function(op){one(pb,op);});
      return pb.commit().then(function(){return null;},function(e){return{e:e||new Error('?'),ops:c};});
    }));
    var again=[],bad=null;
    res.forEach(function(r,ri){if(!r)written+=parts[ri].length;else if(r.e.code==='not-found')again=again.concat(r.ops);else if(!bad)bad=r.e;});
    if(bad)throw bad;
    return again.length?{written:written,failed:failed,retry:again}:{written:written,failed:failed};
  }
  for(var i=0;i<ops.length;i+=SM_BATCH){
    var chunk=ops.slice(i,i+SM_BATCH);
    var b=fs.batch();chunk.forEach(function(op){one(b,op);});
    try{await b.commit();written+=chunk.length;}
    catch(e){
      if(!e||e.code!=='not-found')throw e;
      if(opts&&opts.noRetry)return{written:written,failed:failed,retry:ops.slice(i)};
      for(var j=0;j<chunk.length;j++){
        var b1=fs.batch();one(b1,chunk[j]);
        try{await b1.commit();written++;}
        catch(e1){if(e1&&e1.code==='not-found')failed.push(chunk[j].path);else throw e1;}
      }
    }
  }
  return{written:written,failed:failed};
}

/* Çalışma alanını canlı dinler: çalışma alanı belgesi, kütüphane koleksiyonları, takımlar ve her
   takımın düz koleksiyonları (takım başına 10 dinleyici). onDocs(docs, info) her değişiklikte, bütün
   dinleyiciler ilk cevabını verdikten sonra çağrılır. info: { fromCache, pending }.
   Dönen işlev bütün dinleyicileri kapatır. */
var SM_TEAM_COLS=['seasons','days','sessions','athletes','tests','injuries','measurements','athleteDays','athleteSessions','logs'];
/* teams: üyenin erişebildiği takımlar. ['*'] ya da verilmezse bütün takım koleksiyonu dinlenir;
   bir liste verilirse (yalnız belirli takımlara erişen antrenör) her takımın belgesi tek tek dinlenir —
   kurallar bütün koleksiyonun listelenmesini o üyeye izin vermez. */
/* info.changed: son onDocs'tan beri bir belge gerçekten değişti mi (eklendi, değişti, silindi). false ise
   olay yalnızca üst veridir — yazımın sunucu onayı (bekleyen → oturdu), önbellekten sunucuya geçiş — ve
   belgeler bir öncekiyle aynıdır (senkron hız planı R2 → metaSkip). Kuşkuda true (tam yol).
   info.settled: içeriği değişmeden onaylanmamış yazımı biten (sunucunun son sözü olan) belgeler. Belge başına okuma
   (incRead) onaylanmamış yazım taşıyan belgeyi ekrana koymaz; onayı gelince bunlarla koyar. */
/* Çöpteki belge (smIsDel) yokmuş gibi okunur (onDocs'a girmez), `trash`te tutulur: dönen işlevin trash() ile okunur,
   değişince opts.onTrash() çağrılır. Çöpteki takımın koleksiyonları dinlenmeye devam eder (geri alınınca canlı döner). */
function smListen(fs,wsPath,onDocs,onError,teams,opts){
  var docs={},waiting={},subs={},teamSubs={},dead=false,queued=false;
  /* Her abonelik bağımsız onaylanır. Bir koleksiyonun sunucu yanıtı, diğerindeki
     yerel yazımı veya önbellek durumunu temizleyemez. */
  var cached=new Set(),pending=new Set();
  /* Sunucudan yanıt geldi (bağlantı bekçisi: smGuard). Yerel yazım taşıyan görüntü sayılmaz: Firestore onu sunucuya hiç
     sormadan, "önbellekten değil" diye üretir; sayılsaydı ölü bir bağlantı her düzenlemede canlı görünürdü. */
  var onServer=opts&&opts.onServer;
  var track=function(key,meta){
    if(!meta||meta.fromCache)cached.add(key);else{cached.delete(key);if(onServer&&!meta.hasPendingWrites)onServer();}
    if(meta&&meta.hasPendingWrites)pending.add(key);else pending.delete(key);
  };
  var trash={},trashDirty=false,onTrash=opts&&opts.onTrash;
  var trashPut=function(rel,d){if(d===undefined){if(!(rel in trash))return;delete trash[rel];}else trash[rel]=d;trashDirty=true;};
  var changed=true,docSig={},paths={},pend={};   // paths: son onDocs'tan beri içeriği değişen belgeler (echoSkip); pend: onlardan onaylanmamış yerel yazım taşıyanlar (staleEcho)
  var dp={},settled={};                            // dp: belgenin son bilinen "onaylanmamış yazım" durumu; settled: bkz. info.settled
  var hp=function(m){return !!(m&&m.hasPendingWrites);};
  var strip=function(d){var r={};for(var k in d)if(SM_META.indexOf(k)<0)r[k]=d[k];return r;};
  var emit=function(){
    if(queued||dead)return;queued=true;
    Promise.resolve().then(function(){
      queued=false;
      if(dead||Object.keys(waiting).length)return;
      if(trashDirty){trashDirty=false;if(onTrash)try{onTrash();}catch(e){}}
      var copy={};for(var p in docs)copy[p]=docs[p];
      var info={fromCache:cached.size>0,pending:pending.size>0,changed:changed,paths:Object.keys(paths),pend:pend,settled:Object.keys(settled)};
      changed=false;paths={};pend={};settled={};
      onDocs(copy,info);
    });
  };
  /* Tek belge dinleyicisi (kök, takım belgesi) üst veri değişiminde de uyanır: içerik bir öncekiyle aynı mı? */
  var docChanged=function(key,data){var s=data===undefined?'∅':JSON.stringify(data);if(docSig[key]===s)return false;docSig[key]=s;return true;};
  var err=function(e){if(onError)onError(e);};
  var listenCol=function(key,colRel,onFirst){
    waiting[key]=1;
    subs[key]=fs.collection(wsPath+'/'+colRel).onSnapshot({includeMetadataChanges:true},function(snap){
      /* Seçeneksiz docChanges() üst veri değişimlerini saymaz. Ama her yazım `_at: serverTimestamp()` taşıdığı
         için sunucu onayı da bir "değişti" olarak gelir (damga null → gerçek zaman). `_at`/`_by` okurken
         atıldığından içerik aynıysa bu bir içerik değişimi değildir: eski nesne korunur, olay sessiz kalır. */
      snap.docChanges({includeMetadataChanges:true}).forEach(function(ch){
        var rel=colRel+'/'+ch.doc.id;
        if(ch.type==='removed'){trashPut(rel);if(docs[rel]!==undefined){delete docs[rel];changed=true;paths[rel]=1;}delete pend[rel];delete dp[rel];delete settled[rel];return;}
        var raw=ch.doc.data();
        if(smIsDel(raw)){   // çöpe atıldı (ya da çöpteyken düzenlendi): ekran için silinmiş
          trashPut(rel,raw);
          if(docs[rel]!==undefined){delete docs[rel];changed=true;paths[rel]=1;}
          /* Onaylanmamış yazım taşımayan çöp hâli sunucunun son sözüdür: bu cihazın o belgeye yazdıkları da içinde (çöpteki
             kayda düzenleme). Onu yazan cihazın belge başına okuması, yazımın sonucu dönene kadar belgenin gönderilmiş hâlini
             gösterir; çöpteki belge için bir daha "onaylandı" olayı gelmez, bu yüzden burada bildirilir (info.settled) — yoksa
             kayıt o ekranda kalırdı (senkron S6, N istemcili test). */
          delete pend[rel];delete dp[rel];
          if(!hp(ch.doc.metadata))settled[rel]=1;else delete settled[rel];
          return;
        }
        trashPut(rel);
        var nd=strip(raw),h=hp(ch.doc.metadata);
        if(ch.type==='modified'&&docs[rel]!==undefined&&smCanon(docs[rel])===smCanon(nd)){
          if(!h)delete pend[rel];                    // aynı turda değişip onaylandı: son hâli sunucununki
          if(dp[rel]&&!h&&!paths[rel])settled[rel]=1;
          dp[rel]=h;return;
        }
        docs[rel]=nd;changed=true;paths[rel]=1;dp[rel]=h;delete settled[rel];
        if(h)pend[rel]=1;else delete pend[rel];
      });
      track(key,snap.metadata);
      if(onFirst)onFirst(snap);
      delete waiting[key];emit();
    },err);
  };
  var addTeam=function(tid){
    if(teamSubs[tid])return;teamSubs[tid]=[];
    SM_TEAM_COLS.forEach(function(c){var k='t:'+tid+':'+c;teamSubs[tid].push(k);listenCol(k,'teams/'+tid+'/'+c);});
  };
  var dropTeam=function(tid){
    (teamSubs[tid]||[]).forEach(function(k){if(subs[k])subs[k]();delete subs[k];delete waiting[k];cached.delete(k);pending.delete(k);});
    delete teamSubs[tid];
    var pre='teams/'+tid+'/';for(var p in docs)if(p.indexOf(pre)===0){delete docs[p];paths[p]=1;}
    for(var q in trash)if(q.indexOf(pre)===0)trashPut(q);
    changed=true;
  };
  waiting.ws=1;
  subs.ws=fs.doc(wsPath+'/'+SM_ROOT).onSnapshot({includeMetadataChanges:true},function(snap){
    /* İçerik aynıysa eski nesne korunur (koleksiyon dinleyicisi gibi): yazımın onay olayı sessiz kalır, metaSkip'in nesne
       kimliği denetimi tutar (yeni nesne her onayda bayrağı kapatıyordu; senkron S6). */
    var nr=snap.exists?strip(snap.data()):undefined;
    var h=hp(snap.metadata);
    if(docChanged('',nr)){if(nr===undefined)delete docs[''];else docs['']=nr;changed=true;paths['']=1;delete settled[''];if(h)pend['']=1;else delete pend[''];}
    else{if(!h)delete pend[''];if(dp['']&&!h&&!paths[''])settled['']=1;}
    dp['']=h;
    track('ws',snap.metadata);delete waiting.ws;emit();
  },err);
  SM_WS_COLS.forEach(function(c){listenCol('c:'+c,c);});
  if(!teams||teams.indexOf('*')>=0){
    listenCol('teams','teams',function(snap){
      var now={};snap.docs.forEach(function(d){now[d.id]=1;addTeam(d.id);});
      Object.keys(teamSubs).forEach(function(t){if(!now[t])dropTeam(t);});
    });
  }else{
    teams.forEach(function(tid){
      var key='td:'+tid;waiting[key]=1;
      subs[key]=fs.doc(wsPath+'/teams/'+tid).onSnapshot({includeMetadataChanges:true},function(snap){
        var raw=snap.exists?snap.data():undefined;
        var rel='teams/'+tid,nt;
        if(raw&&smIsDel(raw)){trashPut(rel,raw);addTeam(tid);}   // çöpteki takım: koleksiyonları dinlenir
        else if(raw){trashPut(rel);nt=strip(raw);addTeam(tid);}
        else{trashPut(rel);dropTeam(tid);}
        var h=hp(snap.metadata);
        if(docChanged(rel,nt)){if(nt===undefined)delete docs[rel];else docs[rel]=nt;changed=true;paths[rel]=1;delete settled[rel];if(h)pend[rel]=1;else delete pend[rel];}
        else{if(!h)delete pend[rel];if(dp[rel]&&!h&&!paths[rel])settled[rel]=1;}
        dp[rel]=h;track(key,snap.metadata);
        delete waiting[key];emit();
      },err);
    });
  }
  var off=function(){dead=true;Object.keys(subs).forEach(function(k){try{subs[k]();}catch(e){}});};
  off.trash=function(){var r={};for(var p in trash)r[p]=trash[p];return r;};
  off.inTrash=function(p){return Object.prototype.hasOwnProperty.call(trash,p);};
  return off;
}

/* Denetleyici: bir cihazın yeni yapıyla senkronu (React'tan bağımsız; emulator testinde iki cihaz
   olarak çalıştırılır). o: {
     fs, wsPath, K,                     Firestore (compat), 'workspaces/<ws>', {FieldPath, FieldValue, uid}
     teams                              üyenin erişebildiği takımlar (['*'] = hepsi; Faz 5)
     getData()                          ekrandaki güncel veri (nesne kimliği önemli)
     apply(data, ctx)                   buluttan gelen veriyi ekrana koy (aynı nesneyi koymalı). ctx = {cur, base,
                                        merged}: karşılaştırılan ekran hâli ve belgeler. Ekran çerçevesi (React)
                                        bekleyen bir güncelleme taşıyorsa cur'u değil SON hâli rebase(son, ctx) ile
                                        gelen verinin üstüne taşımalı (bkz. rebase)
     prep(data)  → data                 buluta gidecek hâl (cihaza ait alanlar atılmış)
     fromDocs(docs) → data              belgeler → ekran verisi (eşleme + gerekiyorsa migrate)
     status(s), note(msg), error(e)     'syncing' | 'synced'; kullanıcıya not; hata
     slow(tür, ms, ayrıntı)             (isteğe bağlı) ana iş parçacığında SM_SLOW_MS'yi aşan tur
     flag(ad) → bool                    (isteğe bağlı) senkron bayrakları (447); yoksa hepsi kapalı.
                                        Yeni bir davranış YALNIZCA bununla açılır (senkron hız planı G2)
     shadow(ad, ayrıntı)                (isteğe bağlı) gölge/doğrulama uyuşmazlığı: yeni yol farklı sonuç verirdi
     trip(ad, sebep)                    (isteğe bağlı) bayrağı bu oturumda kapat (onarım ağı, G5)
     hold({n, sample})                  (isteğe bağlı) toplu silme sigortası (delGuard) bir gönderimi tuttu: kişiye sor,
                                        cevabı release(true: gönder | false: geri al) ile ver. Yoksa sigorta tutmaz.
     listenError(e, n)                  (isteğe bağlı) dinleyici öldü (art arda n. kez). Verilirse hata kalıcı sayılmaz:
                                        bekçi (smGuard) restart() ile yeniden kurar. Yoksa error(e) ve kalıcı hata.
     server()                           (isteğe bağlı) dinleyicilere sunucudan yanıt geldi
     outbox {get(), set(ops|null)}      (isteğe bağlı) cihaz deposuna işlenemeyen yazımların yedeği (bkz. unsent)
     mig, view(m) → data                (isteğe bağlı) belge başına okuma (incRead): mig normalleştirme parçaları (bkz.
                                        smReadInc; uygulamada MIGRATE_PARTS), view buluttaki hâli (prep'in girdisi gibi,
                                        activeTeamId'siz) ekran verisine çevirir (fromDocs'un migrate'ten sonraki kısmı)
   }
   Kural: yerel değişiklik her zaman ÖNCE gönderilir. Başka cihazdan güncelleme gelirken ekranda
   henüz gönderilmemiş bir düzenleme varsa, o düzenlemenin farkı gelen belgelerin üstüne uygulanır
   ve gönderilir; ekrana birleşik hâl konur. Böylece hiçbir yerel düzenleme gelen veriyle ezilmez. */
/* Ölçüm (senkron hız planı R0/R1): yalnızca sayar, hiçbir kararı değiştirmez. Ana iş parçacığında
   SM_SLOW_MS'yi aşan bir tur o.slow(tür, ms, ayrıntı) ile bildirilir (uygulama günlüğe yazar). */
var SM_SLOW_MS=50;
var smNow=function(){return (typeof performance!=='undefined'&&performance.now)?performance.now():Date.now();};
function smStatsNew(){return{flushN:0,flushMs:0,flushMax:0,opsN:0,docs:0,echoN:0,echoMs:0,echoMax:0,applyN:0,writeN:0,ackMs:0,ackMax:0,slowN:0,
  quietN:0,quietSkip:0,quietMiss:0,quietRevert:0,ownN:0,ownHit:0,ownSkip:0,ownMiss:0,ownRevert:0,pipeN:0,pipeRetry:0,staleHit:0,staleSkip:0,staleRevert:0,rebaseN:0,
  incN:0,shN:0,shMs:0,shMiss:0,reconN:0,reconMiss:0,scN:0,scSh:0,scMs:0,scMiss:0,scFall:0,gN:0,gHeld:0,
  rdN:0,rdMs:0,rdMax:0,rdFall:0,rdSkip:0,rdSh:0,rdShMs:0,rdMiss:0,rdRecon:0,nlN:0,nlSkip:0,nlCouple:0};}
/* staleEcho: bir belge için bu cihazın gönderdiği sürümlerden en çok bu kadarı hatırlanır (belge başına). */
var SM_SENT_KEEP=24;
/* Belgenin içindeki bir alan yolunun değeri (yoksa undefined). */
function smGetIn(o,path){for(var i=0;i<path.length;i++){if(!smIsObj(o))return undefined;o=o[path[i]];}return o;}
/* İki gelen belge kümesi aynı nesnelerden mi oluşuyor? smListen içeriği değişmeyen belgede eski nesneyi
   korur; bu yüzden "hiçbir belge değişmedi" iddiası metne çevirmeden, yalnızca kimlikle doğrulanır. */
/* smSameRefs'in listedeki yollar dışındaki hâli: liste dışında kalan her belge aynı nesne mi, aynı yollar mı. */
function smSameRefsExcept(a,b,skip){
  if(!a||!b)return false;
  var sk={},i,k,n=0;for(i=0;i<skip.length;i++)sk[skip[i]]=1;
  for(k in a){if(sk[k])continue;if(a[k]!==b[k])return false;n++;}
  for(k in b){if(!sk[k])n--;}
  return n===0;
}
function smSameRefs(a,b){
  if(!a||!b)return false;
  var n=0,k;
  for(k in a){if(a[k]!==b[k])return false;n++;}
  for(k in b)n--;
  return n===0;
}
function smController(o){
  var docs=null,handled=null,off=null,chain=Promise.resolve(),inflight=0,lastPending=false,newer=false,lastIn=null;
  /* sent[yol]: bu cihazın o belge için gönderdiği sürümlerin özeti (eskiden yeniye). Belge onaylanmamış yerel
     yazım taşımadan gelince (sunucu son sözü söyledi) sıfırlanır. staleEcho bununla kendi eski yankısını tanır. */
  var sent={};
  /* ARTIMLI EŞLEME (incMap, senkron hız planı R3). memo: smToDocs'un ezberi. Bayrak açıkken gönderim ezberle
     yapılır (değişen kayıt kadar iş). Bayrak kapalıyken GÖLGE: aday (ezberli) kendi zinciriyle (cdocs) yürür ve
     ürettiği yazımlar her düzenlemede tam eşlemeninkiyle karşılaştırılır; buluta tam eşlemenin sonucu gider.
     Bayrak açıkken onarım ağı: reconcile() boşta tam eşlemeyle karşılaştırır; fark (ör. ekranın veriyi yerinde
     değiştirmesi, ezberin göremediği) bulunursa gönderilir, ezber sıfırlanır, bayrak bu oturumda kapanır. */
  var memo={},cdocs=null;
  var incOn=function(){return !!(o.flag&&o.flag('incMap'));};
  var opsKey=function(ops){return ops.map(function(x){return smCanon(x);}).sort().join('\n');};
  var lastDoc={},SM_GONE={};   // her belgenin en son gönderilen hâli (silindiyse SM_GONE); bkz. viewDocs
  var noteSent=function(ops,nd){
    ops.forEach(function(op){
      lastDoc[op.path]=nd[op.path]===undefined?SM_GONE:nd[op.path];
      var h=sent[op.path]||(sent[op.path]=[]);
      h.push(nd[op.path]===undefined?'∅':smCanon(nd[op.path]));
      if(h.length>SM_SENT_KEEP)h.shift();
    });
  };
  var st=smStatsNew();
  /* KAPSAMLI YAZIM (scopeWrite, senkron analizi S2). Gönderimde değişen parça nesne kimliğinden çıkarılır (smScope) ve
     yalnızca onun belgeleri kurulup karşılaştırılır (smScopeDocs): iş hesabın değil düzenlemenin büyüklüğüyle orantılı.
     Bayrak kapalıyken GÖLGE: her gönderimde kapsamlı farkın yazımları tam farkınkiyle karşılaştırılır; buluta tam
     farkın sonucu gider. Bayrak açıkken onarım ağı reconcile() (boşta tam karşılaştırma). own: birim dizini (hangi
     belge hangi parçanın), belge haritasının kimliğine bağlı; harita başka yoldan değişince baştan kurulur. */
  var own=null;
  var scopeOn=function(){return !!(o.flag&&o.flag('scopeWrite'));};
  var ownIdx=function(base){if(!own||own.docs!==base)own={docs:base,idx:smOwnIndex(base)};return own.idx;};
  var scoped=function(prevD,d,pd,base){
    if(!prevD||!base)return null;
    var sc=smScope(prevD,d);
    var r=sc?smScopeDocs(pd,base,sc,prevD,ownIdx(base)):null;
    if(r&&smCoupled(r.ops,base,r.next))r=null;   // bağlı birimler (temsil değişiyor): tam yol
    if(!r){st.scFall++;return null;}
    r.base=base;return r;
  };
  /* Kapsamlı sonucun dizin değişikliğini işler; next, o sonuçla aynı belgelere sahip harita olmalı. */
  var adopt=function(r,next){if(own&&own.docs===r.base){smOwnApply(own.idx,r.drop,r.add);own.docs=next;}};
  /* NORMALLEŞTİRME YERELDE KALIR (normLocal, senkron analizi S3b, K5). Ekrandaki veri belgelerin normalleştirilmiş
     (migrate) hâlidir; belgeler ise buluttaki ham hâl. Ham belgelerle tam fark, kişinin değiştirmediği yerlerde de
     normalleştirme farkını yazardı: ilk düzenlemede bütün hesap yeniden yazılır, migrate'i farklı iki sürüm birbirinin
     yazdığını "düzeltip" geri yazar (ping-pong). Bayrak açıkken gönderim yalnızca kişinin DEĞİŞTİRDİĞİ birimlere gider
     (birim: smUnitOf — kök, kütüphane koleksiyonu, takım başı, takvim günü, sporcu). Değişen birimin belgeleri bütünüyle
     (normalleştirilmiş) yazılır: okunduğunda ekrandakinin aynısı kurulur. Dokunulmayan birim hiç yazılmaz; okurken her
     seferinde yeniden normalleştirilir. Değişen birimler kapsamdan (smScope; bayrak kapalıyken de gölge için hesaplanır)
     ya da, kapsam çıkarılamazsa, önceki ve sonraki ekranın normalleştirilmiş belgeleri karşılaştırılarak bulunur.
     Bayrak kapalıyken yalnızca sayılır (nlSkip: kaçınılabilecek normalleştirme yazımı). */
  var nlOn=function(){return !!(o.flag&&o.flag('normLocal'));};
  /* Kapsamın birimleri: bıraktığı (drop) ve kurduğu belgelerinkiler (takımın tamamı kurulunca yeni birimler drop'ta yoktur). */
  var unitSet=function(c){var u={};c.drop.forEach(function(k){u[k]=1;});for(var p in c.add)u[smUnitOf(p,c.add[p])]=1;return u;};
  var keepUnits=smKeepUnits;
  /* Önceki ve sonraki ekranın normalleştirilmiş belgeleri arasında değişen birimler (kapsam yokken; tam eşleme). */
  var changedUnits=function(prevD,base,next){return smUnitsChanged(smToDocs(o.prep(prevD),base),next);};
  /* prevD → d farkı, base belgelerine göre: { next, ops, kind: 'scope' | 'inc' | 'full' | 'norm', pd }. */
  var compute=function(prevD,d,base){
    var pd=o.prep(d),scOn=scopeOn(),nl=nlOn(),r=null,next,ops,kind,c=null;
    if(scOn)r=scoped(prevD,d,pd,base);
    if(r){next=r.next;ops=r.ops;kind='scope';st.scN++;adopt(r,next);}
    else if(incOn()){next=smToDocs(pd,base,memo);ops=smDiff(base,next,memo);kind='inc';st.incN++;}
    else{next=smToDocs(pd,base);ops=smDiff(base,next);kind='full';}
    if(!scOn){var t1=smNow();c=scoped(prevD,d,pd,base);st.scSh++;st.scMs+=smNow()-t1;}
    if(!r&&prevD){
      /* Kişinin değiştirmediği birimlere giden yazımlar normalleştirmedir ya da kapsamın kaçırdığı bir değişiklik; ikisini
         ayırmak tam eşleme ister (changedUnits), yalnızca bayrak açıkken ve kapsam yokken yapılır. */
      var U=c?unitSet(c):(nl?changedUnits(prevD,base,next):null);
      if(U){
        var kept=keepUnits(ops,U,base,next),drop=ops.length-kept.length;
        if(drop&&smCoupled(kept,base,next)){st.nlCouple++;drop=0;}   // temsil değişiyor: bu gönderim süzülmez
        if(drop){
          st.nlSkip+=drop;
          if(c&&o.shadow)try{o.shadow('normLocal','değişmeyen birimlere '+drop+' yazım (normalleştirme ya da kapsamın kaçırdığı değişiklik)'+(nl?'':' — gölge'));}catch(e){}
          if(nl){st.nlN++;ops=kept;next=smApply(base,kept).docs;kind='norm';}
        }
      }
    }
    if(c){   // kapsam gölgesi: kapsamlı fark, tam farkın değişen birimlerdeki kısmıyla aynı olmalı (dışı: yukarıda)
      var same=opsKey(c.ops)===opsKey(ops);
      if(same&&kind!=='norm')adopt(c,next);
      else if(!same&&opsKey(c.ops)!==opsKey(keepUnits(ops,unitSet(c),base,next,true))){
        st.scMiss++;
        var a=c.ops.map(function(x){return x.path;}),b=ops.map(function(x){return x.path;});
        var dp=b.filter(function(x){return a.indexOf(x)<0;}).concat(a.filter(function(x){return b.indexOf(x)<0;}));
        if(o.shadow)try{o.shadow('scopeWrite','gölge: yazımlar farklı ('+(dp.slice(0,4).join(', ')||'aynı yollar, farklı içerik')+')');}catch(e){}
      }
    }
    return{next:next,ops:ops,kind:kind,pd:pd};
  };
  /* TOPLU SİLME SİGORTASI (delGuard, senkron analizi K2). Gönderim, üst kaydı duran SM_DEL_GUARD ya da daha fazla ana
     kaydı birden siliyorsa (smDelGuard) gönderilmez, kişiye sorulur (o.hold). Tutulurken hiçbir şey gönderilmez;
     ekrandaki düzenleme kalır. release(true) gönderir, release(false) ekranı buluttaki hâle döndürür. Bayrak
     kapalıyken gölge: tutulacak gönderim yalnızca bildirilir. */
  var held=null,bypass=false;
  var guardOn=function(){return !!(o.flag&&o.flag('delGuard'));};
  var gate=function(ops,base,next){
    if(bypass||!ops.length)return false;
    var g=smDelGuard(ops,base,next);
    if(g.n<SM_DEL_GUARD)return false;
    st.gN++;
    if(!guardOn()||!o.hold){if(o.shadow)try{o.shadow('delGuard','gölge: '+g.n+' kayıt birden silinecekti ('+g.sample.join(', ')+')');}catch(e){}return false;}
    st.gHeld++;
    held={n:g.n,sample:g.sample};
    try{o.hold({n:g.n,sample:g.sample});}catch(e){}
    return true;
  };
  /* BELGE BAŞINA OKUMA (incRead, senkron analizi S3 §5.3). Gelen olayda yalnızca değişen belgelerin birimleri kurulup
     normalleştirilir ve ekrana yamanır (smReader / smReadInc): iş hesabın değil değişikliğin büyüklüğüyle orantılı. Kural:
     onaylanmamış yerel yazım taşıyan belge ekrana konmaz (içindeki yerel düzenlemeler zaten ekranda); sunucunun onayı gelince
     (info.settled) konur. Bayrak kapalıyken GÖLGE: tam yol yürür, artımlı sonuç her olayda onunla karşılaştırılır (bu
     karşılaştırmada kural uygulanmaz: değişen her belge). Bayrak açıkken onarım ağı reconcile(): boşta, bekleyen yazım
     yokken ekran tam kurulumla karşılaştırılır; fark varsa tam hâl konur ve bayrak bu oturumda kapanır. */
  var rd=o.mig&&o.view?smReader(o.mig):null;
  var rdOn=function(){return !!(rd&&o.flag&&o.flag('incRead'));};
  var waitQ={},pendSet={};          // waitQ: sırada bekleyip henüz Firestore'a verilmemiş yazımların yolları; pendSet: onaylanmamış yazımı süren belgeler
  var cnt=function(m,ops,d){ops.forEach(function(op){m[op.path]=(m[op.path]||0)+d;if(m[op.path]<=0)delete m[op.path];});};
  var queued=function(ops,d){cnt(waitQ,ops,d);};
  /* handQ: Firestore'a verilmiş ama sonucu dönmemiş yazımların yolları. Firestore yazımı yerel önbelleğe ASENKRON uygular:
     verildiği an ile gelen belgelerde görünmesi arasında gelen bir olay (ör. önceki yazımın onayı) onu henüz taşımaz. */
  var handQ={};
  var handed=function(ops,d){cnt(handQ,ops,d);};
  var any=function(m){for(var k in m)return true;return false;};
  /* Okunacak belgeler: sırada bekleyen (Firestore'a henüz verilmemiş) ya da sonucu dönmemiş yazımın belgesi gelen hâliyle
     değil, EN SON GÖNDERİLEN hâliyle (lastDoc). Olaydan önceki belgeler (base) yetmez: kendi yazımımızın geç gelen eski yankısı
     onları geriye götürmüş olabilir; o hâl ekrana konsaydı bir sonraki gönderim eski değeri geri yazardı (senkron S6, N istemci
     testi). Bekleyen yoksa gelen belgelerin kendisi. Gölgede (bayrak kapalı, last yok) ekranı tam yol kurar ve olaydan önceki
     belgeleri izler; okunacak hâl de onlardan (base) kurulur, yoksa gölge kendi kopyasıyla ekran arasındaki farkı hata sayardı. */
  var viewDocs=function(merged,base,settled,last){
    if(!any(waitQ)&&!any(handQ))return merged;
    var ok={};(settled||[]).forEach(function(p){if(!waitQ[p])ok[p]=1;});
    /* Onayı gelen belge: sunucunun sözü Firestore'a verilmiş bütün yazımlarımızı içerir. Sırada bekleyen (henüz verilmemiş)
       yazımı olan belge bunun dışında: onay ancak önceki yazımındır, sıradaki (ör. çöpe atma) daha gitmedi; bulut hâli ekrana
       konsaydı çöpe atılan kayıt geri gelirdi (senkron S6, N istemci testi). */
    /* Bulutta çöpe atılmış belge, bekleyen yazımı olsa da okunacak hâlde de yoktur: gönderilmiş
       hâliyle ekranda tutulsaydı denetleyicinin belgelerinde olmadığı için bir sonraki gönderim onu YENİ belge diye yeniden
       yazardı (çöpteki kayıt eski içerikle canlanır, başkalarının yazımlarını ezerdi; senkron S6). Bekleyen yazım yine gider ve
       çöpteki kayda işlenir (tam okumanın davranışı). */
    var gone=bin&&bin.inTrash,V={},put=function(wp){if(ok[wp]||(merged[wp]===undefined&&gone&&gone(wp)))return;var ld=last?lastDoc[wp]:undefined;if(ld===undefined)ld=base[wp];if(ld===undefined||ld===SM_GONE)delete V[wp];else V[wp]=ld;};
    for(var vp in merged)V[vp]=merged[vp];
    for(var wp in waitQ)put(wp);
    for(var hp in handQ)put(hp);
    return V;};
  var slow=function(kind,ms,info){st.slowN++;if(o.slow)try{o.slow(kind,Math.round(ms),info);}catch(e){}};
  /* Kalıcı bir yazım reddi ya da dinleyici hatası için yeni bir oturum gerekir.
     Sayaçların boşalması veya başka bir belgenin onayı hatayı gidermez. */
  var failedSync=false,disposed=false,fromCache=true;
  var failSync=function(e){if(!disposed){failedSync=true;o.status('error');o.error(e);}};
  /* BAĞLANTININ DURUMU. Bağlantı bekçisi (smGuard) kararlarını health() ile buradan verir. Zamanlar Date.now():
     lastSrv dinleyicilere sunucudan son yanıt · busyAt onay bekleyen yazımda son ilerleme · pendAt önceki oturumdan
     kalan yazımın bekleyişi · waitAt ne zamandır eşit değil · lis* ölen dinleyici. */
  var lastSrv=0,busyAt=0,pendAt=0,waitAt=0,lisErr=null,lisAt=0,lisN=0;
  var seen=function(){lastSrv=Date.now();if(o.server)try{o.server();}catch(e){}};
  var begin=function(){if(!inflight)busyAt=Date.now();inflight++;};
  var end=function(){inflight--;busyAt=inflight?Date.now():0;};
  /* Ölen dinleyici yeniden kurulana kadar gösterge yeşil olmaz: öbür dinleyiciler çalışsa da o koleksiyondaki değişiklik
     gelmez. İlk iki denemede sarı kalır; üst üste üçüncüde hata gösterilir (denemeler sürer). */
  var report=function(){
    if(disposed||failedSync||newer)return;
    var w=!!(lisErr||inflight||lastPending||fromCache||held);
    if(!w){waitAt=0;lisN=0;}else if(!waitAt)waitAt=Date.now();
    o.status(lisErr&&lisN>=3?'error':w?'syncing':'synced');
  };
  var lisFail=function(e){
    if(disposed)return;
    if(!o.listenError){failSync(e);return;}
    if(lisErr)return;                       // aynı kopuşta birden çok dinleyici düşebilir: bir kez sayılır
    lisErr=e||new Error('?');lisAt=Date.now();lisN++;
    try{o.listenError(lisErr,lisN);}catch(x){}
    report();
  };
  /* Dinleyiciler yeniden kurulduktan (restart) sonraki ilk olay tam yoldan okunur: yeni dinleyici arada silinen belgeyi
     bildirmez, belge başına okuma onu göremezdi. bin: çöpteki belgelerin kaynağı; yeni dinleyicinin ilk cevabına kadar
     eskisi kalır. */
  var fullNext=false,bin=null;
  /* Veri bu uygulamadan daha yeni bir biçimle yazılmışsa ne okunur ne yazılır; uygulama yenilenmeli. */
  var tooNew=function(incoming){var r=incoming&&incoming[''],f=r&&r._fmt;return typeof f==='number'&&f>SM_FORMAT;};
  /* ARDIŞIK GÖNDERİM (pipeWrite, senkron hız planı R2). Sıralı yolda her yazım bir öncekinin SUNUCU ONAYINI
     bekler; bekleyen yazım Firestore'a henüz verilmediği için arada gelen bir olay onu içermez ve tam yol
     ekranı (ve docs'u) bir an onsuz hâle döndürür (geri alma yarışı). Bayrak açıkken yazım hemen Firestore'a
     verilir: Firestore aynı istemcinin yazımlarını sırasıyla işler ve yerel görünümü sonraki her olayda onları
     içerir. Kurallar:
       • Sıralı yolda bekleyen bir yazım varken ardışık gönderilmez (sıra bozulmasın).
       • Paket "silinmiş belgeye düzenleme" ile reddedilirse yollar ESKİ değerle değil, EN GÜNCEL hâlden (docs)
         yeniden yazılır (reassert); gerçekten silinmiş belgeye düşen düzenleme bildirilir.
       • Başka bir hata (yetki vb.) → bayrak bu oturumda kapanır, hata her zamanki gibi bildirilir. */
  var serialWait=0;
  /* YUMUŞAK SİLME (softDel, senkron analizi S4). Bayrak açıkken gönderimdeki silmeler çöpe atar (smWrite opts.soft). Denetleyici
     içinde işlem yine 'delete'tir (fark, yankı, sigorta aynı); okuyan cihaz çöpteki belgeyi silinmiş okur. */
  var softOn=function(){return !!(o.flag&&o.flag('softDel'));};
  var wopt=function(x){var r=x||{};if(softOn())r.soft=true;r.inTrash=function(p){return !!(bin&&bin.inTrash&&bin.inTrash(p));};return r;};
  var ack=function(t0){var dt=smNow()-t0;st.writeN++;st.ackMs+=dt;if(dt>st.ackMax)st.ackMax=dt;};
  var reassert=async function(rops){
    var seen={},paths=[],failed=[];
    rops.forEach(function(op){if(!seen[op.path]){seen[op.path]=op;paths.push(op.path);}else if(op.op==='update'&&seen[op.path].op==='update')seen[op.path]={op:'update',path:op.path,fields:seen[op.path].fields.concat(op.fields)};});
    for(var i=0;i<paths.length;i++){
      var p=paths[i],orig=seen[p],cur=docs?docs[p]:undefined,op;
      // İşlem şimdi, EN GÜNCEL hâlden kurulur ve aynı anda (eşzamanlı) Firestore'a verilir: arkasından gelen
      // her yazım Firestore'da bundan sonra işlenir.
      if(cur===undefined)op={op:'delete',path:p};
      else if(orig.op==='update')op={op:'update',path:p,fields:orig.fields.map(function(f){var v=smGetIn(cur,f.path);return v===undefined?{path:f.path,del:true}:{path:f.path,value:v};})};
      else op={op:'set',path:p,data:cur};
      var r=await smWrite(o.fs,o.wsPath,[op],o.K,wopt({noRetry:true}));
      if(r.retry)failed.push(p);
    }
    if(!disposed&&failed.length)o.note(failed.length);
  };
  /* CİHAZ DEPOSUNA İŞLENEMEYEN YAZIM. Firestore yazımı önce cihazın deposuna (IndexedDB) işler. İşleyemezse (iOS arka plandaki
     sayfanın depo bağlantısını kesebiliyor) sözü 'unavailable' ile düşürür ve yazımı UNUTUR: düzenleme ekranda durur ama buluta
     hiç gitmez. Ağ kopukluğu buraya düşmez; o hâlde yazım kuyrukta bekler. Böyle bir gönderim `unsent`te tutulur, artan aralıkla
     EN GÜNCEL hâlden yeniden verilir; o sürerken gelen belgelerin üstüne uygulanır (ekrandan silinmez) ve sıradaki gönderimler
     arkasına eklenir. o.outbox varsa sayfa kapanırsa diye ayrıca saklanır; bir sonraki açılışta ilk veriyle birlikte sürer. */
  var unsent=[],unsentN=0,unsentT=null,boxOps=null,boxT=null,boxRead=false;
  var localFail=function(e){return !!e&&(e.code==='unavailable'||/INTERNAL ASSERTION FAILED|already been terminated|AsyncQueue/i.test(String(e.message||e)));};
  var box=function(ops){if(!o.outbox)return;clearTimeout(boxT);boxOps=ops;try{o.outbox.set(ops);}catch(e){}};
  /* Saklanan işlemler tek tek yolun en güncel hâline çevrilir. Başka cihazın sildiği kayda düşen düzenleme bildirilir. */
  var latest=function(rops){
    var m={},ps=[],out=[],gone=0;
    rops.forEach(function(op){
      var x=m[op.path];if(!x)ps.push(op.path);
      if(x&&op.op==='update'&&x.op==='update')m[op.path]={op:'update',path:op.path,fields:x.fields.concat(op.fields)};
      else if(!x||op.op!=='update')m[op.path]=op;
    });
    ps.forEach(function(p){
      var x=m[p],cur=docs?docs[p]:undefined;
      if(x.op==='delete')out.push({op:'delete',path:p});
      else if(cur===undefined)gone++;
      else if(x.op==='set')out.push({op:'set',path:p,data:cur});
      else out.push({op:'update',path:p,fields:x.fields.map(function(f){var v=smGetIn(cur,f.path);return v===undefined?{path:f.path,del:true}:{path:f.path,value:v};})});
    });
    if(gone&&!disposed)o.note(gone);
    return out;
  };
  var keep=function(ops,now){
    if(disposed){box((boxOps||[]).concat(ops));return;}
    if(!unsent.length)begin();
    queued(ops,1);unsent=unsent.concat(ops);box(unsent);
    if(!unsentT)unsentT=setTimeout(resend,now?0:Math.min(30000,1000*Math.pow(2,unsentN)));
    report();
  };
  var resend=function(){
    unsentT=null;if(disposed||!unsent.length)return;
    unsentN++;
    var was=unsent;queued(was,-1);unsent=[];
    var ops=latest(was);
    if(ops.length)send(ops,true);
    end();
    /* Firestore yazımı kendi deposuna milisaniyeler içinde işler; işleyemezse söz hemen düşer (keep yedeği yeniden yazar).
       Yedek bu süre dolunca silinir: kuyruktaki yazımla birlikte kalsaydı bir sonraki açılışta eski değeri geri yazabilirdi. */
    clearTimeout(boxT);boxT=setTimeout(function(){if(!unsent.length){unsentN=0;box(null);}},3000);
    report();
  };
  var send=function(ops,direct){
    if(unsent.length&&!direct){queued(ops,1);unsent=unsent.concat(ops);box(unsent);report();return chain;}
    if(boxOps&&!direct)box(boxOps.concat(ops));
    begin();report();
    if(direct||(!serialWait&&o.flag&&o.flag('pipeWrite'))){
      st.pipeN++;
      var t1=smNow(),h1=true;
      handed(ops,1);
      var p=smWrite(o.fs,o.wsPath,ops,o.K,wopt({noRetry:true})).then(function(r){
        handed(ops,-1);h1=false;ack(t1);
        if(r.retry){st.pipeRetry++;return reassert(r.retry);}
      }).catch(function(e){
        if(h1)handed(ops,-1);
        if(localFail(e)){keep(ops);return;}
        if(o.trip)try{o.trip('pipeWrite','yazım hatası: '+String((e&&(e.code||e.message))||e));}catch(x){}
        failSync(e);
      }).then(function(){end();report();});
      chain=chain.then(function(){return p;});
      return chain;
    }
    serialWait++;
    var t0=0;
    queued(ops,1);
    var hd=false;
    chain=chain.then(function(){t0=smNow();var w=smWrite(o.fs,o.wsPath,ops,o.K,wopt());queued(ops,-1);handed(ops,1);hd=true;return w;}).then(function(r){
      ack(t0);
      if(!disposed&&r.failed.length)o.note(r.failed.length);
    }).catch(function(e){if(localFail(e)){if(hd){handed(ops,-1);hd=false;}keep(ops);return;}failSync(e);}).then(function(){if(hd)handed(ops,-1);serialWait--;end();report();});
    return chain;
  };
  /* Ekrandaki veri en son gönderilenden farklıysa farkı gönder; uygulanan yazım listesini döner. */
  var flush=function(){
    var d=o.getData();
    if(disposed||!docs||newer||held||d===handled)return[];
    var t0=smNow(),before=docs,c=compute(handled,d,docs),next=c.next,ops=c.ops;
    if(gate(ops,before,next)){report();return[];}   // tutuldu: handled ilerlemez, bırakılınca yeniden hesaplanır
    handled=d;
    var dt=smNow()-t0;
    st.flushN++;st.flushMs+=dt;if(dt>st.flushMax)st.flushMax=dt;st.opsN+=ops.length;
    docs=next;
    if(ops.length){noteSent(ops,next);send(ops);}
    if(c.kind!=='full')cdocs=null;
    else{   // gölge: aday aynı düzenlemeyi kendi zinciriyle yapsaydı aynı yazımları üretir miydi
      var t1=smNow(),cb=cdocs||before,cn=smToDocs(c.pd,cb,memo),co=smDiff(cb,cn,memo);
      st.shN++;st.shMs+=smNow()-t1;
      if(opsKey(co)!==opsKey(ops)){
        st.shMiss++;
        var a=co.map(function(x){return x.path;}),b=ops.map(function(x){return x.path;});
        var dp=b.filter(function(x){return a.indexOf(x)<0;}).concat(a.filter(function(x){return b.indexOf(x)<0;}));
        if(o.shadow)try{o.shadow('incMap','gölge: yazımlar farklı ('+(dp.slice(0,4).join(', ')||'aynı yollar, farklı içerik')+')');}catch(e){}
        cdocs=next;for(var mk in memo)delete memo[mk];
      }else cdocs=cn;
    }
    if(dt>SM_SLOW_MS){var nd=0;for(var k in next)nd++;st.docs=nd;slow('gönderim',dt,'belge='+nd+' yazım='+ops.length);}
    return ops;
  };
  var onDocs=function(incoming,info){
    if(tooNew(incoming)){
      if(!newer){newer=true;var e=new Error('Veri bu uygulamadan daha yeni bir sürümle yazılmış; sayfayı yenile.');e.code='newer-format';o.error(e);}
      return;
    }
    newer=false;
    bin=off;
    lastPending=!!info.pending;fromCache=!!info.fromCache;
    if(!lastPending||inflight)pendAt=0;else if(!pendAt)pendAt=Date.now();
    /* EKSİK ÖNBELLEK VERİ SAYILMAZ. Sunucuya ulaşılamayınca Firestore, önbelleğinde olmayan koleksiyon için BOŞ bir görüntü
       üretir. (1) İlk veri: kök belge önbellekte yoksa hesap boş değil, henüz gelmemiştir; boş gösterilseydi kişi boş bir
       hesabı düzenlerdi. (2) Dinleyici yeniden kurulduysa ekrandaki bir belgenin önbellekte olmaması silindiği anlamına
       gelmez; ekran yerinde kalır. İkisinde de sunucunun cevabı beklenir. */
    if(fromCache&&(docs===null?!incoming['']:fullNext&&Object.keys(docs).some(function(p){return incoming[p]===undefined&&!waitQ[p];}))){report();return;}
    /* Önceki oturumda cihaz deposuna işlenemeyen yazımlar: ilk verinin üstüne konur ve hemen gönderilir. */
    if(!docs&&!boxRead&&o.outbox){
      boxRead=true;
      var sv=null;try{sv=o.outbox.get();}catch(e){}
      if(Array.isArray(sv)&&sv.length)keep(sv,true);
    }
    (info.paths||[]).forEach(function(p){if(info.pend&&info.pend[p])pendSet[p]=1;else delete pendSet[p];});
    (info.settled||[]).forEach(function(p){delete pendSet[p];});
    var whole=fullNext;fullNext=false;
    var ro=rdOn()&&!whole,settle=ro&&!!(info.settled&&info.settled.length);   // onayı gelen belge: sessiz olay değil
    /* SESSİZ OLAY (metaSkip, senkron hız planı R2): hiçbir belge değişmedi — yazımın sunucu onayı ya da
       önbellek→sunucu geçişi. Gelen belgeler bir öncekinin AYNISI olduğundan yeniden birleştirmenin
       yapabileceği tek şey, gönderilmiş ama henüz yankısı gelmemiş bir yerel düzenlemeyi ekranda bir an geri
       almaktır (eski bir onay olayı, sonraki düzenlemeden önce işlenirse). Bayrak açıkken atlanır; ekranda
       gönderilmemiş bir düzenleme varsa her zamanki gibi gönderilir.
       Atlamanın dayandığı tek varsayım ("hiçbir belge değişmedi") HER sessiz olayda kimlikle doğrulanır
       (ucuz; bayrak kapalıyken de: gölge). Tutmazsa sayılır, bayrak bu oturumda kapanır ve tam yol yürür. */
    var quiet=info.changed===false&&docs!==null&&!settle,skipOn=false;
    if(quiet){
      st.quietN++;
      skipOn=!!(o.flag&&o.flag('metaSkip'));
      if(!smSameRefs(lastIn,incoming)){
        st.quietMiss++;quiet=false;
        if(o.shadow)try{o.shadow('metaSkip',skipOn?'açık':'gölge');}catch(e){}
        if(skipOn&&o.trip)try{o.trip('metaSkip','sessiz denen olayda belgeler değişmişti');}catch(e){}
      }else if(skipOn){st.quietSkip++;flush();report();return;}
    }
    var prevIn=lastIn;lastIn=incoming;
    /* KENDİ YAZIMININ YANKISI (echoSkip, senkron hız planı R2): değişen belgelerin HEPSİ bu cihazın son
       gönderdiğiyle (docs) içerikçe aynıysa gelen hâl ekrandakinin aynısıdır: tam yol (bütün belgelerden
       veriyi kurup bütün veriyi metne çevirmek) yalnızca bunu doğrulardı. Karar ucuz: yalnızca değişen
       birkaç belge karşılaştırılır. Dayandığı tek varsayım — listede olmayan belge değişmedi — nesne
       kimliğiyle doğrulanır (bayrak kapalıyken de: gölge); tutmazsa sayılır, bayrak bu oturumda kapanır.
       Gönderilmiş daha yeni bir sürümün arkasından gelen ESKİ yankı (aynı belge, eski içerik) yankı
       sayılmaz: başka cihaz aynı değeri yazmış olabilir; o hâlde tam yol yürür. */
    var echo=false,echoOn=false;
    if(!quiet&&docs&&info.paths&&info.paths.length&&prevIn){
      st.ownN++;
      echoOn=!!(o.flag&&o.flag('echoSkip'));
      if(!smSameRefsExcept(prevIn,incoming,info.paths)){
        st.ownMiss++;
        if(o.shadow)try{o.shadow('echoSkip',echoOn?'açık':'gölge');}catch(e){}
        if(echoOn&&o.trip)try{o.trip('echoSkip','değişen belge listesi eksikti');}catch(e){}
      }else{
        /* Her değişen belge: (a) son gönderilenle aynı (yankı) ya da (b) STALEECHO: Firestore'da bu cihazın
           onaylanmamış yazımını taşıyor VE içeriği bu cihazın o belge için gönderdiği eski sürümlerden biri —
           yani daha yeni sürüm zaten ekranda ve yolda (Firestore yazımları sırasıyla uygular). Onaylanmamış yazım
           yoksa (sunucunun son sözü; başka cihaz aynı değeri yazmış olabilir) (b) asla sayılmaz → tam yol. */
        var stale=false;
        echo=info.paths.every(function(p){
          var inI=incoming[p]!==undefined,inD=docs[p]!==undefined;
          var ci=inI?smCanon(incoming[p]):'∅';
          if(inI===inD&&(!inI||ci===smCanon(docs[p])))return true;
          if(info.pend&&info.pend[p]&&sent[p]&&sent[p].indexOf(ci)>=0){stale=true;return true;}
          return false;
        });
        if(echo&&!stale)st.ownHit++;
        if(echo&&stale)st.staleHit++;
        var staleOn=stale&&!!(o.flag&&o.flag('staleEcho'));
        if(echo&&!settle&&(stale?staleOn:echoOn)){if(stale)st.staleSkip++;else st.ownSkip++;flush();report();return;}
      }
    }
    // Sunucunun son sözünü taşıyan (onaylanmamış yazımı olmayan) belgelerin gönderim geçmişi sıfırlanır.
    if(info.paths)info.paths.forEach(function(p){if(!(info.pend&&info.pend[p]))delete sent[p];});
    var t0=smNow();
    var base=docs,local=[],hold=!!held;
    if(base){
      var d=o.getData();
      if(d!==handled){
        var lc=compute(handled,d,base);local=lc.ops;
        if(!hold&&gate(local,base,lc.next))hold=true;
        if(!hold){handled=d;if(local.length){noteSent(local,lc.next);send(local);}}
      }
    }
    /* unsent (gönderilemeyen, yeniden denenecek) yazımlar gelen belgelerde yoktur: üstüne uygulanır; local onların arkasına
       eklenmiştir (send), sigorta tutuyorsa ayrıca eklenir. whole: dinleyici yeni kuruldu, sırada bekleyen yazımın belgesi
       gönderilmiş hâliyle okunur (viewDocs). */
    if(whole&&base&&!hold)incoming=viewDocs(incoming,base,null,true);
    var over=unsent.length?(hold?unsent.concat(local):unsent):local;
    var merged=over.length?smApply(incoming,over).docs:incoming;
    if(!base&&unsent.length)noteSent(unsent,merged);
    if(hold){
      if(unsent.length)incoming=smApply(incoming,unsent).docs;
      /* Sigorta bir gönderimi tutuyor: düzenleme gönderilmez, bulutun hâli gelen belgelerdir. Ekran düzenlemeyi gelen
         verinin üstünde göstermeye devam eder; bırakılınca (release) fark gelen belgelere göre yeniden hesaplanır. */
      docs=incoming;cdocs=null;
      var rb=o.fromDocs(incoming),scr=local.length?o.fromDocs(merged):rb,cur0=o.getData();
      handled=rb;
      if(smCanon(o.prep(scr))!==smCanon(o.prep(cur0))){o.apply(scr,{cur:cur0,base:base,merged:merged});st.applyN++;}
      report();return;
    }
    docs=merged;cdocs=merged;
    var cur=o.getData();
    if(rd&&!base)rd.sync(merged);   // ilk olay: okuyucu yalnızca belgeleri öğrenir
    else if(ro){
      /* Belge başına okuma: değişen ve onaylanmamış yazım taşımayan belgeler + onayı gelenler yeniden kurulur. Sırada bekleyen
         ya da Firestore'a verilip sonucu dönmemiş yazımın belgesi, gelen hâli değil gönderilmiş hâliyle okunur (bkz. viewDocs). */
      var trig=[];
      (info.paths||[]).forEach(function(p){if(info.pend&&info.pend[p])st.rdSkip++;else trig.push(p);});
      (info.settled||[]).forEach(function(p){trig.push(p);});
      var V=viewDocs(merged,base,info.settled,true);
      var t2=smNow(),pc=o.prep(cur),m=null;
      try{m=rd.read(pc,V,trig);}catch(e){m=null;if(o.shadow)try{o.shadow('incRead','okuma hatası: '+String((e&&e.message)||e));}catch(x){}}
      if(m!==null){
        /* Denetleyicinin belgeleri ekranın okunduğu hâldir: bekleyen yazımın belgesi gönderilmiş hâliyle kalır. Gelen hâl
           (başka cihazın aynı belgeye yazdığı) onay gelince okunur. Gelen hâl alınsaydı bu arada yapılan yerel düzenleme,
           birimi yeniden eşlerken ekranda olmayan o değişikliği silme diye gönderirdi (senkron S6, N istemci testi). */
        if(V!==merged){docs=V;cdocs=null;}
        var rdt=smNow()-t2;st.rdN++;st.rdMs+=rdt;if(rdt>st.rdMax)st.rdMax=rdt;
        var nv=m===pc?cur:o.view(m);
        if(nv!==cur){handled=nv;o.apply(nv,{cur:cur,base:base,merged:merged});st.applyN++;}
        else handled=cur;
        var dti=smNow()-t0;
        st.echoN++;st.echoMs+=dti;if(dti>st.echoMax)st.echoMax=dti;
        if(dti>SM_SLOW_MS)slow('gelen',dti,'artımlı'+(nv!==cur?' ekrana kondu':' ekran aynı'));
        report();return;
      }
      st.rdFall++;
    }
    var pc0=rd&&base&&!ro?o.prep(cur):null;   // gölge için: ortak sezonlar gelen veriyle güncellenmeden önce
    /* Gölge, bayrak açıkken okunacak belgelerle (V) yapılır ve aynı belgelerin tam kurulumuyla karşılaştırılır: sırada bekleyen
       yazım varken ekran gelen belgelerin önündedir; tam yol onu bir an geri alır, artımlı okuma korur — bu fark hata değildir. */
    var V0=pc0?viewDocs(merged,base,info.settled):null;
    var remote=o.fromDocs(merged);
    var cr=smCanon(o.prep(remote));
    var applied=!base||cr!==smCanon(o.prep(cur));
    if(applied){
      handled=remote;o.apply(remote,{cur:cur,base:base,merged:merged});st.applyN++;
      /* Ekran artık gelen belgeleri gösteriyor. Bir belgenin en son gönderilen sürümü ekranda değilse (tam yol, sıradaki
         yazımın yankısı gelmeden onu geri aldı) gönderim geçmişi silinir: staleEcho'nun dayandığı "daha yeni sürüm zaten
         ekranda" varsayımı o belge için artık tutmaz; yankısı atlansaydı ekran eski sürümde kalırdı (senkron S6). */
      for(var sp in sent){var sh=sent[sp];if(sh[sh.length-1]!==(merged[sp]===undefined?'∅':smCanon(merged[sp])))delete sent[sp];}
    }
    else handled=cur;
    if(pc0){   // gölge: artımlı okuma aynı ekranı kurar mıydı
      var t3=smNow(),mm=null,why='';
      /* Gölge önceki denemede V0'ı gördü. Ancak ekrandaki pc0 tam yolun
         sonucundan ve aradaki yerel yazımlardan geliyor. İki okumanın da
         aynı tabandan başlaması gerekir, yoksa gecikmiş yankıda bir alan
         değişmemiş sanılır. Yerel düzenleme henüz gönderilmediyse lc onun farkıdır. */
      try{rd.sync(local.length?lc.next:base);mm=rd.read(pc0,V0,null);}catch(e){why='okuma hatası: '+String((e&&e.message)||e);}
      st.rdSh++;
      if(mm===null){st.rdFall++;if(why&&o.shadow)try{o.shadow('incRead','gölge: '+why);}catch(x){}}
      else{
        var iv=mm===pc0?cur:o.view(mm);
        var piv=o.prep(iv),rv=V0===merged?remote:o.fromDocs(V0),pr=V0===merged?null:o.prep(rv);
        if(smCanon(piv)!==(pr?smCanon(pr):cr)){st.rdMiss++;if(o.shadow)try{o.shadow('incRead','gölge: artımlı okuma tam kurulumdan farklı ('+smWhere(piv,pr||o.prep(remote)).slice(0,120)+')');}catch(x){}}
      }
      st.rdShMs+=smNow()-t3;
    }
    else if(rd&&ro)rd.sync(merged);
    if(quiet&&applied)st.quietRevert++;
    if(echo&&applied){if(stale)st.staleRevert++;else st.ownRevert++;}   // gölge: tam yol yankı olayında ekranı değiştirdi (geri aldı)   // gölge: tam yol sessiz olayda ekranı değiştirdi (yankısı gelmemiş düzenlemeyi geri aldı)
    var dt=smNow()-t0;
    st.echoN++;st.echoMs+=dt;if(dt>st.echoMax)st.echoMax=dt;
    if(dt>SM_SLOW_MS){var nd=0;for(var k in merged)nd++;st.docs=nd;slow('gelen',dt,'belge='+nd+(applied?' ekrana kondu':' ekran aynı'));}
    report();
  };
  return{
    start:function(){
      if(disposed||off)return;
      if(!waitAt)waitAt=Date.now();
      off=smListen(o.fs,o.wsPath,onDocs,lisFail,o.teams,{onServer:seen,onTrash:function(){bin=off;if(o.onTrash)o.onTrash();}});
      if(!bin)bin=off;
    },
    /* Dinleyicileri yeniden kur (biri ölmüş ya da bağlantı dönmesine rağmen susmuşsa). Ekrandaki veri, gönderilmiş ve
       bekleyen yazımlar korunur; yeni dinleyicinin ilk cevabı ekranla tam yoldan karşılaştırılır. */
    restart:function(){
      if(disposed)return;
      if(off){off();off=null;}
      lisErr=null;lastIn=null;fullNext=true;fromCache=true;pendSet={};
      this.start();report();
    },
    /* Bağlantının durumu (bkz. smGuard). Zamanlar Date.now(), 0 = yok. */
    health:function(){return{ready:docs!==null,server:lastSrv,busy:busyAt,pend:pendAt,wait:held?0:waitAt,
      dead:lisErr?lisAt:0,deadN:lisN,unsent:unsent.length,unsentN:unsentN,serial:serialWait,failed:failedSync,newer:newer};},
    seen:seen,
    /* Gönderilmemiş ya da sunucunun onaylamadığı düzenleme var mı (çıkış sorusu). */
    pending:function(){return inflight>0||lastPending||!!held||(docs!==null&&!newer&&o.getData()!==handled);},
    // stop yalnızca dinlemeyi durdurur. Kulüp değişiminde eski denetleyici
    // tamamen bırakılır. Geç gelen onaylar yeni ekranı etkileyemez.
    stop:function(){if(off){off();off=null;}},
    dispose:function(){if(!disposed&&unsent.length)box(unsent);disposed=true;clearTimeout(unsentT);this.stop();},
    changed:flush,                      // ekranda veri değişti
    ready:function(){return docs!==null;},
    idle:function(){return chain;},     // bekleyen yazımlar bitince çözülür (testler, çıkış)
    stats:function(){var r={};for(var k in st)r[k]=st[k];return r;},   // ölçüm (tanı penceresi)
    /* YENİDEN TABANLAMA. Gelen veri ekrana konurken (apply) ekranda henüz işlenmemiş bir güncelleme sırada olabilir
       (React güncellemeleri toplar; Firestore dinleyicisi arada çalışabilir). Gelen veriyi düz değer olarak koymak o
       güncellemeyi SİLİYORDU — hiç gönderilmeden. Burada o güncellemenin farkı (cur → son, belgeler düzeyinde, cur'un
       dayandığı belgelere göre) gelen birleşik belgelerin üstüne uygulanır ve ekrana konacak veri döner; gönderimi
       her zamanki gönderim turu (veri değişti → flush) yapar. Fark yoksa null. Saf: yan etkisi yok. */
    rebase:function(latest,c){
      if(!c||!c.base||!c.merged||latest===c.cur)return null;
      var a=smToDocs(o.prep(c.cur),c.base),b=smToDocs(o.prep(latest),c.base),lops=smDiff(a,b);
      if(!lops.length)return null;
      st.rebaseN++;
      return o.fromDocs(smApply(c.merged,lops).docs);
    },
    /* Onarım ağı (incMap, scopeWrite ya da incRead açıkken): ekrandaki veriyi tam eşlemeyle (ezbersiz, kapsamsız) belgelere
       çevirip elimizdekiyle karşılaştırır. Fark ezberin ya da kapsamın kaçırdığı bir değişikliktir (ör. ekranın veriyi
       yerinde değiştirmesi): gönderilir, ezber sıfırlanır, açık bayraklar bu oturumda kapanır. incRead açıkken ayrıca
       ekran belgelerin tam kurulumuyla karşılaştırılır (bkz. belge başına okuma).
       Döner: { skipped } | { ops: fark sayısı, read?: 1 }. Pahalıdır (tam eşleme): boşta ve seyrek çağrılır. */
    reconcile:function(){
      var inc=incOn(),sc=scopeOn(),ro=rdOn();
      if(disposed||!docs||newer||held||(!inc&&!sc&&!ro))return{skipped:true};
      flush();
      if(held)return{skipped:true};
      var res={ops:0};
      if(inc||sc){
        var ref=smToDocs(o.prep(o.getData()),docs),rops=smDiff(docs,ref);
        if(nlOn()&&rops.length){
          /* normLocal: belgelerin okunuşu (normalleştirilmiş) ekranla karşılaştırılır; yalnızca farklı birimler gönderilir.
             Ham belgelerle fark normalleştirmeyi de içerir, o yazılmaz. */
          var rk=keepUnits(rops,smUnitsChanged(smToDocs(o.prep(o.fromDocs(docs)),docs),ref),docs,ref);
          if(!smCoupled(rk,docs,ref))rops=rk;
          if(rops.length)ref=smApply(docs,rops).docs;
        }
        st.reconN++;
        if(rops.length){
          st.reconMiss++;
          var ps=rops.map(function(x){return x.path;}),why='boşta tam karşılaştırma '+rops.length+' fark buldu';
          [inc&&'incMap',sc&&'scopeWrite'].forEach(function(n){
            if(!n)return;
            if(o.shadow)try{o.shadow(n,'uzlaşma: '+rops.length+' değişiklik kaçmıştı ('+ps.slice(0,4).join(', ')+')');}catch(e){}
            if(o.trip)try{o.trip(n,why);}catch(e){}
          });
          for(var mk in memo)delete memo[mk];
          docs=ref;own=null;noteSent(rops,ref);send(rops);
        }
        res.ops=rops.length;
      }
      /* Okuma tarafı (incRead): yolda ya da onay bekleyen yazım yokken ekran, belgelerin tam kurulumuyla aynı olmalı. */
      if(ro&&!inflight&&!any(pendSet)&&!any(waitQ)&&!any(handQ)){
        var full=o.fromDocs(docs),cur=o.getData();
        st.reconN++;
        if(smCanon(o.prep(full))!==smCanon(o.prep(cur))){
          st.rdRecon++;st.reconMiss++;
          if(o.shadow)try{o.shadow('incRead','uzlaşma: ekran tam kurulumdan farklıydı');}catch(e){}
          if(o.trip)try{o.trip('incRead','boşta tam karşılaştırma ekranı farklı buldu');}catch(e){}
          handled=full;o.apply(full,{cur:cur,base:docs,merged:docs});st.applyN++;res.read=1;
        }
      }
      return res;
    },
    /* Toplu silme sigortasının tuttuğu gönderim: { n, sample } | null. */
    held:function(){return held;},
    /* ÇÖP KUTUSU (S4). trash(): silme grupları (smTrashGroups). restore(g): grubun belgelerinden silme işaretleri kaldırılır,
       kayıtlar çöpteyken aldıkları düzenlemelerle döner (koçanlar kaldırılır). Takımı ayrı bir grupla çöpteyse önce o geri
       alınmalı: { blocked:'team', label }. purge(g): grup hemen kalıcı silinir. İkisi de { n, failed } döner. */
    trash:function(){return smTrashGroups(bin&&bin.trash?bin.trash():{});},
    restore:async function(g){
      var t=bin&&bin.trash?bin.trash():{},ps=Object.keys(t).filter(function(p){return t[p]._delG===g;});
      for(var i=0;i<ps.length;i++){   // üst kayıt (takım, sporcu) başka bir grupla çöpteyse geri alınan kayıt görünmezdi
        var s=ps[i].split('/'),tp=s[0]==='teams'&&s.length>2?'teams/'+s[1]:null,d=t[ps[i]];
        if(tp&&t[tp]&&t[tp]._delG!==g)return{blocked:'team',label:smTrashLabel(tp,t[tp],t)};
        var ap=tp&&SM_ATH_COLS[s[2]]&&d._a!=null?tp+'/athletes/'+d._a:null;
        if(ap&&t[ap]&&t[ap]._delG!==g)return{blocked:'athlete',label:smTrashLabel(ap,t[ap])};
      }
      var un=SM_DEL_KEYS.map(function(k){return{path:[k],del:true};});
      var ops=ps.map(function(p){return smTrashStub(t[p])?{op:'delete',path:p}:{op:'update',path:p,fields:un};});
      var r=await smWrite(o.fs,o.wsPath,ops,o.K);
      return{n:ops.length,failed:r.failed.length};
    },
    purge:async function(g){
      var t=bin&&bin.trash?bin.trash():{};
      var ops=Object.keys(t).filter(function(p){return t[p]._delG===g;}).map(function(p){return{op:'delete',path:p};});
      var r=await smWrite(o.fs,o.wsPath,ops,o.K);
      return{n:ops.length,failed:r.failed.length};
    },
    /* Kişinin cevabı: true → tutulan düzenleme (ve arkasından yapılanlar) gönderilir; false → ekran buluttaki hâle
       döner (gönderilmemiş düzenlemeler geri alınır). */
    release:function(ok){
      if(!held)return;
      held=null;
      if(ok){bypass=true;try{flush();}finally{bypass=false;}}
      else if(docs){var remote=o.fromDocs(docs),cur=o.getData();handled=remote;o.apply(remote,{cur:cur,base:docs,merged:docs});st.applyN++;}
      report();
    },
  };
}

/* ── BAĞLANTI BEKÇİSİ (docs/telefon-ve-senkron-plani.md A1) ─────────────────
   Telefon cebe girince tarayıcı sayfayı dondurur, ağ el değiştirir ve Firestore'un bağlantısı sessizce ölebilir: cihaz "eşit"
   görünür ama öbür cihazda yapılan değişiklik hiç gelmez, kendi yazımı da onay alamaz. Eski senkronun bu işi yapan bekçileri
   (450) yeni yapıda çalışmaz; yeni yapının bekçisi budur. Ekranla ve React'la işi yok: saat ve bağlantı dışarıdan verilir
   (sync-guard-test.js sahte saatle, rules-test/test/guard.test.js donmuş bir bağlantıyla sınar). o: {
     health()            denetleyicinin durumu (smController.health)
     seen()              sunucuya ulaşıldı (denetleyicinin saatini ilerletir)
     restart()           dinleyicileri yeniden kur
     probe() → söz       sunucudan küçük bir okuma. Dinleyicilerle AYNI akıştan gider ve hiçbir dinleyicinin izlemediği bir
                         belgeyi okur: izlenen bir belge için Firestore sunucuya sormadan elindekini döner
     kick(sebep)         bağlantıyı kapatıp açar (450 → kickNetwork; kendi aralığını kendisi tutar) → söz | false
     ensure(), ok()      yarım kalan açılışı tamamla; bağlantı sağlıklı (kick aralığını sıfırla)
     hidden(), online(), editing()   sayfa arkada mı; cihaz ağa bağlı mı; kişi o an yazıyor mu
     switchTransport()   öteki taşımaya geçilip sayfa yenilenecekse true (isteğe bağlı)
     reload(sebep)       sayfa yenilenecekse true (isteğe bağlı; aralığını kendisi tutar)
     log(mesaj, ek)
   }
   tick() birkaç saniyede bir, wake(zorla) sayfa öne gelince ya da ağ dönünce, hide() arkaya geçince çağrılır. */
var SM_GUARD={
  probe:4000,      // yoklama bu kadar bekler
  wakeProbe:2500,  // uygulamaya dönünce: kişi ekrana bakıyor, daha az beklenir
  gap:20000,       // bu kadar arkada kalan sayfa dönünce sınanır
  silent:20000,    // bu kadar sessizlikten sonra (her şey eşitken de) sunucuya sorulur
  ack:15000,       // yazım bu kadar onay beklediyse bağlantı sınanır
  ackMax:45000,    // sunucu cevap verdiği hâlde yazım bu kadar bekliyorsa bağlantı yenilenir (yazım ayrı akıştan gider)
  first:8000,      // açılışta sunucudan bu kadar ses gelmediyse sınanır
  stall:25000,     // açılışta bu kadar ses gelmediyse öteki taşıma denenir
  wait:20000,      // sunucu cevap verdiği hâlde bu kadar eşitlenemediyse bağlantı, 2 katında dinleyiciler yenilenir
  retry:8000,      // başarısız yoklamadan sonraki yoklama
  unsent:5,        // yazım üst üste bu kadar kez cihaz deposuna işlenemediyse (~30 sn) sayfa yenilenir
  dead:2000,deadMax:60000};
function smGuard(o){
  var T=SM_GUARD,now=o.now||Date.now,log=o.log||function(){};
  var started=now(),hidAt=0,busy=null,nextAt=0,lastRestart=0,crashed='';
  var sec=function(t){return Math.round((now()-t)/1000)+' sn';};
  var kick=function(why){var k=o.kick(why);return k||false;};
  /* Sunucu cevap verdi mi? Yetki reddi de cevaptır. Vermezse bağlantı yeniden açılır. Aynı anda tek yoklama. */
  var check=function(ms,why){
    if(busy)return busy;
    busy=new Promise(function(res){
      var done=false,fin=function(v){if(done)return;done=true;clearTimeout(t);res(v);};
      var t=setTimeout(function(){fin('timeout');},ms),p;
      try{p=o.probe();}catch(e){p=Promise.reject(e);}
      Promise.resolve(p).then(function(){fin('');},function(e){var c=String((e&&(e.code||e.message))||e);fin(/permission-denied|not-found|unauthenticated|resource-exhausted/.test(c)?'':c);});
    }).then(function(err){
      busy=null;
      if(!err){o.seen();if(o.ok)o.ok();return true;}
      nextAt=now()+T.retry;
      /* Firestore istemcisi kendi iç hatasıyla durduysa bağlantıyı açmak onu diriltmez; tek yol sayfayı yenilemek. */
      if(/INTERNAL ASSERTION FAILED|AsyncQueue|already been terminated/i.test(err)){crashed=err;return false;}
      log('v2: sunucu cevap vermedi ('+why+')',err);
      kick(why);
      return false;
    });
    return busy;
  };
  var restart=function(why){lastRestart=now();log('v2: dinleyiciler yeniden kuruluyor',why);o.restart();};
  return{
    tick:function(){
      if(o.ensure)o.ensure();
      if(o.hidden()||!o.online()||busy)return;
      var h=o.health(),t=now();
      if(h.newer)return;
      /* Depo ya da istemci çöktü: gönderilmemiş yazımlar ayrıca saklı (outbox), açılışta sürer. Kişi yazarken yenilenmez. */
      if((crashed||h.unsentN>=T.unsent)&&o.reload&&!o.editing()&&o.reload(crashed?'Firestore istemcisi durdu':'cihaz deposu yazımı işlemiyor'))return;
      if(h.dead){   // dinleyici öldü: 2, 4, 8 … en çok 60 sn aralıkla yeniden kurulur
        if(t-h.dead>=Math.min(T.deadMax,T.dead*Math.pow(2,Math.max(0,h.deadN-1))))restart('dinleyici öldü ('+h.deadN+')');
        return;
      }
      if(t<nextAt)return;
      if(!h.server){   // bu oturumda sunucudan hiç ses yok
        if(t-started>T.stall&&o.switchTransport&&!o.editing()&&o.switchTransport())return;
        if(t-started>T.first)check(T.probe,'açılıştan beri sunucudan ses yok');
        return;
      }
      if(h.busy&&t-h.busy>T.ack){
        if(t-h.busy>T.ackMax){nextAt=t+T.retry;kick('yazım '+sec(h.busy)+' onay bekliyor');return;}
        nextAt=t+T.retry;check(T.probe,'yazım onay bekliyor');return;
      }
      if(h.pend&&t-h.pend>T.ack){nextAt=t+T.retry;kick('önceki oturumun yazımı '+sec(h.pend)+' bekliyor');return;}
      if(h.wait&&!h.busy&&!h.pend&&t-h.wait>T.wait){
        if(t-h.wait>2*T.wait&&t-lastRestart>T.deadMax){restart(sec(h.wait)+' eşitlenemedi');return;}
        nextAt=t+T.retry;kick(sec(h.wait)+' eşitlenemedi');return;
      }
      if(t-h.server>T.silent)check(T.probe,'dinleyicilerden ses yok');
    },
    hide:function(){if(!hidAt)hidAt=now();},
    /* Döner: yoklama sözü (true: bağlantı canlı) ya da null (sınanmadı). */
    wake:function(force){
      var gap=hidAt?now()-hidAt:0;hidAt=0;
      if(gap)started=Math.max(started,now()-T.first);   // arkada geçen süre "hiç ses yok" süresine sayılmaz
      if(o.hidden()||!o.online()||(!force&&gap<T.gap))return null;
      nextAt=0;
      if(o.health().dead){restart('uygulamaya dönüldü');return null;}
      return check(T.wakeProbe,gap?'uygulamaya dönüldü, ara '+Math.round(gap/1000)+' sn':'ağ geri geldi');
    },
  };
}

/* ── TAŞIMA (senkron Faz 3) ─────────────────────────────────────────────────
   Eski tek-JSON hesabını yeni yapıya taşır. o: {
     fs, uid, K, data            veri: buluta gidecek hâl (cihaza ait alanlar atılmış), eski manifestin
                                 `rev`'ine karşılık gelen, ekranda senkronlanmış durum
     lockLegacy()                eski yapıyı kilitler (manifeste migratedTo); başka cihaz arada yazdıysa
                                 hata fırlatır (iyimser kilit: base == rev) → taşıma "tamamlanmadı" kalır
     log(adım, ayrıntı)
   }
   Adımlar: ön kontrol → çalışma alanı + sahip üyeliği (migrated:false) → var olanla hedef arasındaki
   fark yazılır (yarıda kalmış deneme kaldığı yerden sürer) → SUNUCUDAN geri okunup birebir
   karşılaştırılır → eski yapı kilitlenir → migrated:true. Herhangi bir adım düşerse işaret konmaz,
   uygulama eski düzende kalır; eski veri hiçbir zaman silinmez. */
function smReadAll(fs,wsPath){
  return new Promise(function(res,rej){
    var off=smListen(fs,wsPath,function(docs,info){if(info.fromCache)return;off();res(docs);},function(e){try{off();}catch(x){}rej(e);});
  });
}
async function smMigrate(o){
  var wsPath='workspaces/'+o.uid,log=o.log||function(){};
  var target=smToDocs(o.data);
  // 1) ön kontrol
  var chk=smCheckDocs(target);
  var bad=chk.issues.filter(function(i){return i.kind!=='nested-array';});
  if(bad.length)return{ok:false,step:'precheck',issues:bad};
  if(smCanon(smFromDocs(target))!==smCanon(o.data))return{ok:false,step:'precheck',issues:[{kind:'round-trip'}]};
  log('ön kontrol',chk.count+' belge');
  // 2) çalışma alanı + sahip üyeliği
  var wsRef=o.fs.doc(wsPath),ws=await wsRef.get();
  if(ws.exists&&ws.data().migrated===true)return{ok:true,step:'done',already:true};
  /* Kalmış bir geri dönüş işareti kilitten ÖNCE kalkar: işaret dururken kurallar kilitli eski yapıya yazıma izin verir
     (bkz. smRollback). */
  if(ws.exists&&ws.data().rollbackAt!=null){await wsRef.update({rollbackAt:o.K.FieldValue.delete()});log('geri dönüş işareti','kaldırıldı');}
  if(!ws.exists){
    var b=o.fs.batch();
    b.set(wsRef,{name:'',ownerUid:o.uid,schemaVersion:SM_VERSION,migrated:false,createdAt:o.K.FieldValue.serverTimestamp()});
    b.set(o.fs.doc(wsPath+'/members/'+o.uid),{uid:o.uid,role:'owner',teams:['*']});
    await b.commit();
    log('çalışma alanı','kuruldu');
  }
  // 3) var olanla hedefin farkı (önceki yarım deneme dahil)
  var existing=await smReadAll(o.fs,wsPath);
  var ops=smDiff(existing,target);
  var w=await smWrite(o.fs,wsPath,ops,o.K);
  log('yazım',w.written+' işlem');
  if(w.failed.length)return{ok:false,step:'write',failed:w.failed};
  // 4) sunucudan geri oku, birebir karşılaştır
  var back=await smReadAll(o.fs,wsPath);
  if(smCanon(smFromDocs(back))!==smCanon(o.data))return{ok:false,step:'verify'};
  log('doğrulama','birebir');
  // 5) eski yapıyı kilitle (arada başka cihaz yazdıysa burada düşer)
  try{await o.lockLegacy();}catch(e){return{ok:false,step:'lock',error:String((e&&(e.code||e.message))||e)};}
  log('eski yapı','kilitlendi');
  // 6) işaret: uygulama yeni yapıya geçer
  await wsRef.update({migrated:true,migratedAt:o.K.FieldValue.serverTimestamp()});
  log('işaret','migrated=true');
  return{ok:true,step:'done',docs:chk.count,written:w.written};
}
/* ── GERİ DÖNÜŞ (geçiş planı §7.5, senkron S7) ────────────────────────────────
   Taşınmış hesabı yeni yapıdan eski yapıya döndürür; yeni yapıda yapılan düzenlemeler eski yapıya taşınır. o: {
     fs, uid, K, json            json: eski senkronun yazacağı biçimde güncel veri (450 → ser)
     readLegacy()                → { rev, migratedTo, json } | null (sunucudan; 440 → legacyReadBack)
     writeLegacy(json, base)     → { rev } (440 → legacyWriteAll)
     still()                     isteğe bağlı: veri json alındığından beri değişmedi mi (değiştiyse son adım yapılmaz)
     log(adım, ayrıntı)
   }
   Adımlar: çalışma alanına `rollbackAt` (kurallar bu işaret dururken sahibin kilitli eski yapıya yazmasına izin verir;
   yeni yapı AÇIK kalır) → eski manifest okunur → veri eski yapıya yazılır, manifest `migratedTo`'suz → SUNUCUDAN geri
   okunup birebir karşılaştırılır → tek güncellemeyle `migrated: false` + işaret `rolledBackAt` olur: yeni yapı bütün
   cihazlarda kapanır, eski senkron yazılan veriyle açılır. Son adımdan önce düşerse yeni yapı açık ve veri orada kalır;
   geri dönüş yeniden çalıştırılabilir. Yeni yapının belgeleri silinmez: yeniden taşıma yalnızca farkı yazar. */
async function smRollback(o){
  var wsRef=o.fs.doc('workspaces/'+o.uid),log=o.log||function(){};
  var ws=await wsRef.get();
  if(!ws.exists||ws.data().migrated!==true)return{ok:false,step:'not-migrated'};
  await wsRef.update({rollbackAt:o.K.FieldValue.serverTimestamp()});
  var head=await o.readLegacy();
  if(!head)return{ok:false,step:'no-legacy'};
  log('eski yapı','rev '+head.rev+(head.migratedTo?' (kilitli)':''));
  var w;
  try{w=await o.writeLegacy(o.json,head.rev);}
  catch(e){return{ok:false,step:'write',error:String((e&&(e.code||e.message))||e)};}
  log('yazım','rev '+w.rev);
  var back=await o.readLegacy();
  if(!back||back.migratedTo||back.rev!==w.rev||back.json!==o.json)return{ok:false,step:'verify'};
  log('doğrulama','birebir');
  if(o.still&&!o.still())return{ok:false,step:'changed'};
  await wsRef.update({migrated:false,rollbackAt:o.K.FieldValue.delete(),rolledBackAt:o.K.FieldValue.serverTimestamp()});
  log('işaret','yeni yapı kapandı, eski yapı açık');
  return{ok:true,step:'done',rev:w.rev};
}
/* </store-io> */

/* Senkron tanı penceresindeki "Yeni yapı ön kontrolü": belge sayısı, en büyük belgeler,
   sorunlar. Kişisel veri içermez: belge yollarındaki kimlikler '*' ile gizlenir. */
function smPreflightReport(state){
  const data=stripDeviceOnly(state);
  const docs=smToDocs(data);
  const c=smCheckDocs(docs);
  const kb=z=>Math.max(1,Math.round(z/1024))+' KB';
  const kindOf=p=>p===''?'çalışma alanı':p.split('/').map((x,i)=>i%2?'*':x).join('/');
  const back=smCanon(smFromDocs(docs))===smCanon(data);
  const byCol={};Object.keys(docs).forEach(p=>{const k=kindOf(p);byCol[k]=(byCol[k]||0)+1;});
  const out=['Belge sayısı: '+c.count,'Toplam: '+kb(c.total),'Gidiş-dönüş birebir: '+(back?'evet':'HAYIR')];
  out.push('','Koleksiyonlar:');Object.entries(byCol).sort((a,b)=>b[1]-a[1]).forEach(([k,n])=>out.push('  '+n+' · '+k));
  out.push('','En büyük belgeler:');c.largest.forEach(([z,p])=>out.push('  '+kb(z)+' · '+kindOf(p)));
  const byKind={};c.issues.forEach(i=>{byKind[i.kind]=(byKind[i.kind]||0)+1;});
  out.push('','Sorunlar: '+(c.issues.length?Object.entries(byKind).map(([k,n])=>k+' ×'+n).join(', '):'yok'));
  return out.join('\n');
}
