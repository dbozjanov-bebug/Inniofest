import { NextResponse, type NextRequest } from "next/server";

/**
 * Hosted mode only (for example on Vercel, with the API on another host).
 * Forwards /api/* to QORGAN_API_URL with a shared secret and the visitor's IP, so the API can
 * refuse anything that didn't come through this front end (see backend/app/edge.py).
 * Without QORGAN_EDGE_SECRET (the Docker stack, local dev) this does nothing and the
 * rewrite in next.config.ts or the nginx edge proxy handles /api as before.
 */
export function proxy(req: NextRequest) {
  const upstream = process.env.QORGAN_API_URL;
  const secret = process.env.QORGAN_EDGE_SECRET;
  if (!upstream || !secret) return NextResponse.next();

  const target = new URL(req.nextUrl.pathname + req.nextUrl.search, upstream);
  const headers = new Headers(req.headers);
  // Vercel overwrites x-forwarded-for with the address that connected to it, so the leftmost entry
  // is the visitor. Anything a visitor sends in our own headers is replaced here.
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim();
  headers.set("x-qorgan-edge", secret);
  if (ip) headers.set("x-qorgan-client-ip", ip); else headers.delete("x-qorgan-client-ip");
  headers.delete("host");
  return NextResponse.rewrite(target, { request: { headers } });
}

export const config = { matcher: "/api/:path*" };
