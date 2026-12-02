// Mensajes internos de los tickets (resumen y conversación con Chigüi): solo los ven los admins.
// Al usuario se le muestra en su lugar un aviso amable. Los tickets antiguos guardaban ese
// resumen como mensaje normal: se reconocen por su encabezado.
type Msg = { senderRole: string; body: string; senderName: string }

export const TICKET_HEADER = '[Ticket abierto por Chigüi]'
export const TICKET_USER_NOTE = 'Abrimos tu caso con el equipo de RESER-VE. Una persona del equipo te responderá aquí mismo muy pronto y te avisaremos por correo. Si quieres, añade abajo más detalles.'

export const isInternal = (m: Pick<Msg, 'senderRole' | 'body'>) => m.senderRole === 'internal' || m.body.startsWith(TICKET_HEADER)

// Para quien no es admin: la nota interna se convierte en el aviso del sistema.
export function forViewer<T extends Msg>(list: T[], isAdmin: boolean): T[] {
  if (isAdmin) return list
  return list.map(m => isInternal(m) ? { ...m, senderRole: 'system', senderName: 'RESER-VE', body: TICKET_USER_NOTE } : m)
}
