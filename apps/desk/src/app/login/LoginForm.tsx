'use client';

import { useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { ApiError, api } from '@/lib/api';

const MESSAGES: Record<string, string> = {
  invalid_credentials: 'That username and password do not match the Nina’s administrator account.',
  otp_required: 'Enter the 6-digit code from your authenticator app.',
  invalid_otp: 'That code is not valid. Wait for a new code and try again.',
  mfa_not_provisioned: 'This account has no authenticator set up. Ask for it to be provisioned with create_desk_admin --totp.',
  throttled: 'Too many attempts. Wait a minute before trying again.',
};

function safeNext(value: string | null, origin: string) {
  const fallback = new URL('/orders', origin);
  if (!value) return fallback;
  try {
    const target = new URL(value, origin);
    const deskPaths = ['/orders', '/inbox', '/map', '/menu'];
    return target.origin === origin && deskPaths.includes(target.pathname) ? target : fallback;
  } catch {
    return fallback;
  }
}

export function LoginForm() {
  const params = useSearchParams();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [needsOtp, setNeedsOtp] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api('staff/login', { method: 'POST', body: { username, password, ...(needsOtp ? { otp } : {}) } });
      window.location.assign(safeNext(params.get('next'), window.location.origin));
    } catch (err) {
      const code = err instanceof ApiError ? (err.status === 429 ? 'throttled' : String(err.body.code ?? '')) : '';
      if (code === 'otp_required' || code === 'invalid_otp') setNeedsOtp(true);
      setError(MESSAGES[code] ?? 'Sign-in is unavailable right now. Check the connection and try again.');
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate>
      <h1 style={{ fontSize: 32 }}>Sign in</h1>
      <p className="muted">For the Nina’s administrator only. There is no staff sign-up.</p>
      <label className="field">
        Username
        <input autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} required />
      </label>
      <label className="field">
        Password
        <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
      </label>
      {needsOtp ? (
        <label className="field">
          Authenticator code
          <input inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))} autoFocus />
        </label>
      ) : null}
      {error ? (
        <p className="formerror" role="alert">
          {error}
        </p>
      ) : null}
      <button className="primary" type="submit" disabled={busy || !username || !password}>
        {busy ? 'Signing in…' : 'Sign in'}
      </button>
    </form>
  );
}
