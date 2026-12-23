import { ConvexReactClient } from 'convex/react';

// `npx convex dev` writes VITE_CONVEX_URL into .env.local; on Netlify it is set by `npx convex deploy`.
export const convexUrl = import.meta.env.VITE_CONVEX_URL;
export const convex = convexUrl ? new ConvexReactClient(convexUrl) : null;
