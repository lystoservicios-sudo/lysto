import { afterEach, describe, expect, it, vi } from 'vitest'
import { georefAddressSchema } from '@/lib/location/georef'
import { geocodeRoutingAddress, geocodeSelectedArgentineAddress } from '@/lib/location/routing-geocoding'
import { censusAddressPoint, localityWithoutPoint } from '../fixtures/georef-census-routing'

const address = 'CALLE 23 5871, Berazategui Oeste, Buenos Aires, Argentina'
function provider(census: unknown[] = [localityWithoutPoint, censusAddressPoint], exact: unknown[] = [localityWithoutPoint]) {
  return vi.fn(async (request: RequestInfo | URL) => {
    const url = new URL(String(request))
    if (url.hostname === 'api.heigit.org') return Response.json({ features: [] })
    expect(url.origin).toBe('https://apis.datos.gob.ar')
    const isCensus = url.searchParams.has('localidad_censal')
    if (isCensus) {
      expect(url.searchParams.get('localidad_censal')).toBe('06091010')
      expect(url.searchParams.get('provincia')).toBe('06')
      expect(url.searchParams.get('direccion')).toBe('CALLE 23 5871')
      expect(url.searchParams.has('localidad')).toBe(false)
    }
    const entries = isCensus ? census : exact
    return Response.json({ cantidad: entries.length, total: entries.length, inicio: 0, parametros: {}, direcciones: entries })
  })
}
afterEach(() => vi.restoreAllMocks())

describe('exact official census house-number routing fallback', () => {
  it('routes a saved census name using its official point, never a suburb returned by locality search', async () => {
    const suburb = { ...localityWithoutPoint, ubicacion: { lat: -34.7, lon: -58.2 } }
    const fetcher = provider([suburb, censusAddressPoint], [suburb])
    const result = await geocodeRoutingAddress('CALLE 23 5871, Berazategui, Buenos Aires, Argentina', 'fixture-provider', fetcher)
    expect(result).toMatchObject({ formattedAddress: censusAddressPoint.nomenclatura,
      latitude: censusAddressPoint.ubicacion.lat, longitude: censusAddressPoint.ubicacion.lon })
  })
  it('never uses a suburb as the missing point of a saved census name', async () => {
    const suburb = { ...localityWithoutPoint, ubicacion: { lat: -34.7, lon: -58.2 } }
    await expect(geocodeRoutingAddress('CALLE 23 5871, Berazategui, Buenos Aires, Argentina', 'fixture-provider',
      provider([suburb], [suburb]))).rejects.toThrow('address_ambiguous')
  })
  it('routes the observed locality-without-point through its unique official census address point', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const fetcher = provider()
    await expect(geocodeRoutingAddress(address, 'fixture-provider', fetcher)).resolves.toMatchObject({
      province: 'Buenos Aires', latitude: censusAddressPoint.ubicacion.lat, longitude: censusAddressPoint.ubicacion.lon,
      precision: 'range_interpolated', coordinateSource: 'georef'
    })
    expect(fetcher.mock.calls.filter(([request]) => new URL(String(request)).searchParams.has('localidad_censal'))).toHaveLength(1)
  })

  it('preserves an already selected official locality when its precise census record is needed', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const selected = georefAddressSchema.parse(localityWithoutPoint)
    await expect(geocodeSelectedArgentineAddress(address, 'fixture-provider', selected, provider())).resolves.toMatchObject({
      latitude: censusAddressPoint.ubicacion.lat, longitude: censusAddressPoint.ubicacion.lon, coordinateSource: 'georef',
      formattedAddress: localityWithoutPoint.nomenclatura
    })
    expect(selected).toMatchObject({ localidad: localityWithoutPoint.localidad, ubicacion: { lat: null, lon: null } })
  })

  it.each([
    ['another province', { ...censusAddressPoint, provincia: { id: '14', nombre: 'Córdoba' } }],
    ['another census identity', { ...censusAddressPoint, localidad_censal: { id: '06658010', nombre: 'Quilmes' } }],
    ['another street', { ...censusAddressPoint, calle: { ...censusAddressPoint.calle, nombre: 'CALLE 24' } }],
    ['another house number', { ...censusAddressPoint, altura: { unidad: null, valor: 5873 } }],
    ['another locality in the same census', { ...censusAddressPoint, localidad: { id: '0609101005', nombre: 'Otra localidad' } }],
    ['an explicit locality named after the census', { ...censusAddressPoint, localidad: censusAddressPoint.localidad_censal }],
    ['a partially missing locality', { ...censusAddressPoint, localidad: { id: null, nombre: 'Otra localidad' } }],
    ['a census address without a point', { ...censusAddressPoint, ubicacion: { lat: null, lon: null } }]
  ])('rejects %s instead of substituting its coordinates', async (_reason, candidate) => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    await expect(geocodeRoutingAddress(address, 'fixture-provider', provider([candidate]))).rejects.toThrow('address_ambiguous')
  })

  it('rejects multiple different precise points for the exact same census address', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    await expect(geocodeRoutingAddress(address, 'fixture-provider', provider([
      censusAddressPoint, { ...censusAddressPoint, ubicacion: { lat: -34.8, lon: -58.2 } }
    ]))).rejects.toThrow('address_ambiguous')
  })

  it('does not broaden the lookup when no exact locality record was verified', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const fetcher = provider([censusAddressPoint], [])
    await expect(geocodeRoutingAddress(address, 'fixture-provider', fetcher)).rejects.toThrow('address_ambiguous')
    expect(fetcher.mock.calls.some(([request]) => new URL(String(request)).searchParams.has('localidad_censal'))).toBe(false)
  })

  it('does not requery an exact locality record which already has a precise point', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const fetcher = provider([], [{ ...localityWithoutPoint, ubicacion: censusAddressPoint.ubicacion }])
    await expect(geocodeRoutingAddress(address, 'fixture-provider', fetcher)).resolves.toMatchObject({ coordinateSource: 'georef' })
    expect(fetcher.mock.calls.some(([request]) => new URL(String(request)).searchParams.has('localidad_censal'))).toBe(false)
  })

  it.each(['http', 'schema', 'timeout'])('retains structured ORS verification when the new census lookup fails (%s)', async failure => {
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const base = provider()
    const fetcher = vi.fn(async (request: RequestInfo | URL) => {
      const url = new URL(String(request))
      if (url.searchParams.has('localidad_censal')) {
        if (failure === 'timeout') throw new DOMException('private-provider-details', 'TimeoutError')
        return failure === 'http' ? new Response('private-provider-details', { status: 503 }) : Response.json({ invalid: 'private-provider-details' })
      }
      if (url.pathname.endsWith('/structured')) return Response.json({ features: [{
        geometry: { type: 'Point', coordinates: [censusAddressPoint.ubicacion.lon, censusAddressPoint.ubicacion.lat] },
        properties: { label: censusAddressPoint.nomenclatura, type: 'house', housenumber: '5871', street: 'CALLE 23',
          city: 'Berazategui', state: 'Buenos Aires', countrycode: 'AR', confidence: 1, accuracy: 'point', match_type: 'exact' }
      }] })
      return base(request)
    })
    await expect(geocodeRoutingAddress(address, 'fixture-provider', fetcher)).resolves.toMatchObject({
      coordinateSource: 'openrouteservice', precision: 'rooftop'
    })
    const structured = fetcher.mock.calls.map(([request]) => new URL(String(request))).find(url => url.pathname.endsWith('/structured'))
    expect(structured?.searchParams.get('city')).toBe('Berazategui')
    expect(JSON.stringify(warning.mock.calls)).not.toContain('private-provider-details')
  })
})
