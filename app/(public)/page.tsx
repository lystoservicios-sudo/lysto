import type { Metadata } from 'next'
import Link from 'next/link'
import { AirVent, ArrowUpRight, MapPin, Sparkles, Wrench } from 'lucide-react'
import { PublicShell } from '@/components/layout/page-shell'
import { ClosingCta, FaqSection, RequestLink, TrustLine } from '@/components/marketing/shared'
import { HomeScene } from '@/components/marketing/home-scene'
import { AirStory } from '@/components/marketing/air-story'
import { HomeTrust, HomeCare } from '@/components/marketing/home-trust'
import { HomeMethod } from '@/components/marketing/home-method'

export const metadata: Metadata = {
  title: 'Lysto | Tu casa, en buenas manos',
  description: 'Mantenimiento del hogar con nuestro equipo de especialistas aprobados, precios claros y seguimiento. Reparación, mantenimiento e instalación de aire acondicionado en Buenos Aires.',
  openGraph: { title: 'Lysto | Tu casa, en buenas manos', description: 'Cuidamos tu hogar con nuestro equipo aprobado. Precios claros, calificaciones y una empresa que te acompaña.', images: [{ url: '/images/lysto-home.webp', width: 1000, height: 1000, alt: 'Tu hogar, en buenas manos con Lysto' }], locale: 'es_AR', type: 'website' }
}

export default function HomePage() {
  return <PublicShell><main>
    <section className="m-container m-hero">
      <div className="m-hero-copy"><h1>Tu casa,<br className="m-hero-break"/> en<br className="m-hero-break"/> <span>buenas manos.</span></h1><p className="m-hero-intro">Cuidamos tu hogar para que vos sigas con tu día.</p><div className="m-actions"><RequestLink/><Link href="/solucion#como-funciona" className="m-text-link">Conocé cómo funciona <ArrowUpRight size={16} aria-hidden="true"/></Link></div><TrustLine/></div>
      <div className="m-hero-visual"><HomeScene/></div><div className="m-hero-note"><i aria-hidden="true"/> Aire acondicionado · Buenos Aires</div>
    </section>
    <section aria-labelledby="home-services-title">
      <header className="m-container mb-10 text-center">
        <h2 id="home-services-title">¿Qué necesitás resolver?</h2>
        <p className="mt-2 text-[var(--m-muted)]">Elegí el servicio y empezá a solucionar.</p>
      </header>
      <div className="m-container m-service-strip">{[
        { href: 'reparacion', label: 'Reparación', detail: 'Algo no está funcionando.', icon: Wrench },
        { href: 'mantenimiento', label: 'Mantenimiento', detail: 'Quiero cuidar mi equipo.', icon: Sparkles },
        { href: 'instalacion', label: 'Instalación', detail: 'Quiero instalar un aire.', icon: AirVent }
      ].map(({href,label,detail,icon: Icon}) => <Link href={`/solucion#${href}`} key={href}><Icon strokeWidth={1.5} aria-hidden="true"/><div><strong>{label}</strong><small>{detail}</small></div><ArrowUpRight className="m-strip-arrow" aria-hidden="true"/></Link>)}</div>
    </section>
    <section className="m-container m-home-intro" aria-labelledby="home-value-title">
      <div><span className="m-small-label">Tu tranquilidad es parte del servicio.</span><h2 id="home-value-title">Cuidamos tu casa.<br/><span>Y la confianza que nos das.</span></h2></div>
      <div><p>Tu casa es tu lugar. Por eso importa saber quién entra.</p><p>En Lysto trabajamos con profesionales verificados, precios claros y seguimiento de principio a fin.</p><Link className="m-text-link" href="/nosotros">Conocé cómo cuidamos tu confianza <ArrowUpRight size={18} aria-hidden="true"/></Link></div>
    </section>
    <HomeTrust/>
    <AirStory/>
    <HomeCare/>
    <HomeMethod/>
    <section className="m-container m-process" id="como-funciona"><h2>Un problema menos.<br className="m-only-mobile"/> <span>Así de simple.</span></h2><div className="m-process-grid">{[
      ['Contanos qué pasa.', 'Elegí el servicio y contanos qué necesitás. Te guiamos paso a paso.'],
      ['Coordinamos todo.', 'Revisá la propuesta y conocé al profesional que va a ayudarte. Vos elegís cuándo.'],
      ['Volvé a disfrutar.', 'Seguí el trabajo desde LYSTO y guardá su historial. Seguimos con vos después del servicio.']
    ].map(([title,text],index) => <article className="m-process-step" key={title}><span className="m-step-number">{index + 1}</span><div><h3>{title}</h3><p>{text}</p></div></article>)}</div></section>

    <section className="m-container m-coverage"><div><span className="m-small-label">Cerca de tu casa.</span><h2>Empezamos<br/>en Buenos Aires.</h2><p>Contanos dónde estás y te mostramos si LYSTO está disponible en tu zona.</p><Link href="/contacto" className="m-text-link">Ver disponibilidad en mi zona <ArrowUpRight size={17} aria-hidden="true"/></Link></div><div className="m-coverage-visual"><div className="m-coverage-rings" aria-hidden="true"/><div className="m-coverage-place"><MapPin strokeWidth={1.5} aria-hidden="true"/><div><strong>Buenos Aires</strong><span>Tu próximo servicio, más cerca.</span></div></div></div></section>
    <FaqSection landing/><ClosingCta/>
  </main></PublicShell>
}
