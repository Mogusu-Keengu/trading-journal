import React, { useState } from 'react';
import { useSignInWithUsernamePassword, useSignUpWithUsernamePassword } from '@convex-dev/auth/methods/username-password/react';
import { convexApi } from '../lib/api.js';

const MESSAGES = {
  INVALID_CREDENTIALS: 'Wrong username or password.',
  USER_NOT_FOUND: 'No account with that username. Use "Create account" first.',
  RATE_LIMITED: 'Too many attempts. Wait a minute and try again.',
  PASSWORD_TOO_SHORT: (e) => `Password must be at least ${e.minimumLength} characters.`,
  PASSWORD_TOO_LONG: 'Password is too long.',
  PASSWORD_TOO_COMMON: 'That password is too common. Pick a stronger one.',
  PASSWORD_HAS_SURROUNDING_WHITESPACE: 'Password cannot start or end with a space.',
  USERNAME_TOO_SHORT: (e) => `Username must be at least ${e.minimumLength} characters.`,
  USERNAME_TOO_LONG: 'Username is too long.',
  USERNAME_HAS_SURROUNDING_WHITESPACE: 'Username cannot start or end with a space.',
  USERNAME_HAS_INVALID_CHARACTERS: 'Username can only use letters, numbers and . _ -',
  USERNAME_TAKEN: 'That username is taken. Try another.',
  OTHER_ERROR: 'Something went wrong. If you are creating the first account on a closed journal, sign-ups may be closed (the owner can set OPEN_SIGNUP).',
};

function explain(result) {
  const e = result?.userError;
  if (!e) return MESSAGES.OTHER_ERROR;
  const m = MESSAGES[e.error] ?? MESSAGES.OTHER_ERROR;
  return typeof m === 'function' ? m(e) : m;
}

export default function Login() {
  const { signIn, pending: signingIn } = useSignInWithUsernamePassword(convexApi.auth);
  const { signUp, pending: signingUp } = useSignUpWithUsernamePassword(convexApi.auth);
  const [mode, setMode] = useState('in');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const busy = signingIn || signingUp;

  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    const creds = { username: username.trim(), password };
    const res = mode === 'in' ? await signIn(creds) : await signUp(creds);
    if (res?.status !== 'complete') setErr(explain(res));
  };

  const input = 'w-full rounded-md border border-line bg-panel2 px-3 py-2.5 text-sm text-zinc-100 outline-none focus:border-accent';

  return (
    <div className="grid min-h-full place-items-center p-6">
      <form onSubmit={submit} className="card w-full max-w-sm p-7">
        <div className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-xl bg-accent text-xl font-black text-black">TJ</div>
        <h1 className="text-center text-lg font-semibold text-zinc-100">Trade Journal</h1>
        <p className="mt-1 text-center text-xs leading-relaxed text-zinc-500">
          {mode === 'in' ? 'Sign in to see your MT5 accounts, trades and notes.' : 'Create your own private journal.'}
        </p>

        <div className="mt-5 grid grid-cols-2 rounded-md border border-line p-0.5 text-xs">
          {[['in', 'Sign in'], ['up', 'Create account']].map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => { setMode(k); setErr(''); }}
              className={`rounded px-3 py-1.5 font-medium ${mode === k ? 'bg-accent text-black' : 'text-zinc-400 hover:text-zinc-200'}`}
            >
              {label}
            </button>
          ))}
        </div>

        <label className="mt-4 block text-[11px] font-medium uppercase tracking-wide text-zinc-500">Username</label>
        <input id="username" name="username" className={`${input} mt-1`} value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" autoCapitalize="none" required disabled={busy} />

        <label className="mt-3 block text-[11px] font-medium uppercase tracking-wide text-zinc-500">Password</label>
        <input id="password" name="password" type="password" className={`${input} mt-1`} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === 'in' ? 'current-password' : 'new-password'} required disabled={busy} />

        <button type="submit" disabled={busy} className="mt-5 w-full rounded-md bg-accent px-4 py-2.5 text-sm font-semibold text-black transition hover:brightness-110 disabled:opacity-60">
          {busy ? 'Please wait…' : mode === 'in' ? 'Sign in' : 'Create account'}
        </button>
        {err && <p className="mt-4 text-xs leading-relaxed text-loss">{err}</p>}
      </form>
    </div>
  );
}
