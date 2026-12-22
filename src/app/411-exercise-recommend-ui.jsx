/* Egzersiz Önerisi kartı — rxRecommend'in (408) döndürdüğünü çizer, kendisi karar vermez. */
const rxDate=d=>parseD(d).toLocaleDateString(REPORT_LANG==='tr'?'tr-TR':'en-GB',{day:'numeric',month:'short',year:'numeric'});
const RX_CONF=()=>({3:[L('Güven: yüksek','Confidence: high'),'good'],2:[L('Güven: orta','Confidence: medium'),'focus'],1:[L('Güven: düşük','Confidence: low'),'warn']});
function RxNeed({f,i}){
  const conf=RX_CONF()[f.conf];
  return(<div className="arp-tile rx-need">
    <div className="arp-tags">
      <em className="focus">{L(`${i+1}. öncelik`,`Priority ${i+1}`)}</em>
      <em className={conf[1]}>{conf[0]}</em>
      {f.coach&&<em>{L('Koç önceliği','Coach priority')}</em>}
    </div>
    <strong>{L(f.rule.tr,f.rule.en)}</strong>
    {f.evidence.map(e=><div className="arp-line" key={e.id}>
      <span>{e.label} · {rxDate(e.date)}<br/>{e.why}</span>
      <b>{e.value}{e.change&&<small className={e.change.tone}>{e.change.text}</small>}</b>
    </div>)}
    {f.doubts.map(d=><span key={d}>{d}</span>)}
    {f.picks.length>0&&<ol className="rx-list">{f.picks.map(p=><li key={p.key}>
      <b>{p.name}</b><span>{p.why.join(' · ')}</span></li>)}</ol>}
    {f.indirect&&<span>{L('Bu ihtiyacın asıl hareketleri kapalı ya da kütüphanende yok; bunlar dolaylı seçenekler. Dozu sen belirle.','The main movements for this need are closed or missing from your library; these are indirect options. Set the dose yourself.')}</span>}
    {f.picks.length>0&&!f.indirect&&<div className="arp-line rx-dose"><span>{L('Doz','Dose')}</span><b>{f.dose}</b></div>}
    {!f.picks.length&&f.blocked.length>0&&<span>{L('Bu ihtiyacın bütün egzersizleri şu an kapalı.','Every exercise for this need is closed right now.')}</span>}
    {!f.picks.length&&!f.blocked.length&&f.gaps.length>0&&<span>{L('Kütüphanende bu ihtiyaca uygun, türü girilmiş egzersiz yok.','Your library has no typed exercise for this need.')}</span>}
    <details><summary>{L('Dayanak ve elenenler','Basis and exclusions')}</summary>
      <p>{L(...f.rule.evWhy)}</p>
      {f.rule.src.map(k=><p key={k}><a href={'https://doi.org/'+RX_SRC[k].doi} target="_blank" rel="noopener noreferrer">{RX_SRC[k].t}</a></p>)}
      {f.blocked.length>0&&<p><b>{L('Elenen','Excluded')} ({f.blocked.length}):</b> {f.blocked.slice(0,8).map(b=>`${b.name} (${b.why})`).join('; ')}{f.blocked.length>8?'…':''}</p>}
      {f.gaps.length>0&&<p><b>{L('Kütüphanende eksik','Missing from your library')}:</b> {f.gaps.join(', ')}</p>}
    </details>
  </div>);
}
function ExerciseRecommendCard({ath,athletes,exercises}){
  const ref=fmt(today);
  const r=useMemo(()=>rxRecommend(ath,athletes,exercises,ref),[ath,athletes,exercises,ref,REPORT_LANG]);
  const lim=r.limits,skipped=r.skip.untyped+r.skip.vague+r.skip.dup;
  return(<div className="arp rx"><section>
    <div className="arp-head"><b>{L('Egzersiz Önerisi','Exercise Recommendation')}</b>
      <span>{L('Testlerden ve kendi kütüphanenden · takvime yazmaz','From tests and your own library · does not write to the calendar')}</span></div>
    {r.stop&&<p className="rx-note low">{L(`Etkin sakatlığın bölgesi okunamadı (${lim.unknown.join(', ')}). Sakatlık kaydına bölge girilene kadar egzersiz önerilmez.`,
      `The region of an active injury could not be read (${lim.unknown.join(', ')}). No exercises are recommended until the injury record has a region.`)}</p>}
    {lim.regions.size>0&&<p className="rx-note low">{L('Kapalı bölgeler','Closed regions')}: {[...lim.regions.values()].join('; ')}</p>}
    {lim.mild.length>0&&<p className="rx-note warn">{L('Hafif ağrı bildirimi, seçimi değiştirmedi','Mild pain report, did not change the choice')}: {lim.mild.join(', ')}</p>}
    {lim.circa&&<p className="rx-note warn">{L('Büyüme atağı döneminde: sıçrama hacmini yavaş artır, diz ve topuk ağrısını sor.','In the growth spurt: raise jump volume slowly and ask about knee and heel pain.')}</p>}
    {r.needs.length>0
      ?<div className={r.needs.length>1?'arp-duo':undefined}>{r.needs.map((f,i)=><RxNeed key={f.rule.id} f={f} i={i}/>)}</div>
      :<p>{r.tested?L('Güncel testlerde öncelik gerektiren bir bulgu yok.','Recent tests show nothing that needs priority.'):L('Öneri için test sonucu gerekiyor.','A recommendation needs test results.')}</p>}
    {r.later.length>0&&<p><b>{L('Sıradaki bulgular','Next findings')}:</b> {r.later.join(', ')}</p>}
    {(r.old.length>0||r.missing.length>0)&&<details><summary>{L('Eksik ve eski testler','Missing and old tests')} ({r.old.length+r.missing.length})</summary>
      {r.old.length>0&&<p><b>{L('Yeniden ölç','Retest')}:</b> {r.old.map(o=>`${o.label} (${rxDate(o.date)})`).join(', ')}</p>}
      {r.missing.length>0&&<p><b>{L('Hiç ölçülmemiş','Never measured')}:</b> {r.missing.join(', ')}</p>}</details>}
    <details><summary>{L('Egzersiz nasıl seçiliyor?','How are exercises chosen?')}</summary>
      <p>{L('1. Her testin son değeri okunur. 180 günden eski sonuç karar vermez.','1. The latest value of each test is read. Results older than 180 days do not decide.')}</p>
      <p>{L('2. Değer, eşiğiyle ya da en az 5 takım arkadaşıyla karşılaştırılır. En çok iki öncelik seçilir; Yüksek verdiğin nitelik öne geçer.','2. The value is compared with its cut-off or with at least 5 teammates. At most two priorities are chosen; a quality you set to High moves up.')}</p>
      <p>{L('3. Ağrı, sakatlık, kontrendikasyon ve zorluk nedeniyle uygun olmayanlar elenir.','3. Exercises ruled out by pain, injury, contraindication or difficulty are removed.')}</p>
      <p>{L('4. Kalanlar hareket türü, yön, ihtiyaca doğrudanlık ve son 28 gündeki kullanıma göre puanlanır; her türden en yüksek puanlı alınır.','4. The rest are scored on movement type, direction, how directly they target the need, and use in the last 28 days; the top one of each type is taken.')}</p>
      <p>{L(`Kütüphanenden ${r.usable} egzersiz kullanılabildi, ${skipped} kayıt atlandı (${r.skip.untyped} türü girilmemiş, ${r.skip.vague} adı belirsiz, ${r.skip.dup} tekrar).`,
        `${r.usable} library exercises could be used, ${skipped} were skipped (${r.skip.untyped} without a type, ${r.skip.vague} with an unclear name, ${r.skip.dup} duplicates).`)}</p>
      <p>{L('Eşikler ve puanlar çalışma varsayımıdır; ölçüm hatası sınırı yalnız CMJ için kaynaklıdır.','Cut-offs and scores are working assumptions; only the CMJ measurement-error limit has a source.')} <a href={'https://doi.org/'+RX_SRC.cmjRel.doi} target="_blank" rel="noopener noreferrer">CMJ</a></p>
    </details>
  </section></div>);
}
