export type PosterTemplateCategory = 'holiday' | 'referral' | 'listing' | 'general'

export type PosterTemplate = {
  id: string
  name: string
  category: PosterTemplateCategory
  description: string
  style: string
  defaultSize: '1080x1350' | '1080x1080' | '1080x1920'
}

export const POSTER_TEMPLATES: PosterTemplate[] = [
  // Holidays & seasons
  { id: 'new_year', name: 'New Year', category: 'holiday', description: 'Welcome the new year with a fresh, celebratory feel', style: 'New Year celebration: bold confetti, fireworks, warm golds and deep blues, optimistic and festive, "Happy New Year" energy', defaultSize: '1080x1350' },
  { id: 'christmas', name: 'Christmas', category: 'holiday', description: 'Festive holiday greeting', style: 'Festive Christmas theme: reds, greens and golds, snowflakes, warm holiday feel, cheerful and celebratory', defaultSize: '1080x1080' },
  { id: 'holiday', name: 'Holiday Season', category: 'holiday', description: 'General holiday greeting', style: 'Holiday season theme with warm festive colours and a celebratory feel', defaultSize: '1080x1080' },
  { id: 'valentines', name: "Valentine's Day", category: 'holiday', description: 'Romantic Valentine greeting', style: 'Romantic Valentine theme: soft pinks, reds and hearts, elegant and affectionate', defaultSize: '1080x1080' },
  { id: 'easter', name: 'Easter', category: 'holiday', description: 'Spring Easter greeting', style: 'Spring Easter theme: pastels, blossoms and eggs, fresh and hopeful', defaultSize: '1080x1080' },
  { id: 'mothers_day', name: "Mother's Day", category: 'holiday', description: 'Thank-you greeting for mothers', style: 'Warm Mother\'s Day theme: soft floral pastels, hearts and a gentle celebratory feel', defaultSize: '1080x1080' },
  { id: 'fathers_day', name: "Father's Day", category: 'holiday', description: 'Thank-you greeting for fathers', style: 'Warm Father\'s Day theme: earthy tones, simple icons and a heartfelt feel', defaultSize: '1080x1080' },
  { id: 'back_to_school', name: 'Back to School', category: 'holiday', description: 'Back-to-school announcement', style: 'Back-to-school theme: bright colours, school icons and an energetic, organised feel', defaultSize: '1080x1080' },
  { id: 'halloween', name: 'Halloween', category: 'holiday', description: 'Halloween party or event poster', style: 'Spooky Halloween theme: deep oranges, purples and blacks, bats, pumpkins and a playful eerie feel', defaultSize: '1080x1350' },

  // Referrals & relationship
  { id: 'referral', name: 'Referral Programme', category: 'referral', description: 'Promote your referral offer', style: 'Clean referral programme theme: trusted, modern and incentive-led with a clear call to action', defaultSize: '1080x1350' },
  { id: 'refer_friend', name: 'Refer a Friend', category: 'referral', description: 'Simple refer-a-friend invite', style: 'Friendly refer-a-friend theme: warm, social and clear with a strong incentive message', defaultSize: '1080x1080' },
  { id: 'thank_you', name: 'Thank You', category: 'referral', description: 'Client thank-you card', style: 'Elegant thank-you theme: warm neutrals, subtle texture and a sincere, premium feel', defaultSize: '1080x1080' },

  // Listings & events
  { id: 'just_listed', name: 'Just Listed', category: 'listing', description: 'Announce a new listing', style: 'Bold "Just Listed" announcement, modern and attention-grabbing', defaultSize: '1080x1350' },
  { id: 'new_release', name: 'New Release', category: 'listing', description: 'Announce a newly available property', style: 'New release announcement with a clean, premium and urgent feel', defaultSize: '1080x1350' },
  { id: 'open_house', name: 'Open House', category: 'listing', description: 'Promote an open house', style: 'Open house invitation with clear date/time emphasis and a welcoming feel', defaultSize: '1080x1350' },
  { id: 'price_drop', name: 'Price Drop', category: 'listing', description: 'Announce a price reduction', style: 'Price drop / reduced price urgency with bold numbers', defaultSize: '1080x1080' },
  { id: 'sold', name: 'Sold', category: 'listing', description: 'Celebrate a sold property', style: 'Celebratory "Sold" announcement with a clean, confident and premium feel', defaultSize: '1080x1080' },
  { id: 'luxury', name: 'Luxury', category: 'listing', description: 'Premium luxury feel', style: 'Luxury premium feel, dark and elegant with gold accents, sophisticated', defaultSize: '1080x1350' },

  // General
  { id: 'modern_minimal', name: 'Modern Minimal', category: 'general', description: 'Clean minimal design', style: 'Clean minimal modern design with lots of whitespace and elegant typography', defaultSize: '1080x1350' },
  { id: 'custom', name: 'Custom', category: 'general', description: 'Design from your own brief', style: '', defaultSize: '1080x1350' },
]

export function getTemplate(id: string): PosterTemplate | undefined {
  return POSTER_TEMPLATES.find((t) => t.id === id)
}

export const POSTER_TEMPLATE_CATEGORIES: { value: PosterTemplateCategory; label: string }[] = [
  { value: 'holiday', label: 'Holidays' },
  { value: 'referral', label: 'Referrals' },
  { value: 'listing', label: 'Listings' },
  { value: 'general', label: 'General' },
]