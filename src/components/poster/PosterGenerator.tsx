// Poster generator wizard: photos, agent profile, style, details, then generate.
'use client'

import React, { useEffect, useRef, useState } from 'react'
import { useAuth } from '@/lib/auth-context'
import { supabase, uploadImage } from '@/lib/supabase'
import { POSTER_SIZES, type PosterDesign, type PosterLayer } from '@/lib/poster/types'
import { StyleSelector } from '@/components/templates/StyleSelector'
import { POSTER_TEMPLATES, POSTER_TEMPLATE_CATEGORIES, getTemplate, type PosterTemplate, type PosterTemplateCategory } from '@/lib/poster/templates'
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
          letterSpacing: (layer as any).letterSpacing,
          lineHeight: (layer as any).lineHeight ?? 1.1,
          background: (layer as any).gradient ?? 'transparent',
          borderRadius: (layer as any).borderRadius ?? 0,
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
    return <img src={layer.url} alt="" style={{ ...base, objectFit: layer.objectFit ?? 'cover' }} />
  }

  if (layer.type === 'rectangle') {
    return <div style={{ ...base, background: (layer as any).gradient ?? layer.color, borderRadius: (layer as any).borderRadius ?? 0 }} />
  }

  if (layer.type === 'circle') {
    return <div style={{ ...base, background: (layer as any).gradient ?? layer.color, borderRadius: (layer as any).borderRadius ?? '50%' }} />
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

const LAYOUT_STYLES = [
  { id: 'hero', label: 'Hero Focus', description: 'Large hero image with overlays' },
  { id: 'modern', label: 'Modern Grid', description: 'Clean grid-based layout' },
  { id: 'split', label: 'Split Layout', description: 'Two-column split design' },
  { id: 'minimal', label: 'Minimalist', description: 'Simple and elegant' },
  { id: 'classic', label: 'Classic Flyer', description: 'Traditional property flyer' },
  { id: 'vertical', label: 'Vertical Stack', description: 'Top-to-bottom content flow' },
  { id: 'magazine', label: 'Magazine Style', description: 'Editorial layout with featured image' },
  { id: 'brochure', label: 'Modern Brochure', description: 'Tri-fold brochure inspiration' },
]

const HEADER_OPTIONS = ['Just Listed', 'New Listing', 'Price Reduced', 'Open House', 'Sold', 'Featured Property', 'Exclusive Listing', 'Best Value', 'Luxury Living', 'Dream Home']

const PROPERTY_TYPES = ['House', 'Apartment', 'Townhouse', 'Villa', 'Penthouse', 'Studio', 'Condo', 'Estate']

type Details = {
  header: string
  price: string
  location: string
  propertyType: string
  bedrooms: string
  bathrooms: string
  squareMeters: string
  keyFeatures: string
  subtext: string
  contact: string
}

const EMPTY_DETAILS: Details = {
  header: '',
  price: '',
  location: '',
  propertyType: '',
  bedrooms: '',
  bathrooms: '',
  squareMeters: '',
  keyFeatures: '',
  subtext: '',
  contact: '',
}

type Step = 'template' | 'photos' | 'agent' | 'style' | 'details' | 'review'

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
  const [step, setStep] = useState<Step>('template')
  const [templateId, setTemplateId] = useState('custom')
  const [category, setCategory] = useState<PosterTemplateCategory>('holiday')
  const [size, setSize] = useState<string>('1080x1350')
  const [listing, setListing] = useState<any>(null)
  const [availablePhotos, setAvailablePhotos] = useState<string[]>([])
  const [selectedPhotos, setSelectedPhotos] = useState<string[]>([])
  const [photoCount, setPhotoCount] = useState(1)
  const [logoUrl, setLogoUrl] = useState<string | null>(null)
  const [logoPreview, setLogoPreview] = useState<string | null>(null)
  const [palette, setPalette] = useState<string[]>(['#ff1200', '#0043ff', '#f7f5ee'])
  const [fontFamily, setFontFamily] = useState('Inter, sans-serif')
  const [fontWeight, setFontWeight] = useState('bold')
  const [includeIcons, setIncludeIcons] = useState(true)
  const [layoutStyle, setLayoutStyle] = useState('hero')
  const [details, setDetails] = useState<Details>(EMPTY_DETAILS)
  const [includeAgent, setIncludeAgent] = useState(false)
  const [agentName, setAgentName] = useState('')
  const [agentEmail, setAgentEmail] = useState('')
  const [agentPhone, setAgentPhone] = useState('')

  const [generating, setGenerating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [design, setDesign] = useState<{ id: string; size: string; width: number; height: number; layers: any[]; createdAt?: string } | null>(null)
  const [editing, setEditing] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!listingId) return
    let cancelled = false
    ;(async () => {
      try {
        const { data: listingData } = await supabase.from('crm_listings').select('*').eq('id', listingId).single()
        if (cancelled || !listingData) return
        setListing(listingData)
        setDetails((prev) => ({
          ...prev,
          header: 'Just Listed',
          price: listingData.price ? `R ${new Intl.NumberFormat('en-ZA').format(Number(listingData.price))}` : '',
          location: [listingData.address, listingData.city, listingData.state, listingData.zip_code].filter(Boolean).join(', '),
          bedrooms: listingData.bedrooms != null ? String(listingData.bedrooms) : '',
          bathrooms: listingData.bathrooms != null ? String(listingData.bathrooms) : '',
          squareMeters: listingData.sqft != null ? `${listingData.sqft} sqft` : '',
          keyFeatures: listingData.notes || '',
        }))
        const { data: photos } = await supabase
          .from('media_items')
          .select('url')
          .eq('listing_id', listingId)
          .eq('type', 'image')
          .order('created_at', { ascending: true })
          .limit(8)
        const urls = (photos || []).map((p: any) => p.url).filter((u: string) => typeof u === 'string' && u)
        if (cancelled) return
        setAvailablePhotos(urls)
        setSelectedPhotos(urls.slice(0, 1))
        setPhotoCount(1)
      } catch {
        // ignore
      }
    })()
    return () => {
      cancelled = true
    }
  }, [listingId])

  const updateDetail = <K extends keyof Details>(key: K, value: string) => setDetails((prev) => ({ ...prev, [key]: value }))

  const selectTemplate = (t: PosterTemplate) => {
    setTemplateId(t.id)
    if (t.defaultSize) setSize(t.defaultSize)
  }

  const togglePhoto = (url: string) => {
    setSelectedPhotos((prev) => {
      if (prev.includes(url)) return prev.filter((u) => u !== url)
      return [...prev, url].slice(-Math.max(1, photoCount))
    })
  }

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || [])
    if (!files.length || !user?.id) return
    const urls: string[] = []
    for (const file of files) {
      const { data, error } = await uploadImage(file, user.id)
      if (!error && data) urls.push(data.url)
    }
    setSelectedPhotos((prev) => [...prev, ...urls].slice(-Math.max(1, photoCount)))
    e.target.value = ''
  }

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
      const res = await fetch('/api/poster/generate', {
        method: 'POST',
        headers: await getAuthHeaders(),
        body: JSON.stringify({
          listingId: listingId || undefined,
          templateId,
          size,
          logoUrl,
          photoUrls: selectedPhotos,
          photoCount,
          details: {
            ...details,
            agent: includeAgent ? { name: agentName, email: agentEmail, phone: agentPhone } : null,
          },
          palette,
          fontFamily,
          fontWeight,
          layoutStyle,
          includeIcons,
        }),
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

  const steps: { key: Step; label: string }[] = [
    { key: 'template', label: 'Template' },
    { key: 'photos', label: 'Photos' },
    { key: 'agent', label: 'Agent' },
    { key: 'style', label: 'Style' },
    { key: 'details', label: 'Details' },
    { key: 'review', label: 'Review' },
  ]
  const stepIndex = steps.findIndex((s) => s.key === step)

  const canContinue =
    step === 'template'
      ? true
      : step === 'photos'
      ? listingId
        ? selectedPhotos.length > 0 || availablePhotos.length === 0
        : true
      : step === 'agent'
        ? true
        : step === 'style'
          ? true
          : step === 'details'
            ? true
            : true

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
                    Create another
                  </Button>
                  <Button onClick={onClose}>Done</Button>
                </div>
              </div>
            )
          ) : (
            <>
              <div className="flex items-center gap-2 mb-6 mt-4">
                {steps.map((s, i) => (
                  <React.Fragment key={s.key}>
                    <div className="flex items-center gap-2">
                      <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-medium ${i <= stepIndex ? 'bg-blue-600 text-white' : 'bg-gray-200 text-gray-500'}`}>
                        {i + 1}
                      </div>
                      <span className={`text-sm hidden sm:block ${i <= stepIndex ? 'text-gray-900' : 'text-gray-500'}`}>{s.label}</span>
                    </div>
                    {i < steps.length - 1 && <div className={`flex-1 h-0.5 mx-2 ${i < stepIndex ? 'bg-blue-600' : 'bg-gray-200'}`} />}
                  </React.Fragment>
                ))}
              </div>

              {step === 'template' && (
                <div className="space-y-4">
                  <div className="flex gap-2 flex-wrap">
                    {POSTER_TEMPLATE_CATEGORIES.map((c) => (
                      <button
                        key={c.value}
                        onClick={() => setCategory(c.value)}
                        className={`px-4 py-2 rounded-full text-sm font-medium ${category === c.value ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
                      >
                        {c.label}
                      </button>
                    ))}
                  </div>
                  <div className="grid sm:grid-cols-2 gap-3">
                    {POSTER_TEMPLATES.filter((t) => t.category === category).map((t) => (
                      <button
                        key={t.id}
                        onClick={() => selectTemplate(t)}
                        className={`p-4 rounded-xl border-2 text-left ${templateId === t.id ? 'border-blue-500 bg-blue-50' : 'border-gray-200 hover:border-gray-300'}`}
                      >
                        <p className="font-semibold text-gray-900">{t.name}</p>
                        <p className="text-xs text-gray-500 mt-1">{t.description}</p>
                      </button>
                    ))}
                  </div>
                  <p className="text-xs text-gray-500">
                    Templates set the theme and mood; the AI designs the layout from scratch using your photos and details.
                  </p>
                </div>
              )}

              {step === 'photos' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    {[1, 2, 3, 4, 5, 6].map((num) => (
                      <button
                        key={num}
                        onClick={() => {
                          setPhotoCount(num)
                          setSelectedPhotos((prev) => prev.slice(-num))
                        }}
                        className={`p-4 rounded-lg border-2 text-center ${photoCount === num ? 'border-blue-500 bg-blue-50' : 'border-gray-200 hover:border-gray-300'}`}
                      >
                        <span className="text-2xl font-bold text-gray-900">{num}</span>
                        <span className="block text-xs text-gray-500 mt-1">{num === 1 ? 'Photo' : 'Photos'}</span>
                      </button>
                    ))}
                  </div>

                  <div>
                    <label className="block text-sm font-medium mb-2">Photos</label>
                    {availablePhotos.length > 0 ? (
                      <div className="grid grid-cols-3 md:grid-cols-4 gap-3">
                        {availablePhotos.map((url) => {
                          const selected = selectedPhotos.includes(url)
                          return (
                            <button
                              key={url}
                              onClick={() => togglePhoto(url)}
                              className={`relative aspect-video rounded-lg overflow-hidden border-2 ${selected ? 'border-blue-500' : 'border-gray-200'}`}
                            >
                              <img src={url} alt="" className="w-full h-full object-cover" />
                              {selected && <div className="absolute inset-0 bg-blue-500/20 flex items-center justify-center text-white text-xl">✓</div>}
                            </button>
                          )
                        })}
                      </div>
                    ) : (
                      <label className="border-2 border-dashed border-gray-300 rounded-lg p-8 flex flex-col items-center justify-center cursor-pointer hover:border-blue-400">
                        <span className="text-sm text-gray-600">Click to upload photos</span>
                        <input ref={fileInputRef} type="file" accept="image/*" multiple onChange={handlePhotoUpload} className="hidden" />
                      </label>
                    )}
                    <p className="text-xs text-gray-500 mt-2">{selectedPhotos.length} of {photoCount} selected</p>
                  </div>

                  <div>
                    <label className="block text-sm font-medium mb-1">Logo (optional)</label>
                    <input type="file" accept="image/*" onChange={handleLogo} className="block w-full text-sm" />
                    {logoPreview && (
                      <div className="mt-2 flex items-center gap-2">
                        <img src={logoPreview} alt="logo" className="h-12 object-contain border rounded" />
                        <Button size="sm" variant="ghost" onClick={() => { setLogoUrl(null); setLogoPreview(null) }}>Remove</Button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {step === 'agent' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <button onClick={() => setIncludeAgent(true)} className={`p-6 rounded-lg border-2 text-center ${includeAgent ? 'border-green-500 bg-green-50' : 'border-gray-200'}`}>
                      <span className="text-4xl block mb-3">✅</span>
                      <span className="font-semibold">Yes, include my profile</span>
                    </button>
                    <button onClick={() => setIncludeAgent(false)} className={`p-6 rounded-lg border-2 text-center ${!includeAgent ? 'border-gray-400 bg-gray-50' : 'border-gray-200'}`}>
                      <span className="text-4xl block mb-3">❌</span>
                      <span className="font-semibold">No, skip</span>
                    </button>
                  </div>
                  {includeAgent && (
                    <div className="grid md:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-sm font-medium mb-1">Name</label>
                        <Input value={agentName} onChange={(e) => setAgentName(e.target.value)} placeholder="e.g., John Smith" />
                      </div>
                      <div>
                        <label className="block text-sm font-medium mb-1">Email</label>
                        <Input type="email" value={agentEmail} onChange={(e) => setAgentEmail(e.target.value)} placeholder="john@agency.com" />
                      </div>
                      <div>
                        <label className="block text-sm font-medium mb-1">Phone</label>
                        <Input type="tel" value={agentPhone} onChange={(e) => setAgentPhone(e.target.value)} placeholder="+27 82 123 4567" />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {step === 'style' && (
                <div className="space-y-6">
                  <Select
                    label="Poster size"
                    value={size}
                    onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setSize(e.target.value)}
                    options={POSTER_SIZES.map((s) => ({ value: s.value, label: `${s.label} — ${s.hint}` }))}
                  />
                  <StyleSelector
                    selectedColors={palette}
                    onSelectColors={setPalette}
                    selectedFontFamily={fontFamily}
                    onSelectFontFamily={(f: string) => setFontFamily(f === 'serif' ? 'Playfair Display, serif' : f === 'monospace' ? 'Oswald, sans-serif' : 'Inter, sans-serif')}
                    selectedFontWeight={fontWeight}
                    onSelectFontWeight={setFontWeight}
                    includeIcons={includeIcons}
                    onIncludeIcons={setIncludeIcons}
                  />
                  <div>
                    <label className="block text-sm font-medium mb-2">Layout style</label>
                    <div className="grid grid-cols-2 gap-3">
                      {LAYOUT_STYLES.map((layout) => (
                        <button
                          key={layout.id}
                          onClick={() => setLayoutStyle(layout.id)}
                          className={`p-3 rounded-lg border-2 text-left ${layoutStyle === layout.id ? 'border-blue-500 bg-blue-50' : 'border-gray-200 hover:border-gray-300'}`}
                        >
                          <p className="font-medium text-sm">{layout.label}</p>
                          <p className="text-xs text-gray-500">{layout.description}</p>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {step === 'details' && (
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium mb-1">Header</label>
                    <Input value={details.header} onChange={(e) => updateDetail('header', e.target.value)} placeholder="e.g., Just Listed" />
                    <div className="mt-2 flex flex-wrap gap-2">
                      {HEADER_OPTIONS.map((option) => (
                        <button
                          key={option}
                          onClick={() => updateDetail('header', option)}
                          className={`px-3 py-1 rounded-full text-sm ${details.header === option ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
                        >
                          {option}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-sm font-medium mb-1">Price</label>
                      <Input value={details.price} onChange={(e) => updateDetail('price', e.target.value)} placeholder="R 2,950,000" />
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1">Location</label>
                      <Input value={details.location} onChange={(e) => updateDetail('location', e.target.value)} placeholder="Sandton, Johannesburg" />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-sm font-medium mb-1">Property type</label>
                      <select className="w-full border rounded p-2 text-sm" value={details.propertyType} onChange={(e) => updateDetail('propertyType', e.target.value)}>
                        <option value="">Select type...</option>
                        {PROPERTY_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1">Bedrooms</label>
                      <Input value={details.bedrooms} onChange={(e) => updateDetail('bedrooms', e.target.value)} placeholder="3" />
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1">Bathrooms</label>
                      <Input value={details.bathrooms} onChange={(e) => updateDetail('bathrooms', e.target.value)} placeholder="2" />
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1">Area</label>
                      <Input value={details.squareMeters} onChange={(e) => updateDetail('squareMeters', e.target.value)} placeholder="250 m²" />
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1">Key features</label>
                    <Textarea value={details.keyFeatures} onChange={(e) => updateDetail('keyFeatures', e.target.value)} placeholder="One feature per line" rows={3} />
                  </div>
                  {!listingId && (
                    <div>
                      <label className="block text-sm font-medium mb-1">Subtext</label>
                      <Input value={details.subtext} onChange={(e) => updateDetail('subtext', e.target.value)} placeholder="Short supporting line" />
                    </div>
                  )}
                  <div>
                    <label className="block text-sm font-medium mb-1">Contact</label>
                    <Input value={details.contact} onChange={(e) => updateDetail('contact', e.target.value)} placeholder="Phone / email / website" />
                  </div>
                </div>
              )}

              {step === 'review' && (
                <div className="space-y-3 text-sm">
                  <p><span className="font-medium">Listing:</span> {listing ? `${listing.address}${listing.city ? ', ' + listing.city : ''}` : 'General poster'}</p>
                  <p><span className="font-medium">Size:</span> {size}</p>
                  <p><span className="font-medium">Photos:</span> {selectedPhotos.length}</p>
                  <p><span className="font-medium">Layout:</span> {LAYOUT_STYLES.find((l) => l.id === layoutStyle)?.label}</p>
                  <p><span className="font-medium">Style:</span> {fontFamily} · {fontWeight}</p>
                  <p><span className="font-medium">Agent:</span> {includeAgent ? 'Included' : 'Not included'}</p>
                  <p className="text-gray-500">5 credits per design.</p>
                </div>
              )}

              {error && <p className="text-sm text-red-600 mt-3">{error}</p>}

              <div className="flex justify-between gap-3 mt-6 sticky bottom-0 bg-white pt-4 border-t">
                <Button variant="ghost" onClick={() => setStep(stepIndex > 0 ? steps[stepIndex - 1].key : 'review')} disabled={stepIndex === 0}>
                  Back
                </Button>
                {step !== 'review' ? (
                  <Button onClick={() => setStep(steps[stepIndex + 1].key)} disabled={!canContinue}>
                    Continue
                  </Button>
                ) : (
                  <Button onClick={generate} loading={generating}>
                    {generating ? 'Designing…' : 'Generate poster (5 credits)'}
                  </Button>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}