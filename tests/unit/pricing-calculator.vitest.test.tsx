import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PricingCalculator } from '@/components/pricing/pricing-calculator'
import { defaultQuotePolicy, type QuotePolicy } from '@/lib/pricing/service-quote'
import { selectUnitAddress, withLocationProvider } from './location-provider-fixture'

afterEach(() => { cleanup(); vi.unstubAllGlobals() })

function mountCalculator(canFinance = true) {
  const legacyPolicy: QuotePolicy = { ...defaultQuotePolicy, version: 'legacy-fixture-policy', source: 'Referencia de prueba sin aprobación',
    approvedUntil: null, platformFeeRate: .18, paymentCostRate: .06 }
  const writes: Array<{ path: string; body: { policy: QuotePolicy; expectedRevision: number; reason: string } }> = []
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input)
    if (path === '/api/pricing/policy' && init?.method === 'PUT') {
      const body = JSON.parse(String(init.body)); writes.push({ path, body })
      return Response.json({ policy: body.policy, revision: 8 })
    }
    if (init?.method && init.method !== 'GET') throw new Error(`Unexpected financial mutation: ${path}`)
    if (path === '/api/pricing/policy') return Response.json({ policy: legacyPolicy, revision: 7 })
    if (path === '/api/pricing/quotes') return Response.json({ quotes: [], nextCursor: null })
    if (path === '/api/pricing/offers') return Response.json({ jobs: [], offers: [], role: 'admin' })
    throw new Error(`Unexpected pricing request: ${path}`)
  }))
  const view = render(<PricingCalculator canFinance={canFinance} />)
  return { ...view, legacyPolicy, writes }
}

describe('pricing calculator gross split configuration', () => {
  it('shows the full scope and resets it to an available option after changing the problem', async () => {
    mountCalculator()
    const first = await screen.findByRole('radio', { name: 'Detección de fuga y carga de gas (mano de obra)' })
    await waitFor(() => expect(first.matches(':disabled')).toBe(false))
    expect(first.matches(':checked')).toBe(true)
    fireEvent.click(screen.getByRole('radio', { name: 'Limpieza y mantenimiento sin desinstalación' }))
    expect(first.matches(':checked')).toBe(false)
    fireEvent.change(screen.getByLabelText('Problema'), { target: { value: 'instalacion' } })
    expect(screen.getByRole('radio').matches(':checked')).toBe(true)
    expect(screen.queryByRole('radio', { name: /fuga/ })).toBeNull()
  })
  it('preselects the customer from the directory without asking the operator for an ID', async () => {
    const customers = [{ id: '10000000-0000-4000-8000-000000000001', nickname: 'Cliente Prueba' }]
    vi.stubGlobal('fetch', vi.fn(async (url: string) => url === '/api/pricing/policy'
      ? Response.json({ policy: defaultQuotePolicy, revision: 0 })
      : Response.json({ quotes: [], jobs: [], offers: [] })))
    render(<PricingCalculator customers={customers} initialCustomerId={customers[0].id} />)
    const select = screen.getByLabelText('Cliente del presupuesto') as HTMLSelectElement
    await waitFor(() => expect(select.matches(':disabled')).toBe(false))
    expect(select.value).toBe(customers[0].id)
    expect(select.selectedOptions[0].text).toContain('Cliente Prueba')
    expect(screen.queryByRole('link', { name: 'Volver a precios' })).toBeNull()
    expect(screen.getByRole('link', { name: 'Volver a solicitudes' })).toBeTruthy()
  })
  it('retries a failed pricing read before allowing any price change, without requesting offers for finance', async () => {
    let attempts = 0
    const fetcher = vi.fn(async (url: string) => {
      if (url === '/api/pricing/policy') return ++attempts === 1
        ? Response.json({}, { status: 503 })
        : Response.json({ policy: defaultQuotePolicy, revision: 1 })
      return Response.json({ quotes: [], nextCursor: null })
    })
    vi.stubGlobal('fetch', fetcher)
    render(<PricingCalculator canFinance canOperations={false} />)
    const retry = await screen.findByRole('button', { name: 'Reintentar' })
    expect(screen.queryByRole('button', { name: 'Guardar presupuesto' })).toBeNull()
    expect(fetcher.mock.calls.some(([url]) => url === '/api/pricing/offers')).toBe(false)
    fireEvent.click(screen.getByText('Tarifas y parámetros de la calculadora'))
    fireEvent.change(screen.getByLabelText('Motivo y evidencia de la decisión financiera'), { target: { value: 'Motivo de prueba de tarifa' } })
    const save = screen.getByRole('button', { name: 'Guardar configuración validada' })
    expect(save.matches(':disabled')).toBe(true)
    fireEvent.click(retry)
    await waitFor(() => expect(save.matches(':disabled')).toBe(false))
    expect(attempts).toBe(2)
  })
  it('only sends the selected canonical address when calculating or saving a new quote', async () => {
    const writes: Array<Record<string, unknown>> = []
    const domain = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = String(input)
      if (path === '/api/pricing/policy') return Response.json({ policy: defaultQuotePolicy, revision: 1 })
      if (path === '/api/pricing/quotes') return Response.json({ quotes: [], nextCursor: null })
      if (path === '/api/pricing/offers') return Response.json({ jobs: [], offers: [], role: 'admin' })
      if (path === '/api/pricing/quote') {
        writes.push(JSON.parse(String(init?.body)))
        return Response.json({ error: 'Respuesta de prueba' }, { status: 422 })
      }
      throw new Error(`Unexpected request: ${path}`)
    })
    vi.stubGlobal('fetch', withLocationProvider(domain))
    const { container } = render(<PricingCalculator customers={[{ id: '10000000-0000-4000-8000-000000000001', nickname: 'Cliente Prueba' }]} />)
    await waitFor(() => expect((container.querySelector('fieldset') as HTMLFieldSetElement).disabled).toBe(false))
    fireEvent.change(screen.getByRole('combobox', { name: 'Provincia' }), { target: { value: '02' } }); fireEvent.change(screen.getByRole('combobox', { name: 'Dirección' }), { target: { value: 'Corrientes 456' } })
    fireEvent.click(screen.getByRole('button', { name: 'Verificar presupuesto' }))
    expect(writes).toHaveLength(0)
    expect(screen.getByText('Elegí la provincia y seleccioná una dirección de la lista para continuar.')).toBeTruthy()
    await selectUnitAddress()
    expect(screen.queryByText('Elegí la provincia y seleccioná una dirección de la lista para continuar.')).toBeNull()
    fireEvent.change(screen.getByLabelText('Cliente del presupuesto'), { target: { value: '10000000-0000-4000-8000-000000000001' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar presupuesto' }))
    await waitFor(() => expect(writes).toHaveLength(1))
    expect(writes[0]).toMatchObject({ save: true, customerId: '10000000-0000-4000-8000-000000000001', address: { street: 'Corrientes', number: '456', city: 'Buenos Aires', province: 'Buenos Aires' } })
  })
  it('loads a legacy policy without exposing a six-percent provider estimate or saving/approving anything', async () => {
    const { container, legacyPolicy, writes } = mountCalculator()
    await waitFor(() => expect((container.querySelector('fieldset') as HTMLFieldSetElement).disabled).toBe(false))
    expect(screen.queryByText(/Costo estimado Mercado Pago/)).toBeNull()
    expect(screen.queryByText(/0,06 = 6%/)).toBeNull()
    expect(screen.getAllByText(/Los cargos reales de Mercado Pago se registran por separado cuando confirma el pago/).length).toBeGreaterThan(0)
    expect(screen.queryByText('Neto estimado del profesional')).toBeNull()
    expect(screen.queryByText(/Hay tarifas sin guardar/)).toBeNull()
    expect(writes).toEqual([])
    expect(legacyPolicy).toMatchObject({ approvedUntil: null, platformFeeRate: .18, paymentCostRate: .06 })
  })

  it('normalizes only the obsolete provider rate on an explicitly justified Finance save', async () => {
    const { container, legacyPolicy, writes } = mountCalculator()
    await waitFor(() => expect((container.querySelector('fieldset') as HTMLFieldSetElement).disabled).toBe(false))
    fireEvent.click(screen.getByText('Tarifas y parámetros de la calculadora'))
    const save = screen.getByRole('button', { name: 'Guardar configuración validada' }) as HTMLButtonElement
    expect(save.disabled).toBe(true)
    fireEvent.click(save)
    expect(writes).toEqual([])
    const reason = 'Retiro de la provisión de cobro según la política de reparto bruto'
    fireEvent.change(screen.getByLabelText('Motivo y evidencia de la decisión financiera'), { target: { value: reason } })
    expect(save.disabled).toBe(false)
    fireEvent.click(save)
    await waitFor(() => expect(writes).toHaveLength(1))
    expect(writes[0].body).toMatchObject({ expectedRevision: 7, reason,
      policy: { ...legacyPolicy, version: expect.stringMatching(/^lysto-/), paymentCostRate: 0 } })
    expect(writes[0].body.policy.approvedUntil).toBeNull()
    expect(writes[0].body.policy.platformFeeRate).toBe(.18)
    expect(writes[0].body.policy.safetyRate).toBe(.3)
    expect(legacyPolicy.paymentCostRate).toBe(.06)
    expect(await screen.findByText(/los aceptados conservan sus importes/)).toBeTruthy()
  })
})
