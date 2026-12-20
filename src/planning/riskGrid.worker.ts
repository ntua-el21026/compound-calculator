import type { Plan } from '../finance'
import type { RiskSettings, RiskSources } from './risk'
import { sensitivity } from './riskGrid'
self.onmessage = ({
  data,
}: MessageEvent<{ plan: Plan; settings: RiskSettings; sources: RiskSources }>) => {
  try {
    self.postMessage(sensitivity(data.plan, data.settings, data.sources))
  } catch (error) {
    if (!(error instanceof RangeError)) throw error
    self.postMessage(null)
  }
}
