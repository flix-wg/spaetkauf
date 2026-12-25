import { tr, tx, useT } from '../i18n'
import { ADDON_SOURCE, ADDON_STORE, onPhone } from '../addon'
import { percent } from '../format'
import { IconExternal } from './Icons'

// What the badge looks like on bahn.de, so people know what to look for.
function SampleBadge() {
  useT()
  return (
    <span className="on-accent self-start rounded-2xl bg-accent px-3 py-1.5 text-[13px] leading-snug">
      <b className="block text-[14px]">{tr('bookThisOne')}</b>{tx('aboutChance', percent(0.63))}
    </span>
  )
}

export function AddonSheet() {
  useT()
  const phone = onPhone()
  return (
    <div className="flex flex-col gap-4 text-[14px] leading-snug lg:text-[16px]">
      <p>{tr('showsKurtSOddsAndPickAs')}</p>
      <SampleBadge />
      {phone ? (
        <p className="rounded-xl bg-surface p-3 font-semibold">{tr('itIsAnAddOnForChrome')} </p>
      ) : (
        <>
          <a href={ADDON_STORE} target="_blank" rel="noopener noreferrer" className="btn-primary">{tr('getItInTheChromeWebStore')} </a>
          <p className="text-muted">{tr('thenOpenASearchOnBahnDe')} </p>
        </>
      )}
      <p className="text-[12px] text-muted lg:text-[14px]"><a href={ADDON_SOURCE} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-accent-text underline">{tr('sourceOnGithub')} <IconExternal size={14} />
        </a>
      </p>
    </div>
  )
}
