"""
services/email_service.py — Outbound transactional email via SMTP.

send_email(to, subject, text_body):
  - If SMTP_HOST is not configured, logs the message instead of sending it
    (in production only the fact that it wasn't sent, as emails hold reset links)
    (mirrors the mock fallback in services/claude_service.py for local dev
    without real credentials).
  - Otherwise connects over SMTP with STARTTLS (unless SMTP_USE_TLS=false)
    and sends a plain-text message.
  - Raises RuntimeError on delivery failure; callers decide how to respond
    (e.g. forgot-password still returns a generic 200 to avoid leaking
    whether an address is registered, but logs the failure).
"""
import logging
import os
import smtplib
from email.message import EmailMessage

logger = logging.getLogger("kinara.email")


def _smtp_configured() -> bool:
    return bool(os.environ.get("SMTP_HOST"))


def send_email(to: str, subject: str, text_body: str) -> None:
    if not _smtp_configured():
        if os.environ.get("ENV") == "production":
            logger.error("SMTP not configured — email %r was not sent", subject)
            return
        logger.warning(
            "SMTP not configured — logging email instead of sending.\nTo: %s\nSubject: %s\n%s",
            to, subject, text_body,
        )
        return

    host = os.environ["SMTP_HOST"]
    port = int(os.environ.get("SMTP_PORT", "587"))
    user = os.environ.get("SMTP_USER", "")
    password = os.environ.get("SMTP_PASSWORD", "")
    from_addr = os.environ.get("SMTP_FROM", user or "no-reply@kinara.app")
    use_tls = os.environ.get("SMTP_USE_TLS", "true").lower() != "false"

    message = EmailMessage()
    message["From"] = from_addr
    message["To"] = to
    message["Subject"] = subject
    message.set_content(text_body)

    try:
        with smtplib.SMTP(host, port, timeout=10) as smtp:
            if use_tls:
                smtp.starttls()
            if user:
                smtp.login(user, password)
            smtp.send_message(message)
    except (smtplib.SMTPException, OSError) as exc:
        logger.error("Failed to send email to %s: %s", to, exc)
        raise RuntimeError("Failed to send email") from exc
