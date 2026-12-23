// Developer helpers. These are `internal`, so browsers can never call them; run them from the CLI, e.g.
//   npx convex run dev:seed '{"email":"me@example.com","apiKeyHash":"<sha256 of a test key>"}'
import { v } from "convex/values";
import { internalMutation, internalQuery } from "./_generated/server";
import { loadDemoImpl } from "./demo";
import { metaImpl, pullImpl } from "./sync";

export const seed = internalMutation({
  args: { email: v.string(), apiKeyHash: v.string(), login: v.optional(v.number()) },
  handler: async (ctx, { email, apiKeyHash, login }) => {
    const existing = await ctx.db.query("users").withIndex("by_email", (q) => q.eq("email", email)).first();
    const userId = existing?._id ?? (await ctx.db.insert("users", { email, name: "Test user" }));
    const accountId = await ctx.db.insert("accounts", {
      userId, name: "Test live", login, type: "live", currency: "USD", startBalance: 10000, color: "#4ade80",
      enabled: true, apiKeyHash, apiKeyPrefix: "tj_test", balance: 10000, equity: 10000,
    });
    return { userId, accountId };
  },
});

export const loadDemoAs = internalMutation({ args: { userId: v.id("users") }, handler: async (ctx, { userId }) => loadDemoImpl(ctx, userId) });

export const pullAs = internalQuery({
  args: { userId: v.id("users"), since: v.number(), limit: v.optional(v.number()) },
  handler: async (ctx, { userId, since, limit }) => pullImpl(ctx, userId, since, limit ?? 500),
});

export const metaAs = internalQuery({ args: { userId: v.id("users") }, handler: async (ctx, { userId }) => metaImpl(ctx, userId) });
