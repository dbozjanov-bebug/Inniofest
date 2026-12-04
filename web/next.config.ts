import type { NextConfig } from "next";

const backend = process.env.QORGAN_API_URL || "http://127.0.0.1:8000";
const isDev = process.env.NODE_ENV !== "production";

// Strict CSP: no third-party origins at all. No analytics, no external fonts, no CDNs.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "media-src 'self' blob:",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

const config: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  reactStrictMode: true,
  async redirects() {
    // Routes before the v2 structure keep working (bookmarks, notifications, the PWA, mobile links).
    const r = (source: string, destination: string) => ({ source, destination, permanent: true });
    return [
      r("/check", "/app/scanner"), r("/check/:p*", "/app/scanner/:p*"),
      r("/dashboard", "/app"), r("/result", "/app/scanner"),
      r("/academy/progress", "/app/academy/path"), r("/academy", "/app/academy"), r("/academy/:p*", "/app/academy/:p*"),
      r("/simulator", "/app/simulator"), r("/simulator/:p*", "/app/simulator/:p*"),
      r("/radar", "/app/radar"), r("/history", "/app/history"), r("/profile", "/app/profile"),
      r("/settings/privacy", "/app/settings"), r("/family", "/app/family"),
      r("/missions", "/app/challenges"), r("/achievements", "/app/challenges"), r("/leaderboard", "/app/challenges"),
    ];
  },
  async rewrites() {
    return [{ source: "/api/v1/:path*", destination: `${backend}/api/v1/:path*` }];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default config;
