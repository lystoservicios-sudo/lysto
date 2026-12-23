import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { PaymentPanel } from '@/components/payments/payment-panel'
const row = {
  id: 'checkout-1', job_id: 'job-1', extra_id: 'extra-1', amount: '100',
  marketplace_fee: '18', professional_amount: '82', status: 'ready', live_mode: true,
  expires_at: '2030-01-01T00:00:00Z', review_reason: null, observations: []
}
const fetcher = vi.fn()
beforeEach(() => {
  window.history.replaceState({}, '', '/admin/pagos')
  fetcher.mockReset().mockImplementation(async (_url, options) =>
    Response.json(options?.method === 'POST' ? { ok: true } : { role: 'admin', checkouts: [row] }))
  vi.stubGlobal('fetch', fetcher)
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })
it('never offers another payment while loading, after a failed read or for a paid job', async () => {
  fetcher.mockResolvedValueOnce(Response.json({ error: 'Error de consulta' }, { status: 503 }))
    .mockResolvedValueOnce(Response.json({ role: 'customer', checkouts: [{ ...row, extra_id: null, status: 'approved' }] }))
  render(<PaymentPanel jobId={row.job_id} jobStatus="confirmed" role="customer" />)
  expect(screen.queryByRole('button', { name: /^Pagar/ })).toBeNull()
  await screen.findByText('Error de consulta')
  expect(screen.queryByRole('button', { name: /^Pagar/ })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Volver a consultar pagos' }))
  expect((await screen.findByRole('button', { name: 'Pagado' }) as HTMLButtonElement).disabled).toBe(true)
  expect(fetcher.mock.calls.some(([, options]) => options?.method === 'POST')).toBe(false)
})

it('does not describe a commissioned administrative extra as commission free', async () => {
  render(<PaymentPanel role="admin" />)
  await screen.findByRole('heading', { name: /Cobro adicional/ })
  expect(screen.queryByText(/Adicional sin comisión Lysto/)).toBeNull()
})
it('reviews the checkout amount before closing its payment link', async () => {
  render(<PaymentPanel role="admin" />)
  fireEvent.click(await screen.findByRole('button', { name: 'Cerrar enlace para cancelación' }))
  expect(screen.getByRole('dialog', { name: 'Cerrar enlace de pago' })).toBeTruthy()
  expect(fetcher.mock.calls.filter(([, options]) => options?.method === 'POST')).toHaveLength(0)
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar cierre del enlace' }))
  await screen.findByText(/El enlace quedó cerrado/)
  expect(JSON.parse(fetcher.mock.calls.find(([, options]) => options?.method === 'POST')![1].body))
    .toEqual({ action: 'closeCheckout', checkoutId: row.id })
})

it.each(['admin', 'professional'])('shows an expired ready link as expired to %s without changing the payment', async role => {
  fetcher.mockResolvedValue(Response.json({ role, checkouts: [{ ...row, expires_at: '2020-01-01T00:00:00Z' }] }))
  render(<PaymentPanel role={role} />)
  expect(await screen.findByText('Enlace vencido')).toBeTruthy()
  expect(screen.queryByText('Listo para pagar')).toBeNull()
  expect(fetcher.mock.calls.filter(([, options]) => options?.method === 'POST')).toHaveLength(0)
})

it.each(['admin', 'professional'])('keeps an approved payment approved after its link expires for %s', async role => {
  fetcher.mockResolvedValue(Response.json({ role, checkouts: [{ ...row, status: 'approved', expires_at: '2020-01-01T00:00:00Z' }] }))
  render(<PaymentPanel role={role} />)
  expect(await screen.findByText('Pago aprobado')).toBeTruthy()
  expect(screen.queryByText('Enlace vencido')).toBeNull()
})
