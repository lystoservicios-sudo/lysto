import { jobStatusLabels } from '@/lib/domain/job-status-labels'
import type { JobDto } from '@/lib/data-access/read-contracts'

export function toAdminJobSummary(job: JobDto) {
  return { ...job, statusLabel: jobStatusLabels[job.status] }
}

export const adminModules = [
  {
    group: 'Operaciones',
    items: [
      ['Inicio', 'dashboard'],
      ['Solicitudes', 'solicitudes'],
      ['Crear solicitud', 'solicitudes/nueva'],
      ['Trabajos', 'trabajos'],
      ['Asignar técnicos', 'matching'],
      ['Zonas', 'zonas']
    ]
  },
  {
    group: 'Personas y equipos',
    items: [
      ['Profesionales', 'profesionales'],
      ['Invitaciones', 'profesionales/invitaciones'],
      ['Requisitos de alta', 'profesionales/requisitos'],
      ['Clientes', 'clientes'],
      ['Equipos', 'equipos']
    ]
  },
  {
    group: 'Calidad',
    items: [
      ['Calidad', 'calidad'],
      ['Reclamos', 'reclamos'],
      ['Garantías', 'garantias'],
      ['Auditoría', 'auditoria']
    ]
  },
  {
    group: 'Negocio',
    items: [
      ['Pagos', 'pagos'],
      ['Reportes', 'reportes'],
      ['Calculadora', 'calculadora'],
      ['Precios', 'precios'],
      ['Marketplace', 'marketplace']
    ]
  },
  {
    group: 'Configuración',
    items: [
      ['Servicios', 'servicios'],
      ['Diagnóstico', 'diagnostico'],
      ['Notificaciones', 'notificaciones'],
      ['Configuración', 'configuracion']
    ]
  }
] as const

export type AdminPermission = 'owner' | 'operations' | 'finance' | 'quality'

const modulePermissions: Record<string, readonly AdminPermission[]> = {
  dashboard: ['operations'],
  solicitudes: ['operations'],
  trabajos: ['operations'],
  matching: ['operations'],
  zonas: ['operations'],
  profesionales: ['operations'],
  'profesionales/invitaciones': ['operations'],
  'profesionales/requisitos': ['operations'],
  clientes: ['operations'],
  equipos: ['operations'],
  calidad: ['quality'],
  reclamos: ['quality', 'operations'],
  garantias: ['quality'],
  auditoria: ['owner'],
  pagos: ['finance'],
  reportes: ['operations'],
  calculadora: ['operations', 'finance'],
  precios: ['finance'],
  marketplace: ['finance'],
  servicios: ['operations'],
  diagnostico: ['operations'],
  notificaciones: ['operations'],
  configuracion: ['owner']
}

export function canAccessAdminModule(route: string, permissions: readonly string[]) {
  if (permissions.includes('owner')) return true
  if (route === 'solicitudes/nueva') return permissions.includes('operations') && permissions.includes('finance')
  return (modulePermissions[route] ?? []).some((permission) => permissions.includes(permission))
}
const labels: Record<string, string> = {
  ...jobStatusLabels,
  pending_assignment: 'Por asignar',
  payment_approved: 'Pago aprobado',
  draft: 'Borrador',
  diagnosis_completed: 'Diagnóstico completo',
  address_completed: 'Domicilio cargado',
  schedule_completed: 'Horario elegido',
  price_selected: 'Precio elegido',
  matching: 'Buscando técnico',
  assigned: 'Técnico asignado',
  cancelled: 'Cancelada',
  expired: 'Vencida',
  rejected: 'Rechazada',
  resolved: 'Resuelta',
  open: 'Abierta',
  high: 'Alta',
  medium: 'Media',
  low: 'Baja',
  pending_payment: 'Pendiente de pago',
  approved: 'Aprobado',
  captured: 'Cobrado',
  under_review: 'En revisión',
  suspended: 'Suspendido',
  connected: 'Conectado',
  documentos: 'documentación',
  mercado_pago: 'vincular Mercado Pago',
  vacuum_pump: 'Bomba de vacío',
  manifold_r410a_r32: 'Manifold R410A / R32',
  digital_scale: 'Balanza digital',
  multimeter: 'Multímetro',
  clamp_meter: 'Pinza amperométrica',
  leak_detector: 'Detector de fugas',
  thermometer: 'Termómetro',
  ladder: 'Escalera',
  safety_equipment: 'Elementos de seguridad',
  operations: 'Operaciones',
  quality: 'Calidad',
  finance: 'Finanzas',
  owner: 'Propietario',
  pending: 'Pendiente',
  not_connected: 'Sin conectar',
  priority: 'Prioritaria',
  flexible: 'Flexible',
  normal: 'Regular',
  attention: 'Requiere atención',
  vip: 'Frecuente',
  info: 'Información',
  warning: 'Atención',
  critical: 'Crítico'
}
export function adminLabel(value: string) {
  return labels[value] ?? value
}
export function normalizeSearch(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}
export function matchesSearch(query: string, values: string[]) {
  return normalizeSearch(values.join(' ')).includes(normalizeSearch(query))
}
export function calculateSplit(amount: number, commission: number) {
  const fee = Math.round((Math.max(0, amount) * Math.min(100, Math.max(0, commission))) / 100)
  return { fee, professional: Math.max(0, amount) - fee }
}
export const zones = [
  'CABA Norte',
  'CABA Centro',
  'CABA Sur',
  'AMBA Norte',
  'AMBA Oeste',
  'AMBA Sur'
]
