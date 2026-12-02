'use client'

import { useEffect, useState } from 'react'
import { useLang } from '@/components/LangProvider'

type Rate = { fechaValor: string; usd: number; source: string }

// Tasa del día con la que RESER-VE cobra en bolívares (Binance P2P, fijada cada mañana).
export default function TasaDelDia({ dark = false, style }: { dark?: boolean; style?: React.CSSProperties }) {
  const { t, lang } = useLang()
  const [rate, setRate] = useState<Rate | null>(null)
  useEffect(() => {
    fetch('/api/fx').then(r => r.ok ? r.json() : null).then(d => { if (d?.usd) setRate(d) }).catch(() => {})
  }, [])
  if (!rate) return null
  const [y, m, d] = rate.fechaValor.split('-').map(Number)
  const fecha = new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(lang === 'en' ? 'en-US' : 'es-VE', { day: 'numeric', month: 'short', timeZone: 'UTC' })
  const n = rate.usd.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  return (
    <div title={t('Tasa con la que RESER-VE cobra en bolívares (Pago Móvil). Se actualiza cada hora con el mercado de USDT en Binance.')}
      style={{
        display: 'inline-flex', alignItems: 'center', gap: '.45rem', padding: '.45rem .85rem', borderRadius: 999,
        fontFamily: 'var(--font-jakarta), sans-serif', fontSize: '.8rem', fontWeight: 600, lineHeight: 1.2, maxWidth: '100%',
        background: dark ? 'rgba(255,255,255,.14)' : 'rgba(26,43,76,.06)', color: dark ? '#fff' : '#1A2B4C',
        border: dark ? '1px solid rgba(255,255,255,.25)' : '1px solid rgba(26,43,76,.1)', backdropFilter: dark ? 'blur(8px)' : undefined,
        ...style,
      }}>
      <span aria-hidden style={{ width: 7, height: 7, borderRadius: 99, background: '#22C55E', flexShrink: 0 }} />
      <span>{t('Tasa del día')} · <strong>Bs {n}</strong> / USDT</span>
      <span className="tasa-extra" style={{ opacity: .7, fontWeight: 500 }}>{t('Binance')} · {fecha}</span>
    </div>
  )
}
