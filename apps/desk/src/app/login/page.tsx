import { Suspense } from 'react';

import { LoginForm } from './LoginForm';

export const metadata = { title: 'Sign in · Nina’s Restaurant Desk' };

export default function LoginPage() {
  return (
    <div className="loginwrap">
      <div className="loginbox">
        <header>
          <span className="wordmark">NINA’S</span>
          <span className="brand-sub" style={{ display: 'block' }}>
            Restaurant
            <br />
            Desk
          </span>
        </header>
        <Suspense>
          <LoginForm />
        </Suspense>
      </div>
    </div>
  );
}
