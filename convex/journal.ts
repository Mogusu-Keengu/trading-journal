import { ConvexError, v } from "convex/values";
import { mutation } from "./_generated/server";
import { requireUser } from "./model";

export const save = mutation({
  args: {
    date: v.string(),
    patch: v.object({
      plan: v.optional(v.string()),
      bias: v.optional(v.string()),
      review: v.optional(v.string()),
      lessons: v.optional(v.string()),
      mood: v.optional(v.number()),
      followedPlan: v.optional(v.boolean()),
      grade: v.optional(v.string()),
    }),
  },
  handler: async (ctx, { date, patch }) => {
    const userId = await requireUser(ctx);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new ConvexError("Bad date");
    const prev = await ctx.db.query("journal").withIndex("by_user_date", (q) => q.eq("userId", userId).eq("date", date)).first();
    if (prev) await ctx.db.patch(prev._id, { ...patch, updatedAt: Date.now() });
    else await ctx.db.insert("journal", { userId, date, ...patch, updatedAt: Date.now() });
    return null;
  },
});
