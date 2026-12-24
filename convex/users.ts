import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError, v } from "convex/values";
import { internalMutation, query } from "./_generated/server";
import { components } from "./_generated/api";

/**
 * Runs once for every new account (username + password sign-up).
 *  - OPEN_SIGNUP=true  -> anyone can create an account; each user only ever sees their own data.
 *  - otherwise         -> only the very first account can be created, then sign-ups close.
 */
export const createUserPassword = internalMutation({
  args: { method: v.object({ name: v.literal("usernamePassword"), profile: v.any() }) },
  returns: v.id("users"),
  handler: async (ctx) => {
    if (process.env.OPEN_SIGNUP !== "true" && (await ctx.db.query("users").first()) !== null) {
      throw new ConvexError("Sign-ups are closed on this journal.");
    }
    return await ctx.db.insert("users", {});
  },
});

export const me = query({
  args: {},
  handler: async (ctx) => {
    const id = await getAuthUserId(ctx);
    if (!id) return null;
    const u = await ctx.db.get(id);
    if (!u) return null;
    const username = await ctx.runQuery(components.authUsername.public.getUsername, { userId: id as string });
    return { id: u._id as string, email: null, username, name: username ?? u.name ?? null, image: null };
  },
});
