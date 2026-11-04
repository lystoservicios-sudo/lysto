import { describe, expect, it } from 'vitest'
import {
  applyBasePriceChanges,
  basePriceCatalog,
  getBasePrice,
  getEffectiveBasePrice,
  parseBasePrice
} from '@/lib/pricing/base-prices'
import { calculateServiceQuote, defaultQuotePolicy, type QuoteInput } from '@/lib/pricing/service-quote'

const input: QuoteInput = {
  issue: 'mantenimiento', urgency: 'flexible', propertyType: 'house', access: { hasParking: true },
  equipment: { capacity: 3000, technology: 'conventional' }, materials: [], materialsConfirmed: true
}

describe('service labor base catalog', () => {
  it('includes seven fixed services and six installation capacity ranges, without a fabricated compressor price', () => {
    expect(basePriceCatalog.filter(row => row.group === 'service')).toHaveLength(7)
    expect(basePriceCatalog.filter(row => row.group === 'installation')).toHaveLength(6)
    expect(basePriceCatalog.map(row => row.code)).not.toContain('compressor')
    expect(getBasePrice(defaultQuotePolicy, 'uninstall')).toBe(160000)
    expect(new Set(basePriceCatalog.map(row => row.code)).size).toBe(13)
  })

  it('uses the same maintenance base and labor factor as the quote engine', () => {
    const policy = applyBasePriceChanges({ ...defaultQuotePolicy, laborIndex: 1.35 }, { maintenance: 182000.55 })
    const quote = calculateServiceQuote(input, policy)
    expect(getBasePrice(policy, 'maintenance')).toBe(182000.55)
    expect(getEffectiveBasePrice(policy, 'maintenance')).toBe(245700.74)
    expect(quote.labor).toBe(getEffectiveBasePrice(policy, 'maintenance'))
    expect(quote.laborReference).toBe(getBasePrice(policy, 'maintenance'))
  })

  it.each([
    [1000, 'installation_2250'], [2250, 'installation_2250'],
    [2251, 'installation_4500'], [4500, 'installation_4500'],
    [4501, 'installation_6000'], [6000, 'installation_6000'],
    [6001, 'installation_8000'], [8000, 'installation_8000'],
    [8001, 'installation_9000'], [9000, 'installation_9000'],
    [9001, 'installation_18000'], [18000, 'installation_18000']
  ] as const)('matches engine installation defaults and overrides at capacity %i', (capacity, code) => {
    const installation = { ...input, issue: 'instalacion' as const, equipment: { capacity, technology: 'conventional' as const } }
    expect(calculateServiceQuote(installation).laborReference).toBe(getBasePrice(defaultQuotePolicy, code))
    const policy = applyBasePriceChanges(defaultQuotePolicy, { [code]: 325000.25 })
    expect(calculateServiceQuote(installation, policy).laborReference).toBe(325000.25)
  })

  it('only merges requested bases, preserving approval, source, version, factors and unrelated overrides', () => {
    const policy = { ...defaultQuotePolicy, approvedUntil: '2026-12-31', laborIndex: 1.25, laborOverrides: { capacitor: 165000 } }
    const snapshot = structuredClone(policy)
    const changed = applyBasePriceChanges(policy, { maintenance: 170000, installation_6000: 285000 })
    expect(changed).toEqual({ ...snapshot, laborOverrides: { capacitor: 165000, maintenance: 170000, installation_6000: 285000 } })
    expect(policy).toEqual(snapshot)
  })

  it.each(['', ' ', '0', '-1', 'NaN', 'Infinity', '1e3', '1.234', '100000000.01', '140.000,50'])('rejects invalid or ambiguous text %j without rounding', value => {
    expect(parseBasePrice(value)).toBeNull()
  })

  it.each([['140000', 140000], [' 140000.50 ', 140000.5], ['140000,50', 140000.5], ['0.01', 0.01], ['100000000', 100000000]])('accepts an ungrouped ARS amount %j', (value, expected) => {
    expect(parseBasePrice(String(value))).toBe(expected)
  })

  it.each([0, -1, Infinity, NaN, 1.001, 100000000.01])('rejects invalid numeric updates %s', value => {
    expect(() => applyBasePriceChanges(defaultQuotePolicy, { maintenance: value })).toThrow()
  })

  it('rejects unknown override keys at runtime', () => {
    expect(() => applyBasePriceChanges(defaultQuotePolicy, { compressor: 100 } as never)).toThrow()
  })
})
