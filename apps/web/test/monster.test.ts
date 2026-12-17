import { describe, expect, it } from "vitest"
import { bodies, eyes, marks, monsterFor, mouths, palettes, tops } from "../src/lib/monster.ts"

const ids = Array.from(
  { length: 3000 },
  (_, i) => `00000000-0000-4000-8000-${i.toString(16).padStart(12, "0")}`,
)

describe("monsterFor", () => {
  it("always gives the same person the same monster", () => {
    for (const id of ids.slice(0, 50)) expect(monsterFor(id)).toEqual(monsterFor(id))
  })

  // Saved nowhere, so a change here would silently give everyone a new face.
  it("does not change between versions", () => {
    expect(monsterFor("00000000-0000-4000-8000-000000000001")).toMatchInlineSnapshot(`
      {
        "body": "dome",
        "eyes": "two",
        "gaze": 0,
        "mark": "none",
        "mouth": "fangs",
        "palette": [
          "#FF595E",
          "#FFCA3A",
          "#6A4C93",
        ],
        "swapped": false,
        "top": "bobble",
      }
    `)
  })

  it.each([
    ["palette", palettes],
    ["swapped", [false, true]],
    ["body", bodies],
    ["top", tops],
    ["eyes", eyes],
    ["mouth", mouths],
    ["mark", marks],
    ["gaze", [-1, 0, 1]],
  ] as const)("uses every %s about equally often", (part, options) => {
    const expected = ids.length / options.length
    for (const option of options) {
      const count = ids.filter((id) => monsterFor(id)[part] === option).length
      expect(count).toBeGreaterThan(expected * 0.75)
      expect(count).toBeLessThan(expected * 1.25)
    }
  })

  it("rarely gives two people the same monster", () => {
    const different = new Set(ids.map((id) => JSON.stringify(monsterFor(id))))
    expect(different.size).toBeGreaterThan(ids.length * 0.9)
  })
})
