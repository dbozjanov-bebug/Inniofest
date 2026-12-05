"""Trusted-edge mode for hosting behind a platform proxy (for example Vercel -> Render).

When QORGAN_EDGE_SECRET is set, the API accepts requests only from the web front end that knows
the secret. That front end passes the visitor's IP in X-Qorgan-Client-IP, which then replaces the
connection address (used for rate limits and salted IP hashes). Requests without the secret get
403, so nobody can bypass the front end or spoof an IP by calling the API host directly.
The health check stays open so the hosting platform can probe the service.
"""
from __future__ import annotations

import hmac
import ipaddress

from starlette.types import ASGIApp, Receive, Scope, Send

SECRET_HEADER = b"x-qorgan-edge"
IP_HEADER = b"x-qorgan-client-ip"
OPEN_PATHS = {"/api/v1/health"}


class TrustedEdgeMiddleware:
    def __init__(self, app: ASGIApp, secret: str) -> None:
        self.app = app
        self.secret = secret.encode()

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http" or scope.get("path") in OPEN_PATHS:
            await self.app(scope, receive, send)
            return
        headers = dict(scope.get("headers") or [])
        if not hmac.compare_digest(headers.get(SECRET_HEADER, b""), self.secret):
            await _forbidden(send)
            return
        raw = headers.get(IP_HEADER, b"").decode("latin-1").strip()
        try:
            ip = str(ipaddress.ip_address(raw))
        except ValueError:
            ip = None
        if ip:
            scope = dict(scope)
            scope["client"] = (ip, 0)
        # The secret never travels further into the app or its logs.
        scope["headers"] = [(k, v) for k, v in scope.get("headers", []) if k not in (SECRET_HEADER, IP_HEADER)]
        await self.app(scope, receive, send)


async def _forbidden(send: Send) -> None:
    body = b'{"detail":"forbidden"}'
    await send({"type": "http.response.start", "status": 403,
                "headers": [(b"content-type", b"application/json"), (b"content-length", str(len(body)).encode())]})
    await send({"type": "http.response.body", "body": body})
