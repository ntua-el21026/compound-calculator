import { solveGoal, type GoalRequest } from './goals'

self.onmessage = ({ data }: MessageEvent<GoalRequest>) => {
  self.postMessage(solveGoal(data))
}
