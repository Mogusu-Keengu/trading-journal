import { ConvexError, v } from "convex/values";
import { mutation } from "./_generated/server";
import { clientTrade, requireUser } from "./model";

// Only your own journaling fields can be edited; MT5 fields are read-only.
export const update = mutation({
  args: {
    id: v.id("trades"),
    patch: v.object({
      setup: v.optional(v.string()),
      tags: v.optional(v.array(v.string())),
      mistakes: v.optional(v.array(v.string())),
      emotion: v.optional(v.string()),
      rating: v.optional(v.number()),
      notes: v.optional(v.string()),
      attachments: v.optional(v.array(v.string())),
    }),
  },
  handler: async (ctx, { id, patch }) => {
    const userId = await requireUser(ctx);
    const t = await ctx.db.get(id);
    if (!t || t.userId !== userId) throw new ConvexError("Trade not found");
    await ctx.db.patch(id, { ...patch, updatedAt: Date.now() });
    return clientTrade((await ctx.db.get(id))!);
  },
});
