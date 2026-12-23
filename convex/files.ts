import { ConvexError, v } from "convex/values";
import { mutation } from "./_generated/server";
import { requireUser } from "./model";

// Screenshot upload: 1) get a one-time upload URL, 2) POST the image to it, 3) ask for its public URL.
export const generateUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    await requireUser(ctx);
    return await ctx.storage.generateUploadUrl();
  },
});

export const urlFor = mutation({
  args: { storageId: v.id("_storage") },
  handler: async (ctx, { storageId }) => {
    await requireUser(ctx);
    const url = await ctx.storage.getUrl(storageId);
    if (!url) throw new ConvexError("File not found");
    return url;
  },
});
