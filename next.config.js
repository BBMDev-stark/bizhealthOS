/** @type {import('next').NextConfig} */
const nextConfig = {
  /**
   * FIX: Rewrites nội bộ — KHÔNG rewrite sang localhost:5000
   * /api/v1/:path* → /api/:path* (Next.js serverless functions)
   */
  async rewrites() {
    return [
      {
        source: '/api/v1/:path*',
        destination: '/api/:path*',
      },
    ];
  },
};
module.exports = nextConfig;
