import type { NextConfig } from 'next';

// The desk talks to Django through this same origin, so the session cookie stays first-party,
// HTTP-only and SameSite=Lax, and CSRF checks see a same-origin request.
const API_ORIGIN = process.env.NINAS_API_ORIGIN ?? 'http://127.0.0.1:8000';

const nextConfig: NextConfig = {
  // Development only: other devices on the Wi-Fi (a tablet, a phone) open the dev server by this
  // computer's address, e.g. NINAS_DEV_HOSTS=192.168.1.11 npm run dev. Production builds ignore it.
  allowedDevOrigins: (process.env.NINAS_DEV_HOSTS ?? '').split(',').map((host) => host.trim()).filter(Boolean),
  reactStrictMode: true,
  poweredByHeader: false,
  devIndicators: false,
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${API_ORIGIN}/api/:path*` }];
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'same-origin' },
          { key: 'Permissions-Policy', value: 'geolocation=(), camera=(), microphone=()' },
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        ],
      },
    ];
  },
};

export default nextConfig;
