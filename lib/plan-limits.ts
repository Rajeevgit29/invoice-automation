import config from "@/lib/config"
import { SELF_HOSTED_USER } from "@/models/users"
import { User } from "@/prisma/client"

// Separate from lib/auth.ts because the background worker has no web request to authenticate

export function isSubscriptionExpired(user: User) {
  if (config.selfHosted.isEnabled) {
    return false
  }
  return user.membershipExpiresAt && user.membershipExpiresAt < new Date()
}

export function isAiBalanceExhausted(user: User) {
  if (config.selfHosted.isEnabled || user.membershipPlan === SELF_HOSTED_USER.membershipPlan) {
    return false
  }
  return user.aiBalance <= 0
}
