const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
vm.runInThisContext(fs.readFileSync(path.join(__dirname,'../dist/odds.js'),'utf8'));
const P=require('../src/parse');
const {document,fixture}=require('./helpers');
const expected=require('../fixtures/expected.json');
const clean=cards=>cards.map(({dep,arr,trains})=>({dep,arr,trains}));
test('synthetic layouts preserve scheduled connections',()=>{
  for(const [name,e] of Object.entries(expected)) {
    const doc=fixture(name), result=P.parseCards(doc);
    assert.equal(result.looksLikeResults,true,name);
    assert.deepEqual(clean(result.cards),e.cards,name);
    const cards=result.cards;
    P.assignDates(cards,'2020-01-01');
    assert.deepEqual(cards.map(c=>c.date),e.dates||cards.map(()=>e.date),name+' dates');
    for(const c of cards) { const badge=doc.createElement('spk-badge'); badge.textContent='ICE 999 23:59'; c.core.append(badge); }
    assert.deepEqual(clean(P.parseCards(doc).cards),e.cards,name+' badge');
  }
});
test('real captured results and URL use the same public entry points',()=>{
  const dir=path.join(__dirname,'../fixtures/real');
  for(const name of fs.readdirSync(dir).filter(n=>n.endsWith('.html'))) {
    const html=fs.readFileSync(path.join(dir,name),'utf8'),doc=document(html),cards=P.parseCards(doc).cards;
    assert.ok(cards.length>=1,name);
    assert.ok(cards.every(c=>c.dep && c.arr && c.trains.length));
    if(name==='bahn-results-2026-11-14.html') {
      const url=html.match(/Live URL of this page: (\S+)/)[1],ctx=P.pageContext(url,doc);
      assert.deepEqual(ctx,{from:'Hamburg Hbf',to:'München Hbf',toEva:'8000261',date:'2026-11-14',time:'02:53'});
      assert.deepEqual(clean(cards),[{dep:'05:29',arr:'12:05',trains:['ICE 573','ICE 783']},{dep:'05:34',arr:'12:20',trains:['RJ 171','ICE 1503']}]);
      P.assignDates(cards,ctx.date);assert.ok(cards.every(c=>c.date==='2026-11-14'));
      assert.ok(cards.every(c=>!c.core.closest('aside') && !c.core.textContent.includes('Weiter')));
      for(const c of cards) { const badge=doc.createElement('spk-badge'); badge.textContent='ICE 999 23:59'; c.core.append(badge); }
      assert.deepEqual(clean(P.parseCards(doc).cards),clean(cards));
    }
  }
});
test('normalization, authoritative times and fallback dates',()=>{
  assert.equal(P.parseCards(document('<li>08:00 12:00 13:00 14:00 RE 4 Hanau</li>')).cards[0].arr,'13:00');
  for(const [label,changes] of [['2 Umstiege',2],['1 Change',1],['0 Umstiege',0],['1 Umst.',1],['<button><span>Direkt</span> buchen</button>',null],['<label>Direct trains only</label>',null],['',null]]) {
    assert.equal(P.parseCards(document(`<li>08:00 12:00 ICE 42 ${label}</li>`)).cards[0].changes,changes);
  }
  for(const text of ['26 Std. 15 Min.','26h 15min']) assert.equal(P.parseCards(document(`<li>08:00 10:15 ${text} ICE 42</li>`)).cards[0].duration,1575);
  assert.equal(P.normTrain('ice00042'),'ICE 42'); assert.equal(P.normTrain('D 4'),null);assert.equal(P.isLongDistance('RE 4'),false);
  const doc=document('<p>To: München Hbf</p><ul><li><time datetime="23:10">23:20</time> <span>01:10</span> ICE 42</li><li>01:00 03:00 RE 4</li></ul>');
  const cards=P.parseCards(doc).cards;P.assignDates(cards,'2026-12-31');assert.deepEqual(cards.map(c=>c.date),['2026-12-31','2027-01-01']);assert.equal(cards[0].dep,'23:10');
  assert.equal(P.pageContext('https://example.org/?zoid=A%401%40L%3D8000261%40',doc).toEva,'8000261');
  assert.equal(P.pageContext('https://example.org/',doc).to,'München Hbf');
});

test('a shared heading allows midnight rollover and a new heading resets the date',()=>{
  const doc=document('<h3>14 November 2026</h3><ul><li>23:00 23:50 ICE 1</li><li>00:30 01:30 ICE 2</li></ul><h3>16 November 2026</h3><ul><li>00:10 01:10 ICE 3</li></ul>');
  const cards=P.assignDates(P.parseCards(doc).cards,'2020-01-01');
  assert.deepEqual(cards.map(c=>c.date),['2026-11-14','2026-11-15','2026-11-16']);
});

test('CSS-hidden real result cards do not consume the visible card limit',()=>{
  const doc=fixture('real/bahn-results-2026-11-14.html');
  const visible=clean(P.parseCards(doc).cards);
  const list=doc.querySelector('ul');
  const hidden=list.firstElementChild.cloneNode(true);
  hidden.classList.add('hidden-result');
  const style=doc.createElement('style');style.textContent='.hidden-result { display: none; }';doc.head.append(style);
  for(let i=0;i<31;i++) list.prepend(hidden.cloneNode(true));
  assert.deepEqual(clean(P.parseCards(doc).cards),visible);
});

test('excluded operators flag the card; ordinary words, prices and stations do not',()=>{
  const parse=text=>P.parseCards(document(`<ul><li><p>08:00 12:00 ICE 599</p><small>${text}</small></li><li>09:00 13:00 ICE 785</li></ul>`)).cards;
  for(const label of ['FLX10','FLX 1238','FlixTrain 1238','FLIXTRAIN','WESTbahn 960','westbahn 960','WESTbahn','WB 960','ES 453','European Sleeper 453','EST 9423','EUR 9423','Eurostar']) {
    assert.deepEqual(parse(label).map(c=>c.excluded),[true,false],label);
    const [only]=P.parseCards(document(`<div><div>08:00 12:00 <b>${label}</b></div><div>09:00 13:00 ICE 785</div></div>`)).cards;
    assert.deepEqual([only.trains,only.excluded],[[label],true],label);
    assert.ok(KurtOdds.excludedOperator(only.trains[0]),label);
  }
  for(const text of ['Hier gibt es 2 Umstiege, es 400 km','ab EUR 29,90','EUR 42','EUR 9423,50','Paris Est 13:49','Wien Westbahnhof','WESTbahnhof','auf der Westbahn','Westbahn 2026','ES 12:30','FLXX 1','VWB 960'])
    for(const c of parse(text)) assert.deepEqual([c.excluded,c.trains.length],[false,1],text);
  const page=P.parseCards(document('<main><label>FlixTrain</label><section><div>08:00 12:00 ICE 599</div><div>09:00 13:00 FlixTrain</div></section></main>'));
  assert.deepEqual(page.cards.map(c=>c.excluded),[false,true]);
});
