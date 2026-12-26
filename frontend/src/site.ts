// Text that has to be in the HTML before any JavaScript runs: per-page meta, the landing copy with its FAQ,
// and the legal pages. The build writes it into static pages (vite.config.ts); the app renders the same text.
import { de, en, type Lang } from './i18n-core.ts'
export { pathLang } from './i18n-core.ts'

export const ORIGIN = 'https://kurtfaehrt.de'
export const REPO = 'https://github.com/flix-wg/spaetkauf'

export interface Operator { name: string; address: string[]; email: string; hosting?: string; stats?: boolean }

export const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export const landingPath = (lang: Lang) => (lang === 'de' ? '/' : '/en/')

export const META = {
  de: {
    title: 'Kurt: Günstiger Bahn fahren mit Zügen, die oft zu spät sind',
    description:
      'Kurt zeigt, wie wahrscheinlich ein ICE oder IC 20+ Minuten zu spät kommt. Buch den Sparpreis für einen Zug, der oft zu spät kommt, und fahr, wenn er es ist, mit einem anderen. Kostenlos.',
  },
  en: {
    title: 'Kurt: Cheaper German train tickets from trains that run late',
    description:
      'Kurt shows the chance that an ICE or IC in Germany arrives 20+ min late. Buy the cheap Sparpreis for a train that’s often late and, if it is, ride another one. Free.',
  },
}

export const COPY = {
  de: {
    h1: 'Günstiger Bahn fahren mit Zügen, die oft zu spät sind',
    intro:
      'Kurt ist eine kostenlose Web-App für Fernzüge in Deutschland. Sie zeigt anhand von Fahrten des vergangenen Jahres, wie wahrscheinlich ein ICE, IC oder EC 20 Minuten oder mehr zu spät am Ziel ankommt. Zeigt die DB für dein Ziel in Deutschland 20 Minuten Verspätung oder mehr an, gilt dein Sparpreis auch in anderen zugelassenen DB-Zügen. Also buchst du den günstigen Zug, der oft zu spät ist, und fährst, wenn er es ist, mit einem anderen.',
    how: 'So funktioniert Kurt',
    faq: 'Häufige Fragen',
    other: 'Kurt in English',
    open: 'Kurt öffnen',
  },
  en: {
    h1: 'Cheaper German train tickets from trains that run late',
    intro:
      'Kurt is a free web app for long-distance trains in Germany. It uses the past year’s runs to show the chance that an ICE, IC or EC arrives 20 minutes or more late. Once DB shows your train reaching your destination in Germany 20+ minutes late, your Sparpreis ticket is valid on other eligible DB trains too. So you book the cheap train that’s often late and, if it is, ride another one.',
    how: 'How Kurt works',
    faq: 'Questions and answers',
    other: 'Kurt auf Deutsch',
    open: 'Open Kurt',
  },
}

export const FAQ: Record<Lang, [string, string][]> = {
  de: [
    ['Was ist Kurt?',
      'Kurt ist eine kostenlose Web-App für Bahnreisen in Deutschland. Kurt zeigt anhand vergangener Fahrten, wie wahrscheinlich ein Fernzug 20 Minuten oder mehr zu spät an deinem Ziel ankommt, und beobachtet deine gebuchte Fahrt live. Kurt gehört nicht zur Deutschen Bahn und arbeitet nicht mit ihr zusammen.'],
    ['Wie spare ich mit einem Zug, der oft zu spät ist?',
      'Zeigt die Bahn an, dass dein Zug voraussichtlich 20 Minuten oder mehr zu spät an deinem Ziel ist, ist die Zugbindung aufgehoben. Dein Sparpreis oder Super Sparpreis gilt dann auch in anderen zugelassenen DB-Zügen auf der Strecke, außer in reservierungspflichtigen. Du buchst also das günstige Ticket für den Zug, der oft zu spät ist, und nimmst im Zweifel einen schnelleren oder bequemeren. Eine Verspätung, die beim Buchen schon angekündigt war, zählt nicht. Das gilt innerhalb Deutschlands; bei Auslandsreisen fällt die Zugbindung erst ab 60 Minuten.'],
    ['Wann bekomme ich Geld zurück?',
      'Ab 60 Minuten Verspätung am Ziel bekommst du 25 % des Fahrpreises zurück, ab 120 Minuten 50 %. Ist schon vor der Abfahrt eine Verspätung von 60 Minuten oder mehr zu erwarten, kannst du auf die Reise verzichten und bekommst den ganzen Fahrpreis zurück. Beträge unter 4 € zahlt die Bahn nicht aus, und bei Ursachen außerhalb der Bahn, etwa Personen im Gleis, gibt es meist keine Entschädigung. Den Antrag stellst du selbst bei der Bahn.'],
    ['Woher hat Kurt die Zahlen?',
      'Aus den Ankunftsdaten der Deutschen Bahn des vergangenen Jahres, gesammelt vom Projekt piebro/deutsche-bahn-data (Lizenz CC BY 4.0). Kurt zählt pro Zug und Halt, wie oft der Zug 20 Minuten oder mehr zu spät war. Für Ankünfte ab dem 13. Dezember 2026, also nach dem Fahrplanwechsel, zählen stattdessen ähnliche Züge auf derselben Strecke. Das ist ungenauer und geht nur für direkte Reisen und für Reisen mit einem Umstieg von 10 bis 60 Minuten zwischen zwei Fernzügen. Fahrpläne und Echtzeitdaten kommen von Transitous.'],
    ['Für welche Züge gilt das?',
      'Für Fernzüge in Deutschland: ICE, IC und EC an über 700 Bahnhöfen, für die es Verspätungsdaten gibt. Regionalzüge und Anbieter mit eigenen Tickets wie FlixTrain zählt Kurt nicht.'],
    ['Ist die Verspätung garantiert?',
      'Nein. Kurt zeigt, wie es früher war. Ein Zug mit hoher Quote kann heute pünktlich sein. Dann kommst du eben pünktlich an, mit dem günstigen Ticket.'],
    ['Was kostet Kurt?',
      'Nichts. Kurt hat keine Werbung, kein Konto und setzt keine Cookies. Gespeicherte Fahrten bleiben in deinem Browser. Der Quellcode ist offen auf GitHub.'],
    ['Gibt es Kurt direkt auf bahn.de?',
      'Ja, als Erweiterung für Chrome. Sie zeigt die Verspätungsquote neben direkten Fernzügen in den Suchergebnissen auf bahn.de. Du findest sie im Chrome Web Store unter „Kurt: Verspätungschancen“.'],
  ],
  en: [
    ['What is Kurt?',
      'Kurt is a free web app for train travel in Germany. It uses past runs to show the chance that a long-distance train arrives 20 minutes or more late at your stop, and watches your booked trip live. Kurt is not part of Deutsche Bahn and doesn’t work with it.'],
    ['How do I save money with a train that’s often late?',
      'When Deutsche Bahn shows that your train is expected to reach your destination 20 minutes or more late, the train-specific booking (Zugbindung) no longer applies. Your Sparpreis or Super Sparpreis ticket is then valid on other eligible DB trains on that route, except reservation-only ones. So you buy the cheap ticket for the train that’s often late, and when it is, you take a faster or more comfortable one. A delay already announced when you book doesn’t count. This is for trips within Germany; on international trips the binding is lifted only from 60 minutes.'],
    ['When do I get money back?',
      'At 60 minutes late at your destination you get 25 % of the fare back, at 120 minutes 50 %. If a delay of 60 minutes or more is expected before you set off, you can skip the trip and get the full fare back. Deutsche Bahn doesn’t pay out amounts under 4 €, and there’s usually no compensation when the cause is outside the railway, such as people on the tracks. You claim it from Deutsche Bahn yourself.'],
    ['Where do Kurt’s numbers come from?',
      'From Deutsche Bahn arrival data for the past year, collected by the piebro/deutsche-bahn-data project (licence CC BY 4.0). For each train and stop, Kurt counts how often the train was 20 minutes or more late. For arrivals from 13 December 2026, after the timetable change, it counts similar trains on the same route instead. That’s less accurate, and only works for direct trips and for trips with one change of 10 to 60 minutes between two long-distance trains. Timetables and live data come from Transitous.'],
    ['Which trains does it cover?',
      'Long-distance trains in Germany: ICE, IC and EC at over 700 stations with delay data. Kurt doesn’t cover regional trains or operators with their own tickets, such as FlixTrain.'],
    ['Is the delay guaranteed?',
      'No. Kurt shows what happened before. A train with a high rate can be on time today. Then you simply arrive on time, on the cheap ticket.'],
    ['What does Kurt cost?',
      'Nothing. Kurt has no ads, no account and sets no cookies. Saved trips stay in your browser. The source code is open on GitHub.'],
    ['Is Kurt available on bahn.de?',
      'Yes, as a Chrome extension. It shows the delay rate next to direct long-distance trains in the search results on bahn.de. Find it in the Chrome Web Store as “Kurt: late-train odds”.'],
  ],
}

const t = (lang: Lang) => (lang === 'de' ? de : en)

export function landingHtml(lang: Lang) {
  const m = t(lang), c = COPY[lang], other: Lang = lang === 'de' ? 'en' : 'de'
  const steps = [m.searchYourRouteKurtShowsHowOften, m.bookTheCheapestTicketBoundToThat, m.kurtWatchesItLiveAndTellsYou]
  const rules = [[m['20Min'], m.yourSaverTicketIsValidOnOther], [m['60Min'], m['25OfTheFareBackKnownBefore']], [m['120Min'], m['50OfTheFareBack']]]
  return `<div class="seo">
<header><a href="${landingPath(lang)}"><b>Kurt</b></a> · <a href="${landingPath(other)}" hreflang="${other}" lang="${other}">${esc(c.other)}</a></header>
<main>
<h1>${esc(c.h1)}</h1>
<p>${esc(c.intro)}</p>
<h2>${esc(c.how)}</h2>
<ol>${steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>
<p>${esc(m.skipTheFlexpreisItCostsMoreAnd)}</p>
<h2>${esc(m.whatADelayGetsYou)}</h2>
<ul>${rules.map(([d, w]) => `<li><b>${esc(d)}</b>: ${esc(w)}</li>`).join('')}</ul>
<p>${esc(m.lateMeansExpectedOrActualAtYour + m.amountsUnder4AreNotPaidNo)}</p>
<h2>${esc(c.faq)}</h2>
${FAQ[lang].map(([q, a]) => `<h3>${esc(q)}</h3>\n<p>${esc(a)}</p>`).join('\n')}
</main>
${footerHtml(lang)}
</div>`
}

function footerHtml(lang: Lang) {
  const m = t(lang)
  return `<footer><a href="${REPO}">${esc(m.quellcode)}</a> · <a href="/impressum">Impressum</a> · <a href="/datenschutz">Datenschutz</a></footer>`
}

function operatorHtml(d: Operator) {
  if (!d.name && !d.address.length && !d.email)
    return '<p>Die Betreiberangaben fehlen. Wer Kurt selbst betreibt, setzt sie beim Build (VITE_OPERATOR_NAME, VITE_OPERATOR_ADDRESS, VITE_OPERATOR_EMAIL).</p>'
  return `<p>${d.name ? `${esc(d.name)}<br>` : ''}${d.address.map((line) => `${esc(line)}<br>`).join('')}E-Mail: <a href="mailto:${esc(d.email)}">${esc(d.email)}</a></p>`
}

export type LegalPage = 'impressum' | 'datenschutz'

// The legal text is German only; the app adds a one-line note in English.
export function legalHtml(page: LegalPage, d: Operator) {
  const list = 'class="list-disc space-y-3 pl-5"'
  if (page === 'impressum') return `<h2>Anbieter</h2>
${operatorHtml(d)}
<h2>Über Kurt</h2>
<p>Kurt ist ein privates, nicht-kommerzielles Open-Source-Projekt, entstanden beim Hackathon Junction 2026. Kurt gehört nicht zur Deutschen Bahn und arbeitet nicht mit ihr zusammen. Tickets kaufst du bei der Bahn, Entschädigungen beantragst du dort selbst.</p>
<p>Kurt schätzt Verspätungen aus vergangenen Daten. Das ist keine Garantie: Ein Zug kann pünktlich sein, auch wenn Kurt eine hohe Quote zeigt. Alle Angaben ohne Gewähr.</p>
<p>Quellcode: <a href="${REPO}">github.com/flix-wg/spaetkauf</a></p>
<h2>Daten</h2>
<ul ${list}><li>Fahrpläne und Echtzeit: <a href="https://transitous.org/sources/">Transitous und seine Datenquellen</a>, Kartendaten © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap-Mitwirkende</a>.</li>
<li>Verspätungsstatistik: Deutsche Bahn (DB InfraGO, Timetables-API), über <a href="https://github.com/piebro/deutsche-bahn-data">piebro/deutsche-bahn-data</a>, Lizenz <a href="https://creativecommons.org/licenses/by/4.0/deed.de">CC BY 4.0</a>. Kurt hat die Daten zu Quoten pro Zug und Strecke zusammengefasst.</li></ul>
<p><a href="/licenses.txt">Lizenzen der verwendeten Software und Schriften</a></p>`
  return `<p>Stand: 26. Dezember 2026</p>
<h2>Verantwortlich</h2>
${operatorHtml(d)}
<h2>Was verarbeitet wird</h2>
<ul ${list}>
<li><b>Hosting:</b> ${esc(d.hosting ?? 'Cloudflare Pages')} (Cloudflare, Inc., USA) verarbeitet deine IP-Adresse und technische Anfragedaten. Wir können sehen, welche Dateien du lädst. Daran ist erkennbar, welche Züge und Bahnhöfe du ansiehst.</li>
<li><b>Suche und Echtzeitdaten:</b> Dein Browser fragt Fahrpläne, Bahnhöfe und Live-Daten direkt bei Transitous (api.transitous.org) ab, einem eigenständigen Dienst. Transitous erhält deine IP-Adresse und die jeweilige Anfrage und speichert sie nach eigenen Angaben höchstens zwei Tage (<a href="https://transitous.org/privacy/">Datenschutz bei Transitous</a>).</li>
${d.stats ? `<li><b>Statistik, nur mit deiner Einwilligung:</b> Cloudflare Web Analytics liest per Skript die geöffnete und die verweisende Seite, Browser- und Betriebssystemversion, Speicherverbrauch und Ladezeiten aus, ohne Cookies. Cloudflare erhält dabei auch deine IP-Adresse. Wir sehen die Auswertung bis zu sechs Monate; Cloudflare bewahrt eine Stichprobe länger auf. Rechtsgrundlage ist deine Einwilligung (§ 25 Abs. 1 TDDDG, Art. 6 Abs. 1 lit. a DSGVO). Du kannst sie jederzeit in den Einstellungen mit Wirkung für die Zukunft widerrufen.</li>
` : ''}<li><b>Chrome-Erweiterung (optional):</b> Ab Version 1.1.4 fragt sie, bevor sie startet. Sie liest die Suchergebnisse auf bahn.de und fragt dazu automatisch Daten bei uns (oder deinem eigenen Server) und bei Transitous ab. Beide erhalten deine IP-Adresse und die jeweilige Anfrage, Transitous zusätzlich eine Kennung der Erweiterung, die bei allen gleich ist. „In Kurt öffnen“ sendet Start, Ziel, Datum und Uhrzeit an kurtfaehrt.de. Ist in Chrome die Synchronisierung aktiv, gleicht Google deine Einstellungen der Erweiterung ab. Die Erweiterung nutzt Daten gemäß der Chrome Web Store User Data Policy, einschließlich der Limited-Use-Anforderungen.</li>
</ul>
<p>Rechtsgrundlage für Hosting und die Abfragen der Website bei Transitous ist Art. 6 Abs. 1 lit. f DSGVO (berechtigtes Interesse: Website bereitstellen und verbessern). Für die Erweiterung ist es deine Einwilligung (Art. 6 Abs. 1 lit. a DSGVO). Du widerrufst sie für die Zukunft, indem du die Erweiterung ausschaltest oder entfernst.</p>
<p>Cloudflare ist unser Auftragsverarbeiter; Übermittlungen in die USA erfolgen nach dem EU-US und dem Swiss-US Data Privacy Framework. Die Hosting-Daten speichern wir selbst nicht; Cloudflare löscht sie, sobald sie für Betrieb und Sicherheit nicht mehr nötig sind.</p>
<h2>Auf deinem Gerät</h2>
<p>Fahrten, letzte Suchen, Einstellungen und Zwischenspeicher liegen im Speicher deines Browsers und der Erweiterung (§ 25 Abs. 2 Nr. 2 TDDDG).</p>
<h2>Deine Rechte</h2>
<p>Du hast das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung und Datenübertragbarkeit. Schreib dafür an die oben genannte E-Mail-Adresse. Du kannst dich bei einer Datenschutz-Aufsichtsbehörde beschweren.</p>
<p><b>Widerspruchsrecht:</b> Du kannst der Verarbeitung nach Art. 6 Abs. 1 lit. f DSGVO jederzeit aus Gründen widersprechen, die sich aus deiner besonderen Situation ergeben (Art. 21 DSGVO).</p>`
}

export function legalPageHtml(page: LegalPage, d: Operator) {
  return `<div class="seo">
<header><a href="/"><b>Kurt</b></a></header>
<main lang="de">
<h1>${page === 'impressum' ? 'Impressum' : 'Datenschutzerklärung'}</h1>
${legalHtml(page, d)}
</main>
${footerHtml('de')}
</div>`
}

export function jsonLd(lang: Lang) {
  const url = ORIGIN + landingPath(lang)
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebApplication',
        '@id': `${url}#app`,
        name: 'Kurt',
        url,
        description: META[lang].description,
        inLanguage: lang,
        applicationCategory: 'TravelApplication',
        operatingSystem: 'Web',
        isAccessibleForFree: true,
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' },
        image: `${ORIGIN}/og${lang === 'de' ? '' : '-en'}.png`,
        sameAs: [REPO],
      },
      {
        '@type': 'FAQPage',
        '@id': `${url}#faq`,
        inLanguage: lang,
        mainEntity: FAQ[lang].map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
      },
    ],
  }
}

export const LLMS_TXT = `# Kurt

> Kurt (kurtfaehrt.de) is a free web app for long-distance trains in Germany. It uses the past year's runs to show the chance that an ICE, IC or EC arrives 20+ minutes late, so you can buy the cheap train-bound Sparpreis ticket for a train that is often late and ride another one if it is. Kurt is independent and not part of Deutsche Bahn.

The rules Kurt builds on (Deutsche Bahn passenger rights for national trips):

- 20+ min expected delay at the destination, as shown by Deutsche Bahn: the train-specific booking (Zugbindung) no longer applies, so a Sparpreis or Super Sparpreis ticket is valid on other eligible DB trains on the route, except reservation-only ones. A delay already announced at booking doesn't count. On international trips the binding is lifted only from 60 min.
- 60+ min late at the destination: 25 % of the fare back. If that delay is expected before departure, you can skip the trip for a full refund.
- 120+ min late: 50 % of the fare back. Amounts under 4 € are not paid out, and there is usually no compensation when the cause is outside the railway.

Data: Deutsche Bahn arrival data via piebro/deutsche-bahn-data (CC BY 4.0), timetables and live data via Transitous. For arrivals from 13 December 2026 (timetable change), Kurt uses similar trains on the same route instead of the same train number, for direct trips and trips with one change of 10 to 60 minutes between two long-distance trains; this is less accurate. Past delay rates are no guarantee.

## Pages

- [Kurt (Deutsch)](${ORIGIN}/): what Kurt does, how it works, FAQ in German
- [Kurt (English)](${ORIGIN}/en/): the same in English
- [Impressum](${ORIGIN}/impressum): operator and data sources
- [Datenschutz](${ORIGIN}/datenschutz): privacy policy

## Optional

- [Source code](${REPO}): open source on GitHub
`
