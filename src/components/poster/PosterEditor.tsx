// Konva-based poster editor: move/resize/rotate/delete, edit text & colours,
// replace images, add shapes/logo, reorder, undo/redo, zoom, save, PNG/PDF export.
'use client'

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Stage, Layer, Rect, Circle, Line, Text, Image, Transformer } from 'react-konva'
import { useAuth } from '@/lib/auth-context'
import { uploadImage } from '@/lib/supabase'
import type { PosterLayer } from '@/lib/poster/types'
import { Button } from '@/components/ui/Button'

type EditableLayer = PosterLayer & { id: string }

type Design = {
  id: string
  size: string
  width: number
  height: number
  layers: PosterLayer[]
}

const svgToUrl = (svg: string) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
const uid = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `L${Math.random().toString(36).slice(2)}`

const cloneLayers = (layers: EditableLayer[]): EditableLayer[] => layers.map((l) => ({ ...l }))

const FONTS = ['Inter, sans-serif', 'Montserrat, sans-serif', 'Poppins, sans-serif', 'Playfair Display, serif', 'Oswald, sans-serif', 'Lato, sans-serif']

const loadFonts = () => {
  if (typeof document === 'undefined' || !document.fonts) return Promise.resolve()
  const families = FONTS.map((f) => `'${f.split(',')[0].trim()}'`)
  return Promise.allSettled(families.map((f) => document.fonts.load(`16px ${f}`))).then(() => undefined)
}

const gradientToImage = (gradient: string, w: number, h: number): string => {
  if (typeof document === 'undefined') return ''
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(w))
  c.height = Math.max(1, Math.round(h))
  const ctx = c.getContext('2d')
  if (!ctx) return ''
  const m = gradient.match(/linear-gradient\(([^)]*)\)/i)
  if (!m) return ''
  const stops = m[1].split(',').map((s) => s.trim()).filter(Boolean)
  const [angle, ...colors] = stops
  const grad = ctx.createLinearGradient(0, 0, 0, c.height)
  if (angle) {
    const deg = angle.match(/(-?\d+(?:\.\d+)?)deg/i)
    if (deg) {
      const rad = (Number(deg[1]) - 90) * (Math.PI / 180)
      grad.addColorStop(0, colors[0] ?? '#000')
      grad.addColorStop(1, colors[1] ?? colors[colors.length - 1] ?? '#fff')
      const x1 = 0
      const y1 = 0
      const x2 = Math.cos(rad) * c.width
      const y2 = Math.sin(rad) * c.height
      const g2 = ctx.createLinearGradient(x1, y1, x2, y2)
      colors.forEach((col, i) => g2.addColorStop(i / Math.max(1, colors.length - 1), col))
      return g2 ? '' : ''
    }
  }
  colors.forEach((col, i) => grad.addColorStop(i / Math.max(1, colors.length - 1), col))
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, c.width, c.height)
  return c.toDataURL('image/png')
}

function layerFromNode(layer: EditableLayer, node: any): EditableLayer {
  const common = {
    x: node.x?.() ?? layer.x,
    y: node.y?.() ?? layer.y,
    opacity: node.opacity?.() ?? layer.opacity ?? 1,
    rotation: node.rotation?.() ?? layer.rotation ?? 0,
  }
  switch (layer.type) {
    case 'text':
      return {
        ...layer,
        ...common,
        w: node.width?.() ?? layer.w,
        h: node.height?.() ?? layer.h,
        fontSize: node.fontSize?.() ?? layer.fontSize,
        fontFamily: node.fontFamily?.() ?? layer.fontFamily,
        fontWeight: node.fontWeight?.() ?? layer.fontWeight,
        color: node.fill?.() ?? layer.color,
        align: node.textAlign?.() ?? layer.align ?? 'left',
        valign: node.verticalAlign?.() ?? layer.valign ?? 'top',
      }
    case 'image':
      return { ...layer, ...common, w: node.width?.() ?? layer.w, h: node.height?.() ?? layer.h }
    case 'rectangle':
      return { ...layer, ...common, w: node.width?.() ?? layer.w, h: node.height?.() ?? layer.h, color: node.fill?.() ?? layer.color }
    case 'circle':
      return {
        ...layer,
        ...common,
        x: (node.x?.() ?? layer.x + layer.w / 2) - (node.radius?.() ?? layer.w / 2),
        y: (node.y?.() ?? layer.y + layer.h / 2) - (node.radius?.() ?? layer.h / 2),
        w: (node.radius?.() ?? layer.w / 2) * 2,
        h: (node.radius?.() ?? layer.h / 2) * 2,
        color: node.fill?.() ?? layer.color,
      }
    case 'line': {
      const p = node.points?.() ?? []
      const x1 = p[0] ?? layer.x
      const y1 = p[1] ?? layer.y
      const x2 = p[2] ?? layer.x + layer.w
      const y2 = p[3] ?? layer.y + layer.h
      return {
        ...layer,
        ...common,
        x: Math.min(x1, x2),
        y: Math.min(y1, y2),
        w: Math.abs(x2 - x1),
        h: Math.abs(y2 - y1),
        stroke: node.stroke?.() ?? layer.stroke ?? layer.color,
        strokeWidth: node.strokeWidth?.() ?? layer.strokeWidth ?? 4,
      }
    }
    case 'svg':
      return { ...layer, ...common, w: node.width?.() ?? layer.w, h: node.height?.() ?? layer.h }
    default:
      return layer
  }
}

export default function PosterEditor({
  design,
  onClose,
  onSaved,
}: {
  design: Design
  onClose: () => void
  onSaved: (design: Design) => void
}) {
  const { user } = useAuth()
  const width = design.width
  const height = design.height

  const [layers, setLayers] = useState<EditableLayer[]>(() =>
    design.layers.map((l, i) => ({ ...l, id: uid() || `L${i}` }))
  )
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [selectedNode, setSelectedNode] = useState<any>(null)
  const [images, setImages] = useState<Record<string, HTMLImageElement>>({})
  const [zoom, setZoom] = useState(1)
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState<string | null>(null)
  const [chatMessages, setChatMessages] = useState<{ role: 'user' | 'ai'; content: string }[]>([])
  const [chatInput, setChatInput] = useState('')
  const [chatSending, setChatSending] = useState(false)
  const [inlineEdit, setInlineEdit] = useState<{ layerId: string } | null>(null)
  const [inlineText, setInlineText] = useState('')
  const finishingRef = useRef(false)

  const layersRef = useRef(layers)
  layersRef.current = layers
  const past = useRef<EditableLayer[][]>([])
  const future = useRef<EditableLayer[][]>([])
  const [canUndo, setCanUndo] = useState(false)
  const [canRedo, setCanRedo] = useState(false)
  const stageRef = useRef<any>(null)
  const wrapRef = useRef<HTMLDivElement>(null)
  const [fitScale, setFitScale] = useState(1)

  const bump = useCallback(() => {
    setCanUndo(past.current.length > 0)
    setCanRedo(future.current.length > 0)
  }, [])

  const commit = useCallback(
    (next: EditableLayer[]) => {
      past.current.push(cloneLayers(layersRef.current))
      future.current = []
      layersRef.current = next
      setLayers(next)
      bump()
    },
    [bump]
  )

  const undo = useCallback(() => {
    const prev = past.current.pop()
    if (prev) {
      future.current.push(cloneLayers(layersRef.current))
      layersRef.current = prev
      setLayers(prev)
      bump()
    }
  }, [bump])

  const redo = useCallback(() => {
    const next = future.current.pop()
    if (next) {
      past.current.push(cloneLayers(layersRef.current))
      layersRef.current = next
      setLayers(next)
      bump()
    }
  }, [bump])

  // Fit-to-container scale
  useEffect(() => {
    const el = wrapRef.current
    if (!el) return
    const update = () => setFitScale(el.clientWidth / width)
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [width])

  // Preload images (and SVG-as-image) so Konva can render them
  useEffect(() => {
    let cancelled = false
    const urls = new Set<string>()
    layers.forEach((l) => {
      if (l.type === 'image') urls.add(l.url)
      else if (l.type === 'svg') urls.add(svgToUrl(l.svg))
    })
    const list = Array.from(urls)
    if (list.length === 0) return
    Promise.all(
      list.map(
        (url) =>
          new Promise<void>((resolve) => {
            const img = new window.Image()
            img.crossOrigin = 'anonymous'
            img.onload = () => {
              if (!cancelled) setImages((prev) => ({ ...prev, [url]: img }))
              resolve()
            }
            img.onerror = () => resolve()
            img.src = url
          })
      )
    ).then(() => undefined)
    return () => {
      cancelled = true
    }
    }, [layers])

  // Rasterise gradient shapes so they match the HTML preview
  const [gradientImages, setGradientImages] = useState<Record<string, string>>({})
  useEffect(() => {
    const next: Record<string, string> = {}
    layers.forEach((l) => {
      const gradient = (l as any).gradient
      if (gradient && l.type !== 'image' && l.type !== 'svg') next[l.id] = gradientToImage(gradient, l.w, l.h)
    })
    setGradientImages(next)
  }, [layers])

  // Load approved fonts before drawing/exporting
  useEffect(() => {
    loadFonts()
  }, [])

  const updateLayer = useCallback(
    (id: string, mutator: (layer: EditableLayer) => EditableLayer) => {
      commit(layersRef.current.map((l) => (l.id === id ? mutator(l) : l)))
    },
    [commit]
  )

  const handleNodeTransform = (id: string, node: any) => {
    updateLayer(id, (layer) => layerFromNode(layer, node))
  }

  const selectedLayer = useMemo(() => layers.find((l) => l.id === selectedId) ?? null, [layers, selectedId])

  const inlineLayer = inlineEdit ? layers.find((l) => l.id === inlineEdit.layerId) ?? null : null

  const deleteSelected = useCallback(() => {
    if (!selectedId) return
    commit(layersRef.current.filter((l) => l.id !== selectedId))
    setSelectedId(null)
    setSelectedNode(null)
  }, [commit, selectedId])

  const moveLayer = (dir: 1 | -1) => {
    if (!selectedId) return
    const next = cloneLayers(layersRef.current)
    const idx = next.findIndex((l) => l.id === selectedId)
    const target = idx + dir
    if (idx < 0 || target < 0 || target >= next.length) return
    ;[next[idx], next[target]] = [next[target], next[idx]]
    commit(next)
  }

  const addLayer = (layer: EditableLayer) => {
    commit([...layersRef.current, layer])
    setSelectedId(layer.id)
    setSelectedNode(null)
    setStatus(null)
  }

  const handleFileUpload = async (file: File | undefined | null): Promise<string | null> => {
    if (!file || !user?.id) return null
    const { data, error } = await uploadImage(file, user.id)
    if (error || !data) {
      setStatus(error?.message || 'Upload failed')
      return null
    }
    return data.url
  }

  const onAddText = () =>
    addLayer({
      id: uid(),
      type: 'text',
      text: 'Text',
      x: width / 2 - 120,
      y: height / 2 - 30,
      w: 240,
      h: 60,
      fontSize: 48,
      fontFamily: 'Inter, sans-serif',
      fontWeight: 'bold',
      color: '#111111',
      align: 'center',
      valign: 'middle',
      opacity: 1,
      rotation: 0,
    })

  const onAddShape = (kind: 'rectangle' | 'circle' | 'line') => {
    const base: any = {
      id: uid(),
      type: kind,
      x: width * 0.25,
      y: height * 0.35,
      w: width * 0.5,
      h: kind === 'line' ? 4 : height * 0.25,
      color: '#0ea5e9',
      opacity: 1,
      rotation: 0,
    }
    if (kind === 'line') {
      base.stroke = '#0ea5e9'
      base.strokeWidth = 6
    }
    addLayer(base as EditableLayer)
  }

  const onAddLogo = async () => {
    const input = document.getElementById('logo-upload') as HTMLInputElement | null
    input?.click()
  }

  const onLogoUploadChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const url = await handleFileUpload(e.target.files?.[0])
    if (url) {
      addLayer({
        id: uid(),
        type: 'image',
        url,
        x: width / 2 - width * 0.22,
        y: height * 0.12,
        w: width * 0.44,
        h: width * 0.44,
        objectFit: 'contain',
        opacity: 1,
        rotation: 0,
      })
    }
    e.target.value = ''
  }

  const onReplaceImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!selectedId) return
    const url = await handleFileUpload(e.target.files?.[0])
    if (url) updateLayer(selectedId, (l) => (l.type === 'image' ? { ...l, url } : l))
    e.target.value = ''
  }

  const downloadPng = () => {
    try {
      const stage = stageRef.current?.stage()
      if (!stage) return
      const dataUrl = stage.toDataURL({ pixelRatio: 2 })
      const a = document.createElement('a')
      a.href = dataUrl
      a.download = `poster-${design.size}.png`
      a.click()
      setStatus('PNG downloaded')
    } catch (e: any) {
      setStatus(e?.message || 'PNG export failed')
    }
  }

  const downloadPdf = async () => {
    try {
      const stage = stageRef.current?.stage()
      if (!stage) return
      const dataUrl = stage.toDataURL({ pixelRatio: 2 })
      const { jsPDF } = await import('jspdf')
      const orientation = width > height ? 'landscape' : 'portrait'
      const pdf = new jsPDF({ unit: 'px', format: [width, height], orientation })
      pdf.addImage(dataUrl, 'PNG', 0, 0, width, height)
      pdf.save(`poster-${design.size}.pdf`)
      setStatus('PDF downloaded')
    } catch (e: any) {
      setStatus(e?.message || 'PDF export failed')
    }
  }

  const getAuthHeaders = async (): Promise<Record<string, string>> => {
    const { supabase } = await import('@/lib/supabase')
    const { data: { session } } = await supabase.auth.getSession()
    return session?.access_token
      ? { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` }
      : { 'Content-Type': 'application/json' }
  }

  const save = async () => {
    setSaving(true)
    setStatus(null)
    try {
      const res = await fetch('/api/poster/save', {
        method: 'POST',
        headers: await getAuthHeaders(),
        body: JSON.stringify({
          designId: design.id,
          layers: layers.map(({ id, ...l }) => l),
          width,
          height,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to save')
      setStatus('Saved')
      onSaved({ ...design, layers: data.design.layers })
    } catch (e: any) {
      setStatus(e?.message || 'Failed to save')
    } finally {
      setSaving(false)
    }
  }

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        e.shiftKey ? redo() : undo()
      } else if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault()
        redo()
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedId) {
          e.preventDefault()
          deleteSelected()
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selectedId, undo, redo, deleteSelected])

  const applyAILayers = (newLayers: PosterLayer[]) => {
    const withIds = newLayers.map((l, i) => ({ ...l, id: uid() || `AI${i}` }) as EditableLayer)
    commit(withIds)
    setSelectedId(null)
    setSelectedNode(null)
    setStatus('AI updated the design — click Save to keep')
  }

  const sendChat = async (message: string, mode: 'chat' | 'fix' = 'chat') => {
    const text = message.trim()
    if (mode === 'chat' && !text) return
    if (chatSending) return
    setChatSending(true)
    setStatus(null)
    const userMsg = text || (mode === 'fix' ? 'Fix any layout or readability issues in this poster.' : '')
    setChatMessages((prev) => [...prev, { role: 'user', content: userMsg }])
    let posterUrl: string | null = null
    try {
      const stage = stageRef.current?.stage()
      if (stage) {
        const dataUrl = stage.toDataURL({ pixelRatio: 2 })
        const blob = await (await fetch(dataUrl)).blob()
        const file = new File([blob], 'poster-review.png', { type: 'image/png' })
        const { data, error } = await uploadImage(file, user!.id)
        if (!error && data) posterUrl = data.url
      }
    } catch {}
    try {
      const res = await fetch('/api/poster/chat', {
        method: 'POST',
        headers: await getAuthHeaders(),
        body: JSON.stringify({ designId: design.id, message: userMsg, mode, layers: layersRef.current.map(({ id, ...l }) => l), posterUrl }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'AI edit failed')
      applyAILayers(data.layers)
      setChatMessages((prev) => [...prev, { role: 'ai', content: mode === 'fix' ? 'Done — I improved the layout. Review, then click Save.' : 'Done — I applied that change. Review, then click Save.' }])
    } catch (e: any) {
      setChatMessages((prev) => [...prev, { role: 'ai', content: `Error: ${e?.message || 'failed'}` }])
      setStatus(e?.message || 'AI edit failed')
    } finally {
      setChatSending(false)
    }
  }

  const openInline = (layerId: string) => {
    const l = layersRef.current.find((x) => x.id === layerId)
    if (!l || l.type !== 'text') return
    setInlineEdit({ layerId })
    setInlineText(l.text)
  }

  const commitInline = () => {
    if (finishingRef.current || !inlineEdit) return
    finishingRef.current = true
    const l = layersRef.current.find((x) => x.id === inlineEdit.layerId)
    if (l && l.type === 'text') updateLayer(l.id, (x) => ({ ...x, text: inlineText }))
    setInlineEdit(null)
    setTimeout(() => { finishingRef.current = false }, 0)
  }

  const displayScale = fitScale * zoom

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl w-full max-w-6xl max-h-[92vh] overflow-y-auto">
        <div className="p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-lg font-bold">Edit poster</h2>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="outline" onClick={undo} disabled={!canUndo}>Undo</Button>
              <Button size="sm" variant="outline" onClick={redo} disabled={!canRedo}>Redo</Button>
              <Button size="sm" variant="outline" onClick={() => setZoom((z) => Math.min(2.5, +(z + 0.25).toFixed(2)))}>Zoom +</Button>
              <Button size="sm" variant="outline" onClick={() => setZoom((z) => Math.max(0.4, +(z - 0.25).toFixed(2)))}>Zoom −</Button>
              <Button size="sm" variant="outline" onClick={downloadPng}>Download PNG</Button>
              <Button size="sm" variant="outline" onClick={downloadPdf}>Download PDF</Button>
              <Button size="sm" onClick={save} loading={saving}>Save</Button>
              <Button size="sm" variant="ghost" onClick={onClose}>Close</Button>
            </div>
          </div>

          <div className="grid md:grid-cols-[1fr_280px] gap-4">
            <div className="flex flex-col items-center">
              <div
                ref={wrapRef}
                className="w-full max-w-[560px] overflow-hidden rounded-lg border border-gray-200"
                style={{ aspectRatio: `${width}/${height}` }}
              >
                <div style={{ position: 'relative', width, height, transform: `scale(${displayScale})`, transformOrigin: '0 0' }}>
                  <Stage width={width} height={height} ref={stageRef}>
                    <Layer>
                      <Rect
                        x={0}
                        y={0}
                        width={width}
                        height={height}
                        fill="rgba(0,0,0,0.001)"
                        onClick={() => {
                          setSelectedId(null)
                          setSelectedNode(null)
                        }}
                      />
                      {layers.map((layer) => {
                        const common = {
                          x: layer.x,
                          y: layer.y,
                          opacity: layer.opacity ?? 1,
                          rotation: layer.rotation ?? 0,
                          draggable: true,
                          onDragEnd: (e: any) => handleNodeTransform(layer.id, e.target),
                          onClick: (e: any) => {
                            e.cancelBubble = true
                            setSelectedId(layer.id)
                            setSelectedNode(e.target)
                          },
                        }
                        if (layer.type === 'text') {
                          return (
                            <Text
                              key={layer.id}
                              {...common}
                              text={layer.text}
                              width={layer.w}
                              height={layer.h}
                              fontSize={layer.fontSize}
                              fontFamily={layer.fontFamily}
                              fontWeight={layer.fontWeight as any}
                              letterSpacing={(layer as any).letterSpacing ?? 0}
                              lineHeight={(layer as any).lineHeight ?? 1}
                              fill={layer.color}
                              align={layer.align ?? 'left'}
                              verticalAlign={layer.valign ?? 'top'}
                              wrap="word"
                              onDoubleClick={(e: any) => {
                                e.cancelBubble = true
                                openInline(layer.id)
                              }}
                            />
                          )
                        }
                        if (layer.type === 'image') {
                          const img = images[layer.url]
                          if (!img) return <Rect key={layer.id} x={layer.x} y={layer.y} width={layer.w} height={layer.h} fill="#e5e7eb" />
                          if (layer.objectFit === 'contain') {
                            const iw = img.width || 1
                            const ih = img.height || 1
                            const scale = Math.min(layer.w / iw, layer.h / ih)
                            const dw = iw * scale
                            const dh = ih * scale
                            return <Image key={layer.id} {...common} image={img} width={dw} height={dh} x={layer.x + (layer.w - dw) / 2} y={layer.y + (layer.h - dh) / 2} alt="" />
                          }
                          const iw = img.width || layer.w
                          const ih = img.height || layer.h
                          const scale = Math.max(layer.w / iw, layer.h / ih)
                          return <Image key={layer.id} {...common} image={img} width={layer.w} height={layer.h} crop={{ x: (iw - layer.w / scale) / 2, y: (ih - layer.h / scale) / 2, width: layer.w / scale, height: layer.h / scale }} alt="" />
                        }
                        if (layer.type === 'rectangle') {
                          if ((layer as any).gradient) {
                            const url = gradientImages[layer.id]
                            const img = url ? images[url] : null
                            if (img) return <Image key={layer.id} {...common} image={img} width={layer.w} height={layer.h} cornerRadius={layer.borderRadius ?? 0} alt="" />
                          }
                          return <Rect key={layer.id} {...common} width={layer.w} height={layer.h} fill={layer.color} cornerRadius={layer.borderRadius ?? 0} />
                        }
                        if (layer.type === 'circle') {
                          if ((layer as any).gradient) {
                            const url = gradientImages[layer.id]
                            const img = url ? images[url] : null
                            if (img) return <Image key={layer.id} {...common} image={img} width={layer.w} height={layer.h} alt="" />
                          }
                          return (
                            <Circle
                              key={layer.id}
                              {...common}
                              x={layer.x + layer.w / 2}
                              y={layer.y + layer.h / 2}
                              radius={Math.min(layer.w, layer.h) / 2}
                              fill={layer.color}
                            />
                          )
                        }
                        if (layer.type === 'line') {
                          return (
                            <Line
                              key={layer.id}
                              {...common}
                              points={[layer.x, layer.y + layer.h / 2, layer.x + layer.w, layer.y + layer.h / 2]}
                              stroke={layer.stroke ?? layer.color}
                              strokeWidth={layer.strokeWidth ?? 4}
                            />
                          )
                        }
                        if (layer.type === 'svg') {
                          const url = svgToUrl(layer.svg)
                          const img = images[url]
                          if (!img) return <Rect key={layer.id} x={layer.x} y={layer.y} width={layer.w} height={layer.h} fill="#e5e7eb" />
                          return <Image key={layer.id} {...common} image={img} width={layer.w} height={layer.h} alt="" />
                        }
                        return null
                      })}
                    </Layer>
                    <Layer>
                      <Transformer
                        nodes={selectedNode ? [selectedNode] : []}
                        onTransformEnd={() => {
                          if (selectedId && selectedNode) updateLayer(selectedId, (l) => layerFromNode(l, selectedNode))
                        }}
                      />
                    </Layer>
                  </Stage>
                  {inlineLayer && inlineLayer.type === 'text' && (
                    <textarea
                      autoFocus
                      value={inlineText}
                      onChange={(e) => setInlineText(e.target.value)}
                      onBlur={commitInline}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); commitInline() }
                        if (e.key === 'Escape') { setInlineEdit(null) }
                      }}
                      style={{ position: 'absolute', left: inlineLayer.x, top: inlineLayer.y, width: inlineLayer.w, height: inlineLayer.h, fontSize: inlineLayer.fontSize, fontFamily: inlineLayer.fontFamily, fontWeight: inlineLayer.fontWeight as any, color: inlineLayer.color, textAlign: inlineLayer.align ?? 'left', padding: 0, border: '1px solid #2563eb', background: 'rgba(255,255,255,0.92)', resize: 'none', zIndex: 1000, overflow: 'hidden' }}
                    />
                  )}
                </div>
              </div>
              <div className="flex gap-2 mt-3 flex-wrap justify-center">
                <Button size="sm" onClick={onAddText}>Add text</Button>
                <Button size="sm" variant="outline" onClick={() => onAddShape('rectangle')}>Add rectangle</Button>
                <Button size="sm" variant="outline" onClick={() => onAddShape('circle')}>Add circle</Button>
                <Button size="sm" variant="outline" onClick={() => onAddShape('line')}>Add line</Button>
                <Button size="sm" variant="outline" onClick={onAddLogo}>Add logo</Button>
                <input id="logo-upload" type="file" accept="image/*" onChange={onLogoUploadChange} className="hidden" />
              </div>
              <div className="mt-4 w-full max-w-[560px]">
                <div className="flex items-center justify-between mb-2">
                  <p className="text-sm font-semibold">Chat with AI</p>
                  <Button size="sm" variant="outline" onClick={() => sendChat('', 'fix')} disabled={chatSending}>Fix design</Button>
                </div>
                <div className="border rounded-lg p-2 h-40 overflow-y-auto space-y-2 bg-gray-50">
                  {chatMessages.length === 0 && <p className="text-xs text-gray-500">Ask for a change (e.g. make the price bigger) or click Fix design.</p>}
                  {chatMessages.map((m, i) => (
                    <div key={i} className={`text-sm ${m.role === 'user' ? 'text-right' : ''}`}>
                      <span className={`inline-block rounded px-2 py-1 ${m.role === 'user' ? 'bg-blue-600 text-white' : 'bg-white border'}`}>{m.content}</span>
                    </div>
                  ))}
                  {chatSending && <p className="text-xs text-gray-500">AI is editing…</p>}
                </div>
                <div className="flex gap-2 mt-2">
                  <input
                    className="flex-1 border rounded p-2 text-sm"
                    placeholder="Ask for a change…"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendChat(chatInput); setChatInput('') } }}
                  />
                  <Button size="sm" onClick={() => { sendChat(chatInput); setChatInput('') }} disabled={chatSending}>Send</Button>
                </div>
              </div>
            </div>

            <div className="border-l md:border-l-0 md:pl-4 border-gray-200">
              {selectedLayer ? (
                <div className="space-y-3">
                  <p className="text-sm font-semibold">Edit {selectedLayer.type}</p>
                  {selectedLayer.type === 'text' && (
                    <>
                      <textarea
                        className="w-full border rounded p-2 text-sm"
                        value={selectedLayer.text}
                        onChange={(e) => updateLayer(selectedLayer.id, (l) => ({ ...l, text: e.target.value }))}
                        rows={3}
                      />
                      <label className="block text-xs text-gray-600">Font</label>
                      <select
                        className="w-full border rounded p-2 text-sm"
                        value={selectedLayer.fontFamily}
                        onChange={(e) => updateLayer(selectedLayer.id, (l) => ({ ...l, fontFamily: e.target.value }))}
                      >
                        {FONTS.map((f) => (
                          <option key={f} value={f}>{f}</option>
                        ))}
                      </select>
                      <label className="block text-xs text-gray-600">Size</label>
                      <input
                        type="number"
                        className="w-full border rounded p-2 text-sm"
                        value={selectedLayer.fontSize}
                        onChange={(e) => updateLayer(selectedLayer.id, (l) => ({ ...l, fontSize: Number(e.target.value) }))}
                      />
                      <label className="block text-xs text-gray-600">Colour</label>
                      <input
                        type="color"
                        className="w-full h-9 border rounded"
                        value={selectedLayer.color}
                        onChange={(e) => updateLayer(selectedLayer.id, (l) => ({ ...l, color: e.target.value }))}
                      />
                      <label className="block text-xs text-gray-600">Align</label>
                      <select
                        className="w-full border rounded p-2 text-sm"
                        value={selectedLayer.align ?? 'left'}
                        onChange={(e) => updateLayer(selectedLayer.id, (l) => ({ ...l, align: e.target.value as any }))}
                      >
                        <option value="left">Left</option>
                        <option value="center">Center</option>
                        <option value="right">Right</option>
                      </select>
                        <label className="block text-xs text-gray-600">Letter spacing</label>
                        <input
                          type="number"
                          className="w-full border rounded p-2 text-sm"
                          value={(selectedLayer as any).letterSpacing ?? 0}
                          onChange={(e) => updateLayer(selectedLayer.id, (l) => ({ ...l, letterSpacing: Number(e.target.value) }))}
                        />
                        <label className="block text-xs text-gray-600">Line height</label>
                        <input
                          type="number"
                          className="w-full border rounded p-2 text-sm"
                          value={(selectedLayer as any).lineHeight ?? 1}
                          onChange={(e) => updateLayer(selectedLayer.id, (l) => ({ ...l, lineHeight: Number(e.target.value) }))}
                        />
                        <label className="block text-xs text-gray-600">Border radius</label>
                        <input
                          type="number"
                          className="w-full border rounded p-2 text-sm"
                          value={(selectedLayer as any).borderRadius ?? 0}
                          onChange={(e) => updateLayer(selectedLayer.id, (l) => ({ ...l, borderRadius: Number(e.target.value) }))}
                        />
                        <label className="block text-xs text-gray-600">Gradient background</label>
                        <input
                          className="w-full border rounded p-2 text-sm"
                          placeholder="linear-gradient(90deg, #ffffff, #000000)"
                          value={(selectedLayer as any).gradient ?? ''}
                          onChange={(e) => updateLayer(selectedLayer.id, (l) => ({ ...l, gradient: e.target.value || undefined }))}
                        />
                    </>
                  )}
                  {selectedLayer.type === 'image' && (
                    <>
                      <input type="file" accept="image/*" onChange={onReplaceImage} className="block w-full text-sm" />
                      <label className="block text-xs text-gray-600">Fit</label>
                      <select
                        className="w-full border rounded p-2 text-sm"
                        value={(selectedLayer as any).objectFit ?? 'cover'}
                        onChange={(e) => updateLayer(selectedLayer.id, (l) => ({ ...l, objectFit: e.target.value as any }))}
                      >
                        <option value="cover">Cover (fill)</option>
                        <option value="contain">Contain (full image)</option>
                        <option value="fill">Stretch</option>
                      </select>
                      <p className="text-xs text-gray-500">Replace this image with another file.</p>
                    </>
                  )}
                  {(selectedLayer.type === 'rectangle' || selectedLayer.type === 'circle' || selectedLayer.type === 'line') && (
                    <>
                      <label className="block text-xs text-gray-600">Colour</label>
                      <input
                        type="color"
                        className="w-full h-9 border rounded"
                        value={selectedLayer.color}
                        onChange={(e) => updateLayer(selectedLayer.id, (l) => ({ ...l, color: e.target.value, stroke: e.target.value }))}
                      />
                      <label className="block text-xs text-gray-600">Gradient background</label>
                      <input
                        className="w-full border rounded p-2 text-sm"
                        placeholder="linear-gradient(90deg, #ffffff, #000000)"
                        value={(selectedLayer as any).gradient ?? ''}
                        onChange={(e) => updateLayer(selectedLayer.id, (l) => ({ ...l, gradient: e.target.value || undefined }))}
                      />
                      {selectedLayer.type !== 'line' && (
                        <>
                          <label className="block text-xs text-gray-600">Border radius</label>
                          <input
                            type="number"
                            className="w-full border rounded p-2 text-sm"
                            value={(selectedLayer as any).borderRadius ?? 0}
                            onChange={(e) => updateLayer(selectedLayer.id, (l) => ({ ...l, borderRadius: Number(e.target.value) }))}
                          />
                        </>
                      )}
                      {selectedLayer.type === 'line' && (
                        <>
                          <label className="block text-xs text-gray-600">Thickness</label>
                          <input
                            type="number"
                            min={1}
                            className="w-full border rounded p-2 text-sm"
                            value={selectedLayer.strokeWidth ?? 4}
                            onChange={(e) => updateLayer(selectedLayer.id, (l) => ({ ...l, strokeWidth: Number(e.target.value) }))}
                          />
                        </>
                      )}
                    </>
                  )}
                  <label className="block text-xs text-gray-600">Opacity</label>
                  <input
                    type="number"
                    min={0}
                    max={1}
                    step={0.05}
                    className="w-full border rounded p-2 text-sm"
                    value={selectedLayer.opacity ?? 1}
                    onChange={(e) => updateLayer(selectedLayer.id, (l) => ({ ...l, opacity: Number(e.target.value) }))}
                  />
                  <label className="block text-xs text-gray-600">Rotation (deg)</label>
                  <input
                    type="number"
                    className="w-full border rounded p-2 text-sm"
                    value={selectedLayer.rotation ?? 0}
                    onChange={(e) => updateLayer(selectedLayer.id, (l) => ({ ...l, rotation: Number(e.target.value) }))}
                  />
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" onClick={() => moveLayer(-1)} disabled={selectedId === layers[0]?.id}>Backward</Button>
                    <Button size="sm" variant="outline" onClick={() => moveLayer(1)} disabled={selectedId === layers[layers.length - 1]?.id}>Forward</Button>
                  </div>
                  <Button size="sm" variant="outline" onClick={deleteSelected} className="w-full text-red-600">Delete</Button>
                </div>
              ) : (
                <p className="text-sm text-gray-500">Select an element to edit it. Use the buttons above to add text, shapes, or your logo.</p>
              )}
              {status && <p className="text-sm text-gray-700 mt-3">{status}</p>}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}