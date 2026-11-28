import FichaPosada from './FichaPosada'
import { loadPosadaPublic } from '@/lib/posada-public'

// La ficha llega ya armada desde el servidor (sin pantalla de "Cargando…").
// Las posadas no activas solo las ven su dueño o un admin: esas las pide el cliente con su sesión.
export default async function PosadaPage({ params }: { params: Promise<{ slug: string }> }) {
  const found = await loadPosadaPublic((await params).slug)
  const initial = found && found.status === 'active' ? JSON.parse(JSON.stringify(found.pub)) : null
  return <FichaPosada initial={initial} />
}
