import { tr, useT } from '../i18n'

const LINKEDIN = import.meta.env.VITE_OPERATOR_LINKEDIN

// Alerts with the app closed need an always-on server, which the static Kurt doesn't have.
export function Interested() {
  useT()
  return (
    <p className="text-[12px] leading-snug text-muted">
      {tr('interestedPush')}{' '}
      {LINKEDIN && <a href={LINKEDIN} target="_blank" rel="noopener noreferrer" className="font-semibold text-ink underline">{tr('interestedMessageMe')}</a>}
    </p>
  )
}
