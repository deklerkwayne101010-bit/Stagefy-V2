// API route: Generate an AI poster layout for a listing (1 credit)
import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import {
  checkUserCredits,
  reserveCredits,
  refundCredits,
  canPerformAction,
} from '@/lib/credits'
import { getAdminClient } from '@/lib/supabase'
import type { PosterLayer, PosterDesign } from '@/lib/poster/types'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!

// Model + provider are configurable so they can be changed without redeploying code.
// Default follows the requested model (OpenAI GPT-5.6-luna on Replicate).
const REPLICATE_MODEL = process.env.REPLICATE_POSTER_MODEL || 'openai/gpt-5.6-luna'
const CREDIT_COST = 5

const SIZES: Record<string, { width: number; height: number }> = {
  '1080x1350': { width: 1080, height: 1350 },
  '1080x1080': { width: 1080, height: 1080 },
  '1080x1920': { width: 1080, height: 1920 },
}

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
  // Try to isolate the first JSON object/array.
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start !== -1 && end > start) text = text.slice(start, end + 1)
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

const VALID_IMAGE_TYPES = new Set(['image'])

function sanitizeDesign(raw: any, validImageUrls: Set<string>, logoUrl?: string | null): PosterDesign | null {
  if (!raw || typeof raw !== 'object') return null
  const width = Math.round(num(raw.width))
  const height = Math.round(num(raw.height))
  if (!(width > 0 && height > 0)) return null
  if (!Array.isArray(raw.layers) || raw.layers.length === 0) return null

  const layers: PosterLayer[] = []
  for (const l of raw.layers) {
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
       if (!VALID_IMAGE_TYPES.has(l.type)) continue
       if (typeof l.url !== 'string' || !validImageUrls.has(l.url)) continue
       base.type = 'image'
       base.url = l.url
       base.w = num(l.w)
       base.h = num(l.h)
       base.objectFit = l.url === logoUrl ? 'contain' : (l.objectFit ?? 'cover')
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
    layers.push(base)
  }

  if (layers.length === 0) return null
  return {
    width,
    height,
    background: typeof raw.background === 'string' ? raw.background : '#ffffff',
    layers,
  }
}

function buildPrompt(data: any, imageUrls: string[], size: { width: number; height: number }, style?: string) {
  const price = data.price ? `R ${new Intl.NumberFormat('en-ZA').format(Number(data.price))}` : 'Price on request'
  const parts: string[] = []
  parts.push(`Create a single, original real-estate listing poster as a JSON layout.`)
  parts.push(`Canvas: exactly ${size.width} x ${size.height} pixels (portrait/landscape/square as specified).`)
  parts.push(`Return ONLY a JSON object. No markdown, no code fences, no comments.`)
  parts.push(`Schema: { "width": <number>, "height": <number>, "background": "<hex color>", "layers": [ ... ] }`)
  parts.push(`Each layer needs "type" and numeric "x","y" (pixels from top-left).`)
  parts.push(`Layer types and required fields:`)
    parts.push(`- {"type":"text","text":"...","x":..,"y":..,"w":..,"h":..,"fontSize":..,"fontFamily":"...","fontWeight":"bold|normal","color":"#hex","align":"left|center|right","valign":"top|middle|bottom","opacity":0..1,"letterSpacing":..,"lineHeight":..}`)
    parts.push(`- {"type":"image","url":"<must exactly match one of the provided image URLs>","x":..,"y":..,"w":..,"h":..,"opacity":0..1,"objectFit":"cover|contain"}`)
    parts.push(`- {"type":"rectangle"|"circle","x":..,"y":..,"w":..,"h":..,"color":"#hex","opacity":0..1,"borderRadius":..,"gradient":"linear-gradient(...)"}`)
  parts.push(`- {"type":"line","x":..,"y":..,"w":..,"h":..,"stroke":"#hex","strokeWidth":..,"opacity":0..1}`)
  parts.push(`- {"type":"svg","svg":"<raw svg markup>","x":..,"y":..,"w":..,"h":..,"color":"#hex","opacity":0..1}`)
  parts.push(`Design rules:`)
  parts.push(`- Use a clear visual hierarchy: the most important info (price and/or address) largest and most prominent, then key features, then logo/contact small.` +
    ` Place the logo in a corner (e.g. top or bottom) at a modest size.`)
    parts.push(`- Keep safe margins of at least 64px on all sides. Do not place important text near edges.`)
    parts.push(`- Use high contrast text against backgrounds. Limit to at most 2 font families from this approved list: Inter, Montserrat, Poppins, Playfair Display, Oswald, Lato. Limit to at most 3 colours total.`)
    parts.push(`- Minimum text size 28px at 1080px canvas width. No text below 28px.`)
    parts.push(`- Place a dark gradient behind any text overlaid on a photo.`)
    parts.push(`- Use one large focal photo covering most of the canvas, and one clear headline. Never stretch or distort images: set image w/h so the photo keeps its aspect ratio (fit within the box).`)
  parts.push(`- Do not invent facts. Use ONLY the real listing data and image URLs provided below. If data is missing, omit it (do not guess).`)
  parts.push(`- Keep text concise. Avoid long paragraphs. Price should be readable and prominent.`)

  if (style) parts.push(`Style/request from the user: ${style}`)

  parts.push(`LISTING DATA (use these real values exactly):`)
  parts.push(`- Address: ${data.address || 'Unknown address'}`)
  if (data.city || data.state || data.zip_code) parts.push(`- Location: ${[data.city, data.state, data.zip_code].filter(Boolean).join(', ')}`)
  parts.push(`- Price: ${price}`)
  parts.push(`- Type: ${[data.property_type, data.listing_type].filter(Boolean).join(' / ') || 'Property'}`)
  if (data.bedrooms != null) parts.push(`- Bedrooms: ${data.bedrooms}`)
  if (data.bathrooms != null) parts.push(`- Bathrooms: ${data.bathrooms}`)
  if (data.sqft != null) parts.push(`- Area: ${data.sqft} sqft`)
  if (data.description) parts.push(`- Description: ${String(data.description).slice(0, 600)}`)
  if (data.notes) parts.push(`- Notes: ${String(data.notes).slice(0, 400)}`)
  if (data.seller_name || data.seller_phone || data.seller_email) {
    parts.push(`- Contact: ${[data.seller_name, data.seller_phone, data.seller_email].filter(Boolean).join(' · ')}`)
  }
  if (data.open_house_dates) parts.push(`- Open house: ${data.open_house_dates}`)

  parts.push(`AVAILABLE IMAGES (use these exact URLs; index order):`)
  imageUrls.forEach((url, i) => parts.push(`[IMAGE ${i}] ${url}`))
  if (imageUrls.length === 0) parts.push('(none — use shapes, color, and text only)')

  parts.push(`Return the JSON object now.`)
  return parts.join('\n')
}

function buildGeneralPrompt({ heading, subtext, contact, style, size, imageUrls }: { heading?: string; subtext?: string; contact?: string; style?: string; size: { width: number; height: number }; imageUrls: string[] }) {
  const parts: string[] = []
  parts.push('Create a single, original poster as a JSON layout.')
  parts.push(`Canvas: exactly ${size.width} x ${size.height} pixels.`)
  parts.push('Return ONLY a JSON object. No markdown, no code fences, no comments.')
  parts.push('Schema: { "width": <number>, "height": <number>, "background": "<hex color>", "layers": [ ... ] }')
  parts.push('Each layer needs "type" and numeric "x","y" (pixels from top-left).')
  parts.push('Layer types: text (text,w,h,fontSize,fontFamily,fontWeight,color,align,valign,opacity,letterSpacing,lineHeight,borderRadius,gradient), image (url,w,h,opacity,objectFit), rectangle/circle (w,h,color,opacity,borderRadius,gradient), line (w,h,stroke,strokeWidth,opacity), svg (svg,w,h,color,opacity).')
  parts.push('Design rules: clear hierarchy, safe margins of at least 64px on all sides, readable fonts (Inter, Montserrat, Poppins, Playfair Display, Oswald, Lato), high contrast, never stretch images, cohesive colours, concise text. Limit to at most 2 fonts and 3 colours. Minimum text 28px. Place a dark gradient behind text on photos. One large focal photo, one clear headline.')
  if (style) parts.push(`Additional style request: ${style}`)
  parts.push('CONTENT (use these values; omit anything empty, never invent facts):')
  if (heading) parts.push(`- Heading: ${heading}`)
  if (subtext) parts.push(`- Subtext: ${subtext}`)
  if (contact) parts.push(`- Contact: ${contact}`)
  if (!heading && !subtext && !contact) parts.push('(no text provided — design a visually striking poster for the chosen theme)')
  parts.push('AVAILABLE IMAGES (use these exact URLs if needed):')
  imageUrls.forEach((url, i) => parts.push(`[IMAGE ${i}] ${url}`))
  if (imageUrls.length === 0) parts.push('(none)')
  parts.push('Return the JSON object now.')
  return parts.join('\n')
}

const CORRECTION = (previous: string) =>
  `Your previous response could not be used (invalid JSON or invalid layers). ` +
  `Return ONLY one valid JSON object matching the schema, no markdown/fences/comments. ` +
  `"width" and "height" must be numbers, "layers" must be a non-empty array. ` +
  `Every layer needs "type" plus numeric "x","y"; text layers need "text"; image layers need "url" that exactly matches a provided image URL. ` +
  `Previous output was:\n${previous.slice(0, 4000)}`

async function callModel(prompt: string, imageUrls: string[]) {
  const isOpenAI = REPLICATE_MODEL.startsWith('openai/')
  const input: Record<string, any> = { prompt }
  if (imageUrls && imageUrls.length > 0) {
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
    throw new Error(`Replicate request failed (${response.status}): ${errText.slice(0, 500)}`)
  }

  let prediction = await response.json()
  const maxAttempts = 40
  let attempts = 0
  while (
    prediction.status === 'starting' ||
    prediction.status === 'processing' ||
    prediction.status === 'queued'
  ) {
    if (attempts >= maxAttempts) throw new Error('Timed out waiting for the AI design')
    await new Promise((r) => setTimeout(r, 4000))
    const statusResponse = await fetch(`https://api.replicate.com/v1/predictions/${prediction.id}`, {
      headers: { Authorization: `Bearer ${process.env.REPLICATE_API_TOKEN}` },
      signal: AbortSignal.timeout(120000),
    })
    prediction = await statusResponse.json()
    attempts++
  }

  if (prediction.status === 'failed') {
    throw new Error(prediction.error || 'The AI design generation failed')
  }
  if (prediction.status !== 'succeeded') {
    throw new Error(`Unexpected AI generation status: ${prediction.status}`)
  }

  const out = prediction.output
  let text = ''
  if (typeof out === 'string') text = out
  else if (Array.isArray(out)) text = out.map((o: any) => (typeof o === 'string' ? o : JSON.stringify(o))).join('\n')
  else if (out && typeof out === 'object') text = typeof out.output === 'string' ? out.output : JSON.stringify(out)

  return text
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null)
    if (!body) return NextResponse.json({ error: 'Invalid request body' }, { status: 400 })

    const { listingId, size, logoUrl, style, heading, subtext, contact } = body

    const user = await getUserFromAuthHeader(request)
    if (!user?.id) return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
    const userId = user.id

    const admin = getAdminClient()
    if (!admin) {
      return NextResponse.json({ error: 'Server configuration error' }, { status: 500 })
    }

    let listing: any = null
    if (listingId) {
      const { data: listingData, error: listingError } = await (admin as any)
        .from('crm_listings')
        .select('*')
        .eq('id', listingId)
        .eq('user_id', userId)
        .single()
      if (listingError || !listingData) {
        return NextResponse.json({ error: 'Listing not found' }, { status: 404 })
      }
      listing = listingData
    }

    const photoUrls: string[] = []
    if (listingId) {
      const { data: photos } = await (admin as any)
        .from('media_items')
        .select('url')
        .eq('listing_id', listingId)
        .eq('user_id', userId)
        .eq('type', 'image')
        .order('created_at', { ascending: true })
        .limit(8)
      photoUrls.push(...(photos || []).map((p: any) => p.url).filter((u: string) => typeof u === 'string' && u))
    }

    const imageUrls: string[] = logoUrl ? [logoUrl, ...photoUrls] : photoUrls
    const validImageUrls: Set<string> = new Set(imageUrls)

    const sizeKey = SIZES[size] ? size : '1080x1350'
    const sizeSpec = SIZES[sizeKey]

    // Check credits and reserve (1 credit) before calling the model.
    const canPerform = await canPerformAction(userId, CREDIT_COST)
    if (!canPerform.canPerform) {
      return NextResponse.json(
        { error: canPerform.error || 'Insufficient credits' },
        { status: 402 }
      )
    }

    const projectId = `poster-${Date.now()}-${userId}`
    const reservation = await reserveCredits(userId, 'poster_generation', projectId, CREDIT_COST)
    if (!reservation.success) {
      return NextResponse.json({ error: reservation.error || 'Failed to reserve credits' }, { status: 402 })
    }

    try {
      const combinedStyle = style
      const prompt = listing
        ? buildPrompt(listing, imageUrls, sizeSpec, combinedStyle)
        : buildGeneralPrompt({ heading, subtext, contact, style: combinedStyle, size: sizeSpec, imageUrls })

      let raw = await callModel(prompt, imageUrls)
       let design = sanitizeDesign(parseLooseJson(raw), validImageUrls, logoUrl)

      if (!design) {
        raw = await callModel(CORRECTION(raw), imageUrls)
        design = sanitizeDesign(parseLooseJson(raw), validImageUrls, logoUrl)
      }

      if (!design) {
        throw new Error('The AI returned a design that could not be read. Please try again.')
      }

      // Save the design (bypasses RLS via admin; ownership already verified).
      const { data: saved, error: saveError } = await (admin as any)
        .from('poster_designs')
        .insert({
          user_id: userId,
          listing_id: listingId || null,
          size: sizeKey,
          width: design.width,
          height: design.height,
          prompt: null,
          style: style || null,
          logo_url: logoUrl || null,
          layers: design.layers,
          ai_model: REPLICATE_MODEL,
          replicate_prediction_id: null,
          credits_used: CREDIT_COST,
          status: 'completed',
        })
        .select('id, size, width, height, layers, created_at')
        .single()

      if (saveError) {
        throw new Error(`Failed to save design: ${saveError.message}`)
      }

      return NextResponse.json({
        success: true,
        design: {
          id: saved.id,
          size: saved.size,
          width: saved.width,
          height: saved.height,
          layers: saved.layers,
          createdAt: saved.created_at,
        },
        creditsUsed: CREDIT_COST,
        remainingCredits: await checkUserCredits(userId),
        jobId: projectId,
      })
    } catch (aiError) {
      // Refund the reserved credit on any failure.
      await refundCredits(userId, 'poster_generation', projectId, CREDIT_COST)
      const message = aiError instanceof Error ? aiError.message : 'Poster generation failed'
      console.error('Poster generation error:', message)
      return NextResponse.json({ error: message }, { status: 502 })
    }
  } catch (error) {
    console.error('Poster generate endpoint error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}