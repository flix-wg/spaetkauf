import { Link } from 'react-router-dom'
import { useT } from '../i18n'
import { setStats } from '../stats'

// Yes and no look the same on purpose, and there is no close button that could pass for either.
export function StatsBar() {
  const { t } = useT()
  return (
    // In the page flow, so it never covers anything. index.html removes it for visitors who have answered.
    <section id="stats" aria-labelledby="stats-ask" className="shrink-0 border-t border-line px-5 pb-4 pt-3.5 lg:px-0 lg:pb-3.5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between lg:gap-10 lg:on-axis">
        <div className="flex flex-col gap-1 lg:max-w-[760px] lg:gap-0.5">
          <h2 id="stats-ask" className="font-display text-[17px] font-bold leading-snug">{t.statsAsk}</h2>
          <p className="text-[13px] leading-snug text-muted">
            {t.statsWhat} <Link to="/datenschutz" className="whitespace-nowrap font-semibold text-ink underline">{t.statsMore}</Link>
          </p>
        </div>
        <div className="grid shrink-0 grid-cols-2 gap-2 lg:grid-cols-[124px_124px]">
          <button type="button" data-early="no" className="btn-ghost !text-[15px]" onClick={() => setStats('no')}>{t.no}</button>
          <button type="button" data-early="yes" className="btn-ghost !text-[15px]" onClick={() => setStats('yes')}>{t.statsYes}</button>
        </div>
      </div>
    </section>
  )
}
