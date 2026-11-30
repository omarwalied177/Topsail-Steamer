import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  // Allow the LAN address used during local development so Next.js dev
  // resources/HMR can be loaded from another device on the same network.
  allowedDevOrigins: ["192.168.1.3", "localhost"],
  // Keep Turbopack scoped to this app; a parent-level package-lock.json
  // can otherwise cause Next.js to infer the wrong workspace root.
  turbopack: {
    root: process.cwd(),
  },
};

export default nextConfig;
