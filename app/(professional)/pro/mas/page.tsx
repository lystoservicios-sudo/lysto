import { BookOpen, ClipboardList, CreditCard, FileText, LifeBuoy, ShieldCheck, UserRound } from 'lucide-react'
import { requirePageSession } from '@/lib/auth/session'
import { ProPage, ProPanel, ProShortcut } from '@/components/pro/pro-ui'

export default async function ProfessionalMorePage() {
  await requirePageSession('professional')
  return (
    <ProPage title="Más" description="Tu cuenta y herramientas de trabajo.">
      <nav aria-label="Opciones del profesional" className="pro-two-col pro-more">
        <ProPanel title="Mi cuenta">
          <ProShortcut href="/pro/perfil" title="Perfil profesional" description="Foto, datos y documentación." icon={<UserRound size={21} />} />
          <ProShortcut href="/pro/mercadopago" title="Cuenta de cobro" description="Vinculá o renová Mercado Pago." icon={<CreditCard size={21} />} />
          <ProShortcut href="/pro/seguridad" title="Seguridad" description="Cambiá tu contraseña." icon={<ShieldCheck size={21} />} />
        </ProPanel>
        <ProPanel title="Servicios y ayuda">
          <ProShortcut href="/pro/soporte" title="Ayuda y casos" description="Consultas y respuestas de Lysto." icon={<LifeBuoy size={21} />} />
          <ProShortcut href="/pro/solicitudes" title="Solicitudes" description="Revisá las propuestas que recibiste." icon={<ClipboardList size={21} />} />
          <ProShortcut href="/pro/presupuestos" title="Presupuestos" description="Importes de las propuestas." icon={<FileText size={21} />} />
          <ProShortcut href="/pro/pagos/mercadopago" title="Movimientos de cobro" description="Estado de cada pago." icon={<CreditCard size={21} />} />
          <ProShortcut href="/pro/capacitacion" title="Guías de trabajo" description="Desde la visita hasta el informe." icon={<BookOpen size={21} />} />
        </ProPanel>
      </nav>
    </ProPage>
  )
}
