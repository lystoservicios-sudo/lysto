import 'server-only'
import { georefAddresses, georefCensusAddressPoints, type GeorefAddress } from './georef'
import { geocodeArgentineOpenRouteAddress, geocodeOpenRouteAddress } from './openrouteservice'
import { findArgentineProvince } from './provinces'
import { normalizeLocationText as normalize, normalizeRoutingStreet as streetName } from './search-query'

const caba = (value: string) => ['caba', 'ciudad autonoma de buenos aires', 'capital federal', 'ciudad de buenos aires'].includes(normalize(value))

async function geocodeAddress(address: string, apiKey: string, fetcher: typeof fetch, selectedAddress: GeorefAddress | undefined, national: boolean) {
  const geocode = national ? geocodeArgentineOpenRouteAddress : geocodeOpenRouteAddress
  try { return { ...await geocode(address, apiKey, fetcher), coordinateSource: 'openrouteservice' as const } }
  catch (error) {
    // Registration has already revalidated the selected house number with
    // GeoRef. Losing the supplementary geocoder need not discard that point.
    // A route calculation still needs its provider and must surface failures.
    const cause = error instanceof Error ? error.message : ''
    const temporary = error instanceof Error && (error.name === 'TimeoutError' || /^ors_geocoding_http_(429|5\d\d)$/.test(cause))
    const lookupFailed = /^ors_geocoding_http_4\d\d$/.test(cause) || cause === 'geocoding_invalid_response' ||
      (error instanceof TypeError && cause === 'fetch failed')
    if ((temporary || (national && lookupFailed)) && selectedAddress &&
        selectedAddress.ubicacion.lat !== null && selectedAddress.ubicacion.lon !== null) {
      console.warn('ors_geocoding_unavailable', {
        reason: /^ors_geocoding_http_\d{3}$/.test(cause) ? cause : cause === 'geocoding_invalid_response' ? 'invalid_response' : 'transport'
      })
    } else if (!(error instanceof Error) || error.message !== 'address_ambiguous') throw error
  }
  // Photon may return only a city centroid in Argentina. GeoRef supplies official
  // street/house-number coordinates for some addresses; never use its city centroid.
  const parts = address.split(',').map(part => part.trim()).filter(part => part && normalize(part) !== 'argentina')
  const house = parts[0]?.match(/^(.*?)\s+(\d+)$/)
  if (!house) throw new Error('address_ambiguous')
  const province = selectedAddress ? findArgentineProvince(selectedAddress.provincia.id)
    : parts.slice(1).map(findArgentineProvince).filter(Boolean).at(-1)
  const provinceId = province?.id
  const city = selectedAddress?.localidad.nombre ?? (parts[1] && (parts.length > 2 || !findArgentineProvince(parts[1])) && !caba(parts[1]) ? parts[1] : undefined)
  // The resolver has already revalidated this selection with official IDs.
  // A second name-only lookup can drop its census locality or select a namesake.
  const addresses = selectedAddress ? [selectedAddress]
    : await georefAddresses({ kind: 'address', query: parts[0], ...(provinceId ? { provinceId } : {}), ...(city ? { city } : {}) }, fetcher)
  const sameHouse = addresses.filter(a => String(a.altura.valor) === house[2] && streetName(a.calle.nombre ?? '') === streetName(house[1]) &&
    (national ? Boolean(findArgentineProvince(a.provincia.id)) : ['02', '06'].includes(a.provincia.id)) && (!provinceId || a.provincia.id === provinceId))
  const matches = sameHouse.filter(a => !city || normalize(a.localidad.nombre) === normalize(city))
  const candidates = matches.filter(a => a.ubicacion.lat !== null && a.ubicacion.lon !== null)
  // Bridge an official finer locality to its own census record only. Never
  // merge textual city aliases or select a precise address in another locality.
  // A saved census name (Quilmes) may only return a finer locality
  // (Quilmes Oeste). Use its census ID to look up the requested name.
  // The suburb's own coordinate never enters the set of candidate points.
  const anchors = !matches.length && !selectedAddress && city && provinceId
    ? sameHouse.filter(a => normalize(a.localidad_censal.nombre) === normalize(city)) : matches
  const censusIdentities = new Set(anchors.map(a => `${a.provincia.id}:${a.localidad_censal.id}`))
  const anchor = anchors[0]
  if (!candidates.length && anchor && censusIdentities.size === 1 && anchor.localidad.id !== anchor.localidad_censal.id) {
    try { candidates.push(...await georefCensusAddressPoints(anchor, fetcher)) }
    catch { console.warn('georef_census_lookup_unavailable') }
  }
  const unique = [...new Map(candidates.map(a => [`${a.ubicacion.lat},${a.ubicacion.lon}`, a])).values()]
  if (unique.length > 1) throw new Error('address_ambiguous')
  if (!unique.length) return { ...await geocode(address, apiKey, fetcher, {
    street: house[1], number: house[2], city: matches.length === 1 && provinceId !== '02' ? matches[0].localidad_censal.nombre : city,
    province: provinceId === '02' ? 'Ciudad Autónoma de Buenos Aires' : province?.name
  }), coordinateSource: 'openrouteservice' as const }
  const selected = unique[0]
  return { formattedAddress: selectedAddress?.nomenclatura ?? selected.nomenclatura, latitude: selected.ubicacion.lat!, longitude: selected.ubicacion.lon!,
    province: findArgentineProvince(selected.provincia.id)!.name,
    precision: 'range_interpolated' as const, coordinateSource: 'georef' as const }
}

/** Existing pricing callers retain the commercial province boundary. */
export async function geocodeRoutingAddress(address: string, apiKey: string, fetcher: typeof fetch = fetch, selectedAddress?: GeorefAddress):
  Promise<Awaited<ReturnType<typeof geocodeAddress>> & { province: 'CABA' | 'Buenos Aires' }> {
  const point = await geocodeAddress(address, apiKey, fetcher, selectedAddress, false)
  const province = point.province
  if (province !== 'CABA' && province !== 'Buenos Aires') throw new Error('outside_coverage')
  return { ...point, province }
}

/** This national path requires an exact selection already resolved by GeoRef. */
export function geocodeSelectedArgentineAddress(address: string, apiKey: string, selectedAddress: GeorefAddress, fetcher: typeof fetch = fetch) {
  return geocodeAddress(address, apiKey, fetcher, selectedAddress, true)
}
