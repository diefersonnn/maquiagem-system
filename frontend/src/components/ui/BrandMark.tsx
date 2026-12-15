import { PLATFORM_NAME } from '@/lib/brand'

/** Marca da plataforma: a inicial em magenta e o nome em Fraunces. */
export default function BrandMark({ size = 56, withName = true }: { size?: number; withName?: boolean }) {
  return (
    <div className="flex flex-col items-center gap-3">
      <span
        className="rounded-[30%] bg-brand text-onbrand flex items-center justify-center font-display font-semibold shadow-card"
        style={{ width: size, height: size, fontSize: Math.round(size * 0.5) }}
        aria-hidden
      >
        {PLATFORM_NAME[0]}
      </span>
      {withName && <span className="font-display text-[34px] font-semibold leading-none">{PLATFORM_NAME}</span>}
    </div>
  )
}
