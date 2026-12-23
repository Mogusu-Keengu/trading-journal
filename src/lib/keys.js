// API keys are created here in the browser: only the SHA-256 hash is sent to Convex,
// so the key itself is never stored anywhere and is shown to you exactly once.
export async function sha256Hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function generateKey() {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return 'tj_' + [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function newKeyPair() {
  const key = generateKey();
  return { key, apiKeyHash: await sha256Hex(key), apiKeyPrefix: key.slice(0, 7) };
}
