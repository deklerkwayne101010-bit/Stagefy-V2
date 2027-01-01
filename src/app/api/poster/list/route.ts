// API route: List the user's posters (GET) and delete one (DELETE)
import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { getAdminClient } from '@/lib/supabase'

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

export async function GET(request: Request) {
  try {
    const user = await getUserFromAuthHeader(request)
    if (!user?.id) return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
    const admin = getAdminClient()
    if (!admin) return NextResponse.json({ error: 'Server configuration error' }, { status: 500 })

    const { data, error } = await (admin as any)
      .from('poster_designs')
      .select('id,size,width,height,layers,created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(50)

    if (error) return NextResponse.json({ error: 'Failed to fetch posters' }, { status: 500 })
    return NextResponse.json({ designs: data ?? [] })
  } catch (error) {
    console.error('Poster list error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function DELETE(request: Request) {
  try {
    const body = await request.json().catch(() => null)
    const designId = body?.designId
    if (!designId) return NextResponse.json({ error: 'designId is required' }, { status: 400 })

    const user = await getUserFromAuthHeader(request)
    if (!user?.id) return NextResponse.json({ error: 'Authentication required' }, { status: 401 })

    const admin = getAdminClient()
    if (!admin) return NextResponse.json({ error: 'Server configuration error' }, { status: 500 })

    const { data, error } = await (admin as any)
      .from('poster_designs')
      .delete()
      .eq('id', designId)
      .eq('user_id', user.id)
      .select('id')

    if (error) return NextResponse.json({ error: 'Failed to delete' }, { status: 500 })
    if (!data || data.length === 0) return NextResponse.json({ error: 'Poster not found' }, { status: 404 })
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Poster delete error:', error)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}