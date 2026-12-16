import platform from '../brand/platform.svg?raw'
import { Kurt } from './Kurt'
import './platform.css'

export function Platform() {
  return (
    <div className="platform" aria-hidden="true">
      <div dangerouslySetInnerHTML={{ __html: platform }} />
      <div className="traveller"><Kurt /></div>
    </div>
  )
}
