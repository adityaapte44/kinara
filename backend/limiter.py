"""
limiter.py — Single shared slowapi Limiter instance.

Every module that needs @limiter.limit(...) or app.state.limiter must import
this same object. slowapi's RateLimitExceeded handler and header injection
both read from request.app.state.limiter, so a route decorated with a
*different* Limiter instance than the one registered on app.state ends up
with mismatched rate-limit accounting and response headers.
"""
import ipaddress
import logging
import os

from fastapi import Request
from slowapi import Limiter
from slowapi.util import get_remote_address

logger = logging.getLogger("kinara.limiter")


def client_ip(request: Request) -> str:
    """The visitor's address, for rate limits and the guest demo limit.

    On Render, request.client comes from X-Forwarded-For, whose first entry the
    visitor can make up. Render's traffic arrives through Cloudflare, which
    always sets CF-Connecting-IP itself, so use that there. Anywhere else a
    visitor could send that header, so it's ignored.
    """
    address = get_remote_address(request)
    if os.getenv("RENDER"):
        header = request.headers.get("CF-Connecting-IP")
        if header:
            address = header.strip()
        else:
            logger.warning("No CF-Connecting-IP header; client IPs can be spoofed")
    try:
        ip = ipaddress.ip_address(address)
    except ValueError:
        return address[:64]
    if ip.version == 6:
        # One visitor usually controls a whole /64, so count it as one address
        return str(ipaddress.ip_network((ip, 64), strict=False))
    return str(ip)


limiter = Limiter(key_func=client_ip)
