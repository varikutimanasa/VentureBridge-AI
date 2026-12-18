/** @type {import('next').NextConfig} */
const configuredBackendUrl = process.env.BACKEND_URL;
const BACKEND_URL = configuredBackendUrl
  ? configuredBackendUrl.startsWith("http")
    ? configuredBackendUrl
    : `https://${configuredBackendUrl}`
  : "http://127.0.0.1:8000";

const nextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  experimental: { proxyTimeout: 55000 },
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${BACKEND_URL}/api/:path*` }];
  },
};

export default nextConfig;
