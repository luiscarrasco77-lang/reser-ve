// Métodos de pago (sin acceso a la base de datos: se usa también en el navegador).
export type MethodKey = 'zelle' | 'pago_movil' | 'transferencia' | 'binance' | 'zinli' | 'paypal' | 'transferencia_usd' | 'tarjeta' | 'efectivo_usd' | 'efectivo_bs' | 'otro'

// Métodos y los campos de sus datos (para las cuentas de RESER-VE y las de cada posada).
export const METHODS: { key: MethodKey; label: string; bs: boolean; fields: { key: string; label: string }[] }[] = [
  { key: 'zelle', label: 'Zelle', bs: false, fields: [{ key: 'titular', label: 'Titular' }, { key: 'correo', label: 'Correo o teléfono de Zelle' }] },
  { key: 'pago_movil', label: 'Pago Móvil', bs: true, fields: [{ key: 'banco', label: 'Banco' }, { key: 'telefono', label: 'Teléfono' }, { key: 'documento', label: 'Cédula o RIF' }] },
  { key: 'transferencia', label: 'Transferencia en bolívares', bs: true, fields: [{ key: 'banco', label: 'Banco' }, { key: 'cuenta', label: 'Número de cuenta' }, { key: 'titular', label: 'Titular' }, { key: 'documento', label: 'Cédula o RIF' }] },
  { key: 'binance', label: 'Binance (USDT)', bs: false, fields: [{ key: 'pay_id', label: 'Binance Pay ID' }, { key: 'correo', label: 'Correo de Binance' }] },
  { key: 'zinli', label: 'Zinli', bs: false, fields: [{ key: 'titular', label: 'Titular' }, { key: 'correo', label: 'Correo o teléfono de Zinli' }] },
  { key: 'paypal', label: 'PayPal', bs: false, fields: [{ key: 'titular', label: 'Titular' }, { key: 'correo', label: 'Correo de PayPal' }] },
  { key: 'transferencia_usd', label: 'Cuenta en dólares (fuera de Venezuela)', bs: false, fields: [{ key: 'titular', label: 'Titular' }, { key: 'banco', label: 'Banco' }, { key: 'cuenta', label: 'Número de cuenta o IBAN' }, { key: 'codigo', label: 'ABA/Routing o SWIFT' }] },
  { key: 'tarjeta', label: 'Tarjeta internacional', bs: false, fields: [{ key: 'enlace', label: 'Enlace de pago' }] },
  { key: 'efectivo_usd', label: 'Efectivo (USD)', bs: false, fields: [] },
  { key: 'efectivo_bs', label: 'Efectivo (Bs)', bs: true, fields: [] },
  { key: 'otro', label: 'Otro', bs: false, fields: [{ key: 'detalle', label: 'Detalle' }] },
]
export const method = (k: string) => METHODS.find(m => m.key === k) ?? { key: k as MethodKey, label: k, bs: false, fields: [] }

// Cómo puede pagar el huésped (a RESER-VE). Es igual en todas las posadas.
export const PAGO_PUBLICO = ['Zelle', 'Pago Móvil', 'Binance (USDT)', 'Tarjeta internacional']

export type Account = { metodo: MethodKey; datos: Record<string, string>; activo: boolean }
