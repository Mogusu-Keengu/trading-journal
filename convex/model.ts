import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";

/** The signed-in user, or a clear error. Every dashboard function starts with this. */
export async function requireUser(ctx: QueryCtx | MutationCtx): Promise<Id<"users">> {
  const id = await getAuthUserId(ctx);
  if (!id) throw new ConvexError("Not signed in");
  return id as Id<"users">;
}

/** Load an account and make sure it belongs to the user. */
export async function ownedAccount(ctx: QueryCtx | MutationCtx, userId: Id<"users">, id: Id<"accounts">) {
  const acc = await ctx.db.get(id);
  if (!acc || acc.userId !== userId) throw new ConvexError("Account not found");
  return acc;
}

export async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/* ---- shapes sent to the browser (ISO dates, `id` instead of `_id`) ---- */
const iso = (ms: number) => new Date(ms).toISOString();

export function clientTrade(t: Doc<"trades">) {
  const { _id, _creationTime, userId, positionId, openTime, closeTime, rMultiple, mae, mfe, ...rest } = t;
  return {
    ...rest,
    id: _id as string,
    accountId: t.accountId as string,
    ticket: positionId,
    openTime: iso(openTime),
    closeTime: iso(closeTime),
    rMultiple: rMultiple ?? null,
    mae: mae ?? null,
    mfe: mfe ?? null,
  };
}

export function clientAccount(a: Doc<"accounts">) {
  const { _id, _creationTime, userId, apiKeyHash, ...rest } = a;
  return { ...rest, id: _id as string, createdAt: iso(_creationTime), lastSync: a.lastSync ?? null };
}

export function clientOpen(o: Doc<"openPositions">) {
  const { _id, _creationTime, userId, openTime, ...rest } = o;
  return { ...rest, id: _id as string, accountId: o.accountId as string, openTime: iso(openTime) };
}

export function clientBalanceOp(o: Doc<"balanceOps">) {
  const { _id, _creationTime, userId, time, ...rest } = o;
  return { ...rest, id: _id as string, accountId: o.accountId as string, time: iso(time) };
}

export const DEFAULT_SETTINGS = {
  currencySymbol: "$",
  setups: ["Breakout", "Pullback", "Reversal", "Range fade", "News spike", "Trend continuation"],
  mistakes: ["FOMO", "Moved stop", "Oversized", "Early exit", "No setup", "Revenge trade", "Ignored plan", "Late entry"],
};
