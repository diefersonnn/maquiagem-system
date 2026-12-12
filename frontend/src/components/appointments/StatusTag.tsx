import type { AppointmentStatus } from '@/types'
import { STATUS_LABEL } from '@/lib/domain/status'
import { cn } from '@/lib/utils'

export const STATUS_STYLE: Record<AppointmentStatus, string> = {
  SCHEDULED: 'bg-soft text-brand',
  CONFIRMED: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300',
  COMPLETED: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300',
  NO_SHOW: 'bg-goldbg text-goldink',
  CANCELLED: 'bg-ink/[.06] text-muted line-through',
}

export default function StatusTag({ status, className }: { status: AppointmentStatus; className?: string }) {
  return <span className={cn('tag', STATUS_STYLE[status], className)}>{STATUS_LABEL[status]}</span>
}
