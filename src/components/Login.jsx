import React, { useState } from 'react';
import { useSignInWithGoogle } from '@convex-dev/auth/methods/google/react';
import { useOauth } from '@convex-dev/auth/methods/oauth/react';
import { convexApi } from '../lib/api.js';

const REASONS = {
  ACCESS_DENIED: 'Google sign-in was cancelled.',
  EXPIRED: 'That sign-in link expired. Please try again.',
  INVALID_FLOW: 'Sign-in could not be completed. Please try again.',
  OTHER_ERROR: 'Sign-in failed. If this is your first time, check that your Google email is the one allowed in ALLOWED_EMAILS.',
};

export default function Login() {
  const { signIn } = useSignInWithGoogle(convexApi.auth);
  const { flowError } = useOauth();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const go = async () => {
    setBusy(true);
    setErr('');
    const res = await signIn({ redirectTo: window.location.origin });
    if (res?.status === 'error') { setErr(REASONS.OTHER_ERROR); setBusy(false); }
  };

  const message = err || (flowError ? REASONS[flowError.error] || REASONS.OTHER_ERROR : '');

  return (
    <div className="grid min-h-full place-items-center p-6">
      <div className="card w-full max-w-sm p-7 text-center">
        <div className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-xl bg-accent text-xl font-black text-black">TJ</div>
        <h1 className="text-lg font-semibold text-zinc-100">Trade Journal</h1>
        <p className="mt-1 text-xs leading-relaxed text-zinc-500">Sign in to see your MT5 accounts, trades and notes.</p>
        <button
          onClick={go}
          disabled={busy}
          className="mt-6 flex w-full items-center justify-center gap-3 rounded-md border border-line bg-white px-4 py-2.5 text-sm font-medium text-zinc-900 transition hover:bg-zinc-100 disabled:opacity-60"
        >
          <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
            <path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.6-.4-3.9z" />
            <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
            <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
            <path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z" />
          </svg>
          {busy ? 'Opening Google…' : 'Continue with Google'}
        </button>
        {message && <p className="mt-4 text-xs leading-relaxed text-loss">{message}</p>}
      </div>
    </div>
  );
}
