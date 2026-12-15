/**
 * Quando foi o último backup baixado neste aparelho, e quando lembrar do próximo.
 * Fica só no navegador (localStorage, separado por espaço), nunca no banco.
 */
import type { BackupFile } from '@/lib/backup'
import { deviceKey } from '@/lib/paths'

const LAST_BACKUP_KEY = 'lastBackup'
const SNOOZE_KEY = 'backupSnoozeUntil'

/** Lembrete semanal */
export const BACKUP_EVERY_DAYS = 7
const SNOOZE_DAYS = 2
const DAY = 86_400_000

export interface LastBackup {
  at: string
  fileName: string
  counts: BackupFile['counts']
}

export function readLastBackup(): LastBackup | null {
  try {
    const raw = localStorage.getItem(deviceKey(LAST_BACKUP_KEY))
    const parsed = raw ? JSON.parse(raw) : null
    if (parsed && typeof parsed.at === 'string' && !Number.isNaN(new Date(parsed.at).getTime())) return parsed as LastBackup
  } catch { /* valor corrompido ou sem localStorage */ }
  return null
}

export function saveLastBackup(info: LastBackup) {
  try {
    localStorage.setItem(deviceKey(LAST_BACKUP_KEY), JSON.stringify(info))
    localStorage.removeItem(deviceKey(SNOOZE_KEY))
  } catch { /* sem localStorage: o lembrete volta a aparecer, sem problema */ }
}

/** Dias desde o último backup (null = nunca fez neste aparelho). */
export function daysSinceBackup(now: Date): number | null {
  const last = readLastBackup()
  if (!last) return null
  return Math.floor((now.getTime() - new Date(last.at).getTime()) / DAY)
}

export function isBackupDue(now: Date): boolean {
  try {
    const snooze = Number(localStorage.getItem(deviceKey(SNOOZE_KEY)) ?? 0)
    if (snooze > now.getTime()) return false
  } catch { /* segue */ }
  const days = daysSinceBackup(now)
  return days === null || days >= BACKUP_EVERY_DAYS
}

export function snoozeBackupReminder(now: Date) {
  try {
    localStorage.setItem(deviceKey(SNOOZE_KEY), String(now.getTime() + SNOOZE_DAYS * DAY))
  } catch { /* segue */ }
}
