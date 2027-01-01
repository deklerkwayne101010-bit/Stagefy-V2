'use client'

import { useRouter } from 'next/navigation'
import PosterGallery from '@/components/poster/PosterGallery'

export default function PostersPage() {
  const router = useRouter()
  return <PosterGallery onClose={() => router.push('/crm/listings')} />
}