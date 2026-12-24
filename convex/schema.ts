import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

const rules = v.object({
  profitTarget: v.optional(v.number()),
  maxDailyLoss: v.optional(v.number()),
  maxTotalLoss: v.optional(v.number()),
});
const direction = v.union(v.literal("Long"), v.literal("Short"));

export default defineSchema({
  users: defineTable({
    email: v.optional(v.string()),
    name: v.optional(v.string()),
    image: v.optional(v.string()),
  }).index("by_email", ["email"]),

  // One row per MT5 account. The API key itself is never stored, only its SHA-256 hash.
  accounts: defineTable({
    userId: v.id("users"),
    name: v.string(),
    login: v.optional(v.number()),
    server: v.optional(v.string()),
    broker: v.optional(v.string()),
    type: v.union(v.literal("live"), v.literal("demo"), v.literal("prop")),
    currency: v.string(),
    startBalance: v.number(),
    color: v.string(),
    rules: v.optional(v.union(rules, v.null())),
    enabled: v.boolean(),
    leverage: v.optional(v.number()),
    apiKeyHash: v.string(),
    apiKeyPrefix: v.string(),
    balance: v.number(),
    equity: v.number(),
    margin: v.optional(v.number()),
    freeMargin: v.optional(v.number()),
    floating: v.optional(v.number()),
    lastSync: v.optional(v.number()),
    serverOffset: v.optional(v.number()),
    demo: v.optional(v.boolean()),
  })
    .index("by_user", ["userId"])
    .index("by_key", ["apiKeyHash"]),

  trades: defineTable({
    userId: v.id("users"),
    accountId: v.id("accounts"),
    positionId: v.number(),
    symbol: v.string(),
    direction,
    volume: v.number(),
    openTime: v.number(), // epoch ms (UTC)
    closeTime: v.number(),
    openPrice: v.number(),
    closePrice: v.number(),
    sl: v.number(),
    tp: v.number(),
    commission: v.number(),
    swap: v.number(),
    fee: v.number(),
    profit: v.number(),
    net: v.number(),
    risk: v.number(),
    rMultiple: v.optional(v.number()),
    durationSec: v.number(),
    mae: v.optional(v.number()),
    mfe: v.optional(v.number()),
    magic: v.number(),
    comment: v.string(),
    source: v.string(),
    demo: v.optional(v.boolean()),
    // your journaling, never overwritten by the EA
    setup: v.string(),
    tags: v.array(v.string()),
    mistakes: v.array(v.string()),
    emotion: v.string(),
    rating: v.number(),
    notes: v.string(),
    attachments: v.array(v.string()),
    updatedAt: v.number(), // drives the incremental Sync
  })
    .index("by_account_position", ["accountId", "positionId"])
    .index("by_user_updated", ["userId", "updatedAt"]),

  balanceOps: defineTable({
    userId: v.id("users"),
    accountId: v.id("accounts"),
    ticket: v.number(),
    time: v.number(),
    amount: v.number(),
    type: v.string(),
    comment: v.string(),
  }).index("by_account_ticket", ["accountId", "ticket"]),

  openPositions: defineTable({
    userId: v.id("users"),
    accountId: v.id("accounts"),
    ticket: v.number(),
    symbol: v.string(),
    direction,
    volume: v.number(),
    openTime: v.number(),
    openPrice: v.number(),
    price: v.number(),
    sl: v.number(),
    tp: v.number(),
    profit: v.number(),
    swap: v.number(),
  }).index("by_account", ["accountId"]),

  journal: defineTable({
    userId: v.id("users"),
    date: v.string(), // YYYY-MM-DD
    plan: v.optional(v.string()),
    bias: v.optional(v.string()),
    review: v.optional(v.string()),
    lessons: v.optional(v.string()),
    mood: v.optional(v.number()),
    followedPlan: v.optional(v.boolean()),
    grade: v.optional(v.string()),
    demo: v.optional(v.boolean()),
    updatedAt: v.number(),
  }).index("by_user_date", ["userId", "date"]),

  settings: defineTable({
    userId: v.id("users"),
    currencySymbol: v.string(),
    setups: v.array(v.string()),
    mistakes: v.array(v.string()),
    sessions: v.optional(v.array(v.object({ name: v.string(), start: v.string(), end: v.string(), color: v.string() }))),
  }).index("by_user", ["userId"]),
});
