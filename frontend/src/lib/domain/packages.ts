/**
 * Pacotes de sessões ("10 sessões de drenagem"). O pacote guarda só o que foi vendido; quantas
 * sessões já foram feitas sai dos atendimentos ligados a ele (packageId), então nada fica fora de
 * conta quando um atendimento muda de situação, é remarcado ou apagado.
 */
import { isOpen } from './status'

export const PACKAGE_MAX_SESSIONS = 100
/** Faltando isto ou menos, o app avisa para oferecer a renovação */
export const PACKAGE_ENDING_AT = 2

export interface PackageLike {
  id: string
  total: number
  expiresAt: Date | null
  serviceId: string
}

export interface PackageProgress {
  done: number
  /** Marcadas e ainda sem desfecho */
  booked: number
  /** Que ainda dá para marcar */
  free: number
  /** Que faltam fazer (inclui as marcadas) */
  left: number
  expired: boolean
  finished: boolean
  ending: boolean
}

export function packageProgress(
  pkg: PackageLike,
  appointments: { id: string; packageId?: string | null; status: string }[],
  now: Date,
  /** Atendimento que está sendo editado: não conta como marcado */
  excludeId?: string,
): PackageProgress {
  const mine = appointments.filter(a => a.packageId === pkg.id && a.id !== excludeId)
  const done = mine.filter(a => a.status === 'COMPLETED').length
  const booked = mine.filter(a => isOpen(a.status as never)).length
  const left = Math.max(0, pkg.total - done)
  const expired = !!pkg.expiresAt && pkg.expiresAt.getTime() < now.getTime()
  return {
    done, booked, left, expired,
    free: Math.max(0, pkg.total - done - booked),
    finished: left === 0,
    ending: left > 0 && left <= PACKAGE_ENDING_AT,
  }
}

/** Pacotes da cliente que ainda aceitam marcar este serviço, o que vence antes primeiro. */
export function usablePackages<T extends PackageLike>(
  packages: T[],
  serviceId: string,
  appointments: { id: string; packageId?: string | null; status: string }[],
  now: Date,
  excludeId?: string,
): T[] {
  return packages
    .filter(p => p.serviceId === serviceId)
    .filter(p => {
      const progress = packageProgress(p, appointments, now, excludeId)
      return !progress.expired && progress.free > 0
    })
    .sort((a, b) => (a.expiresAt?.getTime() ?? Infinity) - (b.expiresAt?.getTime() ?? Infinity))
}

/** "3 de 10 feitas · 1 marcada" */
export function progressLabel(total: number, p: PackageProgress): string {
  const parts = [`${p.done} de ${total} ${p.done === 1 ? 'feita' : 'feitas'}`]
  if (p.booked) parts.push(`${p.booked} ${p.booked === 1 ? 'marcada' : 'marcadas'}`)
  return parts.join(' · ')
}

export function validSessions(n: number): boolean {
  return Number.isInteger(n) && n >= 1 && n <= PACKAGE_MAX_SESSIONS
}
