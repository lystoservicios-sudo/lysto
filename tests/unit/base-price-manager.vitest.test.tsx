import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BasePriceManager } from '@/components/pricing/base-price-manager'
import PricesPage from '@/app/(admin)/admin/precios/page'
import { defaultQuotePolicy, type QuotePolicy } from '@/lib/pricing/service-quote'

const auth = vi.hoisted(() => ({ session: vi.fn(), notFound: vi.fn(() => { throw new Error('not_found') }) }))
vi.mock('@/lib/auth/session', () => ({ requirePageSession: auth.session }))
vi.mock('next/navigation', () => ({ notFound: auth.notFound, usePathname: () => '/admin/precios' }))

const maintenanceLabel = 'Precio base de Limpieza y mantenimiento sin desinstalación'
const reason = 'Actualización por costos verificados de mano de obra'
const policy: QuotePolicy = {
  ...defaultQuotePolicy,
  version: 'verified-policy',
  source: 'Tarifario comercial validado',
  approvedUntil: '2099-12-31',
  laborIndex: 1.25,
  platformFeeRate: 0.2,
  laborOverrides: { maintenance: 180000, capacitor: 175000 }
}
const record = { id: '00000000-0000-4000-8000-000000000001', revision: 7, policy }
const response = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status })
const saveButton = () => screen.getByRole('button', { name: 'Guardar precios base' }) as HTMLButtonElement
async function editMaintenance(value = '195000,50') {
  await screen.findByLabelText(maintenanceLabel)
  fireEvent.change(screen.getByLabelText(maintenanceLabel), { target: { value } })
  fireEvent.change(screen.getByLabelText('Motivo del cambio'), { target: { value: reason } })
}

beforeEach(() => { vi.clearAllMocks() })
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

describe('base price administration', () => {
  it('loads bases for request reasons, technical services and installation ranges', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response(record)))
    render(<BasePriceManager />)
    const input = await screen.findByLabelText(maintenanceLabel) as HTMLInputElement
    expect(input.value).toBe('180000')
    expect(screen.getAllByLabelText(/^Precio base de /)).toHaveLength(20)
    expect(screen.getAllByText(/225\.000/)).not.toHaveLength(0)
    expect(screen.getByText(/compresor.*cotización técnica/i)).toBeTruthy()
    expect(saveButton().disabled).toBe(true)
  })

  it('saves only changed bases while preserving other overrides, approval and financial settings', async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(response(record)).mockImplementation(async (_url, options) => {
      const body = JSON.parse(options.body)
      return response({ ...record, revision: 8, policy: body.policy })
    })
    vi.stubGlobal('fetch', fetcher)
    render(<BasePriceManager />)
    await editMaintenance()
    fireEvent.click(saveButton())
    await screen.findByText(/Precios base actualizados/)
    const body = JSON.parse(fetcher.mock.calls[1][1].body)
    expect(body.expectedRevision).toBe(7)
    expect(body.reason).toBe(reason)
    expect(body.policy.version).not.toBe(policy.version)
    expect(body.policy).toEqual({ ...policy, version: body.policy.version, laborOverrides: { ...policy.laborOverrides, maintenance: 195000.5 } })
    expect(saveButton().disabled).toBe(true)
    expect((screen.getByLabelText('Motivo del cambio') as HTMLTextAreaElement).value).toBe('')
  })

  it.each(['', '0', '-10', '100.001', '100000001', 'abc'])('rejects an invalid price (%s) before any write', async (value) => {
    const fetcher = vi.fn().mockResolvedValue(response(record))
    vi.stubGlobal('fetch', fetcher)
    render(<BasePriceManager />)
    await editMaintenance(value)
    expect(saveButton().disabled).toBe(true)
    expect(screen.getByLabelText(maintenanceLabel).getAttribute('aria-invalid')).toBe('true')
    expect(fetcher).toHaveBeenCalledTimes(1)
  })

  it('requires a meaningful reason and can discard unsaved changes', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response(record)))
    render(<BasePriceManager />)
    await editMaintenance()
    fireEvent.change(screen.getByLabelText('Motivo del cambio'), { target: { value: 'costos' } })
    expect(saveButton().disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Descartar cambios' }))
    expect((screen.getByLabelText(maintenanceLabel) as HTMLInputElement).value).toBe('180000')
    expect((screen.getByLabelText('Motivo del cambio') as HTMLTextAreaElement).value).toBe('')
    expect(saveButton().disabled).toBe(true)
  })

  it('does not display reference prices as current when loading fails and supports retry', async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(response({ error: 'Sesión vencida' }, 401)).mockResolvedValueOnce(response(record))
    vi.stubGlobal('fetch', fetcher)
    render(<BasePriceManager />)
    await screen.findByRole('alert')
    expect(screen.queryByLabelText(maintenanceLabel)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar carga' }))
    await screen.findByLabelText(maintenanceLabel)
    expect(fetcher).toHaveBeenCalledTimes(2)
  })

  it('keeps edits and the reason after a save failure', async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(response(record)).mockRejectedValueOnce(new Error('network'))
    vi.stubGlobal('fetch', fetcher)
    render(<BasePriceManager />)
    await editMaintenance()
    fireEvent.click(saveButton())
    await screen.findByRole('alert')
    expect((screen.getByLabelText(maintenanceLabel) as HTMLInputElement).value).toBe('195000,50')
    expect((screen.getByLabelText('Motivo del cambio') as HTMLTextAreaElement).value).toBe(reason)
    expect(saveButton().disabled).toBe(false)
  })

  it('preserves edits on conflict and requires explicitly loading current prices', async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(response(record))
      .mockResolvedValueOnce(response({ error: 'Otra persona actualizó las tarifas.', code: 'conflict' }, 409))
      .mockResolvedValueOnce(response({ ...record, revision: 8, policy: { ...policy, laborOverrides: { ...policy.laborOverrides, maintenance: 210000 } } }))
    vi.stubGlobal('fetch', fetcher)
    render(<BasePriceManager />)
    await editMaintenance()
    fireEvent.click(saveButton())
    await screen.findByRole('alert')
    expect((screen.getByLabelText(maintenanceLabel) as HTMLInputElement).value).toBe('195000,50')
    expect(saveButton().disabled).toBe(true)
    expect(fetcher).toHaveBeenCalledTimes(2)
    fireEvent.click(screen.getByRole('button', { name: 'Cargar tarifas vigentes' }))
    await waitFor(() => expect((screen.getByLabelText(maintenanceLabel) as HTMLInputElement).value).toBe('210000'))
  })

  it('does not silently renew expired approval', async () => {
    const expired = { ...record, policy: { ...policy, approvedUntil: '2020-01-01' } }
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response(expired)))
    render(<BasePriceManager />)
    await editMaintenance()
    expect(screen.getByText(/La aprobación de estas tarifas venció/)).toBeTruthy()
    expect(saveButton().disabled).toBe(true)
    expect(screen.getByRole('link', { name: /Revisar vigencia/ }).getAttribute('href')).toBe('/admin/calculadora')
  })
})

describe('prices page authorization', () => {
  it.each(['owner', 'finance'])('allows %s', async (permission) => {
    auth.session.mockResolvedValue({ permissions: [permission] })
    expect(await PricesPage()).toBeTruthy()
    expect(auth.session).toHaveBeenCalledWith('admin')
    expect(auth.notFound).not.toHaveBeenCalled()
  })
  it.each(['operations', 'quality'])('denies %s before displaying pricing controls', async (permission) => {
    auth.session.mockResolvedValue({ permissions: [permission] })
    await expect(PricesPage()).rejects.toThrow('not_found')
  })
})
