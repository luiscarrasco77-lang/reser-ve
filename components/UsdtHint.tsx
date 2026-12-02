'use client'

import { useLang } from '@/components/LangProvider'

// Aclara a los viajeros (sobre todo los del exterior) que USDT es un dólar digital: 1 USDT = 1 US$.
export default function UsdtHint({ style }: { style?: React.CSSProperties }) {
  const { t } = useLang()
  return (
    <span title={t('USDT es un dólar digital (stablecoin): 1 USDT vale 1 dólar estadounidense. Puedes pagar con Zelle, tarjeta, transferencia o USDT.')}
      style={{ display: 'inline-flex', alignItems: 'center', gap: '.3rem', fontSize: '.74rem', fontWeight: 600, color: '#5B6478', lineHeight: 1.3, ...style }}>
      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9.5" /><path d="M12 11v6M12 7.5v.01" /></svg>
      {t('Precios en USDT: 1 USDT = 1 US$')}
    </span>
  )
}
