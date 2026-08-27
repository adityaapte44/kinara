"""
limiter.py — Single shared slowapi Limiter instance.

Every module that needs @limiter.limit(...) or app.state.limiter must import
this same object. slowapi's RateLimitExceeded handler and header injection
both read from request.app.state.limiter, so a route decorated with a
*different* Limiter instance than the one registered on app.state ends up
with mismatched rate-limit accounting and response headers.
"""
from slowapi import Limiter
from slowapi.util import get_remote_address

limiter = Limiter(key_func=get_remote_address)
