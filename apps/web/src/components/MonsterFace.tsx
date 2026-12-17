import type { ReactNode } from "react"
import type { Mood } from "@/lib/home"
import { type Monster, monsterFor } from "@/lib/monster"

const INK = "#1D1B2E"

const bodies: Record<Monster["body"], string> = {
  dome: "M16 104V62a34 34 0 0 1 68 0v42Z",
  egg: "M50 24c24 0 38 26 38 48 0 20-14 34-38 34S12 92 12 72c0-22 14-48 38-48Z",
  box: "M18 104V46a16 16 0 0 1 16-16h32a16 16 0 0 1 16 16v58Z",
  cone: "M8 104C10 66 24 28 50 28s40 38 42 76Z",
}

const tops: Record<Monster["top"], (body: string, detail: string) => ReactNode> = {
  horns: (_, detail) => (
    <path
      d="M28 42C16 36 12 24 16 12c6 10 14 14 24 18ZM72 42c12-6 16-18 12-30-6 10-14 14-24 18Z"
      fill={detail}
    />
  ),
  antennae: (body, detail) => (
    <>
      <path d="M38 34 28 14M62 34l10-20" stroke={body} strokeWidth="5" strokeLinecap="round" />
      <circle cx="27" cy="13" r="7" fill={detail} />
      <circle cx="73" cy="13" r="7" fill={detail} />
    </>
  ),
  ears: (body, detail) => (
    <>
      <circle cx="24" cy="32" r="14" fill={body} />
      <circle cx="76" cy="32" r="14" fill={body} />
      <circle cx="24" cy="32" r="7" fill={detail} />
      <circle cx="76" cy="32" r="7" fill={detail} />
    </>
  ),
  spikes: (_, detail) => (
    <path d="M22 46 24 22l12 10 4-20 10 15 10-15 4 20 12-10 2 24Z" fill={detail} />
  ),
  tuft: (_, detail) => (
    <path
      d="M50 34C48 22 40 16 31 15M50 34c-1-12 0-18 3-25M50 34c3-11 10-16 18-16"
      stroke={detail}
      strokeWidth="7"
      strokeLinecap="round"
      fill="none"
    />
  ),
  bobble: (body, detail) => (
    <>
      <path d="M50 34V18" stroke={body} strokeWidth="6" strokeLinecap="round" />
      <circle cx="50" cy="14" r="9" fill={detail} />
    </>
  ),
}

function Eye({ x, y, r, gaze }: { x: number; y: number; r: number; gaze: number }) {
  const pupil = r * 0.52
  return (
    <>
      <circle cx={x} cy={y} r={r} fill="#fff" />
      <circle cx={x + gaze * r * 0.34} cy={y + 1} r={pupil} fill={INK} />
      <circle
        cx={x + gaze * r * 0.34 + pupil * 0.35}
        cy={y - pupil * 0.35}
        r={pupil * 0.32}
        fill="#fff"
      />
    </>
  )
}

const eyes: Record<
  Monster["eyes"],
  ReadonlyArray<{ readonly x: number; readonly y: number; readonly r: number }>
> = {
  one: [{ x: 50, y: 52, r: 17 }],
  two: [
    { x: 36, y: 54, r: 12 },
    { x: 64, y: 54, r: 12 },
  ],
  three: [
    { x: 31, y: 57, r: 9 },
    { x: 50, y: 47, r: 10 },
    { x: 69, y: 57, r: 9 },
  ],
  odd: [
    { x: 37, y: 52, r: 15 },
    { x: 66, y: 56, r: 8 },
  ],
  sleepy: [
    { x: 36, y: 54, r: 12 },
    { x: 64, y: 54, r: 12 },
  ],
}

function Eyes({ monster, body, closed }: { monster: Monster; body: string; closed: boolean }) {
  return eyes[monster.eyes].map(({ x, y, r }) =>
    closed ? (
      <path
        key={x}
        d={`M${x - r * 0.8} ${y}q${r * 0.8} ${r * 0.8} ${r * 1.6} 0`}
        stroke={INK}
        strokeWidth="4.5"
        strokeLinecap="round"
      />
    ) : (
      <g key={x}>
        <Eye x={x} y={y} r={r} gaze={monster.gaze} />
        {/* Eyelids: the body colour, a little darker. */}
        {monster.eyes === "sleepy" && (
          <>
            <path d={`M${x - 13} 54a13 13 0 0 1 26 0Z`} fill={body} />
            <path d={`M${x - 13} 54a13 13 0 0 1 26 0Z`} fill={INK} opacity="0.22" />
          </>
        )}
      </g>
    ),
  )
}

const mouths: Record<Monster["mouth"], ReactNode> = {
  smile: (
    <path d="M36 75q14 13 28 0" stroke={INK} strokeWidth="5" strokeLinecap="round" fill="none" />
  ),
  fangs: (
    <>
      <path d="M33 75h34" stroke={INK} strokeWidth="5" strokeLinecap="round" />
      <path d="m38 76 4 10 4-10ZM54 76l4 10 4-10Z" fill="#fff" />
    </>
  ),
  tongue: (
    <>
      <path d="M34 73h32a16 16 0 0 1-32 0Z" fill={INK} />
      <path d="M46 81h14v8a7 7 0 0 1-14 0Z" fill="#FF5C8A" />
    </>
  ),
  grin: (
    <>
      <path d="M31 72h38a19 17 0 0 1-38 0Z" fill={INK} />
      <path d="M35 72h30v5H35Z" fill="#fff" />
    </>
  ),
  zigzag: (
    <path
      d="m32 77 6-5 6 6 6-6 6 6 6-6 6 5"
      stroke={INK}
      strokeWidth="4.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      fill="none"
    />
  ),
  gasp: <ellipse cx="50" cy="79" rx="7" ry="8" fill={INK} />,
}

const marks: Record<Monster["mark"], (detail: string) => ReactNode> = {
  none: () => null,
  spots: (detail) => (
    <g fill={detail} opacity="0.75">
      <circle cx="25" cy="73" r="4" />
      <circle cx="31" cy="85" r="5" />
      <circle cx="75" cy="77" r="5" />
      <circle cx="69" cy="89" r="3.5" />
    </g>
  ),
  cheeks: (detail) => (
    <g fill={detail} opacity="0.8">
      <ellipse cx="25" cy="72" rx="6" ry="4.5" />
      <ellipse cx="75" cy="72" rx="6" ry="4.5" />
    </g>
  ),
  belly: (detail) => <ellipse cx="50" cy="104" rx="24" ry="14" fill={detail} opacity="0.75" />,
}

const cheerful: ReadonlyArray<Monster["mouth"]> = ["smile", "tongue", "grin"]

/** A mood changes the mouth and adds something around the face. It stays the same monster. */
const moods: Record<Mood, { readonly mouth: ReactNode; readonly extra: ReactNode }> = {
  happy: { mouth: mouths.grin, extra: null },
  worried: {
    mouth: (
      <path d="M37 82q13-13 26 0" stroke={INK} strokeWidth="5" strokeLinecap="round" fill="none" />
    ),
    extra: (
      <>
        <path d="M83 30c6 8 8 12 8 16a8 8 0 0 1-16 0c0-4 2-8 8-16Z" fill="#fff" />
        <path d="M83 35c4 6 5 8 5 11a5 5 0 0 1-10 0c0-3 1-5 5-11Z" fill="#4CC9F0" />
      </>
    ),
  },
  asleep: {
    mouth: <ellipse cx="50" cy="78" rx="5" ry="4.5" fill={INK} />,
    extra: ["M72 22h11l-11 13h11", "M86 8h7l-7 8h7"].map((letter) => (
      <g key={letter} strokeLinecap="round" strokeLinejoin="round">
        <path d={letter} stroke={INK} strokeWidth="8" />
        <path d={letter} stroke="#fff" strokeWidth="4" />
      </g>
    )),
  },
}

/** Only for looks: the person's name is always next to it. */
export function MonsterFace({
  id,
  mood,
  className,
}: {
  id: string
  mood?: Mood
  className?: string
}) {
  const monster = monsterFor(id)
  const [first, second, detail] = monster.palette
  const [background, body] = monster.swapped ? [second, first] : [first, second]
  const mouth =
    mood === undefined || (mood === "happy" && cheerful.includes(monster.mouth))
      ? mouths[monster.mouth]
      : moods[mood].mouth
  return (
    <svg viewBox="0 0 100 100" fill="none" aria-hidden="true" className={className}>
      <path d="M0 0h100v100H0Z" fill={background} />
      {tops[monster.top](body, detail)}
      <path d={bodies[monster.body]} fill={body} />
      {marks[monster.mark](detail)}
      <Eyes monster={monster} body={body} closed={mood === "asleep"} />
      {mouth}
      {mood !== undefined && moods[mood].extra}
    </svg>
  )
}
