import { v } from "convex/values";
import { mutation } from "./_generated/server";
import { DEFAULT_SETTINGS, requireUser } from "./model";

export const save = mutation({
  args: {
    patch: v.object({
      currencySymbol: v.optional(v.string()),
      setups: v.optional(v.array(v.string())),
      mistakes: v.optional(v.array(v.string())),
    }),
  },
  handler: async (ctx, { patch }) => {
    const userId = await requireUser(ctx);
    const prev = await ctx.db.query("settings").withIndex("by_user", (q) => q.eq("userId", userId)).unique();
    const clean = { ...patch, ...(patch.currencySymbol !== undefined ? { currencySymbol: patch.currencySymbol.slice(0, 3) || "$" } : {}) };
    if (prev) await ctx.db.patch(prev._id, clean);
    else await ctx.db.insert("settings", { userId, ...DEFAULT_SETTINGS, ...clean });
    return null;
  },
});
