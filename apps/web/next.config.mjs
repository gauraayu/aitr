import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
/** @type {import('next').NextConfig} */
const API = process.env.API_INTERNAL_URL || 'http://127.0.0.1:4000';
export default {
  reactStrictMode: true,
  poweredByHeader: false,
  output: 'standalone',
  outputFileTracingRoot: here, // the web app is its own project inside the monorepo
  webpack: (config) => {
    config.resolve.alias['@'] = path.join(here, 'src');
    return config;
  },
  async rewrites() {
    // In production Nginx routes /api, /uploads and /socket.io to the API; these rewrites make dev work on one origin.
    return [
      { source: '/api/:path*', destination: `${API}/api/:path*` },
      { source: '/uploads/:path*', destination: `${API}/uploads/:path*` },
    ];
  },
};
