'use client'
import Link from 'next/link'
import { useActionState } from 'react'
import { ArrowRight } from 'lucide-react'
import { AuthInput, AuthNotice } from '@/components/auth/auth-fields'
import { loginAction, type LoginActionState } from './actions'
import { loginAction as staffLoginAction } from '../equipo/login/actions'

const initial: LoginActionState = { status: 'idle', email: '', message: '' }
export type LoginFormViewProps = { state: LoginActionState; pending: boolean; formAction: (payload: FormData) => void; next?: string; staff?: boolean }
export function LoginFormView({ state, pending, formAction, next = '/app', staff = false }: LoginFormViewProps) {
  return <form id={staff ? 'team-login' : 'customer-login'} action={formAction} className="auth-form" aria-busy={pending}>
    <input type="hidden" name="next" value={next} />
    <AuthInput label="Email" name="email" type="email" autoComplete="email" placeholder="tu@email.com" defaultValue={state.email} disabled={pending} />
    <AuthInput label="Contraseña" name="password" type="password" autoComplete="current-password" placeholder="Tu contraseña" revealable disabled={pending} />
    <div className="auth-recovery-link"><Link className="auth-link" href={staff ? '/recuperar?equipo=1' : '/recuperar'}>Olvidé mi contraseña</Link></div>
    <AuthNotice state={state} />
    <button type="submit" disabled={pending} className="auth-button">{pending ? 'Ingresando…' : 'Ingresar'}<ArrowRight size={16} aria-hidden="true" /></button>
    {!staff && <p className="auth-form-bottom">¿Es tu primera vez? <Link className="auth-link" href={`/registro?next=${encodeURIComponent(next)}`}>Crear una cuenta</Link></p>}
  </form>
}
export function LoginForm({ next = '/app', staff = false }: { next?: string; staff?: boolean }) {
  const [state, formAction, pending] = useActionState(staff ? staffLoginAction : loginAction, initial)
  return <LoginFormView state={state} pending={pending} formAction={formAction} next={next} staff={staff} />
}
