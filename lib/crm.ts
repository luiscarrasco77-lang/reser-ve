// Etapas del CRM (sin base de datos: se usa también en el navegador).
export const CRM_STAGES = [
  { key: 'nuevo', label: 'Nuevo', color: '#5B6B82' },
  { key: 'contactado', label: 'Contactado', color: '#2563EB' },
  { key: 'en_proceso', label: 'En proceso', color: '#B54708' },
  { key: 'activo', label: 'Activo', color: '#067647' },
  { key: 'inactivo', label: 'Inactivo', color: '#7A8699' },
  { key: 'perdido', label: 'Perdido', color: '#B42318' },
]
export const stageOf = (k?: string | null) => CRM_STAGES.find(s => s.key === k) ?? CRM_STAGES[0]
export const CRM_TAG_SUGGESTIONS = ['VIP', 'Fundador', 'Embajador', 'Necesita ayuda', 'Fotos pendientes', 'Interesado en Booking', 'Prensa']
