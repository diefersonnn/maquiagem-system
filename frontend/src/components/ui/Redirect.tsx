'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Loading } from './bits'

/** Endereço antigo que mudou de lugar (o site é estático: o redirecionamento acontece no aparelho). */
export default function Redirect({ to, message }: { to: string; message: string }) {
  const router = useRouter()
  useEffect(() => { router.replace(to) }, [router, to])
  return (
    <div className="text-center">
      <Loading label={message} />
      <Link href={to} className="btn-soft">Abrir</Link>
    </div>
  )
}
