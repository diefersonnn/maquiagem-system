/** Marca do Blush: o "B" em magenta e o nome em Fraunces. */
export default function BrandMark({ size = 56, withName = true }: { size?: number; withName?: boolean }) {
  return (
    <div className="flex flex-col items-center gap-3">
      <span
        className="rounded-[30%] bg-brand text-onbrand flex items-center justify-center font-display font-semibold shadow-card"
        style={{ width: size, height: size, fontSize: Math.round(size * 0.5) }}
        aria-hidden
      >
        B
      </span>
      {withName && <span className="font-display text-[34px] font-semibold leading-none">Blush</span>}
    </div>
  )
}
