import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { ConnectedProfessionalSupport } from '@/components/pro/connected-professional-support'

const job = { id: '11111111-1111-4111-8111-111111111111', label: 'Pierde agua · 14/12/2026 · Quilmes' }
const empty = () => Response.json({ cases: [] })
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

it('keeps the originating job and the same command after a lost support response', async () => {
  const sent: Array<{ jobId: string; idempotencyKey: string }> = []
  vi.stubGlobal('fetch', vi.fn(async (_url: string, options: RequestInit) => {
    if (options.method !== 'POST') return empty()
    sent.push(JSON.parse(String(options.body)))
    if (sent.length === 1) throw new TypeError('network')
    return Response.json({ case: { id: 'case-1' } })
  }))
  render(<ConnectedProfessionalSupport jobs={[job]} initialJobId={job.id} />)
  await screen.findByText('Todavía no creaste consultas.')
  const select = screen.getByRole('combobox', { name: /Trabajo/ }) as HTMLSelectElement
  expect(select.value).toBe(job.id)
  expect(screen.queryByPlaceholderText(/UUID/)).toBeNull()
  const description = screen.getByRole('textbox') as HTMLTextAreaElement
  fireEvent.change(description, { target: { value: 'Necesito cambiar el horario de esta visita.' } })
  const button = screen.getByRole('button', { name: 'Crear consulta' })
  fireEvent.click(button)
  await screen.findByRole('alert')
  expect(description.value).toContain('cambiar el horario')
  fireEvent.click(button)
  await screen.findByText(/Consulta creada/)
  expect(sent).toHaveLength(2)
  expect(sent[0].jobId).toBe(job.id)
  expect(sent[1].idempotencyKey).toBe(sent[0].idempotencyKey)
  expect(description.value).toBe('')
})

it('distinguishes failure from an empty list and shows an existing resolution on retry', async () => {
  const fetcher = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(Response.json({
    cases: [{ id: '1', category: 'payment', status: 'resolved', severity: 'high', description: 'Consulta de pago',
      dueAt: '2026-10-02T02:10:00Z', publicResolution: 'Ya se acreditó la transferencia.', jobId: job.id }]
  }))
  vi.stubGlobal('fetch', fetcher)
  render(<ConnectedProfessionalSupport jobs={[job]} />)
  await screen.findByRole('alert')
  expect(screen.queryByText(/No tenés consultas|Todavía no creaste/)).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
  await screen.findByText('Ya se acreditó la transferencia.')
  expect(screen.getByText(/Pago.*Resuelta/)).toBeTruthy()
  expect(screen.queryByText(/vence|resolved|high/)).toBeNull()
  expect(screen.getByRole('link', { name: /Ver trabajo/ }).getAttribute('href')).toBe('/pro/trabajos/' + job.id)
  expect(screen.queryByRole('alert')).toBeNull()
})

it('requires an explicit choice when the job from the link is no longer available', async () => {
  const fetcher = vi.fn(async () => empty())
  vi.stubGlobal('fetch', fetcher)
  render(<ConnectedProfessionalSupport jobs={[job]} initialJobId="unavailable" />)
  await screen.findByText(/trabajo del enlace/i)
  const button = screen.getByRole('button', { name: 'Crear consulta' }) as HTMLButtonElement
  expect(button.disabled).toBe(true)
  fireEvent.change(screen.getByRole('combobox', { name: /Trabajo/ }), { target: { value: '' } })
  await waitFor(() => expect(button.disabled).toBe(false))
  expect(fetcher).toHaveBeenCalledOnce()
})

it('shows the public request and lets a technician reply to that exact case and version', async () => {
  const item = { id: 'case-1', category: 'delay', status: 'waiting_professional', version: 3, severity: 'high',
    description: 'Consulta por demora', events: [{ id: 'evt', type: 'status_changed', message: '¿Qué horario podés ofrecer?' }] }
  const fetcher = vi.fn().mockResolvedValueOnce(Response.json({ cases: [item] }))
    .mockResolvedValueOnce(Response.json({ case: { id: item.id, status: 'in_review', version: 4 } }))
    .mockResolvedValueOnce(Response.json({ cases: [{ ...item, status: 'in_review', version: 4 }] }))
  vi.stubGlobal('fetch', fetcher)
  render(<ConnectedProfessionalSupport jobs={[job]} />)
  await screen.findByText('¿Qué horario podés ofrecer?')
  expect(screen.getByRole('link', { name: /consulta para responder/ }).getAttribute('href')).toBe('#consultas')
  expect(document.getElementById('consultas')?.textContent).toContain('¿Qué horario podés ofrecer?')
  fireEvent.change(screen.getByLabelText('Tu respuesta'), { target: { value: 'Puedo ir a las 16.' } })
  fireEvent.click(screen.getByRole('button', { name: 'Enviar respuesta' }))
  await screen.findByText('Respuesta enviada.')
  expect(fetcher.mock.calls[1][0]).toBe('/api/support/cases/' + item.id)
  expect(JSON.parse(fetcher.mock.calls[1][1].body)).toEqual({
    action: 'professional_replied', expectedVersion: 3, publicMessage: 'Puedo ir a las 16.'
  })
  await waitFor(() => expect(screen.queryByLabelText('Tu respuesta')).toBeNull())
})
