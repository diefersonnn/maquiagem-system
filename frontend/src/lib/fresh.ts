'use client'

/**
 * Leitura direto do servidor, para as telas do suporte. O getDocsFromServer não garante isso: com
 * outra aba do app aberta, o Firestore pode responder com a cópia guardada no aparelho. A versão
 * "lite" não tem cópia, e só é baixada por quem usa.
 */
import app from './firebase'

export interface FreshDoc {
  id: string
  data: Record<string, unknown>
}

/** Todos os documentos, ou só os que têm o campo com o valor pedido. As datas já vêm como Date. Sem internet, dá erro. */
export async function readFresh(name: string, filter?: { field: string; value: string; max: number }): Promise<FreshDoc[]> {
  const { collection, getDocs, getFirestore, limit, query, Timestamp, where } = await import('firebase/firestore/lite')
  const all = collection(getFirestore(app), name)
  const { docs } = await getDocs(filter ? query(all, where(filter.field, '==', filter.value), limit(filter.max)) : all)
  return docs.map(d => ({
    id: d.id,
    data: Object.fromEntries(Object.entries(d.data()).map(([key, v]) => [key, v instanceof Timestamp ? v.toDate() : v])),
  }))
}
