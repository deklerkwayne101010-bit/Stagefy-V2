// Gallery of a user's posters: preview, open in editor, delete
'use client'

import React, { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import PosterEditor from './PosterEditor'
import PosterGenerator from './PosterGenerator'
import MiniPreview from './MiniPreview'
import { Button } from '@/components/ui/Button'

type Poster = { id: string; size: string; width: number; height: number; layers: any[]; created_at?: string }

async function getAuthHeaders(): Promise<Record<string, string>> {
  try {
    const { data: { session } } = await supabase.auth.getSession()
    if (session?.access_token) return { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` }
  } catch {
    // ignore
  }
  return { 'Content-Type': 'application/json' }
}

function bgFromLayers(layers: any[], width: number, height: number) {
  const full = (layers ?? []).find(
    (l) =>
      l?.type === 'rectangle' &&
      Math.abs((l.x ?? 0)) < 1 &&
      Math.abs((l.y ?? 0)) < 1 &&
      Math.abs((l.w ?? 0) - width) < 1 &&
      Math.abs((l.h ?? 0) - height) < 1
  )
  return full?.color ?? '#ffffff'
}

export default function PosterGallery({ onClose }: { onClose: () => void }) {
  const [designs, setDesigns] = useState<Poster[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [active, setActive] = useState<Poster | null>(null)
  const [creating, setCreating] = useState(false)

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/poster/list', { headers: await getAuthHeaders() })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to load posters')
      setDesigns(data.designs || [])
    } catch (e: any) {
      setError(e?.message || 'Failed to load posters')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const remove = async (id: string) => {
    if (!confirm('Delete this poster? This cannot be undone.')) return
    try {
      const res = await fetch('/api/poster/list', {
        method: 'DELETE',
        headers: await getAuthHeaders(),
        body: JSON.stringify({ designId: id }),
      })
      if (res.ok) load()
      else {
        const d = await res.json()
        alert(d.error || 'Failed to delete')
      }
    } catch {
      alert('Failed to delete')
    }
  }

  if (active) {
    return (
      <PosterEditor
        design={active}
        onClose={() => setActive(null)}
        onSaved={(d) => {
          setActive(d)
          load()
        }}
      />
    )
  }

  if (creating) {
    return <PosterGenerator onClose={() => { setCreating(false); load() }} onCreated={() => load()} />
  }

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl w-full max-w-4xl max-h-[90vh] overflow-y-auto">
        <div className="p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-bold">My posters</h2>
            <div className="flex items-center gap-2">
              <Button size="sm" onClick={() => setCreating(true)}>New poster</Button>
              <Button variant="ghost" size="sm" onClick={onClose}>
                Close
              </Button>
            </div>
          </div>

          {loading ? (
            <p className="text-gray-500">Loading…</p>
          ) : error ? (
            <p className="text-red-600">{error}</p>
          ) : designs.length === 0 ? (
            <div className="text-center py-10">
              <p className="text-gray-500">No posters yet. Create one from a listing or make a general poster.</p>
              <Button className="mt-4" onClick={onClose}>
                Back
              </Button>
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {designs.map((d) => (
                <div key={d.id} className="border rounded-xl p-3">
                  <MiniPreview width={d.width} height={d.height} layers={d.layers} background={bgFromLayers(d.layers, d.width, d.height)} />
                  <div className="flex items-center justify-between mt-3">
                    <div>
                      <p className="text-sm font-semibold">{d.size}</p>
                      <p className="text-xs text-gray-500">{d.created_at ? new Date(d.created_at).toLocaleDateString() : ''}</p>
                    </div>
                    <div className="flex gap-2">
                      <Button size="sm" onClick={() => setActive(d)}>
                        Edit
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => remove(d.id)}>
                        Delete
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}