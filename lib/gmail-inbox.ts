import { createSign } from 'crypto'

// Lectura de la bandeja de hola@reser-ve.com desde Gmail (reservas@ es el buzón que recibe el alias).
// Usa una cuenta de servicio con delegación de dominio en Google Workspace (solo lectura).
// Variables: GOOGLE_SA_EMAIL, GOOGLE_SA_PRIVATE_KEY, GMAIL_IMPERSONATE (ej. reservas@reser-ve.com).

export type InboxRow = { id: string; from: string; to: string[]; subject: string; created_at: string; status?: string }
export type InboxMessage = InboxRow & { html: string | null; text: string | null; replyTo: string; attachments: number }

const API = 'https://gmail.googleapis.com/gmail/v1/users/me'
const SCOPE = 'https://www.googleapis.com/auth/gmail.readonly'

export function gmailConfigured() {
  return !!(process.env.GOOGLE_SA_EMAIL && (process.env.GOOGLE_SA_PRIVATE_KEY_B64 || process.env.GOOGLE_SA_PRIVATE_KEY) && process.env.GMAIL_IMPERSONATE)
}

// Devuelve la clave PEM. Preferible: GOOGLE_SA_PRIVATE_KEY_B64 (base64 en una línea, sin problemas de pegado).
function privateKey(): string {
  const b64 = process.env.GOOGLE_SA_PRIVATE_KEY_B64
  if (b64) return Buffer.from(b64.trim(), 'base64').toString('utf8')
  let k = (process.env.GOOGLE_SA_PRIVATE_KEY ?? '').trim().replace(/^"|"$/g, '')
  k = k.replace(/\\\\n|\\n/g, '\n')
  // Reconstruye el PEM aunque se hayan perdido saltos de línea o haya espacios.
  const m = k.match(/-----BEGIN PRIVATE KEY-----([\s\S]*?)-----END PRIVATE KEY-----/)
  if (!m) return k
  const body = m[1].replace(/\s+/g, '')
  const lines = body.match(/.{1,64}/g)?.join('\n') ?? body
  return `-----BEGIN PRIVATE KEY-----\n${lines}\n-----END PRIVATE KEY-----\n`
}

let cached: { value: string; exp: number } | null = null

async function accessToken(): Promise<string | null> {
  if (!gmailConfigured()) return null
  if (cached && cached.exp > Date.now() + 60_000) return cached.value

  // Nunca debe tumbar la página: si falla, el panel sigue mostrando los correos antiguos.
  try {
    const now = Math.floor(Date.now() / 1000)
    const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url')
    const claims = Buffer.from(JSON.stringify({
      iss: process.env.GOOGLE_SA_EMAIL,
      sub: process.env.GMAIL_IMPERSONATE,
      scope: SCOPE,
      aud: 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 3600,
    })).toString('base64url')
    const signer = createSign('RSA-SHA256')
    signer.update(`${header}.${claims}`)
    const sig = signer.sign(privateKey()).toString('base64url')

    const res = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${header}.${claims}.${sig}` }),
      cache: 'no-store',
    })
    if (!res.ok) {
      console.error('[gmail] no se pudo obtener token', res.status)
      return null
    }
    const j = (await res.json()) as { access_token: string; expires_in: number }
    cached = { value: j.access_token, exp: Date.now() + j.expires_in * 1000 }
    return cached.value
  } catch (e) {
    console.error('[gmail] error al firmar o pedir token', e instanceof Error ? e.message : e)
    return null
  }
}

async function gget(path: string): Promise<any | null> {
  try {
    const token = await accessToken()
    if (!token) return null
    const res = await fetch(`${API}${path}`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' })
    if (!res.ok) {
      console.error('[gmail]', path.split('?')[0], res.status)
      return null
    }
    return await res.json()
  } catch (e) {
    console.error('[gmail] error de red', e instanceof Error ? e.message : e)
    return null
  }
}

const header = (payload: any, name: string) =>
  payload?.headers?.find((h: any) => h.name?.toLowerCase() === name.toLowerCase())?.value ?? ''

const emailOf = (from: string) => (from.match(/<([^>]+)>/)?.[1] ?? from).trim()

const decode = (data: string) => Buffer.from(data, 'base64url').toString('utf8')

// Lista los correos dirigidos a hola@ (incluye spam, para no perder nada).
export async function listHolaMail(): Promise<InboxRow[]> {
  const q = encodeURIComponent('to:hola@reser-ve.com -in:trash')
  const list = await gget(`/messages?q=${q}&maxResults=50&includeSpamTrash=true`)
  if (!list?.messages?.length) return []
  const items = await Promise.all(
    list.messages.map((m: { id: string }) =>
      gget(`/messages/${m.id}?format=metadata&metadataHeaders=From&metadataHeaders=To&metadataHeaders=Subject`),
    ),
  )
  return items
    .filter(Boolean)
    .map((m: any) => ({
      id: `g_${m.id}`,
      from: header(m.payload, 'From'),
      to: header(m.payload, 'To').split(',').map((s: string) => s.trim()).filter(Boolean),
      subject: header(m.payload, 'Subject'),
      created_at: new Date(Number(m.internalDate)).toISOString(),
      status: m.labelIds?.includes('SPAM') ? 'spam' : undefined,
    }))
}

// Lee un correo completo. gid es el id de Gmail (sin el prefijo g_).
export async function getHolaMail(gid: string): Promise<InboxMessage | null> {
  const m = await gget(`/messages/${encodeURIComponent(gid)}?format=full`)
  if (!m) return null

  let html: string | null = null
  let text: string | null = null
  let attachments = 0
  const walk = (p: any) => {
    if (p.filename) attachments++
    else if (p.mimeType === 'text/html' && p.body?.data && html === null) html = decode(p.body.data)
    else if (p.mimeType === 'text/plain' && p.body?.data && text === null) text = decode(p.body.data)
    for (const c of p.parts ?? []) walk(c)
  }
  walk(m.payload)

  const from = header(m.payload, 'From')
  return {
    id: `g_${m.id}`,
    from,
    to: header(m.payload, 'To').split(',').map((s: string) => s.trim()).filter(Boolean),
    subject: header(m.payload, 'Subject'),
    created_at: new Date(Number(m.internalDate)).toISOString(),
    status: m.labelIds?.includes('SPAM') ? 'spam' : undefined,
    html,
    text: text ?? (html ? null : ''),
    replyTo: emailOf(from),
    attachments,
  }
}
