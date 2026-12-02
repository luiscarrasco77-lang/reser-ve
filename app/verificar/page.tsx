'use client'

import { Suspense, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { signOut, useSession } from 'next-auth/react'
import { useT } from '@/components/LangProvider'

// Verificación de correo:
//  · con ?token=… confirma el correo (enlace del email);
//  · sin token: "revisa tu correo", con botón para reenviar el enlace.
function Verificar() {
  const t = useT()
  const sp = useSearchParams()
  const token = sp.get('token')
  const { data: session, status, update } = useSession()
  const [result, setResult] = useState<'' | 'ok' | 'vencido' | 'invalido'>('')
  const [sending, setSending] = useState(false)
  const [msg, setMsg] = useState('')
  const done = useRef(false)

  useEffect(() => {
    if (!token || done.current) return
    done.current = true
    fetch('/api/verify-email', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }) })
      .then(r => r.json()).then(d => { setResult(d.result ?? 'invalido'); if (d.result === 'ok') update?.() }).catch(() => setResult('invalido'))
  }, [token, update])

  async function resend() {
    setSending(true); setMsg('')
    const r = await fetch('/api/verify-email', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ resend: true }) })
    const d = await r.json().catch(() => ({}))
    setSending(false)
    setMsg(r.ok && d.sent ? t('✓ Te enviamos un enlace nuevo. Revisa también la carpeta de spam o promociones.') : t(d.error ?? 'No pudimos enviar el correo. Inténtalo en unos minutos.'))
  }

  const role = (session?.user as { role?: string } | undefined)?.role
  const next = role === 'host' ? '/dashboard' : role === 'admin' ? '/admin' : '/'
  const verified = (session?.user as { emailVerified?: boolean } | undefined)?.emailVerified

  let body: React.ReactNode
  if (token) {
    body = !result ? <p className="v-sub">{t('Confirmando tu correo…')}</p>
      : result === 'ok' ? <>
          <div className="v-ico ok">✓</div>
          <h1>{t('¡Correo confirmado!')}</h1>
          <p className="v-sub">{t('Ya puedes usar tu cuenta de RESER-VE.')}</p>
          <Link href={status === 'authenticated' ? next : '/login'} className="v-btn">{status === 'authenticated' ? t('Continuar') : t('Iniciar sesión')}</Link>
        </>
      : <>
          <div className="v-ico">!</div>
          <h1>{result === 'vencido' ? t('El enlace venció') : t('El enlace no es válido')}</h1>
          <p className="v-sub">{t('Pide uno nuevo desde aquí. Si ya confirmaste tu correo, inicia sesión.')}</p>
          {status === 'authenticated' ? <button className="v-btn" disabled={sending} onClick={resend}>{sending ? t('Enviando…') : t('Enviar un enlace nuevo')}</button> : <Link href="/login?callbackUrl=/verificar" className="v-btn">{t('Iniciar sesión')}</Link>}
        </>
  } else if (status === 'authenticated' && verified) {
    body = <>
      <div className="v-ico ok">✓</div>
      <h1>{t('Tu correo ya está confirmado')}</h1>
      <Link href={next} className="v-btn">{t('Continuar')}</Link>
    </>
  } else {
    body = <>
      <div className="v-ico">✉</div>
      <h1>{t('Confirma tu correo')}</h1>
      <p className="v-sub">{t('Te enviamos un enlace a')} <b>{session?.user?.email ?? t('tu correo')}</b>. {t('Ábrelo y toca «Confirmar mi correo» para empezar a usar tu cuenta.')}</p>
      <p className="v-sub" style={{ fontSize: '.85rem' }}>{t('¿No te llegó? Revisa la carpeta de spam o promociones, o pide otro.')}</p>
      {status === 'authenticated' && <button className="v-btn" disabled={sending} onClick={resend}>{sending ? t('Enviando…') : t('Reenviar el correo')}</button>}
      <button className="v-link" onClick={() => signOut({ callbackUrl: '/login' })}>{t('Usar otra cuenta')}</button>
    </>
  }

  return (
    <div className="v-wrap">
      <style>{`
        body{background:#FDFBF7;margin:0;font-family:var(--font-jakarta),'Plus Jakarta Sans',system-ui,sans-serif;color:#1A2B4C}
        .v-wrap{min-height:80dvh;display:flex;align-items:center;justify-content:center;padding:2rem 1.25rem}
        .v-card{background:#fff;border:1.5px solid rgba(26,43,76,.08);border-radius:14px;padding:2.2rem 2rem;max-width:440px;width:100%;text-align:center;box-shadow:0 16px 50px rgba(26,43,76,.08)}
        .v-card h1{font-family:'Playfair Display',Georgia,serif;font-size:1.6rem;margin:.6rem 0 .5rem}
        .v-sub{color:#5E6A7D;line-height:1.6;margin:0 0 1rem}
        .v-ico{width:56px;height:56px;border-radius:50%;margin:0 auto;display:flex;align-items:center;justify-content:center;font-size:1.5rem;font-weight:800;background:rgba(230,126,34,.1);color:#B85A0D}
        .v-ico.ok{background:rgba(14,159,110,.12);color:#067647}
        .v-btn{display:inline-block;margin-top:.4rem;background:#E67E22;color:#fff;border:none;font:inherit;font-weight:700;font-size:.95rem;padding:.85rem 1.4rem;border-radius:10px;text-decoration:none;cursor:pointer}
        .v-btn:disabled{opacity:.6}
        .v-link{display:block;margin:1rem auto 0;background:none;border:none;color:#5E6A7D;font:inherit;font-size:.85rem;text-decoration:underline;cursor:pointer}
        .v-msg{margin-top:1rem;font-size:.88rem;color:#067647}
      `}</style>
      <div className="v-card">
        <Link href="/" style={{ fontWeight: 800, fontSize: '1.3rem', letterSpacing: '-.03em', color: '#1A2B4C', textDecoration: 'none' }}>RESER<span style={{ color: '#E67E22' }}>-VE</span></Link>
        <div style={{ marginTop: '1.2rem' }}>{body}</div>
        {msg && <div className="v-msg" role="status">{msg}</div>}
      </div>
    </div>
  )
}

export default function Page() { return <Suspense><Verificar /></Suspense> }
