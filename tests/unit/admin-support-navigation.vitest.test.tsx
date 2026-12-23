import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { ConnectedSupportCases } from '@/components/admin/connected-support-cases'
import { OperationsDashboard } from '@/components/admin/live-operations'

const first = { id: '10000000-0000-4000-8000-000000000001', category: 'delay', severity: 'high', status: 'open',
  description: 'Visita sin confirmar', version: 1, events: [] }
const second = { ...first, id: '20000000-0000-4000-8000-000000000002', category: 'payment', status: 'in_review',
  description: 'Falta acreditar el pago', version: 5 }
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

it('opens the exact support case from operations and keeps action, reply and notes separate when switching', async () => {
  const page = render(<OperationsDashboard queue={{ items: [{ id: second.id, entityType: 'support_case', createdAt: '2026-12-01T00:00:00Z',
    status: second.status, priority: 'high', assignedTo: null, nextAction: 'Resolver caso', dueAt: null }], total: 1 }} />)
  expect(screen.getByRole('link', { name: 'Abrir' }).getAttribute('href')).toBe('/admin/reclamos?caseId=' + second.id)
  page.unmount()
  const fetcher = vi.fn(async (url: string, init: RequestInit) => init.method === 'PATCH' && url.endsWith(second.id)
    ? Response.json({ case: { id: second.id, version: 6, status: 'resolved' } })
    : Response.json({ cases: [first, second] }))
  vi.stubGlobal('fetch', fetcher)
  render(<ConnectedSupportCases initialCaseId={second.id} />)
  await screen.findByText(second.description)
  fireEvent.change(screen.getByLabelText('Acción'), { target: { value: 'resolve' } })
  fireEvent.change(screen.getByLabelText('Respuesta o motivo'), { target: { value: 'Pago verificado y acreditado' } })
  fireEvent.change(screen.getByLabelText('Nota interna'), { target: { value: 'Nota del segundo caso' } })
  fireEvent.click(screen.getByRole('button', { name: /Visita o demora/ }))
  expect(screen.getByText(first.description)).toBeTruthy()
  expect((screen.getByLabelText('Respuesta o motivo') as HTMLTextAreaElement).value).toBe('')
  expect((screen.getByLabelText('Nota interna') as HTMLTextAreaElement).value).toBe('')
  expect(screen.queryByRole('option', { name: 'Resolver' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: /Pago o comprobante/ }))
  expect((screen.getByLabelText('Respuesta o motivo') as HTMLTextAreaElement).value).toBe('Pago verificado y acreditado')
  fireEvent.click(screen.getByRole('button', { name: 'Guardar seguimiento' }))
  await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(3))
  expect(fetcher.mock.calls[1][0]).toBe('/api/support/cases/' + second.id)
  expect(JSON.parse(String(fetcher.mock.calls[1][1].body))).toMatchObject({ action: 'resolve', expectedVersion: 5,
    publicMessage: 'Pago verificado y acreditado', internalNote: 'Nota del segundo caso' })
  expect((screen.getByLabelText('Nota interna') as HTMLTextAreaElement).value).toBe('')
})

it('does not select another case when the requested one is missing or load fails', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValueOnce(new TypeError('offline'))
    .mockResolvedValueOnce(Response.json({ cases: [first] })))
  render(<ConnectedSupportCases initialCaseId={second.id} />)
  await screen.findByRole('alert')
  expect(screen.queryByText(/No hay casos/)).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Actualizar' }))
  await screen.findByText(/no está disponible/i)
  expect(screen.queryByText(first.description)).toBeNull()
  expect(screen.queryByRole('button', { name: 'Guardar seguimiento' })).toBeNull()
})

it('does not offer impossible actions while waiting for a technician', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ cases: [{ ...second, status: 'waiting_professional' }] })))
  render(<ConnectedSupportCases />)
  await screen.findByText(second.description)
  expect(screen.queryByRole('button', { name: 'Guardar seguimiento' })).toBeNull()
  expect(screen.getByText('Esperando al técnico')).toBeTruthy()
})

it.each([
  [false, 'pending', false],
  [true, 'pending', true],
  [true, 'approved', false]
] as const)('offers warranty decisions only with quality permission and an undecided claim (%s, %s)', async (canDecideWarranty, status, visible) => {
  const item = { ...second, category: 'warranty', warrantyClaim: { status, coverageEligible: true } }
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ cases: [item] })))
  render(<ConnectedSupportCases warranty canDecideWarranty={canDecideWarranty} />)
  await screen.findByText(item.description)
  expect(!!screen.queryByRole('option', { name: /Aprobar garantía/ })).toBe(visible)
  expect(!!screen.queryByRole('option', { name: 'Rechazar cobertura' })).toBe(visible)
})
