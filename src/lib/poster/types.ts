// Shared types for AI poster designs (returned by /api/poster/generate)
export type PosterLayer =
  | {
      type: 'text'
      text: string
      x: number
      y: number
      w: number
      h: number
      fontSize: number
       fontFamily: string
       fontWeight?: string
       color: string
       align?: 'left' | 'center' | 'right'
       valign?: 'top' | 'middle' | 'bottom'
       letterSpacing?: number
       lineHeight?: number
       borderRadius?: number
       gradient?: string
       objectFit?: 'cover' | 'contain' | 'fill'
       opacity?: number
       rotation?: number
     }
   | {
       type: 'image'
       url: string
       x: number
       y: number
       w: number
       h: number
       objectFit?: 'cover' | 'contain' | 'fill'
       opacity?: number
       rotation?: number
     }
   | {
       type: 'rectangle' | 'circle' | 'line'
       x: number
       y: number
       w: number
       h: number
       color: string
       stroke?: string
       strokeWidth?: number
       borderRadius?: number
       gradient?: string
       opacity?: number
       rotation?: number
     }
  | {
      type: 'svg'
      svg: string
      x: number
      y: number
      w: number
      h: number
      color?: string
      opacity?: number
      rotation?: number
    }

export interface PosterDesign {
  width: number
  height: number
  background: string
  layers: PosterLayer[]
}

export const POSTER_SIZES = [
  { value: '1080x1350', label: 'Portrait 1080 × 1350', hint: 'Instagram feed / print' },
  { value: '1080x1080', label: 'Square 1080 × 1080', hint: 'Instagram / general' },
  { value: '1080x1920', label: 'Story 1080 × 1920', hint: 'Stories / Reels cover' },
] as const