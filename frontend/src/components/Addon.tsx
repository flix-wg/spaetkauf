import { tr, useT } from '../i18n'
import { ADDON_SOURCE, ADDON_STORE, onPhone } from '../addon'
import { IconExternal } from './Icons'

// What the badge looks like on bahn.de, so people know what to look for.
function SampleBadge() {
  useT()
  return (
    <span className="self-start rounded-full bg-accent px-3 py-1.5 text-[13px] font-semibold text-page">{tr('kurtSPick63ChanceOf20')} </span>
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
