import { v } from "convex/values";
import { mutation } from "./_generated/server";
import { DEFAULT_SETTINGS, requireUser } from "./model";

export const save = mutation({
  args: {
    patch: v.object({
      currencySymbol: v.optional(v.string()),
      setups: v.optional(v.array(v.string())),
      mistakes: v.optional(v.array(v.string())),
      sessions: v.optional(v.array(v.object({ name: v.string(), start: v.string(), end: v.string(), color: v.string() }))),
    }),
  },
  handler: async (ctx, { patch }) => {
    const userId = await requireUser(ctx);
    const prev = await ctx.db.query("settings").withIndex("by_user", (q) => q.eq("userId", userId)).unique();
    const clean = { ...patch, ...(patch.currencySymbol !== undefined ? { currencySymbol: patch.currencySymbol.slice(0, 3) || "$" } : {}) };
    if (patch.sessions) {
      const hhmm = /^([01]\d|2[0-3]):[0-5]\d$/;
      clean.sessions = patch.sessions
        .slice(0, 8)
        .map((s) => ({ name: s.name.trim().slice(0, 24), start: s.start, end: s.end, color: s.color.slice(0, 9) }))
        .filter((s) => s.name && hhmm.test(s.start) && hhmm.test(s.end));
    }
    if (prev) await ctx.db.patch(prev._id, clean);
    else await ctx.db.insert("settings", { userId, ...DEFAULT_SETTINGS, ...clean });
    return null;
  },
});
