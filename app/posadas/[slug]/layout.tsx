import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { loadPosadaPublic } from '@/lib/posada-public'

// Título/descripción para SEO y 404 real si la posada no existe. Comparte la consulta
// con la página (loadPosadaPublic está cacheada por petición).
async function find(slug: string) {
  const found = await loadPosadaPublic(slug)
  if (!found) return null
  const p = found.pub as { nombre: string; destino: string; descripcion: string; imgs?: string[] }
  return { nombre: p.nombre, destino: p.destino, descripcion: p.descripcion ?? '', img: (p.imgs ?? [])[0], status: found.status }
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const p = await find((await params).slug)
  if (!p || p.status !== 'active') return { title: 'Posada', robots: { index: false } }
  const description = p.descripcion.slice(0, 160)
  return {
    title: `${p.nombre} · ${p.destino}`,
    description,
    openGraph: { title: `${p.nombre} · ${p.destino}`, description, ...(p.img ? { images: [p.img] } : {}) },
    twitter: { card: 'summary_large_image', title: `${p.nombre} · ${p.destino}`, description, ...(p.img ? { images: [p.img] } : {}) },
  }
}

export default async function PosadaLayout({ children, params }: { children: React.ReactNode; params: Promise<{ slug: string }> }) {
  // Solo 404 si no existe en absoluto (las no activas las puede previsualizar su dueño o un admin).
  if (!(await find((await params).slug))) notFound()
  return <>{children}</>
}
