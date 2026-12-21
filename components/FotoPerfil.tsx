'use client'

import { useRef, useState } from 'react'
import { useSession } from 'next-auth/react'
import Avatar from './Avatar'
import { useT } from './LangProvider'
import { uploadAvatar } from '@/lib/upload-image'

// «Mi cuenta»: poner, cambiar o quitar la foto de perfil. Se guarda al momento.
export default function FotoPerfil({ name, url, host, onChange }: { name: string; url: string | null; host: boolean; onChange: (url: string | null) => void }) {
  const t = useT()
  const { update } = useSession()
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  async function hacer(fn: () => Promise<string | null>, ok: string) {
    setBusy(true); setMsg(null)
    try {
      onChange(await fn())
      setMsg({ ok: true, text: t(ok) })
      update().catch(() => {}) // refresca la foto del menú sin recargar
    } catch (e: any) {
      setMsg({ ok: false, text: t(e?.message ?? 'No se pudo subir la foto. Inténtalo de nuevo.') })
    }
    setBusy(false)
  }
  const quitar = () => hacer(async () => {
    const r = await fetch('/api/account/avatar', { method: 'DELETE' })
    if (!r.ok) throw new Error('No se pudo quitar la foto. Inténtalo de nuevo.')
    return null
  }, 'Foto quitada')

  return (
    <div className="fp">
      <style>{`
        .fp{display:flex;align-items:center;gap:1.1rem}
        .fp-b{display:flex;flex-wrap:wrap;gap:.5rem;margin-top:.6rem}
        .fp .btn:disabled{opacity:.55;cursor:default}
        .fp .btn:focus-visible{outline:2px solid var(--cacao);outline-offset:2px}
        .fp-m{font-size:.82rem;margin-top:.5rem}
      `}</style>
      <Avatar src={url} name={name} size={84} />
      <div>
        <div className="h" style={{ marginBottom: '.15rem' }}>{t('Foto de perfil')}</div>
        <p className="muted" style={{ margin: 0 }}>{t(host ? 'Se ve en la página de tu posada y en tus mensajes.' : 'La ven los posaderos cuando les escribes.')}</p>
        <div className="fp-b">
          <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => input.current?.click()}>{busy ? t('Guardando…') : url ? t('Cambiar foto') : t('Subir foto')}</button>
          {url && <button type="button" className="btn btn-ghost" disabled={busy} onClick={quitar}>{t('Quitar')}</button>}
        </div>
        <input ref={input} type="file" accept="image/*" hidden aria-label={t('Foto de perfil')} onChange={e => {
          const f = e.target.files?.[0]
          e.target.value = '' // permite volver a elegir la misma
          if (f) hacer(() => uploadAvatar(f), 'Foto guardada')
        }} />
        {msg && <div className="fp-m" role="status" style={{ color: msg.ok ? '#067647' : '#B42318' }}>{msg.text}</div>}
      </div>
    </div>
  )
}
