// Poster generator wizard: mirrors the AI template wizard flow and styling.
'use client'

import React, { useEffect, useRef, useState } from 'react'
import { useAuth } from '@/lib/auth-context'
import { supabase, uploadImage } from '@/lib/supabase'
import { POSTER_SIZES, type PosterDesign, type PosterLayer } from '@/lib/poster/types'
import { StyleSelector } from '@/components/templates/StyleSelector'
import { ProfessionalTemplateWizard } from '@/components/templates/ProfessionalTemplateWizard'
import { InfographicWizard } from '@/components/templates/InfographicWizard'
import { HolidayPromoWizard } from '@/components/templates/HolidayPromoWizard'
import { TestimonialWizard } from '@/components/templates/TestimonialWizard'
import { AgentShowcaseWizard } from '@/components/templates/AgentShowcaseWizard'
import { POSTER_TEMPLATES, POSTER_TEMPLATE_TYPES, type PosterTemplate, type PosterTemplateType } from '@/lib/poster/templates'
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
  quote: string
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
  quote: '',
  subtext: '',
  contact: '',
}

type Step = 'frames' | 'upload' | 'agent' | 'style' | 'details'

function CustomPosterWizard({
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
  const [step, setStep] = useState<Step>('frames')
  const [templateId, setTemplateId] = useState('custom')
  const [templateType, setTemplateType] = useState<PosterTemplateType>('professional')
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
  const [isUploading, setIsUploading] = useState(false)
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
    setIsUploading(true)
    try {
      const urls: string[] = []
      for (const file of files) {
        const { data, error } = await uploadImage(file, user.id)
        if (!error && data) urls.push(data.url)
      }
      setSelectedPhotos((prev) => [...prev, ...urls].slice(-Math.max(1, photoCount)))
    } finally {
      setIsUploading(false)
      e.target.value = ''
    }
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
    { key: 'frames', label: 'Photo Frames' },
    { key: 'upload', label: 'Upload Photos' },
    { key: 'agent', label: 'Agent Profile' },
    { key: 'style', label: 'Style' },
    { key: 'details', label: 'Property Details' },
  ]
  const stepIndex = steps.findIndex((s) => s.key === step)
  const needsMorePhotos = !listingId && selectedPhotos.length < photoCount
  const detailsComplete =
    !!details.header.trim() &&
    (!listingId ||
      [details.price, details.location, details.propertyType, details.bedrooms, details.bathrooms, details.squareMeters, details.keyFeatures].every((v) => v.trim()))

  const canContinue =
    step === 'frames'
      ? true
      : step === 'upload'
        ? listingId
          ? selectedPhotos.length > 0
          : !needsMorePhotos
        : true

  const stepContent = () => {
    if (step === 'frames') {
      return (
        <div>
          <div className="text-center mb-6">
            <div className="w-16 h-16 mx-auto bg-gradient-to-br from-blue-500 to-purple-600 rounded-2xl flex items-center justify-center mb-4">
              <span className="text-3xl">🖼️</span>
            </div>
            <h3 className="text-lg font-semibold text-gray-900 mb-2">How many photo frames do you want?</h3>
            <p className="text-gray-500">Select the number of property photos to display in your poster</p>
          </div>

          <div className="grid grid-cols-3 gap-3 mb-6">
            {[1, 2, 3, 4, 5, 6].map((num) => (
              <button
                key={num}
                onClick={() => {
                  setPhotoCount(num)
                  setSelectedPhotos((prev) => prev.slice(-num))
                }}
                className={`p-4 rounded-lg border-2 text-center transition-all ${photoCount === num ? 'border-blue-500 bg-blue-50' : 'border-gray-200 hover:border-gray-300'}`}
              >
                <span className="text-2xl font-bold text-gray-900">{num}</span>
                <span className="block text-xs text-gray-500 mt-1">{num === 1 ? 'Frame' : 'Frames'}</span>
              </button>
            ))}
          </div>

          <div className="bg-gray-100 rounded-lg p-4">
            <p className="text-sm font-medium text-gray-700 mb-3 text-center">Your poster will look like:</p>
            <div
              className="grid gap-2"
              style={{ gridTemplateColumns: photoCount <= 2 ? 'repeat(2, 1fr)' : photoCount <= 4 ? 'repeat(2, 1fr)' : 'repeat(3, 1fr)' }}
            >
              {Array.from({ length: photoCount }).map((_, i) => (
                <div key={i} className="aspect-video bg-gray-300 rounded-lg flex items-center justify-center">
                  <svg className="w-8 h-8 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 2 0 002 2z" />
                  </svg>
                </div>
              ))}
            </div>
          </div>
        </div>
      )
    }

    if (step === 'upload') {
      return (
        <div>
          <div className="text-center mb-6">
            <div className="w-16 h-16 mx-auto bg-gradient-to-br from-orange-500 to-red-600 rounded-2xl flex items-center justify-center mb-4">
              <span className="text-3xl">📸</span>
            </div>
            <h3 className="text-lg font-semibold text-gray-900 mb-2">
              {listingId ? `Choose ${photoCount} Photo${photoCount > 1 ? 's' : ''}` : `Upload ${photoCount} Photo${photoCount > 1 ? 's' : ''}`}
            </h3>
            <p className="text-gray-500">{listingId ? 'Select the listing photos to use on your poster' : 'Upload the property photos for your poster'}</p>
          </div>

          <div className="grid grid-cols-3 gap-3 mb-6">
            {selectedPhotos.map((img, index) => (
              <div key={img} className="relative group aspect-video bg-gray-100 rounded-lg overflow-hidden">
                <img src={img} alt={`Upload ${index + 1}`} className="w-full h-full object-cover" />
                <button
                  onClick={() => setSelectedPhotos((prev) => prev.filter((u) => u !== img))}
                  className="absolute top-1 right-1 p-1 bg-red-500 text-white rounded-full opacity-0 group-hover:opacity-100 transition-opacity"
                >
                  <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            ))}

            {selectedPhotos.length < Math.max(photoCount, availablePhotos.length) && (
              <label className="border-2 border-dashed border-gray-300 rounded-lg p-4 flex flex-col items-center justify-center aspect-video cursor-pointer hover:border-orange-500 transition-colors">
                {isUploading ? (
                  <svg className="animate-spin h-6 w-6 text-orange-500" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                  </svg>
                ) : (
                  <>
                    <svg className="w-8 h-8 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                    </svg>
                    <span className="text-xs text-gray-500 mt-2">Add Photo</span>
                  </>
                )}
                <input ref={fileInputRef} type="file" accept="image/*" multiple onChange={handlePhotoUpload} className="hidden" />
              </label>
            )}
          </div>

          {listingId && availablePhotos.length > 0 && (
            <div className="grid grid-cols-3 md:grid-cols-4 gap-3 mb-6">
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
          )}

          <div className="bg-gray-100 rounded-lg p-4">
            <div className="flex justify-between text-sm mb-2">
              <span className="text-gray-600">{selectedPhotos.length} of {photoCount} photos selected</span>
              <span className="text-gray-500">{Math.round((selectedPhotos.length / Math.max(1, photoCount)) * 100)}%</span>
            </div>
            <div className="w-full bg-gray-200 rounded-full h-2">
              <div className="bg-orange-500 h-2 rounded-full transition-all" style={{ width: `${Math.min(100, (selectedPhotos.length / Math.max(1, photoCount)) * 100)}%` }} />
            </div>
          </div>

          {needsMorePhotos && (
            <p className="text-sm text-orange-600 mt-3 text-center">
              Please upload {photoCount - selectedPhotos.length} more photo{photoCount - selectedPhotos.length > 1 ? 's' : ''}
            </p>
          )}
        </div>
      )
    }

    if (step === 'agent') {
      return (
        <div>
          <div className="text-center mb-6">
            <div className="w-16 h-16 mx-auto bg-gradient-to-br from-green-500 to-teal-600 rounded-2xl flex items-center justify-center mb-4">
              <span className="text-3xl">👤</span>
            </div>
            <h3 className="text-lg font-semibold text-gray-900 mb-2">Do you want to include your agent profile?</h3>
            <p className="text-gray-500">Add your contact information to the poster</p>
          </div>

          <div className="grid grid-cols-2 gap-4 mb-6">
            <button onClick={() => setIncludeAgent(true)} className={`p-6 rounded-lg border-2 text-center transition-all ${includeAgent ? 'border-green-500 bg-green-50' : 'border-gray-200 hover:border-gray-300'}`}>
              <span className="text-4xl mb-3 block">✅</span>
              <span className="font-semibold text-gray-900">Yes, include my profile</span>
              <p className="text-sm text-gray-500 mt-2">Add your name, email, and phone</p>
            </button>
            <button onClick={() => setIncludeAgent(false)} className={`p-6 rounded-lg border-2 text-center transition-all ${!includeAgent ? 'border-gray-400 bg-gray-50' : 'border-gray-200 hover:border-gray-300'}`}>
              <span className="text-4xl mb-3 block">❌</span>
              <span className="font-semibold text-gray-900">No, skip this step</span>
              <p className="text-sm text-gray-500 mt-2">Create poster without agent info</p>
            </button>
          </div>

          {includeAgent && (
            <div className="grid md:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Name</label>
                <Input value={agentName} onChange={(e) => setAgentName(e.target.value)} placeholder="e.g., John Smith" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Email</label>
                <Input type="email" value={agentEmail} onChange={(e) => setAgentEmail(e.target.value)} placeholder="e.g., john@agency.com" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Phone</label>
                <Input type="tel" value={agentPhone} onChange={(e) => setAgentPhone(e.target.value)} placeholder="e.g., +27 82 123 4567" />
              </div>
            </div>
          )}
        </div>
      )
    }

    if (step === 'style') {
      return (
        <div>
          <div className="text-center mb-6">
            <div className="w-16 h-16 mx-auto bg-gradient-to-br from-pink-500 to-rose-600 rounded-2xl flex items-center justify-center mb-4">
              <span className="text-3xl">🎨</span>
            </div>
            <h3 className="text-lg font-semibold text-gray-900 mb-2">Choose Your Style</h3>
            <p className="text-gray-500">Pick a color scheme, typography, layout, and template</p>
          </div>

          <div className="space-y-6">
            <Select
              label="Poster size"
              value={size}
              onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setSize(e.target.value)}
              options={POSTER_SIZES.map((s) => ({ value: s.value, label: `${s.label} — ${s.hint}` }))}
            />

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Template</label>
              <div className="flex gap-2 flex-wrap mb-3">
                {POSTER_TEMPLATE_TYPES.map((t) => (
                  <button
                    key={t.value}
                    onClick={() => {
                      setTemplateType(t.value)
                      if (!POSTER_TEMPLATES.some((x) => x.id === templateId && x.type === t.value)) setTemplateId('custom')
                    }}
                    className={`px-3 py-1 rounded-full text-sm transition-colors ${templateType === t.value ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
                  >
                    {t.icon} {t.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-3">
                {POSTER_TEMPLATES.filter((t) => t.type === templateType).map((t) => (
                  <button
                    key={t.id}
                    onClick={() => selectTemplate(t)}
                    className={`p-3 rounded-lg border-2 text-left transition-all ${templateId === t.id ? 'border-blue-500 bg-blue-50' : 'border-gray-200 hover:border-gray-300'}`}
                  >
                    <p className="font-medium text-sm text-gray-900">{t.name}</p>
                    <p className="text-xs text-gray-500 mt-0.5">{t.description}</p>
                  </button>
                ))}
              </div>
            </div>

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
              <label className="block text-sm font-medium text-gray-700 mb-2">Layout Style</label>
              <div className="grid grid-cols-2 gap-3">
                {LAYOUT_STYLES.map((layout) => (
                  <button
                    key={layout.id}
                    onClick={() => setLayoutStyle(layout.id)}
                    className={`p-3 rounded-lg border-2 text-left transition-all ${layoutStyle === layout.id ? 'border-blue-500 bg-blue-50' : 'border-gray-200 hover:border-gray-300'}`}
                  >
                    <p className="font-medium text-sm text-gray-900">{layout.label}</p>
                    <p className="text-xs text-gray-500 mt-0.5">{layout.description}</p>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )
    }

    return (
      <div>
        <div className="text-center mb-6">
          <div className="w-16 h-16 mx-auto bg-gradient-to-br from-purple-500 to-pink-600 rounded-2xl flex items-center justify-center mb-4">
            <span className="text-3xl">🏠</span>
          </div>
          <h3 className="text-lg font-semibold text-gray-900 mb-2">Property Details</h3>
          <p className="text-gray-500">Add information to display on your poster</p>
        </div>

        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Header Text *</label>
            <Input placeholder="e.g., Just Listed!" value={details.header} onChange={(e) => updateDetail('header', e.target.value)} />
            <div className="mt-2 flex flex-wrap gap-2">
              {HEADER_OPTIONS.map((option) => (
                <button
                  key={option}
                  onClick={() => updateDetail('header', option)}
                  className={`px-3 py-1 rounded-full text-sm transition-colors ${details.header === option ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
                >
                  {option}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Price *</label>
              <Input placeholder="e.g., R2,950,000" value={details.price} onChange={(e) => updateDetail('price', e.target.value)} />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Location *</label>
              <Input placeholder="e.g., Sandton, Johannesburg" value={details.location} onChange={(e) => updateDetail('location', e.target.value)} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Property Type *</label>
              <select className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500" value={details.propertyType} onChange={(e) => updateDetail('propertyType', e.target.value)}>
                <option value="">Select type...</option>
                {PROPERTY_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Square Meters *</label>
              <Input placeholder="e.g., 250m²" value={details.squareMeters} onChange={(e) => updateDetail('squareMeters', e.target.value)} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Bedrooms *</label>
              <Input placeholder="e.g., 4" value={details.bedrooms} onChange={(e) => updateDetail('bedrooms', e.target.value)} />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Bathrooms *</label>
              <Input placeholder="e.g., 3" value={details.bathrooms} onChange={(e) => updateDetail('bathrooms', e.target.value)} />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Key Features *</label>
            <Textarea placeholder="Enter key features, one per line..." value={details.keyFeatures} onChange={(e) => updateDetail('keyFeatures', e.target.value)} rows={4} />
            <p className="text-xs text-gray-500 mt-1">Separate each feature with a new line</p>
          </div>

          {templateType === 'testimonial' && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Testimonial / Quote</label>
              <Textarea placeholder="Enter the client review or quote" value={details.quote} onChange={(e) => updateDetail('quote', e.target.value)} rows={3} />
            </div>
          )}

          {!listingId && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Subtext</label>
              <Input placeholder="Short supporting line" value={details.subtext} onChange={(e) => updateDetail('subtext', e.target.value)} />
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Contact</label>
            <Input placeholder="Phone / email / website" value={details.contact} onChange={(e) => updateDetail('contact', e.target.value)} />
          </div>
        </div>
      </div>
    )
  }

  if (generating) {
    return <ProgressOverlay />
  }

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto">
      <div className="fixed inset-0 bg-black/50 transition-opacity" onClick={onClose} />
      <div className="relative min-h-screen flex items-center justify-center p-4">
        <div className="relative bg-white rounded-xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
          <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-xl font-semibold text-gray-900">Create Poster</h2>
                <p className="text-sm text-gray-500 mt-1">Follow the steps to create your poster</p>
              </div>
              <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-lg transition-colors">
                <svg className="w-5 h-5 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="flex items-center gap-2">
              {steps.map((s, index) => (
                <React.Fragment key={s.key}>
                  <div className="flex items-center gap-2">
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium ${index <= stepIndex ? 'bg-blue-600 text-white' : 'bg-gray-200 text-gray-500'}`}>
                      {index + 1}
                    </div>
                    <span className={`text-sm ${index <= stepIndex ? 'text-gray-900' : 'text-gray-500'}`}>{s.label}</span>
                  </div>
                  {index < steps.length - 1 && (
                    <div className={`flex-1 h-0.5 mx-2 ${index < stepIndex ? 'bg-blue-600' : 'bg-gray-200'}`} />
                  )}
                </React.Fragment>
              ))}
            </div>
          </div>

          <div className="p-6">
            {design ? (
              editing ? (
                <PosterEditor
                  design={{ id: design.id, size: design.size, width: design.width, height: design.height, layers: design.layers }}
                  onClose={() => { setEditing(false); onClose() }}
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
                    <Button variant="outline" onClick={() => { setDesign(null); setEditing(false) }}>Create another</Button>
                    <Button onClick={onClose}>Done</Button>
                  </div>
                </div>
              )
            ) : (
              <>
                {stepContent()}
                {error && <p className="text-sm text-red-600 mt-3">{error}</p>}

                <div className="sticky bottom-0 bg-gray-50 border-t border-gray-200 px-6 py-4 -mx-6">
                  <div className="flex justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => setStep(steps[stepIndex - 1]?.key ?? 'details')}
                      disabled={stepIndex === 0}
                      className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      Back
                    </button>
                    {step === 'details' ? (
                      <button
                        type="button"
                        onClick={generate}
                        disabled={generating || !detailsComplete}
                        className="px-6 py-2 rounded-lg text-white font-medium transition-all bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                      >
                        {generating ? 'Designing…' : 'Generate Poster (5 credits)'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setStep(steps[stepIndex + 1].key)}
                        disabled={!canContinue}
                        className="px-6 py-2 rounded-lg text-white font-medium transition-all bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                      >
                        {step === 'upload' && needsMorePhotos ? `Upload ${photoCount - selectedPhotos.length} more` : 'Continue'}
                      </button>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
type AgentProfile = {
  name: string
  email: string
  phone: string
  agency?: string
  photoUrl?: string | null
  logoUrl?: string | null
}

const TYPE_CARDS: { value: PosterTemplateType; label: string; icon: string; description: string; ai: boolean }[] = [
  { value: 'professional', label: 'Professional', icon: '👔', description: 'Clean and corporate', ai: true },
  { value: 'infographic', label: 'Infographic', icon: '📊', description: 'Data-driven visuals', ai: true },
  { value: 'holiday', label: 'Holiday Promos', icon: '🎉', description: 'SA holiday posters', ai: true },
  { value: 'testimonial', label: 'Testimonials', icon: '💬', description: 'Client reviews & ratings', ai: true },
  { value: 'agent_showcase', label: 'Agent Showcase', icon: '🌟', description: 'Agent personal branding', ai: true },
  { value: 'custom', label: 'Custom', icon: '✨', description: 'Design your own', ai: false },
]

function PosterResult({
  design,
  onClose,
  onSaved,
  onRestart,
}: {
  design: any
  onClose: () => void
  onSaved: (design: any) => void
  onRestart: () => void
}) {
  const [editing, setEditing] = useState(false)
  if (editing) {
    return (
      <PosterEditor
        design={design}
        onClose={onClose}
        onSaved={(d) => onSaved(d)}
      />
    )
  }
  const background =
    (design.layers as any[]).find(
      (l) =>
        l.type === 'rectangle' &&
        Math.abs((l.x ?? 0)) < 1 &&
        Math.abs((l.y ?? 0)) < 1 &&
        Math.abs((l.w ?? 0) - design.width) < 1 &&
        Math.abs((l.h ?? 0) - design.height) < 1
    )?.color ?? '#ffffff'
  return (
    <div>
      <PosterPreview design={{ width: design.width, height: design.height, background, layers: design.layers }} />
      <div className="flex gap-3 mt-4 justify-end flex-wrap">
        <Button onClick={() => setEditing(true)}>Edit in full editor</Button>
        <Button variant="outline" onClick={onRestart}>Create another</Button>
        <Button onClick={onClose}>Done</Button>
      </div>
    </div>
  )
}

function ProgressOverlay() {
  const [progress, setProgress] = React.useState(5)
  const [status, setStatus] = React.useState('Preparing your request…')
  React.useEffect(() => {
    const messages = ['Designing your poster…', 'Reviewing the layout…', 'Refining details…', 'Saving your poster…']
    let i = 0
    const t = setInterval(() => {
      setProgress((p) => Math.min(95, p + Math.random() * 8 + 2))
      setStatus(messages[i % messages.length])
      i += 1
    }, 3000)
    return () => clearInterval(t)
  }, [])
  return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center">
      <div className="bg-white rounded-xl p-6 w-full max-w-md shadow-2xl">
        <h3 className="text-lg font-semibold text-gray-900 mb-1">Generating your poster</h3>
        <p className="text-sm text-gray-500 mb-4">{status}</p>
        <div className="w-full bg-gray-200 rounded-full h-2.5">
          <div className="bg-blue-600 h-2.5 rounded-full transition-all duration-500" style={{ width: `${progress}%` }} />
        </div>
        <p className="text-xs text-gray-400 mt-3">This can take up to a minute. Please don&apos;t close this window.</p>
      </div>
    </div>
  )
}

export default function PosterGenerator(props: {
  listingId?: string
  listingTitle?: string
  onClose: () => void
  onCreated?: (design: any) => void
}) {
  const { listingId, listingTitle, onClose, onCreated } = props
  const [view, setView] = useState<'types' | 'wizard' | 'custom'>('types')
  const [wizardType, setWizardType] = useState<PosterTemplateType | null>(null)
  const [agentProfile, setAgentProfile] = useState<AgentProfile | null>(null)
  const [design, setDesign] = useState<any>(null)
  const [generating, setGenerating] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    ;(async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession()
        if (!session?.access_token) return
        const res = await fetch('/api/agent-profile', { headers: { Authorization: `Bearer ${session.access_token}` } })
        const data = await res.json()
        if (data?.profile) {
          setAgentProfile({
            name: data.profile.name_surname || '',
            email: data.profile.email || '',
            phone: data.profile.phone || '',
            agency: data.profile.agency_brand || undefined,
            photoUrl: data.profile.photo_url || null,
            logoUrl: data.profile.logo_url || null,
          })
        }
      } catch {
        // ignore
      }
    })()
  }, [])

  const fetchListingPhotos = async (): Promise<string[]> => {
    if (!listingId) return []
    const { data } = await supabase
      .from('media_items')
      .select('url')
      .eq('listing_id', listingId)
      .eq('type', 'image')
      .order('created_at', { ascending: true })
      .limit(8)
    return (data || []).map((p: any) => p.url).filter((u: string) => typeof u === 'string' && u)
  }

  const generatePoster = async (payload: any) => {
    setGenerating(true)
    setError(null)
    try {
      const res = await fetch('/api/poster/generate', {
        method: 'POST',
        headers: await getAuthHeaders(),
        body: JSON.stringify(payload),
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

  const handleWizardComplete = (type: PosterTemplateType, data: any) => {
    setGenerating(true)
    const details: any = { ...EMPTY_DETAILS }
    if (data.propertyDetails) Object.assign(details, data.propertyDetails)
    if (data.holidayName) details.header = data.holidayName
    if (data.clientName) {
      details.header = data.clientName
      details.quote = data.quote || ''
    }
    if (data.tagline) details.header = data.customTagline || data.tagline
    if (type === 'testimonial') details.quote = data.quote || details.quote
    details.agent = data.includeAgent ? agentProfile : null

    const orientation = data.style?.orientation
    const size = orientation === 'landscape' || orientation === 'square' ? '1080x1080' : '1080x1350'
    const fontFamily = data.typography?.fontFamily === 'serif' ? 'Playfair Display, serif' : data.typography?.fontFamily === 'monospace' ? 'Oswald, sans-serif' : 'Inter, sans-serif'
    const fontWeight = data.typography?.fontWeight || 'bold'
    const layoutStyle = data.layout?.style || data.style?.visualStyle || 'hero'

    void (async () => {
      const photos = type === 'professional' && data.uploadedImages?.length ? data.uploadedImages : await fetchListingPhotos()
      await generatePoster({
        listingId: listingId || undefined,
        size,
        logoUrl: undefined,
        photoUrls: photos,
        photoCount: photos.length || 1,
        details,
        palette: data.selectedColors,
        fontFamily,
        fontWeight,
        layoutStyle,
        includeIcons: data.typography?.includeIcons ?? true,
        style: data.generatedPrompt || undefined,
      })
    })()
  }

  if (generating) {
    return <ProgressOverlay />
  }

  if (design) {
    return (
      <div className="fixed inset-0 z-50 overflow-y-auto">
        <div className="fixed inset-0 bg-black/50" onClick={onClose} />
        <div className="relative min-h-screen flex items-center justify-center p-4">
          <div className="relative bg-white rounded-xl shadow-2xl max-w-2xl w-full p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-semibold text-gray-900">Your poster is ready</h2>
              <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-lg">
                <svg className="w-5 h-5 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            {error && <p className="text-sm text-red-600 mb-3">{error}</p>}
            <PosterResult
              design={design}
              onClose={onClose}
              onSaved={(d) => setDesign(d)}
              onRestart={() => { setDesign(null); setView('types') }}
            />
          </div>
        </div>
      </div>
    )
  }

  if (view === 'wizard' && wizardType) {
    const common = {
      isOpen: true,
      onClose: () => { setView('types'); setWizardType(null) },
      agentProfile,
    }
    if (wizardType === 'professional') {
      return (
        <ProfessionalTemplateWizard
          {...common}
          hasAgentProfile={!!agentProfile?.name}
          onComplete={(d) => handleWizardComplete('professional', d)}
        />
      )
    }
    if (wizardType === 'infographic') {
      return <InfographicWizard {...common} onComplete={(d) => handleWizardComplete('infographic', d)} />
    }
    if (wizardType === 'holiday') {
      return <HolidayPromoWizard {...common} onComplete={(d) => handleWizardComplete('holiday', d)} />
    }
    if (wizardType === 'testimonial') {
      return <TestimonialWizard {...common} onComplete={(d) => handleWizardComplete('testimonial', d)} />
    }
    return <AgentShowcaseWizard {...common} onComplete={(d) => handleWizardComplete('agent_showcase', d)} />
  }

  if (view === 'custom') {
    return <CustomPosterWizard {...props} onCreated={(d) => setDesign(d)} />
  }

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto">
      <div className="fixed inset-0 bg-black/50" onClick={onClose} />
      <div className="relative min-h-screen flex items-center justify-center p-4">
        <div className="relative bg-white rounded-xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
          <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between">
            <div>
              <h2 className="text-xl font-semibold text-gray-900">Create Poster</h2>
              <p className="text-sm text-gray-500 mt-1">Choose a template type to get started</p>
            </div>
            <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-lg">
              <svg className="w-5 h-5 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
          <div className="p-6">
            {listingTitle && <p className="text-sm text-gray-500 mb-4">{listingTitle}</p>}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {TYPE_CARDS.map((type) => (
                <button
                  key={type.value}
                  onClick={() => {
                    if (type.value === 'custom') setView('custom')
                    else { setWizardType(type.value); setView('wizard') }
                  }}
                  className="p-4 rounded-lg border-2 text-center transition-all hover:border-gray-300"
                >
                  <span className="text-2xl">{type.icon}</span>
                  <p className="font-medium text-gray-900 mt-2 text-sm">{type.label}</p>
                  <p className="text-xs text-gray-500 mt-1">{type.description}</p>
                  {type.ai && <span className="inline-block mt-1 text-xs bg-purple-100 text-purple-700 px-2 py-0.5 rounded">✨ AI</span>}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
