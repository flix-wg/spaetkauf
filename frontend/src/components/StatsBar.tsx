import { Link } from 'react-router-dom'
import { useT } from '../i18n'
import { setStats } from '../stats'

// Yes and no look the same on purpose, and there is no close button that could pass for either.
export function StatsBar({ className }: { className: string }) {
  const { t } = useT()
  return (
    <section aria-labelledby="stats-ask" className={`flex flex-col gap-3 bg-page ${className}`}>
      <div className="flex flex-col gap-1">
        <h2 id="stats-ask" className="font-display text-[17px] font-bold leading-snug">{t.statsAsk}</h2>
        <p className="text-[13px] leading-snug text-muted">
          {t.statsWhat} <Link to="/datenschutz" className="whitespace-nowrap font-semibold text-ink underline">{t.statsMore}</Link>
        </p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className="btn-ghost" onClick={() => setStats('no')}>{t.no}</button>
        <button type="button" className="btn-ghost" onClick={() => setStats('yes')}>{t.statsYes}</button>
      </div>
    </section>
  )
}
