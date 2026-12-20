import { describe, it, expect } from 'vitest'
import * as fc from 'fast-check'
import { unzipSync, strFromU8 } from 'fflate'
import { calculate, defaultPlan } from '../src/finance'
import { defaults, sharedSettings } from '../src/state'
import {
  makeLink,
  loadLink,
  empty,
  parseBackup,
  backup,
  templates,
  uniqueName,
  limit,
  type Session,
} from '../src/library'
import { workbook } from '../src/workbook'
import { calculatorReport, csvReport, prepareReport } from '../src/reports'
import { readMarket, replay } from '../src/planning/history'

const base = 'https://example.test/?remove=1#private'
describe('workspace isolation and schema migration', () => {
  it('migrates original settings and validates every template', () => {
    expect(parseBackup(JSON.stringify(defaults))?.[0].data).toEqual(empty)
    expect(parseBackup(backup(templates()))).toEqual(templates())
    expect(sharedSettings(new URL(makeLink(empty, base)).hash)).toEqual(defaults)
  })
  it('exports only the requested model, leaving unrelated receiver data intact', () => {
    const models = empty.models
    const sender: Session = {
      ...empty,
      tab: 'goals',
      models: {
        ...models,
        goals: { ...models.goals, target: 874567 },
        retirement: { ...models.retirement, pension: 23456 },
      },
    }
    const link = new URL(makeLink(sender, base))
    expect(link.search).toBe('')
    expect(atob(link.hash.slice(8).replaceAll('-', '+').replaceAll('_', '/'))).not.toContain(
      '23456',
    )
    expect(loadLink(link.hash, empty)).toEqual({
      ...sender,
      models: { ...models, goals: sender.models.goals },
    })
  })
  it('rejects malformed, oversized, mixed-validity, and unexpected payloads atomically', () => {
    const entries = templates()
    const raw = JSON.parse(backup(entries))
    raw.entries[2].data.models.timeline.phases[0].unexpected = 0
    expect(parseBackup(JSON.stringify(raw))).toBeNull()
    expect(parseBackup(backup([...entries, { ...entries[0], name: '\u202eabc' }]))).toBeNull()
    expect(parseBackup(backup(Array(limit + 1).fill(entries[0])))).toBeNull()
    expect(loadLink('#plan=2.' + btoa('null'), empty)).toBeNull()
    expect(loadLink('#plan=2.' + 'A'.repeat(32000), empty)).toBeNull()
    expect(loadLink('#plan=2.not+valid!', empty)).toBeNull()
    expect(
      parseBackup(
        backup([
          {
            ...entries[0],
            data: {
              ...empty,
              models: { ...empty.models, risk: { ...empty.models.risk, seed: 0 } },
            },
          },
        ]),
      ),
    ).toBeNull()
  })
  it('keeps bounded copies distinct even with long names', () => {
    const name = 'Σ'.repeat(60)
    const list = [{ name, data: empty }]
    const second = uniqueName(name, list)
    expect(second.length).toBeLessThanOrEqual(60)
    expect(uniqueName(name, [...list, { name: second, data: empty }])).not.toBe(second)
  })
  it('round-trips legal scenarios across all five share formats', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 10000000 }),
        fc.constantFrom(...(['calculator', 'goals', 'timeline', 'retirement', 'risk'] as const)),
        (initial, tab) => {
          const data = {
            ...empty,
            tab,
            calculator: { ...defaults, plans: [{ ...defaultPlan, initial }] },
          }
          const result = loadLink(new URL(makeLink(data, base)).hash, empty)
          expect(result).toEqual(tab === 'retirement' ? { ...data, calculator: defaults } : data)
          expect(parseBackup(backup([{ name: 'Αποταμίευση', data }]))?.[0].data).toEqual(data)
        },
      ),
    )
  })
})
describe('offline reports', () => {
  it('writes a numeric workbook without formula execution or malformed XML text', () => {
    const p = calculate(defaultPlan)
    const report = prepareReport(calculatorReport(p, 'EUR', 'monthly'), empty, 'monthly')
    report.summary.push(['Δοκιμή', '=<1&2>'])
    const parts = unzipSync(workbook(report, 'EUR'))
    const sheets = [1, 2, 3].map((i) => strFromU8(parts['xl/worksheets/sheet' + i + '.xml']))
    expect(sheets[0]).toContain('APR')
    expect(sheets[1]).toContain('=&lt;1&amp;2&gt;')
    for (const sheet of sheets) {
      expect(sheet).not.toContain('<f>')
      expect(sheet).toContain('state="frozen"')
    }
    expect(sheets[2]).toContain('<v>' + p.final.closing + '</v>')
    expect(sheets[2].match(/<row /g)).toHaveLength(302)
    expect(csvReport({ ...report, rows: [['=1+1', 'a"b', -10]] })).toContain('"\'=1+1","a""b",-10')
  })
  it('uses the annual table only, combines market and risk-free factors, and prorates the last year', () => {
    const series = readMarket(
      '200301,1,1,1,1\n Annual Factors: January-December \r\n,Mkt-RF,SMB,HML,RF\r\n2003,7,0,0,3\r\n2004,-21,0,0,2\r\n\r\n',
    )
    const plan = { ...defaultPlan, deposit: null, years: 1, months: 6 }
    expect(replay(plan, series, 2003).final).toBeCloseTo(10000 * 1.1 * 0.9, 8)
    expect(() => replay(plan, series, 2004)).toThrow()
  })
  it.each(['2001,1,2,3,4\n2003,1,2,3,4', '2002,,0,0,1', '2002,-99.99,0,0,1', '2002,NaN,0,0,1'])(
    'rejects incomplete annual data %#',
    (lines) => {
      expect(() =>
        readMarket('Annual Factors: January-December\n,Mkt-RF,SMB,HML,RF\n' + lines),
      ).toThrow()
    },
  )
})
