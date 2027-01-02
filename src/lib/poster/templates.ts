export type PosterTemplateType = 'professional' | 'infographic' | 'holiday' | 'testimonial' | 'agent_showcase' | 'custom'

export type PosterTemplateCategory = 'holiday' | 'referral' | 'listing' | 'general'

export type PosterTemplate = {
  id: string
  name: string
  type: PosterTemplateType
  category: PosterTemplateCategory
  description: string
  style: string
  defaultSize: '1080x1350' | '1080x1080' | '1080x1920'
}

export const POSTER_TEMPLATE_TYPES: { value: PosterTemplateType; label: string; icon: string }[] = [
  { value: 'professional', label: 'Professional', icon: '👔' },
  { value: 'infographic', label: 'Infographic', icon: '📊' },
  { value: 'holiday', label: 'Holiday Promos', icon: '🎉' },
  { value: 'testimonial', label: 'Testimonials', icon: '💬' },
  { value: 'agent_showcase', label: 'Agent Showcase', icon: '🌟' },
  { value: 'custom', label: 'Custom', icon: '✨' },
]

export const POSTER_TEMPLATES: PosterTemplate[] = [
  // Professional
  { id: 'just_listed', name: 'Just Listed', type: 'professional', category: 'listing', description: 'Announce a new listing', style: 'Bold "Just Listed" announcement, modern and attention-grabbing', defaultSize: '1080x1350' },
  { id: 'new_release', name: 'New Release', type: 'professional', category: 'listing', description: 'Announce a newly available property', style: 'New release announcement with a clean, premium and urgent feel', defaultSize: '1080x1350' },
  { id: 'open_house', name: 'Open House', type: 'professional', category: 'listing', description: 'Promote an open house', style: 'Open house invitation with clear date/time emphasis and a welcoming feel', defaultSize: '1080x1350' },
  { id: 'price_drop', name: 'Price Drop', type: 'professional', category: 'listing', description: 'Announce a price reduction', style: 'Price drop / reduced price urgency with bold numbers', defaultSize: '1080x1080' },
  { id: 'sold', name: 'Sold', type: 'professional', category: 'listing', description: 'Celebrate a sold property', style: 'Celebratory "Sold" announcement with a clean, confident and premium feel', defaultSize: '1080x1080' },
  { id: 'luxury', name: 'Luxury', type: 'professional', category: 'listing', description: 'Premium luxury feel', style: 'Luxury premium feel, dark and elegant with gold accents, sophisticated', defaultSize: '1080x1350' },
  { id: 'referral', name: 'Referral Programme', type: 'professional', category: 'referral', description: 'Promote your referral offer', style: 'Clean referral programme theme: trusted, modern and incentive-led with a clear call to action', defaultSize: '1080x1350' },
  { id: 'refer_friend', name: 'Refer a Friend', type: 'professional', category: 'referral', description: 'Simple refer-a-friend invite', style: 'Friendly refer-a-friend theme: warm, social and clear with a strong incentive message', defaultSize: '1080x1080' },

  // Infographic
  { id: 'property_infographic', name: 'Property Infographic', type: 'infographic', category: 'listing', description: 'Stats-led property snapshot', style: 'Data-driven infographic: clean grid, big stats for beds, baths and area, modern icons and a professional layout', defaultSize: '1080x1350' },
  { id: 'open_house_infographic', name: 'Open House Infographic', type: 'infographic', category: 'listing', description: 'Open house with key facts', style: 'Infographic open-house invite: date/time, address and property stats in a clear visual grid', defaultSize: '1080x1080' },
  { id: 'value_snapshot', name: 'Value Snapshot', type: 'infographic', category: 'listing', description: 'Property value and features at a glance', style: 'Clean value snapshot with bold stats, a small hero photo and a professional data layout', defaultSize: '1080x1080' },

  // Holidays
  { id: 'new_year', name: 'New Year', type: 'holiday', category: 'holiday', description: 'Welcome the new year with a fresh, celebratory feel', style: 'New Year celebration: bold confetti, fireworks, warm golds and deep blues, optimistic and festive, "Happy New Year" energy', defaultSize: '1080x1350' },
  { id: 'christmas', name: 'Christmas', type: 'holiday', category: 'holiday', description: 'Festive holiday greeting', style: 'Festive Christmas theme: reds, greens and golds, snowflakes, warm holiday feel, cheerful and celebratory', defaultSize: '1080x1080' },
  { id: 'holiday', name: 'Holiday Season', type: 'holiday', category: 'holiday', description: 'General holiday greeting', style: 'Holiday season theme with warm festive colours and a celebratory feel', defaultSize: '1080x1080' },
  { id: 'valentines', name: "Valentine's Day", type: 'holiday', category: 'holiday', description: 'Romantic Valentine greeting', style: 'Romantic Valentine theme: soft pinks, reds and hearts, elegant and affectionate', defaultSize: '1080x1080' },
  { id: 'easter', name: 'Easter', type: 'holiday', category: 'holiday', description: 'Spring Easter greeting', style: 'Spring Easter theme: pastels, blossoms and eggs, fresh and hopeful', defaultSize: '1080x1080' },
  { id: 'mothers_day', name: "Mother's Day", type: 'holiday', category: 'holiday', description: 'Thank-you greeting for mothers', style: 'Warm Mother\'s Day theme: soft floral pastels, hearts and a gentle celebratory feel', defaultSize: '1080x1080' },
  { id: 'fathers_day', name: "Father's Day", type: 'holiday', category: 'holiday', description: 'Thank-you greeting for fathers', style: 'Warm Father\'s Day theme: earthy tones, simple icons and a heartfelt feel', defaultSize: '1080x1080' },
  { id: 'back_to_school', name: 'Back to School', type: 'holiday', category: 'holiday', description: 'Back-to-school announcement', style: 'Back-to-school theme: bright colours, school icons and an energetic, organised feel', defaultSize: '1080x1080' },
  { id: 'halloween', name: 'Halloween', type: 'holiday', category: 'holiday', description: 'Halloween party or event poster', style: 'Spooky Halloween theme: deep oranges, purples and blacks, bats, pumpkins and a playful eerie feel', defaultSize: '1080x1350' },

  // Testimonials
  { id: 'client_testimonial', name: 'Client Testimonial', type: 'testimonial', category: 'general', description: 'Feature a client review', style: 'Elegant testimonial card with a large quote, client name and a subtle property photo', defaultSize: '1080x1080' },
  { id: 'review_rating', name: 'Review & Rating', type: 'testimonial', category: 'general', description: 'Review with star rating', style: 'Review highlight with star rating, quote and a clean, trustworthy layout', defaultSize: '1080x1080' },
  { id: 'thank_you', name: 'Thank You', type: 'testimonial', category: 'general', description: 'Client thank-you card', style: 'Elegant thank-you theme: warm neutrals, subtle texture and a sincere, premium feel', defaultSize: '1080x1080' },

  // Agent showcase
  { id: 'agent_showcase', name: 'Agent Showcase', type: 'agent_showcase', category: 'general', description: 'Promote your agent brand', style: 'Agent personal branding poster with portrait, agency name, contact details and a premium layout', defaultSize: '1080x1350' },
  { id: 'meet_agent', name: 'Meet the Agent', type: 'agent_showcase', category: 'general', description: 'Introduce the agent', style: 'Friendly agent introduction with portrait, bio highlights and contact details', defaultSize: '1080x1080' },
  { id: 'agency_brand', name: 'Agency Brand', type: 'agent_showcase', category: 'general', description: 'Agency brand card', style: 'Premium agency brand card with logo, tagline, colours and contact information', defaultSize: '1080x1350' },

  // General
  { id: 'modern_minimal', name: 'Modern Minimal', type: 'custom', category: 'general', description: 'Clean minimal design', style: 'Clean minimal modern design with lots of whitespace and elegant typography', defaultSize: '1080x1350' },
  { id: 'custom', name: 'Custom', type: 'custom', category: 'general', description: 'Design from your own brief', style: '', defaultSize: '1080x1350' },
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