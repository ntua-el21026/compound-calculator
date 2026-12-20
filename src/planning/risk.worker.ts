import type { Plan } from '../finance'
import type { RiskSettings, RiskSources } from './risk'
import { simulatePaths, type RiskMessage } from './riskSimulation'
const send = (message: RiskMessage) => self.postMessage(message)
self.onmessage = ({
  data,
}: MessageEvent<{ plan: Plan; settings: RiskSettings; sources: RiskSources }>) => {
  try {
    send({
      result: simulatePaths(
        data.plan,
        data.settings,
        (progress) => send({ progress }),
        data.sources,
        true,
      ),
    })
  } catch (error) {
    if (!(error instanceof RangeError)) throw error
    send({ failed: true })
  }
}
