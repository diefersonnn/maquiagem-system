'use client'

import { useEffect, useRef } from 'react'
import { createStarterPaymentMethods } from '@/lib/firestore'
import { useRefData } from '@/lib/refdata'
import { needsStarterPayments } from '@/lib/domain/starter'

/**
 * Primeira abertura de um espaço recém-aprovado: grava Pix, Dinheiro e cartões, para o primeiro
 * agendamento já ter forma de pagamento. Só a profissional, nunca o suporte, e uma vez por aba.
 */
export default function StarterSetup() {
  const ref = useRefData()
  const done = useRef(false)
  const empty = ref.ready && needsStarterPayments({
    clients: ref.clients.length, services: ref.services.length, paymentMethods: ref.paymentMethods.length,
  })

  useEffect(() => {
    if (ref.support || !empty || done.current) return
    done.current = true
    // Acesso vencido ou sem internet: fica para a próxima abertura
    createStarterPaymentMethods().catch(() => { done.current = false })
  }, [ref.support, empty])
  return null
}
