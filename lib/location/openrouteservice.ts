import 'server-only'
import { z } from 'zod'
import { findArgentineProvince } from './provinces'
import { normalizeLocationText as normalize, normalizeRoutingStreet as streetName } from './search-query'

const optionalProviderText = z.unknown().transform(value => typeof value === 'string' ? value : undefined).optional()
const responseSchema = z.object({ features: z.array(z.object({
  geometry: z.object({ type: z.literal('Point'), coordinates: z.tuple([z.number().finite().min(-180).max(180), z.number().finite().min(-90).max(90)]) }),
  properties: z.object({ type: optionalProviderText, housenumber: optionalProviderText, street: optionalProviderText,
    city: optionalProviderText, district: optionalProviderText, county: optionalProviderText, state: optionalProviderText,
    countrycode: optionalProviderText, confidence: z.number().optional() })
})) })
const municipality = (text: string) => normalize(text) === 'berazategui oeste' ? 'berazategui' : normalize(text)
type StructuredAddress = { street: string; number: string; city?: string; province?: string }

async function geocodeAddress(address: string, apiKey: string, fetcher: typeof fetch,
  structured: StructuredAddress | undefined, national: boolean) {
  if (!apiKey) throw new Error('geocoding_not_configured')
  // The house number is the final numeric token in the street portion (e.g. Calle 23 5871).
  const number = address.split(',')[0].match(/\d+\s*$/)?.[0].trim()
  const parts = address.split(',').map(normalize).filter(part => part && part !== 'argentina')
  const expectedStreet = streetName(address.split(',')[0].replace(/\s+\d+\s*$/, ''))
  const expectedProvince = findArgentineProvince(structured?.province) ?? parts.slice(1).map(findArgentineProvince).filter(Boolean).at(-1)
  const expectedCity = structured?.city ? municipality(structured.city)
    : parts[1] && (parts.length > 2 || !findArgentineProvince(parts[1])) ? municipality(parts[1]) : null
  const query = address.replace(/\bCABA\b/gi, 'Ciudad Autónoma de Buenos Aires')
  const params = new URLSearchParams({ countrycode: 'AR', layer: 'house', limit: '5' })
  if (structured) {
    params.set('street', structured.street)
    params.set('housenumber', structured.number)
    if (structured.city) params.set('city', structured.city)
    if (structured.province) params.set('state', structured.province)
  } else params.set('q', query)
  const response = await fetcher(`https://api.heigit.org/photon/v1/${structured ? 'structured' : 'api'}?${params}`, {
    headers: { Authorization: apiKey }, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(8_000)
  })
  if (!response.ok) throw new Error(`ors_geocoding_http_${response.status}`)
  const parsed = responseSchema.safeParse(await response.json().catch(() => null))
  if (!parsed.success) throw new Error('geocoding_invalid_response')
  const data = parsed.data
  // Photon returns ranked OSM features. A ranked street or a town centre
  // cannot establish the visit point, even when returned first.
  const candidates = data.features.filter(({ properties: p }) => p.type === 'house' && number && p.housenumber === number &&
    p.street && streetName(p.street) === expectedStreet &&
    (expectedProvince?.id === '02' || !expectedCity || [p.city, p.district, p.city ? undefined : p.county]
      .some(value => value && municipality(value) === expectedCity)) &&
    (p.confidence === undefined || p.confidence >= 0.8))
  // Duplicate records at the same coordinate can come from different source datasets.
  const unique = [...new Map(candidates.map(p => [p.geometry.coordinates.join(','), p])).values()]
  if (unique.length !== 1) {
    console.warn('ors_geocode_unresolved', { hasHouseNumber: Boolean(number), matches: unique.length, candidates: data.features.length })
    throw new Error('address_ambiguous')
  }
  const selected = unique[0], p = selected.properties
  const province = findArgentineProvince(p.state) ?? findArgentineProvince(
    normalize(p.state ?? '') === 'autonomous city of buenos aires' ? '02' : undefined)
  if (p.countrycode?.toUpperCase() !== 'AR' || !province || (!national && !['02', '06'].includes(province.id))) throw new Error('outside_coverage')
  if (expectedProvince && province.id !== expectedProvince.id) throw new Error('address_ambiguous')
  return { formattedAddress: address, longitude: selected.geometry.coordinates[0], latitude: selected.geometry.coordinates[1],
    province: province.name, precision: 'rooftop' as const }
}

/** Existing routing callers remain restricted to the commercial service area. */
export async function geocodeOpenRouteAddress(address: string, apiKey: string, fetcher: typeof fetch = fetch, structured?: StructuredAddress):
  Promise<Awaited<ReturnType<typeof geocodeAddress>> & { province: 'CABA' | 'Buenos Aires' }> {
  const point = await geocodeAddress(address, apiKey, fetcher, structured, false)
  const province = point.province
  if (province !== 'CABA' && province !== 'Buenos Aires') throw new Error('outside_coverage')
  return { ...point, province }
}

/** Registration accepts precise Argentine domiciles without expanding routing coverage. */
export function geocodeArgentineOpenRouteAddress(address: string, apiKey: string, fetcher: typeof fetch = fetch, structured?: StructuredAddress) {
  return geocodeAddress(address, apiKey, fetcher, structured, true)
}
