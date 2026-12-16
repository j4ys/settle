import { randomBytes } from "node:crypto"
import { friendCodeFromBytes } from "@settle/domain"
import type { BetterAuthOptions } from "better-auth"

/**
 * How Better Auth's tables map onto ours. The tables are created by our own
 * migrations. `test/auth-schema.test.ts` checks that the two agree.
 */
export const schemaOptions = {
  user: {
    modelName: "users",
    fields: {
      emailVerified: "email_verified",
      createdAt: "created_at",
      updatedAt: "updated_at",
    },
    additionalFields: {
      friendCode: {
        type: "string",
        fieldName: "friend_code",
        required: true,
        unique: true,
        // Clients cannot set this field.
        input: false,
        defaultValue: () => friendCodeFromBytes(randomBytes(8)),
      },
    },
  },
  session: {
    modelName: "sessions",
    fields: {
      userId: "user_id",
      expiresAt: "expires_at",
      ipAddress: "ip_address",
      userAgent: "user_agent",
      createdAt: "created_at",
      updatedAt: "updated_at",
    },
  },
  account: {
    modelName: "accounts",
    fields: {
      userId: "user_id",
      accountId: "account_id",
      providerId: "provider_id",
      accessToken: "access_token",
      refreshToken: "refresh_token",
      idToken: "id_token",
      accessTokenExpiresAt: "access_token_expires_at",
      refreshTokenExpiresAt: "refresh_token_expires_at",
      createdAt: "created_at",
      updatedAt: "updated_at",
    },
  },
  verification: {
    modelName: "verifications",
    fields: {
      expiresAt: "expires_at",
      createdAt: "created_at",
      updatedAt: "updated_at",
    },
  },
  advanced: { database: { generateId: "uuid" } },
} as const satisfies BetterAuthOptions
