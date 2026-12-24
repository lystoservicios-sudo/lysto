import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { LiveProfessionalDashboard, LiveProfessionalJobs } from '@/components/pro/live-professional'
import { ProWorkspace } from '@/components/pro/pro-ui'
import { ProfessionalPasswordForm } from '@/components/pro/professional-password-form'
import type { ProfessionalLiveJob } from '@/lib/professional/live-model'

vi.mock('next/navigation', () => ({ usePathname: () => '/pro/soporte' }))
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

const job: ProfessionalLiveJob = {
  id: 'job', status: 'confirmed', statusLabel: 'Técnico confirmado',
  scheduledDate: '2027-02-28', timeWindow: '11:00 – 13:00', issueLabel: 'Revisión',
  address: 'Martín García 123', finalAmount: null
}

describe('Professional day and navigation', () => {
  it.each(['actualizada', 'cancelada'] as const)('prompts verification without trusting a %s payment redirect', connection => {
    render(<LiveProfessionalDashboard name="Laura" rating={null} jobs={[]} connection={connection} />)
    expect(screen.getByRole('link', { name: 'Verificar cuenta' }).getAttribute('href')).toBe('/pro/mercadopago')
    expect(screen.queryByText(/Cuenta vinculada|Vinculación exitosa/i)).toBeNull()
  })
  it('prioritizes the nearest scheduled visit over a newer hold or an earlier missed day', () => {
    render(<LiveProfessionalDashboard name="Laura" rating={null} today="2027-02-28" jobs={[
      { ...job, id: 'hold', timeWindow: '08:00 – 10:00', contractSource: 'automatic_customer_request', requestStatus: 'pending_payment' },
      { ...job, id: 'old', scheduledDate: '2027-02-27' },
      { ...job, id: 'late', timeWindow: '15:00 – 17:00' },
      job
    ]} />)
    expect(screen.getByRole('link', { name: 'Abrir trabajo' }).getAttribute('href')).toBe('/pro/trabajos/job')
    expect(screen.getByText('Próxima visita')).toBeTruthy()
  })

  it('prioritizes the visit already underway and never labels a hold as a confirmed visit', () => {
    const { rerender } = render(<LiveProfessionalDashboard name="Laura" today="2027-02-28" rating={null} jobs={[job, { ...job, id: 'onsite', status: 'arrived' }]} />)
    expect(screen.getByRole('link', { name: 'Abrir trabajo' }).getAttribute('href')).toBe('/pro/trabajos/onsite')
    rerender(<LiveProfessionalDashboard name="Laura" today="2027-02-28" rating={null} jobs={[{ ...job, contractSource: 'automatic_customer_request', requestStatus: 'pending_payment' }]} />)
    expect(screen.getByText('Reserva temporal')).toBeTruthy()
    expect(screen.queryByText('Próxima visita')).toBeNull()
    expect(screen.queryByText('Visita confirmada')).toBeNull()
  })

  it('keeps stale unpaid holds in history without suggesting a trip or counting an active visit', () => {
    const jobs = [{ ...job, contractSource: 'automatic_customer_request', requestStatus: 'pending_payment' }]
    const { rerender } = render(<LiveProfessionalDashboard name="Laura" today="2027-03-02" rating={null} jobs={jobs} />)
    expect(screen.getByText('Sin visitas activas')).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Abrir trabajo' })).toBeNull()
    expect(screen.getByRole('link', { name: 'Ver historial' }).getAttribute('href')).toBe('/pro/trabajos?estado=finished')
    rerender(<LiveProfessionalJobs today="2027-03-02" jobs={jobs} />)
    expect(screen.getByText('Reserva temporal anterior')).toBeTruthy()
    expect(screen.getByRole('tab', { name: /Finalizados/ }).getAttribute('aria-selected')).toBe('true')
  })

  it('finds jobs without typing accents and restores all results in one tap', () => {
    render(<LiveProfessionalJobs jobs={[job]} />)
    const input = screen.getByLabelText('Buscar trabajos')
    fireEvent.change(input, { target: { value: 'martin garcia' } })
    expect(screen.getByText(job.issueLabel)).toBeTruthy()
    fireEvent.change(input, { target: { value: 'otro' } })
    fireEvent.click(screen.getByRole('button', { name: 'Limpiar búsqueda' }))
    expect(screen.getByText(job.issueLabel)).toBeTruthy()
    expect(screen.getByRole('tabpanel').getAttribute('aria-labelledby')).toBe('tab-active')
  })

  it('keeps the five work destinations and identifies support inside Más', () => {
    render(<ProWorkspace><p>Soporte</p></ProWorkspace>)
    expect(screen.getAllByRole('link').map(link => link.textContent)).toEqual(['Inicio', 'Trabajos', 'Agenda', 'Cobros', 'Más'])
    expect(screen.getByRole('link', { name: 'Más' }).getAttribute('aria-current')).toBe('page')
  })

  it('keeps input and explains a mismatch before attempting to change a password', async () => {
    const fetcher = vi.fn()
    vi.stubGlobal('fetch', fetcher)
    render(<ProfessionalPasswordForm />)
    for (const [label, value] of [['Contraseña actual', 'ClaveAnterior123'], ['Nueva contraseña', 'ClaveNueva123'], ['Repetir nueva contraseña', 'ClaveDistinta123']]) {
      fireEvent.change(screen.getByLabelText(label), { target: { value } })
    }
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar contraseña' }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/no coinciden/)
    expect(fetcher).not.toHaveBeenCalled()
  })
})
