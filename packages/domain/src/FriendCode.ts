import { type Option, Schema } from "effect"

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

/**
 * Reads a code someone typed, pasted or scanned. Accepts a bare code in any
 * case, with spaces or dashes, or a whole `/add/<code>` link.
 */
export const parseFriendCode = (text: string): Option.Option<FriendCode> => {
  const fromLink = /\/add\/([^/?#]+)/.exec(text)?.[1]
  const code = (fromLink ?? text)
    .toUpperCase()
    .replace(/[\s-]/g, "")
    .replace(/O/g, "0")
    .replace(/[IL]/g, "1")
  return Schema.decodeUnknownOption(FriendCode)(code)
}
