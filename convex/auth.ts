import { setupConvexAuth } from "@convex-dev/auth/server";
import { setupGoogle } from "@convex-dev/auth/methods/google/server";
import { components, internal } from "./_generated/api";

const auth = setupConvexAuth({ component: components.auth });
export const { signOut, refreshSession, isAuthenticated } = auth;

// Where the browser may be sent back to after Google login.
// SITE_URL can hold several comma-separated origins, e.g. "https://my-journal.netlify.app".
const origins = new Set<string>(["http://localhost:5173", "http://127.0.0.1:5173"]);
for (const o of (process.env.SITE_URL ?? "").split(",")) {
  const t = o.trim().replace(/\/+$/, "");
  if (t) origins.add(t);
}

export const { startSignInWithGoogle, completeSignInWithGoogle } = setupGoogle(auth, {
  component: components.authGoogle,
  allowedRedirectOrigins: [...origins],
}).attachUserCallbacks({ createUser: internal.users.createUserGoogle });
