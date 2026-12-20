import type { Session } from '../library'
import { compareSession } from './compare'

self.onmessage = ({ data }: MessageEvent<Session[]>) => {
  self.postMessage(data.map(compareSession))
}
