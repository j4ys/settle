import { Schema } from "effect"

export const Category = Schema.Literals([
  "food",
  "groceries",
  "travel",
  "rent",
  "bills",
  "shopping",
  "entertainment",
  "health",
  "other",
])
export type Category = typeof Category.Type

/** A category someone chose themselves for a description. */
export class CategoryPick extends Schema.Class<CategoryPick>("@settle/domain/CategoryPick")({
  description: Schema.String,
  category: Category,
}) {}

/** Entries of two words win over single words, so "uber eats" is food. */
const wordList: Record<Exclude<Category, "other">, string> = {
  food: `
    breakfast, brunch, lunch, dinner, supper, snack, meal, food, restaurant, cafe, coffee, tea,
    chai, pizza, burger, sushi, ramen, noodle, biryani, dosa, thali, kebab, taco, sandwich, cake,
    dessert, ice cream, bakery, seafood, bbq, barbecue, buffet, takeaway, takeout, canteen, tiffin,
    drinks, beer, wine, cocktail, pub, bar, brewery, swiggy, zomato, uber eats, deliveroo,
    doordash, starbucks, mcdonalds, kfc, dominos, subway sandwich`,
  groceries: `
    grocery, groceries, supermarket, vegetable, veggie, veg, fruit, milk, egg, bread, rice, kirana,
    bigbasket, big basket, blinkit, zepto, instamart, swiggy instamart, dmart, costco, lidl, aldi,
    tesco, walmart, toiletries, household, detergent`,
  travel: `
    taxi, cab, uber, ola, rapido, lyft, grab, auto, rickshaw, bus, train, metro, tram, ferry,
    flight, airline, airport, indigo, irctc, petrol, diesel, fuel, parking, toll, fastag, hotel,
    hostel, airbnb, villa, resort, homestay, booking, scooter, bike rent, bike rental, car rent,
    car rental, visa, luggage, trip, travel`,
  rent: `
    rent, landlord, lease, security deposit, house deposit, flat deposit, mortgage, brokerage`,
  bills: `
    bill, electricity, power, water, gas, gas bill, phone bill, water bill, food bill, internet,
    wifi, broadband, recharge, mobile, jio, airtel, vodafone, maintenance, insurance, tax, maid,
    cleaner, cleaning, laundry, plumber, electrician, repair, subscription`,
  shopping: `
    shopping, clothes, shirt, shoe, dress, jacket, gift, present, amazon, flipkart, myntra, ikea,
    furniture, sofa, lamp, electronics, laptop, headphone, charger, book, stationery, toy, decor`,
  entertainment: `
    movie, cinema, film, netflix, spotify, hotstar, prime video, disney, concert, gig, show,
    theatre, theater, museum, zoo, aquarium, game, gaming, bowling, karaoke, party, club, festival,
    match, cricket, football, badminton, turf, trek, scuba, theme park`,
  health: `
    doctor, dentist, hospital, clinic, medicine, meds, pharmacy, chemist, apollo, medical, therapy,
    physio, gym, yoga, fitness, vitamin, vaccine, blood test, haircut, salon, spa`,
}

/** Lower case words without accents, punctuation or plain numbers. */
const wordsOf = (text: string): ReadonlyArray<string> =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .normalize("NFC")
    .toLowerCase()
    .replace(/['’]/g, "")
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .filter((word) => word !== "" && !/^\p{N}+$/u.test(word))

const known = new Map<string, Category>(
  Object.entries(wordList).flatMap(([category, words]) =>
    words.split(",").map((word) => [word.trim(), category as Category] as const),
  ),
)

const lookUp = (words: string) =>
  known.get(words) ?? known.get(words.replace(/s$/, "")) ?? known.get(words.replace(/es$/, ""))

const fromWordList = (words: ReadonlyArray<string>): Category | undefined => {
  const pairs = words.slice(1).map((word, index) => `${words[index]} ${word}`)
  for (const candidate of [...pairs, ...words]) {
    const category = lookUp(candidate)
    if (category !== undefined) return category
  }
  return undefined
}

/**
 * Guesses what an expense was for. What you picked before counts most: an
 * earlier description fits when all of its words are in this one, and the most
 * specific one wins. `picks` has the newest first. After that comes a list of
 * common words.
 */
export const guessCategory = (
  description: string,
  picks: ReadonlyArray<CategoryPick> = [],
): Category => {
  const words = wordsOf(description)
  let best: { readonly category: Category; readonly size: number } | undefined
  for (const pick of picks) {
    const picked = new Set(wordsOf(pick.description))
    if (picked.size <= (best?.size ?? 0)) continue
    if ([...picked].every((word) => words.includes(word))) {
      best = { category: pick.category, size: picked.size }
    }
  }
  return best?.category ?? fromWordList(words) ?? "other"
}
