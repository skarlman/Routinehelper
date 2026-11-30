const CENTER = 50
const RADIUS = 46

/** The wedge starts at 12 o'clock and reaches counter-clockwise, like a Time Timer: as time
 * runs out its edge moves clockwise towards the top. */
function wedgePath(fraction: number): string {
  const angle = fraction * 2 * Math.PI
  const x = CENTER - RADIUS * Math.sin(angle)
  const y = CENTER - RADIUS * Math.cos(angle)
  const largeArc = fraction > 0.5 ? 1 : 0
  return [
    `M ${String(CENTER)} ${String(CENTER)}`,
    `L ${String(CENTER)} ${String(CENTER - RADIUS)}`,
    `A ${String(RADIUS)} ${String(RADIUS)} 0 ${String(largeArc)} 0 ${x.toFixed(2)} ${y.toFixed(2)}`,
    'Z',
  ].join(' ')
}

/** A calm 60-minute disc. One color the whole time, whole minutes only, no animation. On a
 * short screen the disc is smaller and its text stands beside it. */
export function TimerDisc({ fraction, text }: { fraction: number; text: string }) {
  return (
    <div className="flex flex-col items-center gap-2 short:flex-row short:justify-center short:gap-4">
      <svg viewBox="0 0 100 100" role="img" aria-label={text} className="size-disc short:size-24">
        <circle cx={CENTER} cy={CENTER} r={RADIUS + 2} className="fill-timer-track" />
        {fraction >= 1 ? (
          <circle cx={CENTER} cy={CENTER} r={RADIUS} className="fill-timer" />
        ) : (
          fraction > 0 && <path d={wedgePath(fraction)} className="fill-timer" />
        )}
      </svg>
      <p aria-hidden="true" className="text-xl font-bold">
        {text}
      </p>
    </div>
  )
}
