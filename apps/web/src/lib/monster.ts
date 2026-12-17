/** Background and body, which can also be swapped, then horns, spots and other details. */
export const palettes = [
  ["#FFD23F", "#7B2CBF", "#FF6B9D"],
  ["#FF6B9D", "#2EC4B6", "#FFE66D"],
  ["#3A86FF", "#FF8C42", "#FFE66D"],
  ["#2EC4B6", "#FF4D6D", "#FFD23F"],
  ["#9B5DE5", "#A7E34B", "#FF8FC7"],
  ["#FF8C42", "#3D5AF1", "#8EF6E4"],
  ["#B8F2A0", "#F15BB5", "#FFB703"],
  ["#FF595E", "#FFCA3A", "#6A4C93"],
  ["#5E60CE", "#64DFDF", "#FF9EC4"],
  ["#80D8FF", "#E63946", "#FFD166"],
] as const

export const bodies = ["dome", "egg", "box", "cone"] as const
export const tops = ["horns", "antennae", "ears", "spikes", "tuft", "bobble"] as const
export const eyes = ["one", "two", "three", "odd", "sleepy"] as const
export const mouths = ["smile", "fangs", "tongue", "grin", "zigzag", "gasp"] as const
export const marks = ["none", "spots", "cheeks", "belly"] as const

export interface Monster {
  readonly palette: (typeof palettes)[number]
  readonly swapped: boolean
  readonly body: (typeof bodies)[number]
  readonly top: (typeof tops)[number]
  readonly eyes: (typeof eyes)[number]
  readonly mouth: (typeof mouths)[number]
  readonly mark: (typeof marks)[number]
  /** Where they look, from -1 to 1. */
  readonly gaze: number
}

/**
 * The monster that belongs to an id. The same id always gives the same one, so a
 * person looks the same to everyone. Changing a list above changes everybody.
 */
export const monsterFor = (id: string): Monster => {
  // FNV-1a to turn the id into a number, then mulberry32 for one roll per part.
  let state = 0x811c9dc5
  for (let i = 0; i < id.length; i++) state = Math.imul(state ^ id.charCodeAt(i), 0x01000193)
  const roll = () => {
    state = (state + 0x6d2b79f5) | 0
    let value = Math.imul(state ^ (state >>> 15), 1 | state)
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value
    return ((value ^ (value >>> 14)) >>> 0) / 2 ** 32
  }
  const pick = <A>(options: ReadonlyArray<A>) => options[Math.floor(roll() * options.length)] as A
  return {
    palette: pick(palettes),
    swapped: pick([false, true]),
    body: pick(bodies),
    top: pick(tops),
    eyes: pick(eyes),
    mouth: pick(mouths),
    mark: pick(marks),
    gaze: pick([-1, 0, 1]),
  }
}
