/** @type {import('next').NextConfig} */
export default {
  // Same-origin proxy to Express, so the httpOnly session cookie just works.
  async rewrites() {
    return [
      { source: '/api/:path*', destination: `${process.env.BACKEND_URL || 'http://localhost:4000'}/api/:path*` },
    ];
  },
};
