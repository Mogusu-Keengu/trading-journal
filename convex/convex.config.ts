import { defineApp } from "convex/server";
import { v } from "convex/values";
import auth from "@convex-dev/auth/convex.config.js";
import authGoogle from "@convex-dev/auth/components/google/convex.config.js";

// These two are set on the Convex deployment (see README, "Google login").
const app = defineApp({
  env: {
    AUTH_GOOGLE_CLIENT_ID: v.string(),
    AUTH_GOOGLE_CLIENT_SECRET: v.string(),
  },
});

// Core sessions component + the Google OAuth component.
app.use(auth);
app.use(authGoogle, {
  httpPrefix: "/oauth/google", // callback URL: <CONVEX_SITE_URL>/oauth/google/callback
  env: {
    CLIENT_ID: app.env.AUTH_GOOGLE_CLIENT_ID,
    CLIENT_SECRET: app.env.AUTH_GOOGLE_CLIENT_SECRET,
  },
});

export default app;
