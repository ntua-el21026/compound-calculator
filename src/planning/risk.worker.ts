import type { Plan } from '../finance'
import type { RiskSettings } from './risk'
import { simulate, type RiskMessage } from './riskSimulation'

const send = (message: RiskMessage) => self.postMessage(message)
self.onmessage = ({ data }: MessageEvent<{ plan: Plan; settings: RiskSettings }>) => {
  try {
    const result = simulate(data.plan, data.settings, (progress) => send({ progress }))
    send({ result })
  } catch (error) {
    if (!(error instanceof RangeError)) throw error
    send({ failed: true })
  }
}
