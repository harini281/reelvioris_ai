"""Create .env from .env.example if needed and fill in a TOKEN_ENCRYPTION_KEY once."""
import pathlib
import re

from cryptography.fernet import Fernet

ROOT = pathlib.Path(__file__).resolve().parents[1]
env = ROOT / ".env"
if not env.exists():
    env.write_text((ROOT / ".env.example").read_text(encoding="utf-8"), encoding="utf-8")
text = env.read_text(encoding="utf-8")
if re.search(r"^TOKEN_ENCRYPTION_KEY=\s*$", text, re.M):
    text = re.sub(r"^TOKEN_ENCRYPTION_KEY=\s*$", "TOKEN_ENCRYPTION_KEY=" + Fernet.generate_key().decode(), text, flags=re.M)
    env.write_text(text, encoding="utf-8")
    print("Created a new TOKEN_ENCRYPTION_KEY in .env")
else:
    print(".env is ready")
