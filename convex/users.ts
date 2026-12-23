import { vGoogleProfile } from "@convex-dev/auth/methods/google/server";
import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError, v } from "convex/values";
import { internalMutation, query } from "./_generated/server";

/**
 * Runs once, the first time a Google account signs in.
 * Only the owner may create an account:
 *  - if ALLOWED_EMAILS is set (comma separated), only those addresses can sign up;
 *  - if OPEN_SIGNUP=true, anyone with a verified Google account can sign up (data is still private per user);
 *  - otherwise the very first person to sign in becomes the owner and sign-ups then close.
 */
export const createUserGoogle = internalMutation({
  args: { method: v.object({ name: v.literal("google"), profile: vGoogleProfile }) },
  returns: v.id("users"),
  handler: async (ctx, { method }) => {
    const { profile } = method;
    const email = profile.email?.trim().toLowerCase();
    if (!email || !profile.emailVerified) {
      throw new ConvexError("Your Google account needs a verified email address.");
    }
    const allowed = (process.env.ALLOWED_EMAILS ?? "")
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean);
    if (process.env.OPEN_SIGNUP === "true") {
      // anyone with a verified Google account may sign up; each user only ever sees their own data
    } else if (allowed.length > 0) {
      if (!allowed.includes(email)) throw new ConvexError("This Google account is not allowed to use this journal.");
    } else if ((await ctx.db.query("users").first()) !== null) {
      throw new ConvexError("Sign-ups are closed. Set ALLOWED_EMAILS to invite more people.");
    }
    return await ctx.db.insert("users", { email, name: profile.name, image: profile.picture });
  },
});

export const me = query({
  args: {},
  handler: async (ctx) => {
    const id = await getAuthUserId(ctx);
    if (!id) return null;
    const u = await ctx.db.get(id);
    return u ? { id: u._id as string, email: u.email, name: u.name ?? null, image: u.image ?? null } : null;
  },
});