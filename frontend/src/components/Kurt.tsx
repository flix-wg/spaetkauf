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
