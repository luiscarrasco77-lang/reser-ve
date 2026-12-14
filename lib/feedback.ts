// Encuesta del posadero al terminar de registrar su posada (beta).
export const DIFICULTADES = [
  'Subir las fotos', 'Habitaciones y precios', 'Políticas de cancelación', 'Ubicación en el mapa',
  'Escribir la descripción', 'Entender cómo cobro', 'Verificar mi correo', 'Nada, todo fue fácil',
]
export const FACILIDAD = [
  { id: 'facil', label: 'Fácil' }, { id: 'normal', label: 'Normal' }, { id: 'dificil', label: 'Difícil' },
] as const
export const RECOMIENDA = [
  { id: 'si', label: 'Sí' }, { id: 'tal_vez', label: 'Tal vez' }, { id: 'no', label: 'No' },
] as const
export const CARITAS = ['😣', '😕', '😐', '🙂', '😍']
