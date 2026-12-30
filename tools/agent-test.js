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
assert.doesNotMatch(JSON.stringify(dialogue),/Cenk|Kongur|Yarım|Başka|Atletron data/);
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
A.setLang('tr');

/* Proposals from the model: parsed, validated and written only by agCommitAll. */
const b=ath('b','Bartu Yılmaz');
team={...A.makeDefaultTeam('T'),athletes:[c,k,b]};
const cb=A.asCodebook(team.athletes);
assert.match(A.agSystem(),/coachos/);
const q2='Bartu dizinden sakatlandı bir gün önce bunu kaydetmeni istiyorum, MR sonuçları gelmediği için ne olduğunu bilmiyoruz.';
assert.ok(!cmd(q2)?.record);
const ed=A.agEditable({team,people:[b],now,q:q2});
assert.equal(ed.block.today,now);
const masked2=A.agMask(ed.block,team.athletes,cb);
assert.doesNotMatch(JSON.stringify(masked2),/Bartu/);
const reply='Kaydı hazırladım, onayını bekliyor.\n```coachos\n{"actions":[{"op":"add_injury","athlete":"A3","date":"2026-12-15","location":"Diz","side":"","context":"Other","type":"Sakatlık bildirimi","diagnosis":"","note":"[A3] için MR sonucu bekleniyor"}]}\n```';
const split=A.agSplit(reply);
assert.equal(split.text,'Kaydı hazırladım, onayını bekliyor.');
const o=refs=>({team,now,refs,cb,restore:cb.restore}),opts=o(ed.refs);
const plan=A.agProposal(split.spec,opts);
assert.equal(plan.items.length,1);
assert.equal(plan.skipped,0);
const injAct=plan.items[0].actions[0];
assert.equal(injAct.id,'b');
assert.equal(injAct.record.date,'2026-12-15');
assert.equal(injAct.record.location,'Diz');
assert.equal(injAct.record.diagnosis,'');
assert.equal(injAct.record.notes,'Bartu Yılmaz için MR sonucu bekleniyor');
assert.equal(team.athletes[2].injuries.length,0); // proposing never writes
assert.equal(A.agCommitAll(plan.items[0].actions,write),'');
assert.equal(team.athletes[2].injuries.length,1);
assert.ok(A.agCommitAll(plan.items[0].actions,null));
// Future injury, unknown athlete, unknown op and broken JSON are dropped.
for(const bad of ['{"actions":[{"op":"add_injury","athlete":"A3","date":"2026-12-20"}]}','{"actions":[{"op":"add_injury","athlete":"A9","date":"2026-12-15"}]}',
  '{"actions":[{"op":"rm_rf","ref":"S1"}]}','{"actions":[{"op":"add_session","athlete":"A1","date":"2026-12-18","type":"strength","time":"25:00"}]}','not json']){
  const p=A.agProposal(A.agSplit('x\n```coachos\n'+bad+'\n```').spec,o(ed.refs));
  assert.equal(p.items.length,0,bad);assert.equal(p.skipped,1,bad);
}
// Update via refs: the MR result arrives.
const ed2=A.agEditable({team:{...team},people:[team.athletes[2]],now,q:'Bartu MR sonucu geldi, güncelle'});
const iref=ed2.refs.find(r=>r.kind==='injury').ref;
const upd=A.agProposal({actions:[{op:'update_injury',ref:iref,diagnosis:'Menisküs yırtığı',estimatedReturn:'2027-01-20'}]},o(ed2.refs));
assert.equal(upd.items.length,1);
assert.match(upd.items[0].detail,/Menisküs/);
assert.equal(A.agCommitAll(upd.items[0].actions,write),'');
assert.equal(team.athletes[2].injuries[0].diagnosis,'Menisküs yırtığı');
assert.equal(A.agCommitAll(upd.items[0].actions,write,true),'');
assert.equal(team.athletes[2].injuries[0].diagnosis,'');
// Sessions: add for an athlete and the team, move, delete, all or nothing.
const add2=A.agProposal({actions:[{op:'add_session',athlete:'A1',date:'2026-12-18',type:'speed',time:'10:00',duration:40,title:'Sürat'},
  {op:'add_session',athlete:'team',date:'2026-12-18',type:'practice',time:'18:00'}]},o([]));
assert.equal(add2.items.length,2);
assert.equal(A.agCommitAll(add2.items.flatMap(i=>i.actions),write),'');
assert.equal(team.athletes[0].days['2026-12-18'].sessions[0].name,'Sürat');
assert.equal(team.days['2026-12-18'].sessions[0].duration,90);
const ed3=A.agEditable({team,people:[team.athletes[0]],now,q:'Cenk seansını cumaya taşı'});
const sref=ed3.refs.find(r=>r.kind==='session'&&r.owner==='c').ref;
const tref=ed3.refs.find(r=>r.kind==='session'&&r.owner==='team').ref;
const mv=A.agProposal({actions:[{op:'update_session',ref:sref,date:'2026-12-19',time:'11:00'},{op:'delete_session',ref:tref}]},o(ed3.refs));
assert.equal(mv.items.length,2);
assert.equal(A.agCommitAll(mv.items.flatMap(i=>i.actions),write),'');
assert.equal(team.athletes[0].days['2026-12-18'].sessions.length,0);
assert.equal(team.athletes[0].days['2026-12-19'].sessions[0].time,'11:00');
assert.equal(team.days['2026-12-18'].sessions.length,0);
assert.equal(A.agCommitAll(mv.items.flatMap(i=>i.actions),write,true),'');
assert.equal(team.athletes[0].days['2026-12-18'].sessions[0].time,'10:00');
assert.equal(team.athletes[0].days['2026-12-19'].sessions.length,0);
assert.equal(team.days['2026-12-18'].sessions.length,1);
// Two edits on one record are refused as a pair; a stale proposal changes nothing.
assert.equal(A.agProposal({actions:[{op:'delete_session',ref:sref},{op:'update_session',ref:sref,time:'12:00'}]},o(ed3.refs)).items.length,1);
const stale=A.agProposal({actions:[{op:'add_session',athlete:'A2',date:'2026-12-18',type:'recovery'},{op:'update_session',ref:sref,time:'12:00'}]},o(ed3.refs));
team.athletes[0].days['2026-12-18'].sessions[0]={...team.athletes[0].days['2026-12-18'].sessions[0],notes:'koç değiştirdi'};
assert.ok(A.agCommitAll(stale.items.flatMap(i=>i.actions),write));
assert.equal(team.athletes[1].days['2026-12-18'].sessions.length,0);
// Typed commands take the same approval path.
const item=A.agCommandItem(cmd("Cenk'in takvimine pazartesi kuvvet seansı ekle"));
assert.equal(item.actions.length,1);
assert.equal(team.athletes[0].days['2026-12-21'],undefined);
console.log('Agent commands, proposals, approval, undo, injury, monitoring, performance, masking and all topic reports passed.');

};
