import { createHmac } from 'node:crypto'
import { expect, type Page } from '@playwright/test'
import type { ResolvedAddress, LocationKind } from '../../lib/location/contracts'
import { assertTestEnvironment, readTestIdentity } from '../../scripts/lib/test-environment.mjs'

export const fixtureLocation: ResolvedAddress = {
  street: 'AV RIVADAVIA', number: '1234', city: 'San Nicolás', province: 'CABA',
  provinceId: '02', cityId: '02007010', streetId: '0200701000085',
  formattedAddress: 'Av. Rivadavia 1234, CABA, Argentina',
  latitude: -34.609, longitude: -58.385, precision: 'rooftop', source: 'georef_google'
}

/** Test-only third-party location boundary. Never signs with a production key.
 * Application writes, proof validation, Auth and the database remain real. */
export function fixtureLocationProof(overrides: Partial<ResolvedAddress> = {}) {
  assertTestEnvironment(process.env, readTestIdentity(process.env))
  if (process.env.LYSTO_TEST_ENVIRONMENT !== 'disposable')
    throw new Error('Synthetic location proofs require a local disposable database')
  const address = Object.fromEntries(Object.entries(fixtureLocation).map(([key, value]) => [key, overrides[key as keyof ResolvedAddress] ?? value]))
  const payload = Buffer.from(JSON.stringify({ version: 1, expiresAt: Date.now() + 30 * 60_000, address })).toString('base64url')
  const signature = createHmac('sha256', process.env.LYSTO_TEST_SERVICE_ROLE_KEY!)
    .update('lysto-location-proof-v1\0').update(payload).digest('base64url')
  return `${payload}.${signature}`
}

export async function selectFixtureLocation(page: Page, options: { full?: boolean; starred?: boolean } = {}) {
  // Staging must exercise its actual configured location providers.
  if (process.env.LYSTO_TEST_ENVIRONMENT === 'disposable') {
    fixtureLocationProof()
    await page.route('**/api/location/suggestions?*', async route => {
      const kind = new URL(route.request().url()).searchParams.get('kind') as LocationKind
      const labels = { province: fixtureLocation.province, city: fixtureLocation.city, street: fixtureLocation.street, address: fixtureLocation.formattedAddress }
      const { street, number, city, province, provinceId, cityId, streetId } = fixtureLocation
      await route.fulfill({ json: { suggestions: [{ kind, id: `fixture-${kind}`, label: labels[kind], street, number, city, province, provinceId, cityId, streetId }] } })
    })
    await page.route('**/api/location/resolve', route => route.fulfill({ json: { address: fixtureLocation, proof: fixtureLocationProof() } }))
  }
  await page.getByRole('combobox', { name: 'Provincia', exact: true }).selectOption(fixtureLocation.provinceId)
  const direction = page.getByRole('combobox', { name: 'Dirección', exact: true })
  await direction.fill('Rivadavia 1234')
  const resolved = page.waitForResponse(response => new URL(response.url()).pathname === '/api/location/resolve' && response.request().method() === 'POST')
  await page.getByRole('listbox', { name: 'Dirección opciones', exact: true }).getByRole('option', { name: /Rivadavia 1234/i }).first().click()
  const response = await resolved
  expect(response.ok()).toBe(true)
  const { address }: { address: ResolvedAddress } = await response.json()
  expect(address.provinceId).toBe(fixtureLocation.provinceId)
  expect(address.number).toBe(fixtureLocation.number)
  await expect(direction).toHaveValue(options.full ? address.formattedAddress : `${address.street} ${address.number}, ${address.city}, ${address.province}`)
  return address
}
