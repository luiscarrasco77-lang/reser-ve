import Link from 'next/link'
import type { Metadata } from 'next'
import NavUser from '@/components/NavUser'
import { getT } from '@/lib/i18n-server'
import { TERMS, TERMS_UPDATED } from '@/lib/terms'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT()
  return { title: t('Términos y Condiciones'), description: t('Términos y condiciones de uso de RESER-VE.') }
}

const SECCIONES = TERMS

export default async function TerminosPage() {
  const t = await getT()
  return (
    <>
      <style>{`
        :root{--indigo:#1A2B4C;--cacao:#E67E22;--sand:#FDFBF7;--muted:#5d6b80;--line:rgba(26,43,76,0.1);}
        *,*::before,*::after{box-sizing:border-box;}
        body{margin:0;font-family:var(--font-jakarta),'Plus Jakarta Sans',system-ui,sans-serif;background:var(--sand);color:var(--indigo);}
        .nav{background:white;border-bottom:1.5px solid var(--line);padding:0 2rem;height:64px;display:flex;align-items:center;justify-content:space-between;position:sticky;top:var(--pp-h,0px);z-index:50;}
        .logo{font-size:1.25rem;font-weight:800;letter-spacing:-0.04em;color:var(--indigo);text-decoration:none;}
        .logo span{color:var(--cacao);}
        .back{font-size:0.85rem;color:var(--muted);text-decoration:none;font-weight:600;}
        .wrap{max-width:760px;margin:0 auto;padding:3rem 1.5rem 5rem;}
        h1{font-family:'Playfair Display',Georgia,serif;font-size:2.2rem;font-weight:700;margin:0 0 .3rem;}
        .sub{color:var(--muted);font-size:.9rem;margin-bottom:2.5rem;}
        h2{font-size:1.1rem;font-weight:800;margin:2rem 0 .6rem;color:var(--indigo);}
        p{line-height:1.75;color:#33445c;margin:.5rem 0;font-size:.95rem;}
        .foot{margin-top:3rem;padding-top:1.5rem;border-top:1px solid var(--line);font-size:.85rem;color:var(--muted);}
      `}</style>
      <nav className="nav">
        <Link href="/" className="logo">RESER<span>-VE</span></Link>
        <NavUser />
      </nav>
      <main className="wrap">
        <h1>{t("Términos y Condiciones")}</h1>
        <div className="sub">{t('Última actualización: {d}', { d: t(TERMS_UPDATED) })}{t('_legal_nota') !== '_legal_nota' && <> · {t('_legal_nota')}</>}</div>
        {SECCIONES.map(s => (
          <section key={s.t}>
            <h2>{t(s.t)}</h2>
            {s.p.map((par, i) => <p key={i}>{t(par)}</p>)}
          </section>
        ))}
        <div className="foot">
          {t('¿Dudas sobre estos términos? Escríbenos a')} <a href="mailto:hola@reser-ve.com" style={{ color: 'var(--cacao)' }}>hola@reser-ve.com</a> · {t('Consulta también nuestra')} <Link href="/privacidad" style={{ color: 'var(--cacao)' }}>{t('Política de Privacidad')}</Link>.
        </div>
      </main>
    </>
  )
}
