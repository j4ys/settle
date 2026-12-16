import { randomBytes } from "node:crypto"
import { type FriendCode, friendCodeFromBytes } from "@settle/domain"

export const newFriendCode = (): FriendCode => friendCodeFromBytes(randomBytes(8))
