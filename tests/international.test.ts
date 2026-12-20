import { describe, it, expect } from 'vitest'
import * as fc from 'fast-check'
import {
  activate,
  detectLanguage,
  localeTag,
  supported,
  t,
  errorText,
  type Language,
} from '../src/locale'
import english from '../src/messages/en.json'
import { parseNumber, inputNumber } from '../src/numbers'
import { currencies, minorScale, money, thresholdValue, goalGap, duration } from '../src/format'
import { empty, backup, loadLink, makeLink, parseBackup, type Session } from '../src/library'
import { compareSession } from '../src/planning/compare'
import { defaultPlan } from '../src/finance'
import { defaultRisk } from '../src/planning/risk'
import { defaultRetirement } from '../src/planning/retirement'
import { calculatorReport, prepareReport } from '../src/reports'
import { calculate } from '../src/finance'

describe('locale resources and financial input', () => {
  it('respects explicit choices and handles region variants', () => {
    expect(detectLanguage('de', ['el'])).toBe('de')
    expect(detectLanguage(null, ['fi-FI', 'pt-PT'])).toBe('pt')
    expect(detectLanguage('unknown', ['zh-Hans'])).toBe('zh')
    expect(detectLanguage('__proto__', ['xx'])).toBe('en')
  })
  it.each(supported)(
    'loads the complete %s resource, including replacements and exports',
    async (lang) => {
      const catalog: typeof english = (await import(`../src/messages/${lang}.json`)).default
      expect(Object.keys(catalog).sort()).toEqual(Object.keys(english).sort())
      for (const [key, text] of Object.entries(catalog)) {
        expect(text.trim().length).toBeGreaterThan(0)
        expect(text.match(/\{\w+\}/g)?.sort()).toEqual(key.match(/\{\w+\}/g)?.sort())
      }
      await activate(lang)
      try {
        expect(t('Initial investment')).toBe(catalog['Initial investment'])
        expect(errorText('APR must exceed −100% at this frequency.')).not.toContain('{rate}')
        const report = prepareReport(
          calculatorReport(calculate(defaultPlan), 'EUR', 'monthly'),
          empty,
          'annual',
        )
        expect(report.columns[0]).toBe(catalog.Period)
        expect(report.assumptions?.[0][1]).toBe(catalog.Annual)
        const noFlows = { ...defaultPlan, deposit: null }
        const { assumptions } = prepareReport(
          calculatorReport(calculate(noFlows), 'EUR', 'monthly'),
          { ...empty, calculator: { ...empty.calculator, plans: [noFlows] } },
          'summary',
        )
        expect(assumptions).toEqual(
          expect.arrayContaining([
            [catalog.Deposits, catalog['No deposits']],
            [catalog.Withdrawals, catalog['No withdrawals']],
            [catalog.Inflation, catalog['No inflation adjustment']],
            [catalog['Target balance'], catalog['No target set']],
          ]),
        )
        expect(catalog['Not depleted']).not.toBe(catalog['No cash flows'])
        expect(catalog['No spending gap']).not.toBe(catalog['Not depleted'])
        expect(report.rows).toHaveLength(26)
        expect(report.monthlyRows).toHaveLength(301)
        expect(duration(1)).toBe(
          new Intl.NumberFormat(localeTag(lang), {
            style: 'unit',
            unit: 'month',
            unitDisplay: 'long',
          }).format(1),
        )
        fc.assert(
          fc.property(fc.integer({ min: -1e12, max: 1e12 }), fc.boolean(), (v, g) => {
            const x = v / 1000
            expect(parseNumber(inputNumber(x, g))).toBe(x)
          }),
          { seed: 314159, numRuns: 120 },
        )
      } finally {
        await activate('en')
      }
    },
  )
  it.each([
    ['el', '12.345,67', 12345.67],
    ['fr', '12 345,67', 12345.67],
    ['hi', '१२,३४,५६७.८९', 1234567.89],
    ['ar', '−١٢٬٣٤٥٫٦٧', -12345.67],
    ['ja', '１２３.５', 123.5],
    ['de', '1.234', 1234],
    ['en', '7,4', 7.4],
    ['hi', '1,234,567', NaN],
    ['en', '1,20,04', NaN],
    ['fr', '1,2,3', NaN],
    ['de', '', NaN],
    ['ar', '١٢٫٣٫٤', NaN],
    ['pt', '1e4', NaN],
  ] as const)('parses %s notation %s', (lang, raw, value) => {
    expect(parseNumber(raw, lang as Language)).toBe(value)
  })
  it('keeps actionable values on the sufficient side across supported currency precisions', () => {
    for (const code of currencies) {
      const digits = new Intl.NumberFormat('en', {
        style: 'currency',
        currency: code,
      }).resolvedOptions().maximumFractionDigits!
      const scale = minorScale(code)
      expect(scale).toBe(10 ** digits)
      expect(goalGap(1207.21, 100.6 * 12, code, 12)).toBe(money(scale === 1 ? 1 : 0.01, code))
      expect(goalGap(101.004, 100, code)).toBe(money(Math.ceil(1.004 * scale) / scale, code))
      expect(goalGap(1.01, 1, code)).toBe(money(scale === 1 ? 1 : 0.01, code))
      fc.assert(
        fc.property(fc.double({ min: -1e13, max: 1e13, noNaN: true }), (v) => {
          const min = thresholdValue(v, 'up', scale),
            max = thresholdValue(v, 'down', scale)
          return (
            min >= v &&
            max <= v &&
            thresholdValue(min, 'up', scale) === min &&
            thresholdValue(max, 'down', scale) === max
          )
        }),
        { seed: 7031 },
      )
    }
    expect(thresholdValue(9300000000000.125, 'up', 1000)).toBe(9300000000000.125)
  })
})
describe('isolated projection sources and saved comparisons', () => {
  const s: Session = {
    ...empty,
    calculator: {
      ...empty.calculator,
      plans: [
        { ...defaultPlan, initial: 55888, goal: 938123 },
        { ...defaultPlan, initial: 297123 },
      ],
    },
    tab: 'risk',
    models: {
      ...empty.models,
      retirement: { ...defaultRetirement, pension: 11234 },
      risk: { ...defaultRisk, expectedReturn: 6.53, volatility: 0 },
    },
  }
  it.each(['calculator', 'timeline', 'retirement'] as const)(
    'only includes assumptions for risk using %s',
    (source) => {
      const value = { ...s, models: { ...s.models, risk: { ...s.models.risk, source } } }
      const hash = new URL(makeLink(value, 'https://example.test/')).hash
      const payload = atob(hash.slice(8).replaceAll('-', '+').replaceAll('_', '/'))
      expect(payload).not.toContain('297123')
      expect(payload.includes('55888')).toBe(source !== 'retirement')
      expect(payload.includes('11234')).toBe(source === 'retirement')
      expect(payload.includes('938123')).toBe(source === 'calculator')
      expect(payload.includes('6.53')).toBe(source === 'calculator')
      const loaded = loadLink(hash, empty)!
      expect(compareSession(loaded).risk).toEqual(compareSession(value).risk)
      expect(
        loadLink(
          '#plan=3.' + btoa(JSON.stringify({ ...JSON.parse(payload), name: 'extraneous' })),
          empty,
        ),
      ).toBeNull()
    },
  )
  it('keeps a simulation target distinct from an overridden calculator goal', () => {
    const source = {
      ...calculatorReport(calculate(defaultPlan), 'EUR', 'monthly'),
      assumptions: [['Target balance', 400000] as [string, number]],
    }
    const report = prepareReport(source, s, 'summary')
    expect(report.assumptions?.filter(([name]) => name === 'Target balance')).toEqual([
      ['Target balance', 400000],
    ])
    expect(report.assumptions?.some(([key]) => key === 'APR')).toBe(true)
  })
  it('preserves original v2 sessions with default calculator risk and decodes old workspace URLs', () => {
    const models = {
      ...s.models,
      risk: { expectedReturn: null, target: null, seed: 1729, volatility: 15, paths: 2000 },
    }
    const link =
      '#plan=2.' +
      btoa(
        JSON.stringify({
          version: 2,
          calculator: s.calculator,
          tab: 'retirement',
          model: s.models.retirement,
        }),
      )
    expect(loadLink(link, empty)?.models.retirement.pension).toBe(11234)
    const data = { ...s, models }
    expect(parseBackup(backup([{ name: 'Existing', data }]))?.[0].data).toEqual(data)
    expect(compareSession(data).risk?.median).toBeGreaterThan(0)
  })
  it('reports the feasible reserve, shortfall and solved amount consistently in comparison', () => {
    const r = compareSession({
      ...empty,
      calculator: { ...empty.calculator, currency: 'JPY' },
      models: {
        ...empty.models,
        retirement: { ...defaultRetirement, age: 65, investments: 356207.14 },
      },
    })
    expect(r.retirement).toMatchObject({ minimum: 356208, fi: 1, shortfall: 1, funded: false })
    expect(r.solution).toBe(547)
  })
})
