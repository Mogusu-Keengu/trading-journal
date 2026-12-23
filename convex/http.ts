// import { httpRouter } from "convex/server";
// import { ConvexError } from "convex/values";
// import { internal } from "./_generated/api";
// import { httpAction } from "./_generated/server";
// import { sha256Hex } from "./model";

// const http = httpRouter();

// const json = (body: unknown, status = 200) =>
//   new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

// // The MT5 Expert Advisor posts here. Auth is the account's API key (compared by SHA-256 hash).
// http.route({
//   path: "/ingest",
//   method: "POST",
//   handler: httpAction(async (ctx, req) => {
//     const key = (req.headers.get("x-api-key") ?? "").trim();
//     if (!key) return json({ error: "missing x-api-key header" }, 401);
//     let payload: unknown;
//     try {
//       payload = await req.json();
//     } catch {
//       return json({ error: "body must be JSON" }, 400);
//     }
//     try {
//       const res = await ctx.runMutation(internal.ingest.run, { apiKeyHash: await sha256Hex(key), payload });
//       return json(res);
//     } catch (e) {
//       if (e instanceof ConvexError) {
//         const d = e.data as { status?: number; message?: string } | string;
//         return typeof d === "string" ? json({ error: d }, 400) : json({ error: d.message ?? "rejected" }, d.status ?? 400);
//       }
//       console.error("ingest failed", e);
//       return json({ error: "server error" }, 500);
//     }
//   }),
// });

// http.route({ path: "/health", method: "GET", handler: httpAction(async () => json({ ok: true, time: new Date().toISOString() })) });

// export default http;


import { httpRouter } from "convex/server";
import { ConvexError } from "convex/values";
import { internal } from "./_generated/api";
import { httpAction } from "./_generated/server";
import { sha256Hex } from "./model";

const http = httpRouter();

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

// The MT5 Expert Advisor posts here. Auth is the account's API key (compared by SHA-256 hash).
http.route({
  path: "/ingest",
  method: "POST",
  handler: httpAction(async (ctx, req) => {
    const key = (req.headers.get("x-api-key") ?? "").trim();
    if (!key) return json({ error: "missing x-api-key header" }, 401);
    let payload: unknown;
    try {
      payload = await req.json();
    } catch {
      return json({ error: "body must be JSON" }, 400);
    }
    try {
      const res = await ctx.runMutation(internal.ingest.run, { apiKeyHash: await sha256Hex(key), payload });
      return json(res);
    } catch (e) {
      if (e instanceof ConvexError) {
        const d = e.data as { status?: number; message?: string } | string;
        return typeof d === "string" ? json({ error: d }, 400) : json({ error: d.message ?? "rejected" }, d.status ?? 400);
      }
      console.error("ingest failed", e);
      return json({ error: "server error" }, 500);
    }
  }),
});

http.route({ path: "/health", method: "GET", handler: httpAction(async () => json({ ok: true, time: new Date().toISOString() })) });

const page = (title: string, body: string) =>
  new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>body{font-family:system-ui,sans-serif;max-width:680px;margin:40px auto;padding:0 16px;line-height:1.6;color:#222}</style></head><body><h1>${title}</h1>${body}</body></html>`,
    { status: 200, headers: { "content-type": "text/html; charset=utf-8" } },
  );

http.route({
  path: "/privacy",
  method: "GET",
  handler: httpAction(async () =>
    page(
      "Trade Journal - Privacy Policy",
      `<p>Trade Journal is a personal trading journal. When you sign in with Google we receive your name, email address and profile picture, only to identify your account.</p>
<p>We store the trading data you or your MetaTrader EA send (trades, balances, notes, screenshots). It is visible only to your own account and is never sold or shared with third parties.</p>
<p>You can delete your accounts and trades inside the app at any time. To have your whole user record deleted, contact the site owner.</p>`,
    ),
  ),
});

http.route({
  path: "/terms",
  method: "GET",
  handler: httpAction(async () =>
    page(
      "Trade Journal - Terms of Service",
      `<p>Trade Journal is provided as is, without warranty. It is a record-keeping tool and does not give financial advice. You are responsible for your trading decisions and for keeping your API keys secret. The owner may suspend accounts that abuse the service.</p>`,
    ),
  ),
});

export default http;