import { Schema } from "effect"

/** Crockford base32: leaves out I, L, O and U, which are easy to misread. */
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"
const LENGTH = 8

/** An 8-character code that others use to find you. Stored without a separator. */
export const FriendCode = Schema.String.check(
  Schema.isPattern(new RegExp(`^[${ALPHABET}]{${LENGTH}}$`)),
).pipe(Schema.brand("FriendCode"))
export type FriendCode = typeof FriendCode.Type

/** Builds a code from 8 random bytes. 256 is a multiple of 32, so every character is equally likely. */
export const friendCodeFromBytes = (bytes: Uint8Array): FriendCode => {
  if (bytes.length !== LENGTH) {
    throw new RangeError(`Expected ${LENGTH} bytes, got ${bytes.length}`)
  }
  return FriendCode.make(Array.from(bytes, (byte) => ALPHABET[byte % ALPHABET.length]).join(""))
}

/** Formats a code for display, e.g. `7K2M-Q9XD`. */
export const formatFriendCode = (code: FriendCode): string => `${code.slice(0, 4)}-${code.slice(4)}`
