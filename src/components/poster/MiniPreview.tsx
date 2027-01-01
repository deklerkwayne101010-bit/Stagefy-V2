// Compact preview used in the gallery
'use client'

import React, { useEffect, useRef, useState } from 'react'
import type { PosterLayer } from '@/lib/poster/types'

const svgToUrl = (svg: string) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)

export default function MiniPreview({
  width,
  height,
  background,
  layers,
}: {
  width: number
  height: number
  background?: string
  layers: PosterLayer[]
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)
  const [images, setImages] = useState<Record<string, HTMLImageElement>>({})

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const update = () => setScale(el.clientWidth / width)
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [width])

  useEffect(() => {
    let cancelled = false
    const urls = new Set<string>()
    layers.forEach((l) => {
      if (l.type === 'image') urls.add(l.url)
      else if (l.type === 'svg') urls.add(svgToUrl(l.svg))
    })
    const list = Array.from(urls)
    Promise.all(
      list.map(
        (u) =>
          new Promise<void>((resolve) => {
            const img = new window.Image()
            img.crossOrigin = 'anonymous'
            img.onload = () => {
              if (!cancelled) setImages((p) => ({ ...p, [u]: img }))
              resolve()
            }
            img.onerror = () => resolve()
            img.src = u
          })
      )
    ).then(() => undefined)
    return () => {
      cancelled = true
    }
  }, [layers])

  return (
    <div ref={ref} className="w-full" style={{ aspectRatio: `${width}/${height}` }}>
      <div
        style={{
          position: 'relative',
          width,
          height,
          background: background ?? '#ffffff',
          transform: `scale(${scale})`,
          transformOrigin: '0 0',
        }}
      >
        {layers.map((l, i) => {
          const base: React.CSSProperties = {
            position: 'absolute',
            left: l.x,
            top: l.y,
            width: l.w,
            height: l.h,
            opacity: l.opacity ?? 1,
            transform: l.rotation ? `rotate(${l.rotation}deg)` : undefined,
          }
          if (l.type === 'text') {
            return (
              <div
                key={i}
                style={{
                  ...base,
                  display: 'flex',
                  alignItems: l.valign === 'middle' ? 'center' : l.valign === 'bottom' ? 'flex-end' : 'flex-start',
                  justifyContent: l.align === 'center' ? 'center' : l.align === 'right' ? 'flex-end' : 'flex-start',
                  fontSize: l.fontSize,
                  fontWeight: l.fontWeight as any,
                  color: l.color,
                  letterSpacing: (l as any).letterSpacing,
                  lineHeight: (l as any).lineHeight ?? 1.1,
                  background: (l as any).gradient ?? 'transparent',
                  borderRadius: (l as any).borderRadius ?? 0,
                  textAlign: l.align ?? 'left',
                  overflow: 'hidden',
                  whiteSpace: 'pre-wrap',
                }}
              >
                {l.text}
              </div>
            )
          }
          if (l.type === 'image') {
            const img = images[l.url]
            return img ? <img key={i} src={l.url} alt="" style={{ ...base, objectFit: l.objectFit ?? 'cover' }} /> : <div key={i} style={{ ...base, background: '#e5e7eb' }} />
          }
          if (l.type === 'rectangle') return <div key={i} style={{ ...base, background: l.gradient ?? l.color, borderRadius: l.borderRadius ?? 0 }} />
          if (l.type === 'circle') return <div key={i} style={{ ...base, background: l.gradient ?? l.color, borderRadius: l.borderRadius ?? '50%' }} />
          if (l.type === 'line') {
            const sw = l.strokeWidth ?? 4
            return <div key={i} style={{ ...base, left: l.x, top: l.y + l.h / 2 - sw / 2, width: l.w, height: sw, background: l.stroke ?? l.color, borderRadius: sw / 2 }} />
          }
          if (l.type === 'svg') {
            const url = svgToUrl(l.svg)
            const img = images[url]
            return img ? <img key={i} src={url} alt="" style={{ ...base, objectFit: 'cover' }} /> : <div key={i} style={{ ...base, background: '#e5e7eb' }} />
          }
          return null
        })}
      </div>
    </div>
  )
}