// Public GeoRef /direcciones response observed on 2026-11-04. Only the two
// address records needed to reproduce routing are retained; no account data.
const emptyStreet = { categoria: null, id: null, nombre: null }
export const localityWithoutPoint = {
  altura: { unidad: null, valor: 5871 },
  calle: { categoria: 'CALLE', id: '060910100200920', nombre: 'CALLE 23' },
  calle_cruce_1: emptyStreet, calle_cruce_2: emptyStreet,
  departamento: { id: '06091', nombre: 'Berazategui' },
  localidad: { id: '0609101002', nombre: 'Berazategui Oeste' },
  localidad_censal: { id: '06091010', nombre: 'Berazategui' },
  nomenclatura: 'CALLE 23 5871, Berazategui Oeste, Berazategui, Buenos Aires',
  piso: null, provincia: { id: '06', nombre: 'Buenos Aires' },
  ubicacion: { lat: null, lon: null }
}
export const censusAddressPoint = {
  ...localityWithoutPoint,
  calle: { ...localityWithoutPoint.calle, id: '060910100000920' },
  localidad: { id: null, nombre: null },
  nomenclatura: 'CALLE 23 5871, Berazategui, Berazategui, Buenos Aires',
  ubicacion: { lat: -34.76484579742857, lon: -58.19177827271429 }
}
