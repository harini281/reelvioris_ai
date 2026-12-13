import logging
import smtplib
from email.message import EmailMessage

from .config import settings

log = logging.getLogger("reelforge.mail")
OUTBOX: list[dict] = []  # the last messages, used by tests and the development log


def send(to: str, subject: str, body: str):
    OUTBOX.append({"to": to, "subject": subject, "body": body})
    del OUTBOX[:-50]
    if not settings.smtp_host:
        if settings.is_production:
            raise RuntimeError("SMTP is not configured")
        log.warning("DEV EMAIL (SMTP_HOST not set, not delivered)\nTo: %s\nSubject: %s\n\n%s", to, subject, body)
        return
    msg = EmailMessage()
    msg["From"], msg["To"], msg["Subject"] = settings.mail_from, to, subject
    msg.set_content(body)
    with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=20) as s:
        s.starttls()
        if settings.smtp_user:
            s.login(settings.smtp_user, settings.smtp_password)
        s.send_message(msg)
