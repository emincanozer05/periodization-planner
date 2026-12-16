/* Run against the same bundle served to coaches. No cloud or model access. */
const assert=require('node:assert/strict');
module.exports=function checkCoachAgent(A){

A.setLang('tr');
const now='2026-12-16';
const ath=(id,name)=>({id,name,days:{},tests:[],wellness:[],injuries:[]});
const c=ath('c','Cenk Kaya'),k=ath('k','Kongur Özer');
let team={...A.makeDefaultTeam('T'),athletes:[c,k]};
const write=(id,fn)=>{assert.equal(id,team.id);team={...team,...fn(team)};};
const cmd=(s,scope,choice)=>A.agCommand(s,team,now,scope,choice);
const q="Cenk'in takvimine perşembe günü kuvvet seansı ekle";
const session=cmd(q);
for(const question of ['Selam, nasılsın?', 'Bana kuvvet antrenmanı yaz','Yarın için bir antrenman planla','Cenk bileğini burktu ne yapmalıyım?','Can you explain how to add a session?']){
  assert.equal(cmd(question),null,question);
}
for(const q of ['Selam, nasılsın?', 'Bana bir hikaye anlat', 'HRV nedir?', 'Peki bunu 30 dakikaya indirsek?']){
  assert.equal(A.agNeedsData(q,false),false,q);
}
assert.equal(A.agNeedsData('Yarın ne çalışalım?',false),true);
assert.equal(A.agNeedsData('Cenk bugün nasıl?',true),true);
assert.equal(A.agQuickChat('Selam, nasılsın?', false),true);
assert.equal(A.agQuickChat('Bugün nasıl?', true),false);
assert.equal(A.agQuickChat('Haftalık antrenman planı hazırla', false),false);
assert.deepEqual(A.agModelOrder('retired',[{id:'gemini-2.5-flash'},{id:'gemini-embedding-001'}]),['gemini-2.5-flash']);
assert.match(A.agFailure({code:'RATE_LIMITED_USER',status:429}),/sınır/);
const turns=[
  {ids:['c'],q:'Cenk için program yaz',ai:'45 dakikalık program'},
  {ids:['k'],q:'Kongur için',ai:'Başka sporcunun verileri'},
  {ids:['c'],q:'Yarım kalan',error:'Hata'},
  {ids:['c'],q:'Kısalt',ai:'30 dakikaya düşürdüm'}
];
const choices=[{id:'gemini-2.5-flash'},{id:'gemini-2.5-flash-lite'}];
assert.equal(A.agModelOrder('retired',choices,true)[0],'gemini-2.5-flash-lite');
assert.equal(A.agModelOrder('retired',choices,false)[0],'gemini-2.5-flash');
assert.equal(A.agModelOrder('gemini-2.5-flash',choices,true)[0],'gemini-2.5-flash');
const dialogue=A.agDialogue(turns,'Peki neden?', ['c'],team.athletes,A.asCodebook(team.athletes),null);
assert.deepEqual(dialogue.map(x=>x.role),['user','assistant','user','assistant','user']);
assert.equal(dialogue[1].content,'45 dakikalık program');
assert.equal(dialogue.at(-1).content,'Peki neden?');
assert.doesNotMatch(JSON.stringify(dialogue),/Cenk|Kongur|Yarım|Başka|CoachOS data/);
assert.equal(A.agDialogue(turns,'Merhaba',[],[],A.asCodebook([]),null).length,1);

assert.equal(cmd('Yarın kuvvet seansı ekle','c').id,'c');
assert.ok(!cmd('Mert için yarın kuvvet seansı ekle','c').record);
assert.ok(!cmd('Cenk Demir için yarın kuvvet seansı ekle').record);
assert.equal(session.date,'2026-12-17');
assert.equal(session.record.focus[0],'Strength');
assert.equal(cmd(q.replace('perşembe','gelecek hafta perşembe')).date,'2026-12-24');
assert.equal(cmd(q.replace('perşembe','yarın saat 14:15 40 dakikalık')).record.time,'14:15');
assert.equal(cmd(q.replace('perşembe','24.12.2026 40 dk')).record.duration,40);
for(const s of [q+'me',q+'?',q.replace('perşembe','31.02.2026'),q.replace('perşembe','yarın cuma'),q.replace('perşembe','25:00 yarın'),q.replace('Cenk','Mert'),q+' ve sil',q+' diye örnek ver','Kongur bugün bileğini burktu mu?','Kongur bugün bileğini burkmadı','Kongur yarın sakatlandı','Cenk ve Kongur bugün sakatlandı','Kongur bugün bileğini burktu diye kayıt girme']){
  assert.ok(!cmd(s)?.record,s);
}
assert.ok(!cmd(q,'k').record);
assert.ok(A.agCommit(session,null));
assert.equal(A.agCommit(session,write),'');
assert.ok(A.agCommit(cmd(q),write));
assert.ok(A.agCommit(cmd(q.replace('perşembe','perşembe 09:15')),write));
assert.equal(team.athletes[0].days[session.date].sessions.length,1);
assert.deepEqual(team.athletes[1].days,{});
const change=cmd("Cenk’in perşembe seansını 11:30 olarak güncelle");
assert.equal(A.agCommit(change,write),'');
assert.equal(team.athletes[0].days[session.date].sessions[0].time,'11:30');
assert.ok(A.agCommit(session,write,true)); // stale undo
assert.equal(A.agCommit(change,write,true),'');
assert.equal(A.agCommit(session,write,true),'');
assert.equal(team.athletes[0].days[session.date].sessions.length,0);
const inj=cmd('Kongur bugün bileğini burktu');
assert.equal(inj.record.location,'Bilek');
assert.equal(inj.record.grade,'');
assert.equal(inj.record.sidelinedDate,'');
assert.equal(A.agCommit(inj,write),'');
assert.equal(A.asActiveInjuries(team.athletes[1],now).length,1);
assert.ok(A.agCommit(inj,write));
assert.equal(A.agCommit(inj,write,true),'');
assert.equal(team.athletes[1].injuries.length,0);
team.athletes.push(ath('c2','Cenk Demir'));
assert.equal(cmd(q).choices.length,2);
assert.equal(cmd(q.replace('Cenk','Cenk Kaya')).id,'c');
assert.equal(cmd(q,'','c2').id,'c2');
team.athletes=[c,k];
c.tests=[{date:'2025-08-03',cmj:38},{date:'2026-12-11',cmj:42},{date:now,cmj:46},{date:'2027-01-04',cmj:51}];
k.tests=[{date:now,cmj:42}];
c.srpeLog=[{date:now,scRPE:6,scDuration:50}];
c.wellness=A.agDays(now,8).map(date=>({date,readiness:date===now?2:4,RHR:date===now?68:59}));
const polar=[{athleteId:'c',recharge:[{date:now,hrvMs:57}],exercises:[{date:now,distanceM:733}]}];
const report=(q,people=[c])=>A.agReport({team,people,now,date:now,polar,q});
const r=report('Cenk test sonuçları');
assert.equal(report('CMJ SEM 1,2').facts.performance.find(a=>a.metric==='CMJ').mdc,3.33);
assert.doesNotMatch(JSON.stringify(report('Yönetim için sezon raporu',[c,k])),/Kongur|Cenk/);
const x=r.facts.performance.find(a=>a.metric==='CMJ');
assert.equal(x.teamMedian,44);
assert.equal(x.first[1],38);
assert.equal(x.latest[1],46);
const d=report('Cenk yük ve wellness').facts.athletes[0];
assert.equal(d.total,300);
assert.equal(d.load[5].actual,null);
assert.equal(d.load[6].metres,733);
assert.equal(d.weekly28,null);
assert.equal(d.wellness.RHR.delta,9);
assert.equal(d.wellness.HRV.today,57);
const masked=A.agMask({question:"Cenk’in ve Kongur ÖZER'in performansı",...r.facts},team.athletes,A.asCodebook(team.athletes));
assert.doesNotMatch(JSON.stringify(masked),/Cenk|Kaya|Kongur|ÖZER/i);
for(const lang of ['tr','en']){
  A.setLang(lang);
  for(const [,,prompt] of A.agentTopics()){
    assert.ok(!cmd(prompt)?.record);
    for(const people of [[],[c],[c,k]])assert.ok(report(prompt,people).text,prompt);
  }
}
console.log('Agent commands, undo, injury, monitoring, performance, masking and all topic reports passed.');

};
