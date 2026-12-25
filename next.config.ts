import type { NextConfig } from 'next'

const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-DNS-Prefetch-Control', value: 'on' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
]

const denyFraming = [{ key: 'X-Frame-Options', value: 'DENY' }]

const nextConfig: NextConfig = {
  headers: async () => [
    { source: '/(.*)', headers: securityHeaders },
    // Only the public root can be embedded. Spotify also returns to / after sign-in.
    { source: '/(.+)', headers: denyFraming },
    ...['code', 'state', 'error'].map(key => ({
      source: '/',
      has: [{ type: 'query' as const, key }],
      headers: denyFraming,
    })),
    {
      // Artwork pixels are immutable within a versioned path.
      source: '/:art(braille|ascii-art)/:version(v1|v2|v3|v4|v5)/:asset*',
      headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
    },
  ],
}

export default nextConfig
