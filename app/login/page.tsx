'use client'

import { useState, useEffect, Suspense } from 'react'
import { signIn, useSession } from 'next-auth/react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useT } from '@/components/LangProvider'
import LangCorner from '@/components/LangCorner'

// Solo rutas del propio sitio: descarta //, \\, caracteres de control y otros orígenes.
function safeCallback(raw: string): string {
  if (!raw.startsWith('/') || /[\\\u0000-\u001f]/.test(raw)) return ''
  try {
    const u = new URL(raw, 'https://reser-ve.com')
    return u.origin === 'https://reser-ve.com' ? u.pathname + u.search + u.hash : ''
  } catch { return '' }
}

function LoginForm() {
  const router = useRouter()
  const t = useT()
  const searchParams = useSearchParams()
  // Solo rutas internas (evita redirecciones abiertas a otros dominios).
  const rawCb = searchParams.get('callbackUrl') || ''
  const callbackUrl = safeCallback(rawCb)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const { data: session, status } = useSession()

  // Ya con sesión (p. ej. al tocar «atrás» desde el panel): no mostrar el login, volver a su panel.
  // Se usa replace para que el login no quede en el historial del navegador.
  useEffect(() => {
    if (status !== 'authenticated') return
    const role = (session?.user as { role?: string } | undefined)?.role
    router.replace(callbackUrl || (role === 'host' ? '/dashboard' : role === 'admin' ? '/admin' : '/'))
  }, [status, session, callbackUrl, router])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')
    const res = await signIn('credentials', { email, password, redirect: false })
    setLoading(false)
    if (res?.error) {
      setError(t('Email o contraseña incorrectos'))
      return
    }
    // replace: el login no queda en el historial (así «atrás» no te devuelve al formulario).
    if (callbackUrl) { router.replace(callbackUrl); return }
    // Sin destino: cada rol a su panel.
    const role = (await fetch('/api/auth/session').then(r => r.json()).catch(() => null))?.user?.role
    router.replace(role === 'host' ? '/dashboard' : role === 'admin' ? '/admin' : '/')
  }

  return (
    <>
      <style>{`
        :root{--indigo:#1A2B4C;--cacao:#E67E22;--cacao-dark:#C96510;--sand:#FDFBF7;--muted:#7A8699;--line:rgba(26,43,76,0.08);}
        *,*::before,*::after{margin:0;padding:0;box-sizing:border-box;}
        body{font-family:var(--font-jakarta),'Plus Jakarta Sans',sans-serif;background:var(--sand);color:var(--indigo);min-height:100dvh;display:flex;flex-direction:column;}
        .auth-wrap{flex:1;display:flex;align-items:center;justify-content:center;padding:2rem 1.25rem;}
        .auth-card{background:white;border:1.5px solid var(--line);border-radius:12px;padding:2.4rem 2.2rem;width:100%;max-width:420px;box-shadow:0 16px 56px rgba(26,43,76,0.10);}
        .auth-logo{text-align:center;margin-bottom:1.8rem;}
        .auth-logo a{font-size:1.6rem;font-weight:800;letter-spacing:-0.04em;color:var(--indigo);text-decoration:none;}
        .auth-logo span{color:var(--cacao);}
        .auth-title{font-family:'Playfair Display',Georgia,serif;font-size:1.65rem;font-weight:700;text-align:center;margin-bottom:0.35rem;}
        .auth-sub{font-size:0.87rem;color:var(--muted);text-align:center;margin-bottom:1.8rem;}
        .field{margin-bottom:1rem;}
        .field label{display:block;font-size:0.75rem;font-weight:700;letter-spacing:0;color:var(--muted);margin-bottom:0.4rem;}
        .field input{width:100%;padding:0.82rem 1rem;border:1.5px solid var(--line);border-radius:12px;font-size:0.9rem;font-family:inherit;color:var(--indigo);background:white;transition:border-color 0.2s;outline:none;}
        .field input:focus{border-color:var(--cacao);}
        .btn-submit{width:100%;padding:0.95rem;border-radius:12px;background:var(--cacao);color:white;border:none;font-size:0.93rem;font-weight:700;font-family:inherit;cursor:pointer;transition:transform 0.2s var(--ease-out),background-color 0.2s ease,color 0.2s ease,border-color 0.2s ease,box-shadow 0.2s ease,opacity 0.2s ease;margin-top:0.5rem;}
        @media(hover:hover) and (pointer:fine){ .btn-submit:hover:not(:disabled){background:var(--cacao-dark);transform:translateY(-1px);} }
        .btn-submit:disabled{opacity:0.6;cursor:not-allowed;}
        .auth-error{background:rgba(220,38,38,0.07);border:1px solid rgba(220,38,38,0.2);border-radius:10px;padding:0.7rem 1rem;font-size:0.84rem;color:#dc2626;margin-bottom:1rem;text-align:center;}
        .auth-footer{text-align:center;margin-top:1.5rem;font-size:0.84rem;color:var(--muted);}
        .auth-footer a{color:var(--cacao);font-weight:600;text-decoration:none;}
        .auth-footer a:hover{text-decoration:underline;}
        .back-link{display:flex;align-items:center;justify-content:center;gap:0.35rem;font-size:0.8rem;color:var(--muted);text-decoration:none;margin-bottom:1.5rem;transition:color 0.2s;}
        .back-link:hover{color:var(--indigo);}
      `}</style>
      <LangCorner />
      <div className="auth-wrap">
        <div>
          <a href="/" className="back-link">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>
            {t("Volver al inicio")}
          </a>
          <div className="auth-card">
            <div className="auth-logo">
              <a href="/">RESER<span>-VE</span></a>
            </div>
            <h1 className="auth-title">{t("Bienvenido de vuelta")}</h1>
            <p className="auth-sub">{t("Inicia sesión para gestionar tus reservas")}</p>
            {error && <div className="auth-error">{error}</div>}
            <form onSubmit={handleSubmit}>
              <div className="field">
                <label htmlFor="login-email">Email</label>
                <input id="login-email" type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} required placeholder={t('tu@email.com')} />
              </div>
              <div className="field">
                <label htmlFor="login-pass">{t("Contraseña")}</label>
                <input id="login-pass" type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} required placeholder="••••••••" />
                <a href="/recuperar" style={{ display: 'block', textAlign: 'right', marginTop: '0.5rem', fontSize: '0.8rem', color: '#E67E22', textDecoration: 'none', fontWeight: 600 }}>{t("¿Olvidaste tu contraseña?")}</a>
              </div>
              <button type="submit" className="btn-submit" disabled={loading}>
                {loading ? t('Iniciando sesión…') : t('Iniciar sesión')}
              </button>
            </form>
            <div className="auth-footer">
              {t('¿No tienes cuenta?')} <a href="/register">{t("Regístrate gratis")}</a>
            </div>
          </div>
        </div>
      </div>
    </>
  )
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  )
}
