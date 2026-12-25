(function (root) {
  'use strict';
  const msg = (key, fallback, ...values) => globalThis.chrome?.i18n?.getMessage(key, values.map(String)) || fallback.replace(/\$(\d+)/g, (_, n) => String(values[Number(n) - 1] ?? ''));

  const badges = new Map();
  const note = {
    lead: msg("lead", "The % is the chance you reach your stop 20+ min late, based on past runs."),
    rules: [msg("rule20", "Once DB shows 20+ min late at your destination (within Germany; 60+ min international), your saver ticket is no longer tied to this train. Take another eligible DB train. Partner trains: check your ticket first."), msg("rule60", "60+ min late: 25 % of the fare back. 120+ min: 50 %. Not under 4 €, and usually not for causes outside the railway.")],
    fineSimilar: msg("fineSimilar", "Kurt’s pick needs a chance of 30 % or more and another train on this page to switch to. Old and new timetable odds can’t be compared, so a page with both gets no pick. A delay already posted when you buy does not count."),
    fine: msg("fine", "The count is the raw runs on that weekday. With few runs, Kurt pulls the % toward this train’s other days, so the two can differ. Kurt’s pick is the likeliest late train (30 % or more) with another train on this page to switch to. A delay already posted when you buy does not count."),
  };
  const snail = '<svg width="24" height="18" style="color:#14161a;--shell:white" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 60" fill="currentColor"><path d="M3 34a10 10 0 0 1 20 0v10h36q12 0 19 12H15Q3 56 3 44Z"/><path d="M10 30 6 12m10 18 6-20" stroke="currentColor" stroke-width="5"/><circle cx="6" cy="12" r="6"/><circle cx="22" cy="9" r="6"/><circle cx="48" cy="27" r="21" fill="var(--shell,#FD4F00)" stroke="currentColor" stroke-width="5"/><path d="M47 27a4 4 0 0 1 8 0 8 8 0 0 1-16 0 12 12 0 0 1 24 0" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"/></svg>';
  // Same words as the web app: the badge carries the chance, the popover the runs behind it (the app's odds line).
  // With a change, p20 counts a missed change and late/n are the last train's own runs.
  function text(result, card) {
    const kurt = result.kurt === true && !card?.posted && !card?.excluded;
    let line;
    let detail = null;
    let onTime = null;
    let onTimeDetail = null;
    let warning = null;
    const similar = result.basis === 'similar' ? result.similar : null;
    if (card?.excluded) line = msg("excluded", "Includes an excluded operator. Kurt doesn’t apply the 20-min rule here.");
    else if (card?.posted) line = msg("posted", "Already posted: does not count");
    else if (result.basis === 'none' || !Number.isFinite(result.p20)) {
      line = result.no_odds === 'changes' ? msg("noOddsChanges", "No odds for changes like these") : result.no_odds === 'lookup' ? msg("noOddsLookup", "No odds: Kurt couldn’t look up this change") : result.no_odds === 'station' ? msg("noOddsStation", "No odds: the exact station isn’t clear") : card?.trains?.length && root.SpkParse && !root.SpkParse.isLongDistance(card.trains.at(-1)) ? msg("regional", "No odds: ends on a regional train") : msg("noHistory", "Not enough history for odds");
      if (result.no_odds === 'changes') detail = msg("noOddsChangesDetail", "Since 13 December, trips with changes only get odds with one change of 10 to 60 minutes between two long-distance trains at the same station.");
    } else if (similar) {
      line = msg("chanceLate", "$1 of 20+ min late", msg("chance", "$1 % chance", Math.round(result.p20 * 100)));
      warning = msg("similarLabel", "Similar trains · less accurate");
      if (result.change) warning += '. ' + msg("changeCounted", "Counts a missed change as late");
      if (kurt) warning += '. ' + msg("similarPick", "Kurt’s pick is based on similar trains. The lead may be small.");
      if (kurt && result.kurt_tie) warning += ' ' + msg("similarTie", "It’s close: another train has the same chance.");
      detail = [
        similar.started ? msg("similarSince", "New timetable since 13 December:") : msg("similarFrom", "New timetable from 13 December:"),
        result.change ? msg("similarChangeDetail", "these odds may be well off. For each of the two trains, they use at least $1 similar runs on its route, by trains leaving up to 2 hours earlier or later, on any weekday. These aren’t necessarily runs of these exact trains.", result.n) : msg("similarDetail", "these odds may be well off. They use $1 similar runs on this route, by trains leaving up to 2 hours earlier or later. The weekday is taken into account, but all weekdays are counted. These aren’t necessarily runs of this exact train.", result.n),
        result.change ? msg("similarChangeMiss", "Chance of missing the $1 min change in $2, from past runs: $3 %. If you miss it, look for the next train there: a backup leaves from your start station.", result.change.minutes, result.change.at, Math.round(result.change.p_miss * 100)) : '',
        similar.mixed ? msg("similarMixed", "Data from $1 to $2, with runs from the old and new timetables.", similar.from, similar.to) : msg("similarData", "Data up to $1.", similar.to),
      ].filter(Boolean).join(' ');
    } else {
      const chance = msg("chance", "$1 % chance", Math.round(result.p20 * 100));
      const counts = msg("counts", "late $1 of $2 $3", result.late, result.n, msg('day' + result.weekday, result.weekday + 's'));
      line = result.basis === 'last_train' ? msg("lastTrain", "$1 $2 is 20+ min late", chance, result.train) : msg("chanceLate", "$1 of 20+ min late", chance);
      detail = result.basis === 'estimate'
        ? msg("estimate", "Counts a missed change. $1 alone: $2.", result.train, counts)
        : result.basis === 'last_train'
          ? msg("lastOnly", "$1 alone: $2. Kurt could not match your change, so a missed change is not counted.", result.train, counts)
          : `${counts[0].toUpperCase() + counts.slice(1)}.`;
      if (Number.isFinite(result.on_time) && Number.isFinite(result.on_time_runs)) {
        const [low, high] = Array.isArray(result.on_time_late) ? result.on_time_late : [];
        const route = result.on_time_scope === 'route' ? result.on_time_route : null;
        const routeMissing = result.on_time_route_fallback === true;
        const bandFallback = Number.isFinite(low) && result.on_time_scope !== 'all' && result.on_time_late_scope === 'all';
        const day = msg('day' + result.weekday, result.weekday + 's');
        // A fallback from the weekday counts all days; one from the route counts this train.
        const marker = route || routeMissing ? msg("onTimeThisTrainMarker", "(this train)") : msg("onTimeAllDaysMarker", "(all days)");
        onTime = msg("onTime", "$1 % on time", Math.round(result.on_time * 100));
        if (Number.isFinite(low)) onTime += ' · ' + (Number.isFinite(high) ? msg("lateBand", "if late, typically $1–$2 min", low, high) : msg("lateBandOpen", "if late, typically $1+ min", low));
        if (bandFallback || routeMissing) onTime += ' ' + marker;
        const lateDays = result.on_time_late_scope === 'weekday' ? day : msg("allDays", "all days");
        onTimeDetail = [
          msg("onTimeNote", "On time means under 5 min late at your stop."),
          route
            ? route.trains === 1
              ? msg("onTimeRouteCountsOne", "$1 → $2: on time $3 of $4 runs of 1 train.", route.from, route.to, result.on_time_runs, result.on_time_n)
              : msg("onTimeRouteCounts", "$1 → $2: on time $3 of $4 runs of $5 trains.", route.from, route.to, result.on_time_runs, result.on_time_n, route.trains)
            : msg("onTimeCounts", "$1: on time $2 of $3 $4.", result.train, result.on_time_runs, result.on_time_n, result.on_time_scope === 'weekday' ? day : msg("onTimeRunsAllDays", "runs on all days")),
          routeMissing ? msg("onTimeRouteMissing", "No route data for this stop pair, so this counts $1 on all days.", result.train) : '',
          result.basis === 'estimate' ? msg("onTimeChange", "A missed change counts as late.") : '',
          !Number.isFinite(low) ? '' : result.on_time_late_scope === 'route'
            ? Number.isFinite(high)
              ? msg("lateBandRouteNote", "When trains on this route are late at your stop, half of those runs were under $1 min late ($2 late runs, cancellations not counted).", high, result.on_time_late_runs)
              : msg("lateBandRouteNoteOpen", "When trains on this route are late at your stop, half of those runs were $1+ min late ($2 late runs, cancellations not counted).", low, result.on_time_late_runs)
            : Number.isFinite(high)
              ? msg("lateBandNote", "When $1 is late at your stop, half of those runs were under $2 min late ($3 late runs on $4, cancellations not counted).", result.train, high, result.on_time_late_runs, lateDays)
              : msg("lateBandNoteOpen", "When $1 is late at your stop, half of those runs were $2+ min late ($3 late runs on $4, cancellations not counted).", result.train, low, result.on_time_late_runs, lateDays),
          !bandFallback ? '' : route
            ? msg("lateBandRouteFallback", "Too few late runs on this route for a typical delay, so it counts $1 on all days.", result.train)
            : msg("lateBandFallback", "Too few late runs on this weekday for a typical delay, so it counts all days."),
        ].filter(Boolean).join(' ');
      }
    }
    if (kurt) line = msg("pickPrefix", "Kurt’s pick: ") + line;
    return { line, kurt, detail, onTime, onTimeDetail, ...(warning ? { warning } : {}), ...(similar || result.no_odds ? { fine: note.fineSimilar } : {}) };
  }
  function render(card, result, { link, server }) {
    const description = text(result, card);
    const signature = JSON.stringify([description, link, server]);
    const previous = badges.get(card.el);
    for (const badge of card.el.querySelectorAll('spk-badge')) {
      if (badge !== previous?.host) badge.remove();
    }
    if (previous?.signature === signature && previous.core === card.core && previous.host.isConnected) return previous.host;
    previous?.host.remove();
    const doc = card.el.ownerDocument;
    const host = doc.createElement('spk-badge');
    host.setAttribute('aria-label', [description.line, description.warning, description.onTime, description.detail, description.onTimeDetail].filter(Boolean).map(part => part.replace(/\.$/, '')).join('. '));
    host.dataset.kurt = String(description.kurt);
    const shadow = host.attachShadow({ mode: 'closed' });
    const style = doc.createElement('style');
    style.textContent = ':host{display:block;margin:6px 0;max-width:100%;font:12px/1.45 system-ui,sans-serif;color:#C93D00}*{box-sizing:border-box}.pill{display:inline-flex;vertical-align:middle;align-items:center;gap:6px;flex-wrap:wrap;max-width:100%;padding:4px 8px;border:1px solid #FD4F00;border-radius:14px;background:white}.kurt{background:#FD4F00;color:#14161A}button,a{font:inherit;color:inherit}button{border:1px solid currentColor;border-radius:50%;background:transparent;cursor:pointer;min-width:22px;min-height:22px;padding:0 5px}a{white-space:nowrap}.note{max-width:380px;background:white;color:#14161A;border:1px solid #FD4F00;border-radius:8px;padding:8px;margin-top:4px}.note p,.note ul{margin:0}.note ul{padding-left:16px;margin:4px 0}.lead{font-weight:600}.detail{margin-top:4px}.fine{color:#5B616B;font-size:11px}svg{flex-shrink:0}.warning{width:fit-content;max-width:100%;margin-top:4px;padding:3px 8px;border-radius:8px;background:white;color:#3A3F47}.on{margin-left:6px;border-color:#B8BCC3;color:#3A3F47}';
    shadow.append(style);
    const pill = doc.createElement('span');
    pill.className = 'pill' + (description.kurt ? ' kurt' : '');
    if (description.kurt) {
      const icon = doc.createElement('span');
      icon.innerHTML = snail;
      pill.append(icon);
    }
    const label = doc.createElement('span');
    label.textContent = description.line;
    pill.append(label);
    const toggle = doc.createElement('button');
    toggle.type = 'button';
    toggle.textContent = '?';
    toggle.setAttribute('aria-label', msg("about", "About these odds"));
    toggle.setAttribute('aria-expanded', 'false');
    const help = doc.createElement('div');
    help.className = 'note';
    help.hidden = true;
    const lead = doc.createElement('p');
    lead.className = 'lead';
    lead.textContent = note.lead;
    help.append(lead);
    for (const text of [description.detail, description.onTimeDetail]) {
      if (!text) continue;
      const detail = doc.createElement('p');
      detail.className = 'detail';
      detail.textContent = text;
      help.append(detail);
    }
    const rules = doc.createElement('ul');
    for (const rule of note.rules) {
      const item = doc.createElement('li');
      item.textContent = rule;
      rules.append(item);
    }
    const fine = doc.createElement('p');
    fine.className = 'fine';
    fine.textContent = description.fine || note.fine;
    help.append(rules, fine);
    toggle.addEventListener('click', () => {
      help.hidden = !help.hidden;
      toggle.setAttribute('aria-expanded', String(!help.hidden));
    });
    if (!card.excluded) pill.append(toggle);
    if (description.kurt && typeof link === 'string' && link.startsWith('/') && !link.startsWith('//')) {
      const anchor = doc.createElement('a');
      anchor.href = server + link;
      anchor.target = '_blank';
      anchor.rel = 'noopener';
      anchor.textContent = msg("openKurt", "Open in Kurt");
      pill.append(anchor);
    }
    shadow.append(pill);
    if (description.warning) {
      const warning = doc.createElement('div');
      warning.className = 'warning';
      warning.textContent = description.warning;
      shadow.append(warning);
    }
    if (description.onTime) {
      const onTime = doc.createElement('span');
      onTime.className = 'pill on';
      onTime.textContent = description.onTime;
      shadow.append(onTime);
    }
    shadow.append(help);
    for (const event of ['click', 'dblclick', 'pointerdown', 'pointerup', 'mousedown', 'mouseup', 'keydown', 'keyup', 'keypress']) {
      host.addEventListener(event, e => e.stopPropagation());
    }
    const interactive = card.core.closest('a,button,[role="button"],summary,label');
    if (interactive) interactive.after(host);
    else card.core.append(host);
    badges.set(card.el, { host, signature, core: card.core });
    return host;
  }
  function clear(root) {
    for (const [card, { host }] of badges) {
      if (root === card || root.contains(card) || !card.isConnected) {
        host.remove();
        badges.delete(card);
      }
    }
  }
  root.SpkOverlay = { text, render, clear };
  if (typeof module !== 'undefined') module.exports = root.SpkOverlay;
})(typeof globalThis !== 'undefined' ? globalThis : this);
