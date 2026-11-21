import Link from 'next/link'
import { ArrowUpRight, CalendarDays, ClipboardList, MessageCircle, ShieldCheck, Star } from 'lucide-react'
import { RequestLink } from './shared'
import './home-trust.css'

const trustSteps = [
  {
    title: 'Profesionales verificados.',
    description: 'Seleccionamos especialistas para trabajar con Lysto.'
  },
  {
    title: 'Sabés quién va a llegar.',
    description: 'Antes de la visita conocés al profesional asignado.'
  },
  {
    title: 'Aprobás antes de avanzar.',
    description: 'Revisás el trabajo y el precio antes de confirmar. Si aparece algo adicional, te consultamos.'
  },
  {
    title: 'Lysto sigue con vos.',
    description: 'Seguimos el servicio y estamos para ayudarte también después de la visita.'
  }
]

export function HomeTrust() {
  return (
    <section className="m-home-trust" id="confianza" aria-labelledby="home-trust-title">
      <div className="m-container">
        <div className="m-home-trust-grid">
          <div className="m-home-trust-copy">
            <span className="m-home-trust-label"><ShieldCheck size={20} aria-hidden="true" /> El equipo detrás de tu tranquilidad</span>
            <h2 id="home-trust-title">La confianza empieza <span>antes de abrir la puerta.</span></h2>
            <p>Tu casa es tu lugar. Por eso importa saber quién entra.</p>
            <Link href="/nosotros" className="m-text-link">Conocé quiénes somos <ArrowUpRight size={18} aria-hidden="true" /></Link>
          </div>
          <ol className="m-home-trust-steps">
            {trustSteps.map(({ title, description }, index) => (
              <li key={title}>
                <span className="m-home-trust-number" aria-hidden="true">0{index + 1}</span>
                <div><h3>{title}</h3><p>{description}</p></div>
              </li>
            ))}
          </ol>
        </div>
        <div className="m-home-trust-feedback">
          <div className="m-home-trust-feedback-title"><Star size={29} strokeWidth={1.5} aria-hidden="true" /><h3>Tu opinión también <br />cuida el servicio.</h3></div>
          <p>Después de cada trabajo, calificás tu experiencia. Tu opinión nos ayuda a mantener la calidad.</p>
        </div>
      </div>
    </section>
  )
}

export function HomeCare() {
  return (
    <section className="m-container m-home-care" aria-labelledby="home-care-title">
      <div className="m-home-care-copy">
        <h2 id="home-care-title">El arreglo de hoy.<br /><span>El cuidado de siempre.</span></h2>
        <p>Tu casa necesita cuidado, incluso cuando todo funciona. Reparar, mantener o instalar: Lysto te acompaña para que sigas disfrutando tu hogar.</p>
        <p>Empezamos por tu aire acondicionado.</p>
        <div className="m-home-care-actions"><RequestLink>Cuidar mi aire</RequestLink><Link href="/solucion" className="m-text-link">Ver los servicios <ArrowUpRight size={17} aria-hidden="true" /></Link></div>
      </div>
      <div className="m-home-care-plan">
        <span className="m-home-care-plan-label">Más allá de una visita</span>
        <h3>Que cada cuidado<br />ayude al próximo.</h3>
        <ul>
          <li><CalendarDays size={23} strokeWidth={1.5} aria-hidden="true" /><div><h4>Anticiparte también es cuidar.</h4><p>Revisamos tu equipo para detectar necesidades antes de que se conviertan en problemas.</p></div></li>
          <li><ClipboardList size={23} strokeWidth={1.5} aria-hidden="true" /><div><h4>Tu historial, siempre a mano.</h4><p>Trabajos y recomendaciones quedan guardados para la próxima vez.</p></div></li>
          <li><MessageCircle size={23} strokeWidth={1.5} aria-hidden="true" /><div><h4>La próxima vez, no empezás de cero.</h4><p>Volvés a Lysto y ya conocemos el recorrido de tu equipo.</p></div></li>
        </ul>
      </div>
    </section>
  )
}
