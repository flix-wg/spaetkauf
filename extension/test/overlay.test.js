'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
globalThis.SpkParse = require('../src/parse.js');
const { text, render, clear } = require('../src/overlay.js');
const { JSDOM } = require('jsdom');
const result = { p20: 0.41, late: 14, n: 34, weekday: 'Saturday', basis: 'history', kurt: false };
const card = { trains: ['ICE 599'] };
test('odds text, Kurt, changes and missing history', () => {
  assert.deepEqual(text(result, card), { line: '41 % chance of 20+ min late', kurt: false, detail: 'Late 14 of 34 Saturdays.', onTime: null, onTimeDetail: null });
  assert.equal(text({ ...result, kurt: true }, card).line, 'Kurt’s pick: 41 % chance of 20+ min late');
  assert.equal(text({ ...result, p20: 0.416, basis: 'last_train', train: 'ICE 599' }, card).line, '42 % chance ICE 599 is 20+ min late');
  assert.deepEqual(text({ ...result, basis: 'estimate', train: 'ICE 599' }, card), { line: '41 % chance of 20+ min late', kurt: false, detail: 'Counts a missed change. ICE 599 alone: late 14 of 34 Saturdays.', onTime: null, onTimeDetail: null });
  assert.equal(text({ ...result, p20: null, basis: 'none', train: 'ICE 599' }, card).line, 'Not enough history for odds');
  assert.deepEqual(text({ ...result, kurt: true }, { ...card, posted: true }), { line: 'Already posted: does not count', kurt: false, detail: null, onTime: null, onTimeDetail: null });
  assert.deepEqual(text({ ...result, kurt: true }, { ...card, posted: true, excluded: true }), { line: 'Includes an excluded operator. Kurt doesn’t apply the 20-min rule here.', kurt: false, detail: null, onTime: null, onTimeDetail: null });
  for (const s of ['Verspätung aus vorheriger Fahrt', 'Zug fällt aus', 'Halt entfällt', 'Delayed by 12 min']) assert.ok(globalThis.SpkParse.posted(s), s);
  for (const s of ['Es liegen Meldungen vor.', 'Sitzplätze ausgebucht (1. Klasse)', 'Hohe Auslastung erwartet']) assert.ok(!globalThis.SpkParse.posted(s), s);
  assert.equal(text({ ...result, p20: NaN }, { trains: ['ICE 599', 'RE 4'] }).line, 'No odds: ends on a regional train');
});
test('on-time chance shows only with history and its own pill', () => {
  const timed = { ...result, train: 'ICE 599', on_time: 0.523, on_time_scope: 'all', on_time_n: 210, on_time_runs: 110, on_time_late: [20, 30], on_time_late_runs: 100, on_time_late_scope: 'all' };
  assert.deepEqual(text(timed, card), { line: '41 % chance of 20+ min late', kurt: false, detail: 'Late 14 of 34 Saturdays.', onTime: '52 % on time · if late, typically 20–30 min', onTimeDetail: 'On time means under 5 min late at your stop. ICE 599: on time 110 of 210 runs on all days. When ICE 599 is late at your stop, half of those runs were under 30 min late (100 late runs on all days, cancellations not counted).' });
  const weekday = { ...timed, on_time_scope: 'weekday', on_time_n: 34, on_time_runs: 18, on_time_late_scope: 'weekday', on_time_late_runs: 16 };
  assert.equal(text(weekday, card).onTime, '52 % on time · if late, typically 20–30 min');
  assert.equal(text(weekday, card).onTimeDetail, 'On time means under 5 min late at your stop. ICE 599: on time 18 of 34 Saturdays. When ICE 599 is late at your stop, half of those runs were under 30 min late (16 late runs on Saturdays, cancellations not counted).');
  const bandOnly = text({ ...weekday, on_time_late_scope: 'all', on_time_late_runs: 100 }, card);
  assert.equal(bandOnly.onTime, '52 % on time · if late, typically 20–30 min (all days)');
  assert.match(bandOnly.onTimeDetail, /18 of 34 Saturdays\. When .*\(100 late runs on all days, cancellations not counted\)\. Too few late runs on this weekday for a typical delay, so it counts all days\.$/);
  assert.equal(text({ ...timed, on_time_late: [120, null] }, card).onTime, '52 % on time · if late, typically 120+ min');
  assert.equal(text({ ...timed, on_time_late: null }, card).onTime, '52 % on time');
  assert.match(text({ ...timed, basis: 'estimate' }, card).onTimeDetail, /A missed change counts as late\. When/);
  assert.equal(text(timed, { ...card, posted: true }).onTime, null);
  assert.equal(text({ ...timed, p20: null, basis: 'none' }, card).onTime, null);
  const dom = new JSDOM('<article><span>Train</span></article>');
  const doc = dom.window.document;
  const host = render({ el: doc.querySelector('article'), core: doc.querySelector('span') }, timed, { server: 'https://example.test', link: '/' });
  assert.match(host.getAttribute('aria-label'), /^41 % chance of 20\+ min late\. 52 % on time · if late, typically 20–30 min\. /);
});
test('closed badge stays outside interactive controls and clears after removal', () => {
  const dom = new JSDOM('<article><button><span>Train</span></button><button>Weiter</button></article>');
  const doc = dom.window.document;
  const card = { el: doc.querySelector('article'), core: doc.querySelector('span') };
  let clicks = 0;
  card.el.addEventListener('click', () => clicks++);
  const host = render(card, result, { server: 'https://example.test', link: '/' });
  assert.equal(host.previousElementSibling, doc.querySelector('button'));
  assert.equal(host.shadowRoot, null);
  host.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  assert.equal(clicks, 0);
  const stray = host.cloneNode(true);
  card.el.append(stray);
  render(card, result, { server: 'https://example.test', link: '/' });
  assert.equal(stray.isConnected, false);
  assert.equal(doc.querySelectorAll('spk-badge').length, 1);
  card.el.remove();
  clear(doc);
  assert.equal(card.el.querySelector('spk-badge'), null);
});
test('content retries failed odds on its own and caches success', async () => {
  const fs = require('node:fs');
  const vm = require('node:vm');
  const dom = new JSDOM('<body><li>10:00 12:00 ICE 1 Delay</li></body>', { url: 'https://example.test/buchung/fahrplan/suche#zo=Munich&hd=2026-11-14T10:00' });
  let scheduled, changed, navigate, finish, stored, on = true, calls = 0, renders = 0, clears = 0;
  const messages = [];
  const context = {
    document: dom.window.document, location: dom.window.location,
    SpkParse: globalThis.SpkParse,
    SpkOverlay: { clear() { clears++; }, render() { renders++; } },
    MutationObserver: class { constructor(callback) { changed = callback; } observe() {} disconnect() {} },
    setTimeout(callback) { scheduled = callback; }, clearTimeout() {},
    setInterval(callback) { navigate = callback; }, clearInterval() {},
    addEventListener() {}, removeEventListener() {},
    chrome: {
      runtime: { id: 'test', async sendMessage(message) {
        messages.push(message);
        if (message.type === 'odds') {
          calls++;
          if (calls === 3) return new Promise(resolve => { finish = resolve; });
          return calls === 1 ? { ok: false, error: 'outage' } : { ok: true, data: { results: [{ i: 0 }], link: '/' } };
        }
        return {};
      } },
      storage: { local: { async get() { return { consent: true, enabled: on }; } }, sync: { async get(defaults) { return defaults; } }, onChanged: { addListener(fn) { stored = fn; } } }
    }
  };
  vm.runInNewContext(fs.readFileSync(require.resolve('../src/content.js'), 'utf8'), context);
  const flush = () => new Promise(resolve => setImmediate(resolve));
  await flush(); scheduled(); await flush();
  assert.equal(calls, 1); assert.equal(renders, 0);
  assert.equal(messages.find(m => m.type === 'odds').body.connections[0].posted, true);
  scheduled(); // the retry timer, with no page change
  scheduled(); await flush();
  assert.equal(calls, 2); assert.equal(renders, 1);
  changed([{ target: context.document.body, addedNodes: [], removedNodes: [] }]);
  scheduled(); await flush();
  assert.equal(calls, 2); assert.equal(renders, 2);
  // Reuse the same cards after a pushState-only route change; remove old odds before the reply.
  dom.window.history.pushState({}, '', '#zo=Berlin&hd=2026-11-14T10:00');
  const before = clears;
  navigate(); scheduled(); await flush();
  assert.equal(calls, 3);
  assert.ok(clears > before);
  assert.equal(renders, 2, 'old badges clear while the new route is loading');
  finish({ ok: true, data: { results: [{ i: 0 }], link: '/' } });
  await flush();
  assert.equal(renders, 3);
  assert.equal(messages.filter(m => m.type === 'odds').at(-1).body.to, 'Berlin');
  // Outside the timetable pages nothing is read; the odds come back with the next search.
  let reads = 0;
  context.SpkParse = { ...globalThis.SpkParse, parseCards(root) { reads++; return globalThis.SpkParse.parseCards(root); } };
  dom.window.history.pushState({}, '', '/konto#zo=Berlin');
  const pending = scheduled;
  scheduled = undefined;
  pending(); await flush(); // a change on the old page, before the interval sees the new address
  navigate(); await flush();
  assert.equal(scheduled, undefined);
  assert.equal(reads, 0);
  dom.window.history.pushState({}, '', '/buchung/fahrplan/suche#zo=Berlin&hd=2026-11-14T10:00');
  navigate(); scheduled(); await flush();
  assert.equal(reads, 1);
  // Switched off in the popup.
  on = false;
  await stored({ enabled: { newValue: false } }, 'local'); await flush();
  assert.equal(messages.at(-1).status.count, 0);
});

test('German runtime messages translate interpolated odds and missing-history states', () => {
  const messages = require('../_locales/de/messages.json');
  globalThis.chrome = { i18n: { getMessage(key, values = []) {
    const entry = messages[key];
    if (!entry) return '';
    return entry.message.replace(/\$([A-Z0-9]+)\$/gi, (_, name) => {
      const position = entry.placeholders[name.toLowerCase()].content.slice(1);
      return values[Number(position) - 1];
    });
  } } };
  try {
    const german = text(result, card);
    assert.equal(german.line, '41 % Chance auf 20+ Min. Verspätung');
    assert.equal(german.detail, 'Verspätet: 14 von 34 Samstagen.');
    assert.equal(text({ ...result, basis: 'none' }, card).line, 'Zu wenig vergangene Fahrten für Chancen');
    assert.equal(text(result, { ...card, posted: true }).line, 'Schon angekündigt: zählt nicht');
    assert.equal(text(result, { ...card, excluded: true }).line, 'Mit ausgeschlossenem Anbieter. Kurt wendet die 20-Min.-Regel hier nicht an.');
    const timed = text({ ...result, basis: 'estimate', train: 'ICE 599', on_time: 0.523, on_time_scope: 'weekday', on_time_n: 34, on_time_runs: 18, on_time_late: [20, 30], on_time_late_runs: 100, on_time_late_scope: 'all' }, card);
    assert.equal(timed.onTime, '52 % pünktlich · sonst meist 20–30 Min. (alle Tage)');
    assert.equal(timed.onTimeDetail, 'Pünktlich heißt: weniger als 5 Min. verspätet an deinem Halt. ICE 599: pünktlich 18 von 34 Samstagen. Ein verpasster Umstieg zählt als verspätet. Wenn ICE 599 an deinem Halt verspätet ist, war die Hälfte dieser Fahrten weniger als 30 Min. zu spät (100 verspätete Fahrten an allen Tagen, Ausfälle nicht mitgezählt). Zu wenige verspätete Fahrten an diesem Wochentag für eine typische Verspätung, daher zählen alle Tage.');
  } finally {
    delete globalThis.chrome;
  }
});
test('route on-time counts the stop pair and marks a fallback to this train', () => {
  const routed = { ...result, train: 'ICE 599', on_time: 0.655, on_time_scope: 'route', on_time_n: 1240, on_time_runs: 812, on_time_late: [20, 30], on_time_late_runs: 428, on_time_late_scope: 'route', on_time_route: { from: 'Frankfurt(Main)Hbf', to: 'Berlin Hbf', trains: 14 } };
  assert.deepEqual([text(routed, card).onTime, text(routed, card).onTimeDetail], ['66 % on time · if late, typically 20–30 min',
    'On time means under 5 min late at your stop. Frankfurt(Main)Hbf → Berlin Hbf: on time 812 of 1240 runs of 14 trains. When trains on this route are late at your stop, half of those runs were under 30 min late (428 late runs, cancellations not counted).']);
  const thinBand = text({ ...routed, on_time_late_scope: 'all', on_time_late_runs: 100 }, card);
  assert.equal(thinBand.onTime, '66 % on time · if late, typically 20–30 min (this train)');
  assert.match(thinBand.onTimeDetail, /of 14 trains\. When ICE 599 is late .*\(100 late runs on all days, .*\)\. Too few late runs on this route for a typical delay, so it counts ICE 599 on all days\.$/);
  assert.match(text({ ...routed, on_time_route: { ...routed.on_time_route, trains: 1 } }, card).onTimeDetail, /812 of 1240 runs of 1 train\./);
  const missing = text({ ...routed, on_time_scope: 'all', on_time_route: undefined, on_time_route_fallback: true, on_time_late_scope: 'all', on_time_late: null }, card);
  assert.equal(missing.onTime, '66 % on time (this train)');
  assert.match(missing.onTimeDetail, /ICE 599: on time 812 of 1240 runs on all days\. No route data for this stop pair, so this counts ICE 599 on all days\.$/);
});

test('similar-train odds show the warning without opening anything and never as this train’s history',()=>{
  const similar={from:'2025-11-01',to:'2026-10-31',started:false,mixed:false};
  const result={i:0,p20:0.42,p60:null,n:140,late:null,weekday:'Monday',basis:'similar',train:'ICE 1',kurt:true,kurt_tie:true,similar};
  const t=text(result,{trains:['ICE 1']});
  assert.match(t.warning,/^Similar trains · less accurate\. .*lead may be small.*close/);
  assert.match(t.detail,/^New timetable from 13 December:.*well off.*140 similar runs.*all weekdays.*Data up to 2026-10-31\.$/);
  assert.doesNotMatch([t.line,t.detail,t.fine].join(' '),/late \d+ of|this train’s other days|likeliest/);
  assert.match(text({...result,similar:{...similar,started:true,mixed:true,to:'2026-12-31'}},{}).detail,/^New timetable since.*2025-11-01 to 2026-12-31, with runs from the old and new timetables/);
  const none=text({basis:'none',p20:null,no_odds:'changes'},{trains:['ICE 1','ICE 2']});
  assert.match(none.line+none.detail,/^No odds for changes like these.*one change of 10 to 60 minutes/);
  const change=text({...result,kurt:false,change:{at:'Fulda',minutes:14,p_miss:0.231}},{trains:['ICE 1','ICE 2']});
  assert.equal(change.warning,'Similar trains · less accurate. Counts a missed change as late');
  assert.match(change.detail,/at least 140 similar runs.*missing the 14 min change in Fulda, from past runs: 23 %\..*Data up to/);
});
