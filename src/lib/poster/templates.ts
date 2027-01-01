// Pre-defined poster templates (used for non-listing / general posters)
export type PosterTemplate = {
  id: string
  name: string
  description: string
  style: string
  defaultSize: '1080x1350' | '1080x1080' | '1080x1920'
}

export const POSTER_TEMPLATES: PosterTemplate[] = [
  { id: 'christmas', name: 'Christmas', description: 'Festive holiday greeting', style: 'Festive Christmas theme: reds, greens and golds, snowflakes, warm holiday feel, cheerful and celebratory', defaultSize: '1080x1080' },
  { id: 'holiday', name: 'Holiday Season', description: 'General holiday greeting', style: 'Holiday season theme with warm festive colours and a celebratory feel', defaultSize: '1080x1080' },
  { id: 'just_listed', name: 'Just Listed', description: 'Announce a new listing', style: 'Bold "Just Listed" announcement, modern and attention-grabbing', defaultSize: '1080x1350' },
  { id: 'open_house', name: 'Open House', description: 'Promote an open house', style: 'Open house invitation with clear date/time emphasis and a welcoming feel', defaultSize: '1080x1350' },
  { id: 'price_drop', name: 'Price Drop', description: 'Announce a price reduction', style: 'Price drop / reduced price urgency with bold numbers', defaultSize: '1080x1080' },
  { id: 'modern_minimal', name: 'Modern Minimal', description: 'Clean minimal design', style: 'Clean minimal modern design with lots of whitespace and elegant typography', defaultSize: '1080x1350' },
  { id: 'luxury', name: 'Luxury', description: 'Premium luxury feel', style: 'Luxury premium feel, dark and elegant with gold accents, sophisticated', defaultSize: '1080x1350' },
  { id: 'custom', name: 'Custom', description: 'Design from your own brief', style: '', defaultSize: '1080x1350' },
]

export function getTemplate(id: string): PosterTemplate | undefined {
  return POSTER_TEMPLATES.find((t) => t.id === id)
}