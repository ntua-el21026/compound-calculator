import { defaultPlan } from './model'

const maxInput = 1e12
const frequencies = [1, 2, 4, 12, 26, 52, 365]

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function between(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && value >= min && value <= max
}

function integer(value: unknown, min: number, max: number): value is number {
  return between(value, min, max) && Number.isInteger(value)
}

function validateFlow(name: string, value: unknown, errors: Record<string, string>) {
  if (value === null) return
  if (
    !record(value) ||
    Object.keys(value).some((key) => !Object.hasOwn(defaultPlan.deposit!, key))
  ) {
    errors[name] = 'Invalid recurring payment.'
    return
  }
  if (!between(value.amount, 0, maxInput)) errors[name + '.amount'] = 'Enter 0 to 1 trillion.'
  if (typeof value.frequency !== 'number' || !frequencies.includes(value.frequency)) {
    errors[name + '.frequency'] = 'Choose a payment frequency.'
  }
  if (value.timing !== 'begin' && value.timing !== 'end') {
    errors[name + '.timing'] = 'Choose the start or end of each period.'
  }
  if (value.adjustment === 'percent') {
    if (!between(value.change, -100, 1_000)) errors[name + '.change'] = 'Enter −100% to 1,000%.'
  } else if (value.adjustment === 'fixed') {
    if (!between(value.change, -maxInput, maxInput)) {
      errors[name + '.change'] = 'Enter −1 trillion to 1 trillion.'
    }
  } else {
    errors[name + '.adjustment'] = 'Choose a percentage or fixed change.'
  }
}

// The same checks apply to form values, browser storage and imported links.
export function validate(plan: unknown): Record<string, string> {
  if (!record(plan) || Object.keys(plan).some((key) => !Object.hasOwn(defaultPlan, key))) {
    return { plan: 'Invalid plan.' }
  }
  const errors: Record<string, string> = {}
  if (!between(plan.initial, 0, maxInput)) errors.initial = 'Enter 0 to 1 trillion.'
  if (!integer(plan.years, 0, 100)) errors.years = 'Enter 0 to 100 whole years.'
  if (!integer(plan.months, 0, 11)) errors.months = 'Enter 0 to 11 whole months.'
  else if (plan.years === 100 && plan.months > 0) errors.months = 'The maximum is 100 years.'

  if (plan.compound !== 'continuous' && !integer(plan.compound, 1, 365)) {
    errors.compound = 'Enter 1 to 365 whole periods.'
  }
  if (plan.convention !== 'apr' && plan.convention !== 'apy' && plan.convention !== 'monthly') {
    errors.convention = 'Choose a rate type.'
  }
  if (!between(plan.rate, -1_000, 1_000)) {
    errors.rate = 'Enter −1,000% to 1,000%.'
  } else if (plan.convention !== 'apr' && plan.rate <= -100) {
    errors.rate = 'An effective rate must exceed −100%.'
  } else if (
    plan.convention === 'apr' &&
    typeof plan.compound === 'number' &&
    !errors.compound &&
    plan.rate <= -100 * plan.compound
  ) {
    errors.rate = `APR must exceed −${100 * plan.compound}% at this frequency.`
  }
  if (!between(plan.fee, 0, 100) || plan.fee === 100)
    errors.fee = 'Enter 0% up to but excluding 100%.'
  if (
    plan.inflation !== null &&
    (!between(plan.inflation, -100, 1_000) || plan.inflation === -100)
  ) {
    errors.inflation = 'Inflation must exceed −100% and be at most 1,000%.'
  }
  if (plan.goal !== null && (!between(plan.goal, 0, maxInput) || plan.goal === 0)) {
    errors.goal = 'Enter a positive goal up to 1 trillion.'
  }
  validateFlow('deposit', plan.deposit, errors)
  validateFlow('withdrawal', plan.withdrawal, errors)
  return errors
}
