// API route: Save edits to a poster design (no extra credit - editing is free)
import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { getAdminClient } from '@/lib/supabase'
import type { PosterLayer } from '@/lib/poster/types'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!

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

function sizeFor(width: number, height: number): string {
  if (width === 1080 && height === 1350) return '1080x1350'
  if (width === 1080 && height === 1080) return '1080x1080'
  if (width === 1080 && height === 1920) return '1080x1920'
  return '1080x1350'
}

function sanitizeLayers(layers: unknown): PosterLayer[] | null {
  if (!Array.isArray(layers) || layers.length === 0) return null
  const out: PosterLayer[] = []
  for (const l of layers as any[]) {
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
    } else if (l.type === 'image') {
      if (typeof l.url !== 'string' || !l.url) continue
      base.type = 'image'
      base.url = l.url
      base.w = num(l.w)
      base.h = num(l.h)
    } else if (l.type === 'rectangle' || l.type === 'circle' || l.type === 'line') {
      base.type = l.type
      base.w = num(l.w)
      base.h = num(l.h)
      base.color = typeof l.color === 'string' ? l.color : '#000000'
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

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null)
    if (!body) return NextResponse.json({ error: 'Invalid request body' }, { status: 400 })

    const { designId, layers, width, height } = body
    if (!designId) return NextResponse.json({ error: 'designId is required' }, { status: 400 })

    const w = Math.round(num(width))
    const h = Math.round(num(height))
    if (!(w > 0 && h > 0)) return NextResponse.json({ error: 'Invalid dimensions' }, { status: 400 })

    const safeLayers = sanitizeLayers(layers)
    if (!safeLayers) return NextResponse.json({ error: 'Invalid layers' }, { status: 400 })

    const user = await getUserFromAuthHeader(request)
    if (!user?.id) return NextResponse.json({ error: 'Authentication required' }, { status: 401 })

    const admin = getAdminClient()
    if (!admin) return NextResponse.json({ error: 'Server configuration error' }, { status: 500 })

    // Verify ownership of the design.
    const { data: existing } = await (admin as any)
      .from('poster_designs')
      .select('id')
      .eq('id', designId)
      .eq('user_id', user.id)
      .single()

    if (!existing) return NextResponse.json({ error: 'Design not found' }, { status: 404 })

    const { data: updated, error: updateError } = await (admin as any)
      .from('poster_designs')
      .update({
        layers: safeLayers,
        width: w,
        height: h,
        size: sizeFor(w, h),
        updated_at: new Date().toISOString(),
      })
      .eq('id', designId)
      .select('id, size, width, height, layers, updated_at')
      .single()

    if (updateError) {
      return NextResponse.json({ error: `Failed to save: ${updateError.message}` }, { status: 500 })
    }

    return NextResponse.json({
      success: true,
      design: {
        id: updated.id,
        size: updated.size,
        width: updated.width,
        height: updated.height,
        layers: updated.layers,
        updatedAt: updated.updated_at,
      },
    })
  } catch (error) {
    console.error('Poster save endpoint error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}