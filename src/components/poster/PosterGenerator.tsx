// Poster generator dialog: choose size, optional logo, optional style, then generate
'use client'

import React, { useEffect, useRef, useState } from 'react'
import { useAuth } from '@/lib/auth-context'
import { supabase, uploadImage } from '@/lib/supabase'
import { POSTER_SIZES, type PosterDesign, type PosterLayer } from '@/lib/poster/types'
import PosterEditor from './PosterEditor'
import { Button } from '@/components/ui/Button'
import { Textarea, Select, Input } from '@/components/ui/Input'

async function getAuthHeaders(): Promise<Record<string, string>> {
  try {
    const { data: { session } } = await supabase.auth.getSession()
    if (session?.access_token) {
      return { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` }
    }
  } catch {
    // ignore
  }
  return { 'Content-Type': 'application/json' }
}

function useScale(ref: React.RefObject<HTMLDivElement | null>, canvasW: number) {
  const [scale, setScale] = useState(1)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const update = () => setScale(el.clientWidth / canvasW)
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [ref, canvasW])
  return scale
}

function LayerView({ layer }: { layer: PosterLayer }) {
  const base: React.CSSProperties = {
    position: 'absolute',
    left: layer.x,
    top: layer.y,
    width: layer.w,
    height: layer.h,
    opacity: layer.opacity ?? 1,
    transform: layer.rotation ? `rotate(${layer.rotation}deg)` : undefined,
  }

  if (layer.type === 'text') {
    const align = layer.align ?? 'left'
    const valign = layer.valign ?? 'top'
    return (
      <div
        style={{
          ...base,
          display: 'flex',
          flexDirection: 'column',
          alignItems: align === 'center' ? 'center' : align === 'right' ? 'flex-end' : 'flex-start',
          justifyContent: valign === 'middle' ? 'center' : valign === 'bottom' ? 'flex-end' : 'flex-start',
          fontSize: layer.fontSize,
          fontWeight: layer.fontWeight ?? 'normal',
          color: layer.color,
           lineHeight: (layer as any).lineHeight ?? 1.1,
          textAlign: align,
          overflow: 'hidden',
          whiteSpace: 'pre-wrap',
        }}
      >
        {layer.text}
      </div>
    )
  }

  if (layer.type === 'image') {
    return <img src={layer.url} alt="" style={{ ...base, objectFit: (layer as any).objectFit ?? 'cover' }} />
  }

  if (layer.type === 'rectangle') {
    return <div style={{ ...base, background: layer.color }} />
  }

  if (layer.type === 'circle') {
    return <div style={{ ...base, background: layer.color, borderRadius: '50%' }} />
  }

  if (layer.type === 'line') {
    const sw = layer.strokeWidth ?? 4
    return (
      <div
        style={{
          ...base,
          left: layer.x,
          top: layer.y + layer.h / 2 - sw / 2,
          width: layer.w,
          height: sw,
          background: layer.stroke ?? layer.color,
          borderRadius: sw / 2,
        }}
      />
    )
  }

  if (layer.type === 'svg') {
    return <div style={base} dangerouslySetInnerHTML={{ __html: layer.svg }} />
  }

  return null
}

function PosterPreview({ design }: { design: PosterDesign }) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const scale = useScale(wrapRef, design.width)
  return (
    <div
      ref={wrapRef}
      className="w-full max-w-[420px] mx-auto"
      style={{ aspectRatio: `${design.width}/${design.height}` }}
    >
      <div
        style={{
          position: 'relative',
          width: design.width,
          height: design.height,
          background: design.background,
          transform: `scale(${scale})`,
          transformOrigin: '0 0',
        }}
      >
        {design.layers.map((layer, i) => (
          <LayerView key={i} layer={layer} />
        ))}
      </div>
    </div>
  )
}

export default function PosterGenerator({
  listingId,
  listingTitle,
  onClose,
  onCreated,
}: {
  listingId?: string
  listingTitle?: string
  onClose: () => void
  onCreated?: (design: any) => void
}) {
  const { user } = useAuth()
  const [size, setSize] = useState<string>('1080x1350')
  const [logoUrl, setLogoUrl] = useState<string | null>(null)
  const [logoPreview, setLogoPreview] = useState<string | null>(null)
  const [style, setStyle] = useState('')
  const [heading, setHeading] = useState('')
  const [subtext, setSubtext] = useState('')
  const [contact, setContact] = useState('')
  const [listings, setListings] = useState<any[]>([])
  const [selectedListingId, setSelectedListingId] = useState<string>(listingId || '')
  useEffect(() => {
    if (listingId) return
    ;(async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession()
        const res = await fetch('/api/crm/listings', { headers: session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {} })
        const d = await res.json().catch(() => ({}))
        if (Array.isArray(d?.listings)) setListings(d.listings)
        else if (Array.isArray(d)) setListings(d)
      } catch {}
    })()
  }, [listingId])
  const [generating, setGenerating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [design, setDesign] = useState<{ id: string; size: string; width: number; height: number; layers: any[]; createdAt?: string } | null>(null)
  const [editing, setEditing] = useState(false)

  const handleLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file || !user?.id) return
    setError(null)
    const { data, error: err } = await uploadImage(file, user.id)
    if (err || !data) {
      setError(err?.message || 'Failed to upload logo')
      return
    }
    setLogoUrl(data.url)
    setLogoPreview(data.url)
  }

  const generate = async () => {
    setGenerating(true)
    setError(null)
    try {
      const effectiveListingId = listingId || (selectedListingId && selectedListingId !== 'general' ? selectedListingId : undefined)
    const res = await fetch('/api/poster/generate', {
        method: 'POST',
        headers: await getAuthHeaders(),
        body: JSON.stringify({ listingId: effectiveListingId, size, logoUrl, style, heading, subtext, contact }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to generate poster')
      setDesign(data.design)
      onCreated?.(data.design)
    } catch (e: any) {
      setError(e?.message || 'Failed to generate poster')
    } finally {
      setGenerating(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl w-full max-w-4xl max-h-[90vh] overflow-y-auto">
        <div className="p-6">
          <div className="flex items-center justify-between mb-1">
            <h2 className="text-xl font-bold">Create poster</h2>
            <Button variant="ghost" size="sm" onClick={onClose}>
              Close
            </Button>
          </div>
          {listingTitle && <p className="text-sm text-gray-500 mb-4">{listingTitle}</p>}

          {design ? (
            editing ? (
              <PosterEditor
                design={{
                  id: design.id,
                  size: design.size,
                  width: design.width,
                  height: design.height,
                  layers: design.layers,
                }}
                onClose={() => {
                  setEditing(false)
                  onClose()
                }}
                onSaved={(d) => setDesign({ ...design, layers: d.layers })}
              />
            ) : (
              <div>
                <PosterPreview
                  design={{
                    width: design.width,
                    height: design.height,
                    background:
                      (design.layers as any[]).find(
                        (l) =>
                          l.type === 'rectangle' &&
                          Math.abs((l.x ?? 0)) < 1 &&
                          Math.abs((l.y ?? 0)) < 1 &&
                          Math.abs((l.w ?? 0) - design.width) < 1 &&
                          Math.abs((l.h ?? 0) - design.height) < 1
                      )?.color ?? '#ffffff',
                    layers: design.layers,
                  }}
                />
                <div className="flex gap-3 mt-4 justify-end flex-wrap">
                  <Button onClick={() => setEditing(true)}>Edit in full editor</Button>
                  <Button
                    variant="outline"
                    onClick={() => {
                      setDesign(null)
                      setEditing(false)
                    }}
                  >
                    Try another design
                  </Button>
                  <Button onClick={onClose}>Done</Button>
                </div>
              </div>
            )
          ) : (
            <div className="grid md:grid-cols-2 gap-6">
              <div className="space-y-4">
                {!listingId && (
                  <Select
                    label="Listing"
                    value={selectedListingId}
                    onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setSelectedListingId(e.target.value)}
                    options={[{ value: 'general', label: 'General poster (no listing)' }, ...listings.map((l: any) => ({ value: l.id, label: l.title || l.address || l.id }))]}
                  />
                )}
                <Select
                  label="Poster size"
                  value={size}
                  onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setSize(e.target.value)}
                  options={POSTER_SIZES.map((s) => ({ value: s.value, label: `${s.label} — ${s.hint}` }))}
                />
                <div>
                  <label className="block text-sm font-medium mb-1">Logo (optional)</label>
                  <input type="file" accept="image/*" onChange={handleLogo} className="block w-full text-sm" />
                  {logoPreview && (
                    <div className="mt-2 flex items-center gap-2">
                      <img src={logoPreview} alt="logo" className="h-12 object-contain border rounded" />
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setLogoUrl(null)
                          setLogoPreview(null)
                        }}
                      >
                        Remove
                      </Button>
                    </div>
                  )}
                </div>
                <Textarea
                  label="Style request (optional)"
                  value={style}
                  onChange={(e) => setStyle(e.target.value)}
                  placeholder="e.g. modern, warm, luxury"
                  rows={3}
                />
                <Input label="Heading (optional)" value={heading} onChange={(e) => setHeading(e.target.value)} placeholder="e.g. Merry Christmas" />
                <Input label="Subtext (optional)" value={subtext} onChange={(e) => setSubtext(e.target.value)} placeholder="e.g. Wishing you a joyful season" />
                <Input label="Contact (optional)" value={contact} onChange={(e) => setContact(e.target.value)} placeholder="Phone / email / website" />
              </div>
              <div className="flex flex-col items-center justify-center">
                <p className="text-sm text-gray-500 mb-3 text-center">
                  The AI will design an original poster using your listing details and photos.
                  <br />
                  5 credits per design.
                </p>
                <Button onClick={generate} loading={generating} className="w-full">
                  {generating ? 'Designing…' : 'Generate poster (5 credits)'}
                </Button>
                {error && <p className="text-sm text-red-600 mt-3 text-center">{error}</p>}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}