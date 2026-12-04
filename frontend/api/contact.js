import { neon } from '@neondatabase/serverless'

// Vercel Function: saves a portfolio contact message to Neon and mails it via Resend.
// Env (Vercel → Settings → Environment Variables): DATABASE_URL (set by the Neon integration),
// RESEND_API_KEY, optional CONTACT_FROM (needs a verified Resend domain).

// The Resend account's own address: its free tier (onboarding@resend.dev sender) delivers only there.
const TO = 'shaikaien@gmail.com'
const FROM = process.env.CONTACT_FROM || 'Portfolio <onboarding@resend.dev>'

const sql = neon(process.env.DATABASE_URL)
const json = (body, status = 200) => Response.json(body, { status })
const esc = (s) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

// Created on first use, so a fresh Neon database needs no manual setup.
let ready
const setup = () => (ready ??= sql`
  create table if not exists contact_messages (
    id bigint generated always as identity primary key,
    created_at timestamptz not null default now(),
    name text not null check (char_length(name) between 1 and 100),
    email text not null check (char_length(email) between 3 and 200),
    message text not null check (char_length(message) between 1 and 5000)
  )`.catch((e) => { ready = undefined; throw e }))

export async function POST(req) {
  let body
  try { body = await req.json() } catch { return json({ error: 'Invalid JSON' }, 400) }

  // Honeypot: bots fill the hidden field; pretend success.
  if (body.company) return json({ ok: true })

  const name = String(body.name ?? '').trim()
  const email = String(body.email ?? '').trim()
  const message = String(body.message ?? '').trim()
  if (!name || name.length > 100) return json({ error: 'Please enter your name.' }, 400)
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) return json({ error: 'Please enter a valid email.' }, 400)
  if (!message || message.length > 5000) return json({ error: 'Message must be 1 to 5000 characters.' }, 400)

  try {
    await setup()
    // ponytail: per-email rate limit only; add IP-based limiting if spam shows up.
    const [{ n }] = await sql`select count(*)::int as n from contact_messages
      where email = ${email} and created_at > now() - interval '1 hour'`
    if (n >= 3) return json({ error: 'Too many messages, please try again later.' }, 429)
    await sql`insert into contact_messages (name, email, message) values (${name}, ${email}, ${message})`
  } catch (e) {
    console.error('db failed', e)
    return json({ error: 'Could not save your message.' }, 500)
  }

  const key = process.env.RESEND_API_KEY
  if (!key) return json({ ok: true })

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: FROM,
      to: [TO],
      reply_to: email,
      subject: `Portfolio message from ${name}`,
      html: `<p><b>Name:</b> ${esc(name)}<br><b>Email:</b> ${esc(email)}</p><p style="white-space:pre-wrap">${esc(message)}</p>`,
    }),
  })
  if (!res.ok) console.error('resend failed', res.status, await res.text())

  return json({ ok: true })
}
