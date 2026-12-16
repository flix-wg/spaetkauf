import { art, chromium, file, layout } from '../../marketing/common.mjs'

const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  for (const de of [true, false]) {
    await layout(page, 1200, 630, `
      <style>
        body{background:#fff7f1;padding:62px 66px}
        .name{width:235px}
        h1{font-size:86px;margin:54px 0 28px;line-height:1.03}
        p{font:500 32px/1.32 Text;letter-spacing:-.025em}
        strong{display:block;font:700 25px Mono;margin-top:52px}
        .route{position:absolute;inset:0;width:100%}
        .kurt{position:absolute;width:401px;left:742px;top:146px}
      </style>
      <svg class="route" viewBox="0 0 1200 630">
        <g fill="none" stroke="#fd4f00" stroke-width="18">
          <path d="M760 -12v53q0 54 54 54h341q72 0 72 72M1220 430H821q-59 0-100 41l-78 78q-33 33-82 33H360q-36 0-36 36v25"/>
          <path d="M802 -12v11q0 54 54 54h341q72 0 72 72M1220 472H842q-59 0-100 41l-78 78q-33 33-82 33H402q-36 0-36 36"/>
        </g>
        <g fill="white" stroke="#14161a" stroke-width="10">
          <rect x="1024" y="31" width="44" height="86" rx="22"/>
          <circle cx="738" cy="458" r="19"/>
          <circle cx="462" cy="582" r="19"/>
        </g>
      </svg>
      <div class="name">${art('wordmark')}</div>
      <h1>${de ? 'Kommt dein Zug<br>20 Min. zu spät?' : 'Will your train be<br>20 minutes late?'}</h1>
      <p>${de ? 'Kurt zeigt dir vor dem Buchen,<br>wie wahrscheinlich das ist.' : 'Kurt shows you the odds<br>before you book.'}</p>
      <strong>kurtfaehrt.de</strong>
      <div class="kurt">${art('kurt')}</div>`)
    await page.screenshot({ path: file('../frontend/public/' + (de ? 'og.png' : 'og-en.png')) })
  }
} finally {
  await browser.close()
}
