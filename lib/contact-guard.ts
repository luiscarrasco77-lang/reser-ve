// Guardián del chat viajero ↔ posadero (como Airbnb): no se pueden compartir teléfonos, correos,
// enlaces ni redes sociales, ni proponer pagar o reservar por fuera de RESER-VE. Si alguien lo
// intenta, el mensaje no se envía y la conversación queda congelada hasta que el equipo la revise.
// Sin base de datos: se usa también en el navegador para avisar antes de enviar.

import { hasContactInfo } from './posada-input'

const WORD_DIGITS: Record<string, string> = {
  cero: '0', uno: '1', una: '1', dos: '2', tres: '3', cuatro: '4', cinco: '5', seis: '6', siete: '7', ocho: '8', nueve: '9',
  zero: '0', one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9',
}

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')

// Redes y apps de mensajería (con las formas en que la gente las escribe para esquivar filtros).
const APPS = /\b(whats\s*app|whatsap+|wh?ats|wasa+p|guasap|uasap|wsp|wpp|wa\.me|telegram|t\.me|signal|instagram|insta\b|\big\b|tik\s*tok|tiktok|facebook|\bfb\b|messenger|snapchat|twitter|\bx\.com|linkedin|gmail|hotmail|outlook|yahoo|icloud)\b/i
// Pedir o dar el número/correo/cuenta para hablar o pagar fuera.
const ASK_CONTACT = /\b(mi|tu|su)\s+(numero|telefono|tlf|cel|celular|correo|email|e-mail|mail)\s*(es|:|=)|\b(te dejo|te paso|anota|aqui va|este es)\s+(mi|el)\s+(numero|telefono|tlf|cel|celular|correo|email|contacto)\b|\b(llamame|contactame|agregame)\b|\b(pasame|dame|mandame|enviame)\s+(tu|su|el)\s+(numero|telefono|tlf|cel|celular|correo|email|contacto)\b|\barroba\b|\bpunto\s*com\b/i
// Proponer pagar o reservar por fuera / esquivar la plataforma.
const OFF_PLATFORM = /\b(por\s+fuera|fuera\s+de\s+(la\s+)?(app|plataforma|reser-?ve)|sin\s+(la\s+)?(app|plataforma|comisi[oó]n|reser-?ve)|directo\s+conmigo|directamente\s+conmigo|p[aá]game\s+(a\s+m[ií]|directo)|pagame\s+(a\s+mi|directo)|te\s+sale\s+m[aá]s\s+barato|m[aá]s\s+barato\s+si|cancela\s+(aqu[ií]|la\s+reserva)\s+y|reserva\s+directo|transfi[eé]reme|deposit[aá]me|mi\s+zelle|mi\s+pago\s*m[oó]vil|mi\s+binance|mi\s+cuenta\s+(bancaria|de\s+banco))\b/i

// Devuelve el motivo si el texto intenta sacar la conversación o el pago de RESER-VE; si no, null.
export function offPlatformReason(text: string): string | null {
  if (!text) return null
  const t = norm(text)
  if (hasContactInfo(text)) return 'compartir un teléfono, correo o enlace'
  // Números escritos con palabras o separados con espacios/puntos ("cero cuatro uno cuatro…", "0 4 1 4 …").
  const spelled = t.replace(/[a-z]+/g, w => WORD_DIGITS[w] ?? ` ${w} `).replace(/[^0-9]/g, '')
  if (/\d{10,}/.test(spelled) && (t.match(/\b(cero|uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve)\b/g)?.length ?? 0) >= 5) return 'compartir un número escrito con letras'
  if (/(\d[\s.\-_/]*){10,}/.test(t) && (t.match(/\d/g)?.length ?? 0) >= 10) return 'compartir un número de teléfono'
  if (APPS.test(t)) return 'mencionar WhatsApp, Instagram, TikTok u otra red para hablar por fuera'
  if (ASK_CONTACT.test(t)) return 'pedir o dar datos de contacto'
  if (OFF_PLATFORM.test(t)) return 'proponer pagar o reservar por fuera de RESER-VE'
  return null
}

export const CHAT_RULE = 'Por tu seguridad, en RESER-VE no se pueden compartir teléfonos, correos, enlaces ni redes sociales (WhatsApp, Instagram, TikTok…), ni pagar por fuera de la plataforma. Si alguien lo intenta, la conversación se bloquea y nuestro equipo la revisa.'
export const FROZEN_NOTE = 'Conversación bloqueada: se intentó compartir un contacto o sacar el pago de RESER-VE. Nuestro equipo la está revisando. Recuerda: todo se habla y se paga dentro de RESER-VE.'
