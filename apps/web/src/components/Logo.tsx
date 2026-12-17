/** Two overlapping circles: two people, and what they share. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 40" fill="none" strokeWidth="3.5" aria-hidden="true" className={className}>
      <circle cx="20" cy="20" r="18" stroke="currentColor" />
      <circle cx="44" cy="20" r="18" className="stroke-owed" />
    </svg>
  )
}

export function Logo() {
  return (
    <span className="flex items-center gap-2 text-[15px] font-semibold">
      <LogoMark className="h-[18px]" />
      Settle
    </span>
  )
}
