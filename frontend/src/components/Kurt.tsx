import { tx } from '../i18n-core'
import mark from '../brand/kurt.svg?raw'
import compact from '../brand/compact.svg?raw'
import wordmark from '../brand/wordmark.svg?raw'

// Only the local vector artwork is inlined, so the moving parts inherit the theme.
export function Wordmark({ width }: { width: number }) {
  return <span role="img" aria-label="Kurt" style={{ width }} dangerouslySetInnerHTML={{ __html: wordmark }} />
}

export function Kurt({
  width = 80,
  shell = '#FD4F00',
  body = 'var(--color-ink)',
  glint,
  motion,
  className,
}: {
  width?: number
  shell?: string
  body?: string
  glint?: string
  motion?: 'crawl' | 'blink'
  className?: string
}) {
  const style = {
    width, maxWidth: '100%', aspectRatio: '4 / 3', color: body, '--shell': shell,
    '--glint': glint ?? (body === 'var(--color-ink)' ? 'var(--color-page)' : 'var(--color-ink)'),
  }
  return (
    <span
      style={style}
      aria-hidden="true"
      className={['kurt', motion && `kurt-${motion}`, className].filter(Boolean).join(' ')}
      dangerouslySetInnerHTML={{ __html: width < 30 ? compact : mark }}
    />
  )
}

export function Snails({ p20 }: { p20: number }) {
  const share = p20 <= 1 ? p20 : p20 / 100
  const filled = Math.min(5, Math.ceil(share * 5))
  return (
    <span className="flex gap-px" role="img" aria-label={tx('snailCount', filled)}>
      {[0, 1, 2, 3, 4].map((i) =>
        i < filled ? (
          <Kurt key={i} width={18} />
        ) : (
          <Kurt key={i} width={18} shell="#FFFFFF" body="#C9CDD4" />
        ),
      )}
    </span>
  )
}
