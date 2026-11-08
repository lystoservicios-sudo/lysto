import { money, moneyProduct } from './decimal-money'
import {
  installationLaborReferences,
  quotePolicySchema,
  referenceCatalog,
  scenarioCodes,
  type QuotePolicy
} from './service-quote'
import type { ServiceIssueSlug } from '../domain/types'

export type BasePriceCode = keyof QuotePolicy['laborOverrides']

type BasePriceEntry = {
  code: BasePriceCode
  label: string
  group: 'issue' | 'service' | 'installation'
  reference: number
  fallbackCode?: BasePriceCode
}

const fixedServices = [
  'maintenance', 'deep_maintenance', 'leak', 'board', 'capacitor', 'reversing_valve', 'uninstall'
] as const

const issueLabels = {
  no_enfria: 'No enfría',
  pierde_agua: 'Pierde agua',
  hace_ruido: 'Hace ruidos',
  instalacion: 'Instalación',
  no_enciende: 'No enciende',
  no_funciona_calor: 'No calienta',
  mantenimiento: 'Mantenimiento / Service'
} satisfies Record<ServiceIssueSlug, string>

export const basePriceCatalog: readonly BasePriceEntry[] = [
  ...fixedServices.map(code => ({
    code,
    label: referenceCatalog[code].label,
    group: 'service' as const,
    reference: referenceCatalog[code].maximum ?? referenceCatalog[code].minimum
  })),
  ...Object.entries(installationLaborReferences).map(([capacity, reference], index, entries) => ({
    code: `installation_${capacity}` as BasePriceCode,
    label: index === 0
      ? `Hasta ${Number(capacity).toLocaleString('es-AR')} frigorías/h`
      : `Más de ${Number(entries[index - 1][0]).toLocaleString('es-AR')} y hasta ${Number(capacity).toLocaleString('es-AR')} frigorías/h`,
    group: 'installation' as const,
    reference
  })),
  ...(Object.keys(issueLabels) as ServiceIssueSlug[]).map(code => {
    const scenario = scenarioCodes[code][0]
    const reference = referenceCatalog[scenario]
    return {
      code,
      label: issueLabels[code],
      group: 'issue' as const,
      fallbackCode: scenario === 'installation' ? 'installation_4500' as const : scenario,
      reference: scenario === 'installation' ? installationLaborReferences[4500] : reference.maximum ?? reference.minimum
    }
  })
]

export function getBasePrice(policy: QuotePolicy, code: BasePriceCode): number {
  const entry = basePriceCatalog.find(item => item.code === code)
  if (!entry) throw new Error('invalid_base_price_code')
  return policy.laborOverrides[code]
    ?? (entry.fallbackCode ? policy.laborOverrides[entry.fallbackCode] : undefined)
    ?? entry.reference
}

export function getEffectiveBasePrice(policy: QuotePolicy, code: BasePriceCode): number {
  return moneyProduct(getBasePrice(policy, code), policy.laborIndex)
}

export function parseBasePrice(value: string): number | null {
  const normalized = value.trim().replace(',', '.')
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) return null
  const parsed = Number(normalized)
  return Number.isFinite(parsed) && parsed > 0 && parsed <= 100_000_000 && money(parsed) === parsed
    ? parsed
    : null
}

export function applyBasePriceChanges(
  policy: QuotePolicy,
  changes: Partial<Record<BasePriceCode, number>>
): QuotePolicy {
  const validatedChanges = quotePolicySchema.shape.laborOverrides.parse(changes)
  return quotePolicySchema.parse({
    ...policy,
    laborOverrides: { ...policy.laborOverrides, ...validatedChanges }
  })
}
