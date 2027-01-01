// API route: AI-edit a poster's layers from a chat message or a "fix" pass (free)
import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { getAdminClient } from '@/lib/supabase'
import type { PosterLayer } from '@/lib/poster/types'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
const REPLICATE_MODEL = process.env.REPLICATE_POSTER_MODEL || 'openai/gpt-5.6-terra'

async function getUserFromAuthHeader(request: Request) {
  const authHeader = request.headers.get('Authorization')
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null
  const token = authHeader.replace('Bearer ', '')
  const client = createClient(supabaseUrl, supabaseAnonKey)
  try {
    const { data: { user }, error } = await client.auth.getUser(token)
    if (error || !user) return null
    return user
  } catch {
    return null
  }
}

function num(value: unknown, fallback = 0): number {
  const n = typeof value === 'number' ? value : parseFloat(String(value ?? ''))
  return Number.isFinite(n) ? n : fallback
}

function parseLooseJson(raw: string): any | null {
  if (!raw) return null
  let text = raw.replace(/```(?:json)?/gi, '').trim()
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start !== -1 && end > start) text = text.slice(start, end + 1)
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

function sanitizeLayers(raw: any, allowedImages: Set<string>): PosterLayer[] | null {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.layers)) return null
  const out: PosterLayer[] = []
  for (const l of raw.layers as any[]) {
    if (!l || typeof l !== 'object') continue
    const base: any = {
      x: num(l.x),
      y: num(l.y),
      opacity: l.opacity == null ? 1 : Math.min(1, Math.max(0, num(l.opacity, 1))),
      rotation: num(l.rotation),
    }
    if (l.type === 'text') {
      if (typeof l.text !== 'string' || l.text.trim() === '') continue
      base.type = 'text'
      base.text = l.text
      base.w = num(l.w)
      base.h = num(l.h)
      base.fontSize = Math.max(1, num(l.fontSize, 32))
      base.fontFamily = typeof l.fontFamily === 'string' ? l.fontFamily : 'Inter, sans-serif'
      base.fontWeight = l.fontWeight ?? 'normal'
      base.color = typeof l.color === 'string' ? l.color : '#111111'
      base.align = l.align ?? 'left'
      base.valign = l.valign ?? 'top'
      if (typeof l.letterSpacing === 'number') base.letterSpacing = l.letterSpacing
      if (typeof l.lineHeight === 'number') base.lineHeight = l.lineHeight
    } else if (l.type === 'image') {
      if (typeof l.url !== 'string' || !allowedImages.has(l.url)) continue
      base.type = 'image'
      base.url = l.url
      base.w = num(l.w)
      base.h = num(l.h)
      base.objectFit = l.objectFit ?? 'cover'
    } else if (l.type === 'rectangle' || l.type === 'circle' || l.type === 'line') {
      base.type = l.type
      base.w = num(l.w)
      base.h = num(l.h)
      base.color = typeof l.color === 'string' ? l.color : '#000000'
      if (typeof l.borderRadius === 'number') base.borderRadius = l.borderRadius
      if (typeof l.gradient === 'string') base.gradient = l.gradient
      if (l.type === 'line') {
        base.stroke = typeof l.stroke === 'string' ? l.stroke : base.color
        base.strokeWidth = num(l.strokeWidth, 4)
      }
    } else if (l.type === 'svg') {
      if (typeof l.svg !== 'string') continue
      base.type = 'svg'
      base.svg = l.svg
      base.w = num(l.w)
      base.h = num(l.h)
      base.color = typeof l.color === 'string' ? l.color : '#000000'
    } else {
      continue
    }
    out.push(base)
  }
  return out.length ? out : null
}

async function callModel(prompt: string, imageUrls: string[] = []) {
  const isOpenAI = REPLICATE_MODEL.startsWith('openai/')
  const input: Record<string, any> = { prompt }
  if (imageUrls.length > 0) {
    if (isOpenAI) input.image_input = imageUrls
    else input.images = imageUrls
  }
  const response = await fetch(`https://api.replicate.com/v1/models/${REPLICATE_MODEL}/predictions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.REPLICATE_API_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ input }),
    signal: AbortSignal.timeout(120000),
  })
  if (!response.ok) {
    const errText = await response.text().catch(() => '')
    throw new Error(`Replicate request failed (${response.status}): ${errText.slice(0, 300)}`)
  }
  let prediction = await response.json()
  let attempts = 0
  while (prediction.status === 'starting' || prediction.status === 'processing' || prediction.status === 'queued') {
    if (attempts >= 40) throw new Error('Timed out waiting for the AI')
    await new Promise((r) => setTimeout(r, 4000))
    const statusResponse = await fetch(`https://api.replicate.com/v1/predictions/${prediction.id}`, {
      headers: { Authorization: `Bearer ${process.env.REPLICATE_API_TOKEN}` },
      signal: AbortSignal.timeout(120000),
    })
    prediction = await statusResponse.json()
    attempts++
  }
  if (prediction.status === 'failed') throw new Error(prediction.error || 'AI generation failed')
  if (prediction.status !== 'succeeded') throw new Error(`Unexpected status: ${prediction.status}`)
  const out = prediction.output
  if (typeof out === 'string') return out
  if (Array.isArray(out)) return out.map((o: any) => (typeof o === 'string' ? o : JSON.stringify(o))).join('\n')
  if (out && typeof out === 'object') return typeof out.output === 'string' ? out.output : JSON.stringify(out)
  return ''
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null)
    if (!body) return NextResponse.json({ error: 'Invalid request body' }, { status: 400 })

    const { designId, message, mode, layers, posterUrl } = body
    if (!designId) return NextResponse.json({ error: 'designId is required' }, { status: 400 })

    const user = await getUserFromAuthHeader(request)
    if (!user?.id) return NextResponse.json({ error: 'Authentication required' }, { status: 401 })

    const admin = getAdminClient()
    if (!admin) return NextResponse.json({ error: 'Server configuration error' }, { status: 500 })

    const { data: design } = await (admin as any)
      .from('poster_designs')
      .select('id,width,height,layers')
      .eq('id', designId)
      .eq('user_id', user.id)
      .single()

    if (!design) return NextResponse.json({ error: 'Poster not found' }, { status: 404 })

    const current = (Array.isArray(layers) && layers.length ? layers : design.layers) as PosterLayer[]
    const allowedImages = new Set(current.filter((l) => l.type === 'image').map((l) => l.url))

    const instruction =
      mode === 'fix'
        ? 'Improve this poster layout: fix alignment, spacing, visual hierarchy, contrast and readability. Keep the canvas size and all listing facts/text unless clearly wrong. Keep existing image URLs exactly. Return only {"layers":[...]}.'
        : `Apply this user request to the poster: "${String(message ?? '').slice(0, 1000)}". Keep the canvas size. Do not invent listing facts or new image URLs (reuse existing ones). Return only {"layers":[...]}.`

    const prompt = `You are editing a poster layout (JSON).\nCanvas: ${design.width} x ${design.height}.\nCurrent layers:\n${JSON.stringify(current)}\n\n${instruction}\nReturn ONLY {"layers":[...]} with the full updated layers array.`

    let raw = await callModel(prompt, posterUrl ? [posterUrl] : [])
    let layersOut = sanitizeLayers(parseLooseJson(raw), allowedImages)
    if (!layersOut) {
      raw = await callModel(prompt + '\n\nReturn only valid JSON: {"layers":[...]}', posterUrl ? [posterUrl] : [])
      layersOut = sanitizeLayers(parseLooseJson(raw), allowedImages)
    }
    if (!layersOut) {
      return NextResponse.json({ error: 'Could not apply that change. Please try again.' }, { status: 502 })
    }

    return NextResponse.json({ success: true, layers: layersOut })
  } catch (error) {
    console.error('Poster chat error:', error)
    return NextResponse.json({ error: error instanceof Error ? error.message : 'AI edit failed' }, { status: 502 })
  }
}