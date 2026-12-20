import { useId } from 'react'
import { Numeric } from '../components/Controls'
import type { Plan } from '../finance'
import type { Currency } from '../format'
import type { Language } from '../locale'

export type ReportMode = 'summary' | 'annual' | 'monthly'
export interface Report {
  assumptions?: [string, string | number][]
  annualRows?: (string | number)[][]
  monthlyRows?: (string | number)[][]
  title: string
  summary: [string, string | number][]
  /** Numeric balance columns to plot against elapsed months on the print cover. */
  series?: number[]
  columns: string[]
  rows: (string | number)[][]
}
export interface WorkspaceProps<T> {
  plan: Plan
  currency: Currency
  settings: T
  lang: Language
  onChange: (settings: T) => void
  onApplyPlan: (plan: Plan) => void
  onReport: (report: Report | null) => void
}

export function Field(props: Omit<React.ComponentProps<typeof Numeric>, 'id'>) {
  const id = useId()
  return (
    <div className="p-field">
      <label htmlFor={id}>{props.label}</label>
      <Numeric id={id} {...props} />
    </div>
  )
}
