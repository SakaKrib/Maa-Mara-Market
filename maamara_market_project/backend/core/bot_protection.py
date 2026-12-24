"""Cloudflare Turnstile ("humans only") and abuse limits.

Everything here is OFF until TURNSTILE_SECRET_KEY is set, so development and
tests are unaffected. The rate limits (login failures, M-Pesa prompts per phone
number, per-method DRF throttles) work with or without Turnstile.

Client IP: CF-Connecting-IP is only trustworthy once ALL traffic reaches the
server through Cloudflare (otherwise anyone can send that header themselves).
Until then it is used first but the limits are never the *only* defence.
"""
import functools
import json
import logging
import re
import threading
import urllib.error
import urllib.parse
import urllib.request

from django.conf import settings
from django.core.cache import cache
from django.http import JsonResponse
from rest_framework.throttling import ScopedRateThrottle

logger = logging.getLogger(__name__)

SITEVERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify"
TOKEN_HEADER = "HTTP_X_TURNSTILE_TOKEN"


def turnstile_enabled():
    return bool((getattr(settings, "TURNSTILE_SECRET_KEY", "") or "").strip())


def client_ip(request):
    meta = request.META
    cf_ip = (meta.get("HTTP_CF_CONNECTING_IP") or "").strip()
    if cf_ip:
        return cf_ip
    forwarded = (meta.get("HTTP_X_FORWARDED_FOR") or "").split(",")[0].strip()
    return forwarded or meta.get("REMOTE_ADDR") or "unknown"


def _request_token(request):
    token = request.META.get(TOKEN_HEADER, "")
    if token:
        return token.strip()
    for source in (getattr(request, "data", None), getattr(request, "POST", None)):
        try:
            value = source.get("turnstile_token") if source is not None else None
        except Exception:  # noqa: BLE001 - odd body types must never crash a view
            value = None
        if value:
            return str(value).strip()
    return ""


_last_detail = threading.local()


def verify_turnstile(request, action):
    """Return (ok, code). ok is True when the visitor passed (or protection is off).

    code is one of: "", "captcha_required", "captcha_failed", "captcha_unavailable".
    """
    _last_detail.value = ""
    secret = (getattr(settings, "TURNSTILE_SECRET_KEY", "") or "").strip()
    if not secret:
        return True, ""

    token = _request_token(request)
    if not token:
        return False, "captcha_required"
    if len(token) > 2048:
        return False, "captcha_failed"

    payload = urllib.parse.urlencode({
        "secret": secret,
        "response": token,
        "remoteip": client_ip(request),
    }).encode()
    try:
        req = urllib.request.Request(SITEVERIFY_URL, data=payload, method="POST")
        with urllib.request.urlopen(req, timeout=5) as response:  # noqa: S310 - fixed https URL
            result = json.loads(response.read().decode("utf-8"))
    except (urllib.error.URLError, TimeoutError, ValueError, OSError):
        logger.warning("Turnstile siteverify unreachable for action %s", action)
        if getattr(settings, "TURNSTILE_FAIL_OPEN", False):
            return True, ""
        return False, "captcha_unavailable"

    if not result.get("success"):
        logger.info("Turnstile rejected a token for %s: %s", action, result.get("error-codes"))
        _last_detail.value = ", ".join(str(c) for c in (result.get("error-codes") or []))[:120]
        return False, "captcha_failed"
    # Tokens are bound to the action they were issued for.
    if result.get("action") != action:
        logger.info("Turnstile action mismatch: expected %s got %s", action, result.get("action"))
        _last_detail.value = "action-mismatch"
        return False, "captcha_failed"
    allowed = getattr(settings, "TURNSTILE_ALLOWED_HOSTNAMES", []) or []
    if allowed and (result.get("hostname") or "").lower() not in allowed:
        logger.info("Turnstile hostname not allowed: %s", result.get("hostname"))
        _last_detail.value = "hostname-not-allowed"
        return False, "captcha_failed"
    return True, ""


def require_human(request, action):
    """None when the visitor may continue, otherwise a ready JSON error response."""
    ok, code = verify_turnstile(request, action)
    if ok:
        return None
    if code == "captcha_unavailable":
        return JsonResponse(
            {
                "success": False,
                "captcha_required": True,
                "code": code,
                "error": "The security check is temporarily unavailable. Please try again shortly.",
            },
            status=503,
        )
    return JsonResponse(
        {
            "success": False,
            "captcha_required": True,
            "code": code,
            "action": action,
            "detail": getattr(_last_detail, "value", ""),
            "error": "Please complete the quick security check and try again.",
        },
        status=403,
    )


def protect(action):
    """Decorator for function views: run the Turnstile check before the view."""

    def decorator(view):
        @functools.wraps(view)
        def wrapped(*args, **kwargs):
            request = next((a for a in args if hasattr(a, "META")), None)
            blocked = require_human(request, action) if request is not None else None
            return blocked if blocked is not None else view(*args, **kwargs)

        return wrapped

    return decorator


# ---------------------------------------------------------------- login ----

def _login_limits():
    return (
        int(getattr(settings, "LOGIN_CAPTCHA_AFTER_FAILURES", 3)),
        int(getattr(settings, "LOGIN_CAPTCHA_WINDOW_SECONDS", 900)),
    )


def _login_keys(request):
    ident = (request.POST.get("username") or request.POST.get("email") or "").strip().lower()[:254]
    keys = [f"bp:loginfail:ip:{client_ip(request)}"]
    if ident:
        keys.append(f"bp:loginfail:id:{ident}")
    return keys


def _count(key):
    try:
        return int(cache.get(key) or 0)
    except (TypeError, ValueError):
        return 0


def login_guard(view):
    """Require Turnstile on login only after repeated failures (per email and per IP)."""

    @functools.wraps(view)
    def wrapped(request, *args, **kwargs):
        threshold, window = _login_limits()
        keys = _login_keys(request)
        if turnstile_enabled() and any(_count(k) >= threshold for k in keys):
            blocked = require_human(request, "login")
            if blocked is not None:
                return blocked
        response = view(request, *args, **kwargs)
        status = getattr(response, "status_code", 200)
        if status == 200:
            for key in keys:
                cache.delete(key)
        elif status in (400, 401):
            for key in keys:
                if cache.add(key, 1, window):
                    continue
                try:
                    cache.incr(key)
                except ValueError:
                    cache.set(key, 1, window)
        return response

    return wrapped


# ---------------------------------------------------------------- phone ----

def phone_key(phone):
    digits = re.sub(r"\D", "", str(phone or ""))
    return digits[-9:]


def phone_prompt_limited(phone):
    """Count one STK prompt for this phone number; True when it is over the limit.

    Keyed on the last 9 digits across ALL accounts so a bot cannot make PIN
    prompts appear on a stranger's phone by rotating accounts.
    """
    key = phone_key(phone)
    if not key:
        return False
    limit = int(getattr(settings, "MPESA_PROMPTS_PER_PHONE", 4))
    window = int(getattr(settings, "MPESA_PROMPT_WINDOW_SECONDS", 600))
    cache_key = f"bp:stk:{key}"
    if cache.add(cache_key, 1, window):
        return False
    try:
        return cache.incr(cache_key) > limit
    except ValueError:
        cache.set(cache_key, 1, window)
        return False


def phone_limited_response():
    return JsonResponse(
        {
            "success": False,
            "code": "phone_rate_limited",
            "error": "Too many payment prompts were sent to this number. Please wait a few minutes and try again.",
        },
        status=429,
    )


# ------------------------------------------------------------- throttles ----

class MethodScopedThrottleMixin:
    """DRF mixin: throttle only the listed HTTP methods (a class-level scope
    would also throttle GET). Set `throttle_scope` and `throttled_methods`."""

    throttled_methods = ("POST", "PUT", "PATCH", "DELETE")

    def get_throttles(self):
        if self.request.method not in self.throttled_methods:
            return []
        if not getattr(settings, "RATE_LIMITS_ENABLED", True):
            return []
        return [ScopedRateThrottle()]


def limit_methods(scope, methods=("POST",)):
    """Function-view decorator: apply a settings rate (DRF_REST_FRAMEWORK
    DEFAULT_THROTTLE_RATES[scope]) to the listed HTTP methods only.
    Keyed on the signed-in user, otherwise the client IP."""

    def decorator(view):
        @functools.wraps(view)
        def wrapped(*args, **kwargs):
            request = next((a for a in args if hasattr(a, "META")), None)
            if request is not None and request.method in methods and getattr(settings, "RATE_LIMITS_ENABLED", True):
                rate = settings.REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"].get(scope)
                if rate:
                    count, unit = rate.split("/")
                    window = {"s": 1, "m": 60, "h": 3600, "d": 86400}[unit[0]]
                    user = getattr(request, "user", None)
                    ident = f"u{user.pk}" if getattr(user, "is_authenticated", False) else client_ip(request)
                    key = f"bp:lim:{scope}:{ident}"
                    if not cache.add(key, 1, window):
                        try:
                            over = cache.incr(key) > int(count)
                        except ValueError:
                            cache.set(key, 1, window)
                            over = False
                        if over:
                            return JsonResponse(
                                {"detail": "Too many requests. Please wait a moment and try again."},
                                status=429,
                            )
            return view(*args, **kwargs)

        return wrapped

    return decorator
