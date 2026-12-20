from django.contrib.auth.models import User
from django.contrib.auth.tokens import default_token_generator
from django.utils.http import urlsafe_base64_encode
from django.utils.encoding import force_bytes
from django.core.mail import EmailMultiAlternatives
from django.template.loader import render_to_string
from django.utils.html import strip_tags
from django.conf import settings
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle


class PasswordResetThrottle(AnonRateThrottle):
    rate = "5/hour"
    scope = "password_reset"

class RequestPasswordReset(APIView):
    throttle_classes = [PasswordResetThrottle]

    def post(self, request):
        if (blocked := require_human(request, "password_reset")):
            return blocked
        email = request.data.get("email")

        user = User.objects.filter(email=email).first()

        if not user:
            return Response({"success": True})

        uid = urlsafe_base64_encode(force_bytes(user.pk))
        token = default_token_generator.make_token(user)

        reset_link = f"{frontend_base()}/reset-password/{uid}/{token}/"

        # 🔥 Render HTML template
        html_content = render_to_string("emails/reset_password.html", {
            "user": user,
            "reset_link": reset_link,
            "frontend_url": frontend_base(),
            "company_address": getattr(settings, "COMPANY_ADDRESS", ""),
        })

        text_content = strip_tags(html_content)

        email_message = EmailMultiAlternatives(
            subject="Reset your password",
            body=text_content,
            from_email=settings.DEFAULT_FROM_EMAIL,
            to=[email],
        )

        email_message.attach_alternative(html_content, "text/html")
        email_message.send()

        return Response({"success": True}) 


#Confirm Pasword renewal
from django.utils.http import urlsafe_base64_decode
from django.contrib.auth.tokens import default_token_generator
from core.public_urls import frontend_base
from core.bot_protection import protect, require_human

class ResetPasswordConfirm(APIView):
    throttle_classes = [PasswordResetThrottle]

    def post(self, request, uidb64, token):
        try:
            uid = urlsafe_base64_decode(uidb64).decode()
            user = User.objects.get(pk=uid)
        except:
            return Response({"error": "Invalid link"}, status=400)

        if not default_token_generator.check_token(user, token):
            return Response({"error": "Invalid or expired token"}, status=400)

        password = request.data.get("password")
        user.set_password(password)
        user.save()

        return Response({"success": True}) 