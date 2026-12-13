"""Server configuration, read from environment variables only.

Secrets (database password, OAuth client secret, token encryption key,
Anthropic API key) live in the server environment and are never sent to
the browser.
"""
import os
from dataclasses import dataclass, field


def _bool(name: str, default: bool) -> bool:
    v = os.getenv(name)
    return default if v is None else v.strip().lower() in {"1", "true", "yes", "on"}


def _int(name: str, default: int) -> int:
    v = os.getenv(name)
    return default if v in (None, "") else int(v)


@dataclass
class Settings:
    env: str = field(default_factory=lambda: os.getenv("APP_ENV", "development"))
    database_url: str = field(default_factory=lambda: os.getenv("DATABASE_URL", "sqlite:///./reelforge.db"))
    public_base_url: str = field(default_factory=lambda: os.getenv("PUBLIC_BASE_URL", "http://localhost:8000").rstrip("/"))
    web_dir: str = field(default_factory=lambda: os.getenv("WEB_DIR", os.path.join(os.path.dirname(__file__), "..", "..", "web")))
    legal_dir: str = field(default_factory=lambda: os.getenv("LEGAL_DIR", os.path.join(os.path.dirname(__file__), "..", "..", "..", "legal")))
    storage_dir: str = field(default_factory=lambda: os.getenv("STORAGE_DIR", "./storage"))

    # Sessions
    session_cookie: str = "rf_session"
    csrf_cookie: str = "rf_csrf"
    session_hours: int = field(default_factory=lambda: _int("SESSION_HOURS", 12))
    remember_days: int = field(default_factory=lambda: _int("REMEMBER_DAYS", 30))
    cookie_secure: bool = field(default_factory=lambda: _bool("COOKIE_SECURE", True))
    record_ip: bool = field(default_factory=lambda: _bool("RECORD_IP", False))

    # Login protection
    max_failed_logins: int = field(default_factory=lambda: _int("MAX_FAILED_LOGINS", 5))
    lockout_minutes: int = field(default_factory=lambda: _int("LOCKOUT_MINUTES", 15))
    rate_limit_per_minute: int = field(default_factory=lambda: _int("AUTH_RATE_LIMIT_PER_MINUTE", 10))

    # Tokens
    verify_hours: int = 24
    reset_minutes: int = 60
    token_encryption_key: str = field(default_factory=lambda: os.getenv("TOKEN_ENCRYPTION_KEY", ""))

    # Email (SMTP). When SMTP_HOST is empty in development, emails are written to the server log.
    smtp_host: str = field(default_factory=lambda: os.getenv("SMTP_HOST", ""))
    smtp_port: int = field(default_factory=lambda: _int("SMTP_PORT", 587))
    smtp_user: str = field(default_factory=lambda: os.getenv("SMTP_USER", ""))
    smtp_password: str = field(default_factory=lambda: os.getenv("SMTP_PASSWORD", ""))
    mail_from: str = field(default_factory=lambda: os.getenv("MAIL_FROM", "REELFORGE AI <no-reply@example.invalid>"))

    # Google OAuth for YouTube
    google_client_id: str = field(default_factory=lambda: os.getenv("GOOGLE_CLIENT_ID", ""))
    google_client_secret: str = field(default_factory=lambda: os.getenv("GOOGLE_CLIENT_SECRET", ""))

    # Anthropic API (server side only)
    anthropic_api_key: str = field(default_factory=lambda: os.getenv("ANTHROPIC_API_KEY", ""))
    anthropic_model: str = field(default_factory=lambda: os.getenv("ANTHROPIC_MODEL", "claude-sonnet-5-5"))
    ai_max_output_tokens: int = field(default_factory=lambda: _int("AI_MAX_OUTPUT_TOKENS", 1500))
    ai_monthly_token_limit_per_user: int = field(default_factory=lambda: _int("AI_MONTHLY_TOKEN_LIMIT_PER_USER", 200000))
    ai_monthly_token_limit_total: int = field(default_factory=lambda: _int("AI_MONTHLY_TOKEN_LIMIT_TOTAL", 2000000))

    @property
    def is_production(self) -> bool:
        return self.env == "production"

    @property
    def oauth_redirect_uri(self) -> str:
        return f"{self.public_base_url}/api/v1/connections/youtube/callback"

    def validate(self) -> list[str]:
        """Return problems that must be fixed before production use."""
        problems = []
        if not self.token_encryption_key:
            problems.append("TOKEN_ENCRYPTION_KEY is not set")
        if self.is_production and not self.cookie_secure:
            problems.append("COOKIE_SECURE must be true in production")
        if self.is_production and not self.smtp_host:
            problems.append("SMTP_HOST must be set in production so verification emails are delivered")
        if self.is_production and not self.public_base_url.startswith("https://"):
            problems.append("PUBLIC_BASE_URL must use https in production")
        return problems


settings = Settings()
