import json
from unittest import mock

from django.contrib.auth.models import User
from django.core.cache import cache
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from core import bot_protection as bp


class _Resp:
    def __init__(self, payload):
        self.payload = payload

    def read(self):
        return json.dumps(self.payload).encode()

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False


def _cf(payload):
    return mock.patch("core.bot_protection.urllib.request.urlopen", return_value=_Resp(payload))


class TurnstileTests(TestCase):
    def setUp(self):
        cache.clear()
        self.client = APIClient()

    def test_off_without_secret(self):
        res = self.client.post("/api/newsletter/subscribe/", {"email": "a@b.co", "consent": True}, format="json")
        self.assertNotEqual(res.status_code, 403)

    @override_settings(TURNSTILE_SECRET_KEY="secret")
    def test_missing_token_blocked(self):
        res = self.client.post("/api/newsletter/subscribe/", {"email": "a@b.co", "consent": True}, format="json")
        self.assertEqual(res.status_code, 403)
        body = res.json()
        self.assertTrue(body["captcha_required"])
        self.assertEqual(body["code"], "captcha_required")

    @override_settings(TURNSTILE_SECRET_KEY="secret")
    def test_valid_token_with_matching_action_passes(self):
        with _cf({"success": True, "action": "newsletter", "hostname": "x.com"}):
            res = self.client.post(
                "/api/newsletter/subscribe/", {"email": "a@b.co", "consent": True},
                format="json", HTTP_X_TURNSTILE_TOKEN="tok",
            )
        self.assertNotEqual(res.status_code, 403)

    @override_settings(TURNSTILE_SECRET_KEY="secret")
    def test_wrong_action_rejected(self):
        with _cf({"success": True, "action": "signup"}):
            res = self.client.post(
                "/api/newsletter/subscribe/", {"email": "a@b.co", "consent": True},
                format="json", HTTP_X_TURNSTILE_TOKEN="tok",
            )
        self.assertEqual(res.status_code, 403)
        self.assertEqual(res.json()["code"], "captcha_failed")

    @override_settings(TURNSTILE_SECRET_KEY="secret", TURNSTILE_ALLOWED_HOSTNAMES=["maamaramarket.com"])
    def test_hostname_restriction(self):
        with _cf({"success": True, "action": "newsletter", "hostname": "evil.example"}):
            res = self.client.post(
                "/api/newsletter/subscribe/", {"email": "a@b.co", "consent": True},
                format="json", HTTP_X_TURNSTILE_TOKEN="tok",
            )
        self.assertEqual(res.status_code, 403)

    @override_settings(TURNSTILE_SECRET_KEY="secret")
    def test_cloudflare_down_blocks_by_default(self):
        with mock.patch("core.bot_protection.urllib.request.urlopen", side_effect=OSError("down")):
            res = self.client.post(
                "/api/newsletter/subscribe/", {"email": "a@b.co", "consent": True},
                format="json", HTTP_X_TURNSTILE_TOKEN="tok",
            )
        self.assertEqual(res.status_code, 503)

    @override_settings(TURNSTILE_SECRET_KEY="secret", TURNSTILE_FAIL_OPEN=True)
    def test_fail_open(self):
        with mock.patch("core.bot_protection.urllib.request.urlopen", side_effect=OSError("down")):
            res = self.client.post(
                "/api/newsletter/subscribe/", {"email": "a@b.co", "consent": True},
                format="json", HTTP_X_TURNSTILE_TOKEN="tok",
            )
        self.assertNotIn(res.status_code, (403, 503))

    def test_client_ip_prefers_cloudflare_header(self):
        from django.test import RequestFactory
        req = RequestFactory().get("/", HTTP_CF_CONNECTING_IP="1.1.1.1", HTTP_X_FORWARDED_FOR="2.2.2.2")
        self.assertEqual(bp.client_ip(req), "1.1.1.1")
        req = RequestFactory().get("/", HTTP_X_FORWARDED_FOR="2.2.2.2, 3.3.3.3")
        self.assertEqual(bp.client_ip(req), "2.2.2.2")


class LoginGuardTests(TestCase):
    def setUp(self):
        cache.clear()
        User.objects.create_user("lg", "lg@example.com", "right-pass-1!")

    def _login(self, password, **extra):
        return self.client.post("/api/login/", {"email": "lg@example.com", "password": password}, **extra)

    @override_settings(TURNSTILE_SECRET_KEY="secret", RATE_LIMITS_ENABLED=False)
    def test_captcha_only_after_repeated_failures(self):
        for _ in range(3):
            self.assertEqual(self._login("wrong").status_code, 401)
        res = self._login("right-pass-1!")
        self.assertEqual(res.status_code, 403)
        self.assertTrue(res.json()["captcha_required"])
        with _cf({"success": True, "action": "login"}):
            ok = self._login("right-pass-1!", HTTP_X_TURNSTILE_TOKEN="tok")
        self.assertEqual(ok.status_code, 200)
        # success clears the counters
        self.assertEqual(self._login("right-pass-1!").status_code, 200)

    @override_settings(RATE_LIMITS_ENABLED=False)
    def test_never_challenged_when_off(self):
        for _ in range(5):
            self._login("wrong")
        self.assertEqual(self._login("right-pass-1!").status_code, 200)


class PhoneLimitTests(TestCase):
    def setUp(self):
        cache.clear()

    @override_settings(MPESA_PROMPTS_PER_PHONE=4)
    def test_limit_keyed_on_last_nine_digits(self):
        formats = ["0712345678", "254712345678", "+254 712 345 678", "0712345678"]
        for phone in formats:
            self.assertFalse(bp.phone_prompt_limited(phone))
        self.assertTrue(bp.phone_prompt_limited("712345678"))
        self.assertFalse(bp.phone_prompt_limited("0799999999"))
