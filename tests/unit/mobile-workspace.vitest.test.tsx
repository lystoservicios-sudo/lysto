import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { ServiceOffers } from '@/components/pricing/service-offers'
import { MarketplaceAccount } from '@/components/payments/marketplace-account'
import { Field, Input } from '@/components/ui/input'

afterEach(() => { cleanup(); vi.unstubAllGlobals() })

it('associates the shared form label with its field', () => {
  render(<Field label="Piso"><Input name="floor" /></Field>)
  expect(screen.getByRole('textbox', { name: 'Piso' })).toBeTruthy()
})

it('requires a fresh candidate search when a visit changes or a second lookup fails', async () => {
  const data = { role: 'admin', jobs: [{ id: 'job1', status: 'pending_assignment', assignment_version: 2,
    scheduled_date: '2031-03-01', scheduled_time_window: '10:30 – 12:30' }] }
  const candidates = { candidates: [{ id: 'pro1', firstName: 'Ana', lastName: 'Pérez', paymentAccountConnected: true }] }
  const fetcher = vi.fn().mockResolvedValueOnce(Response.json(data))
    .mockResolvedValueOnce(Response.json(candidates)).mockResolvedValueOnce(Response.json(candidates))
    .mockRejectedValueOnce(new TypeError('Failed to fetch'))
  vi.stubGlobal('fetch', fetcher)
  render(<ServiceOffers />)
  const date = await screen.findByLabelText('Inicio propuesto') as HTMLInputElement
  expect(date.value).toBe('2031-03-01T10:30')
  const search = screen.getByRole('button', { name: 'Verificar profesionales disponibles' })
  fireEvent.click(search)
  const choose = await screen.findByLabelText('Profesional para la propuesta')
  fireEvent.change(choose, { target: { value: 'pro1' } })
  fireEvent.change(date, { target: { value: '2031-03-03T11:20' } })
  expect(screen.queryByLabelText('Profesional para la propuesta')).toBeNull()
  fireEvent.click(search)
  const next = await screen.findByLabelText('Profesional para la propuesta') as HTMLSelectElement
  expect(next.value).toBe('')
  fireEvent.change(next, { target: { value: 'pro1' } })
  fireEvent.click(search)
  await screen.findByRole('alert')
  expect(screen.queryByRole('button', { name: /Enviar propuesta/ })).toBeNull()
  expect(screen.queryByText('Failed to fetch')).toBeNull()
  expect(fetcher).toHaveBeenCalledTimes(4)
})

it('distinguishes a failed load, an expired proposal and a job already accepted', async () => {
  const offer = { job_id: 'job1', status: 'pending', expires_at: '2024-01-01T00:00:00Z', version: 1 }
  vi.stubGlobal('fetch', vi.fn().mockRejectedValueOnce(new TypeError('Failed to fetch')).mockResolvedValueOnce(Response.json({
    role: 'professional', offers: [{ ...offer, id: 'offer1' }, { ...offer, job_id: 'job2', id: 'offer2', status: 'accepted' }]
  })))
  render(<ServiceOffers />)
  await screen.findByRole('alert')
  fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
  await screen.findByText('Trabajo aceptado')
  expect(screen.queryByRole('button', { name: 'Aceptar propuesta' })).toBeNull()
  expect(screen.queryByText(/vence/i)).toBeNull()
})

it('supports retry after a failed connection read and asks before disconnecting a collection account', async () => {
  const fetcher = vi.fn().mockRejectedValueOnce(new TypeError('offline'))
    .mockResolvedValueOnce(Response.json({ configured: true, linked: true, accountId: '123', mode: 'production' }))
    .mockResolvedValueOnce(Response.json({ linked: false }))
  vi.stubGlobal('fetch', fetcher)
  render(<MarketplaceAccount />)
  fireEvent.click(await screen.findByRole('button', { name: 'Reintentar' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Desconectar de Lysto' }))
  expect(fetcher).toHaveBeenCalledTimes(2)
  fireEvent.click(await screen.findByRole('button', { name: 'Cancelar' }))
  expect(fetcher).toHaveBeenCalledTimes(2)
  fireEvent.click(screen.getByRole('button', { name: 'Desconectar de Lysto' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Confirmar desconexión' }))
  await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(3))
  expect(fetcher.mock.calls[2][1].method).toBe('DELETE')
  await screen.findByRole('button', { name: 'Conectar con Mercado Pago' })
})
