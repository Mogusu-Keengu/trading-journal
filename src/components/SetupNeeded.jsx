import React from 'react';

export default function SetupNeeded() {
  return (
    <div className="grid min-h-full place-items-center p-6">
      <div className="card w-full max-w-lg p-6 text-sm leading-relaxed text-zinc-300">
        <h1 className="mb-2 text-lg font-semibold text-zinc-100">Connect your Convex backend</h1>
        <p>This page can't find <code className="rounded bg-zinc-800 px-1">VITE_CONVEX_URL</code>. In the project folder run:</p>
        <pre className="my-3 overflow-auto rounded-md bg-zinc-900 p-3 text-xs text-zinc-200">npx convex dev</pre>
        <p>It creates your deployment and writes the URL to <code className="rounded bg-zinc-800 px-1">.env.local</code>. Then restart <code className="rounded bg-zinc-800 px-1">npm run dev:web</code>. On Netlify, build with <code className="rounded bg-zinc-800 px-1">npx convex deploy --cmd "npm run build"</code>, which sets the variable for you.</p>
      </div>
    </div>
  );
}
