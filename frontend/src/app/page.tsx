'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { onAuthChange } from '@/lib/auth'
import BrandMark from '@/components/ui/BrandMark'

export default function Home() {
  const router = useRouter()

  useEffect(() => onAuthChange(user => {
    router.replace(user ? '/dashboard' : '/login')
  }), [router])

  return (
    <main className="min-h-dvh flex items-center justify-center">
      <BrandMark />
    </main>
  )
}
