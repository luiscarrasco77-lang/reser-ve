'use client'

// Eliminar a un usuario (nunca admins). Pide confirmación; si tiene reservas o posadas activas, pide una segunda.
export async function adminDeleteUser(id: number, name: string): Promise<boolean> {
  if (!confirm(`¿Eliminar la cuenta de ${name}?\n\nSe borran sus datos personales y no podrá volver a entrar. Su historial de reservas y mensajes se conserva sin su nombre. No se puede deshacer.`)) return false
  let res = await fetch(`/api/admin/users/${id}`, { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({}) })
  let out = await res.json().catch(() => ({}))
  if (res.status === 409 && out.needForce) {
    const detalle = [out.activeBookings ? `${out.activeBookings} reserva(s) activa(s)` : '', out.activePosadas?.length ? `posadas activas: ${out.activePosadas.join(', ')}` : ''].filter(Boolean).join(' y ')
    if (!confirm(`Tiene ${detalle}.\n\nSi la eliminas igual, sus posadas quedan suspendidas y las reservas siguen en el sistema sin su nombre. ¿Eliminar de todos modos?`)) return false
    res = await fetch(`/api/admin/users/${id}`, { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ force: true }) })
    out = await res.json().catch(() => ({}))
  }
  if (!res.ok) { alert(out.error ?? 'No se pudo eliminar'); return false }
  return true
}
