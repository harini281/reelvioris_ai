"""Provider registry. Add Instagram, TikTok and others by implementing Provider and registering it."""
import httpx


def http_client() -> httpx.Client:
    """Single place to build outgoing HTTP clients, so tests can swap in a mock transport."""
    return httpx.Client(timeout=30)


class ProviderError(Exception):
    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code, self.message = code, message


class Provider:
    key: str
    name: str
    consent_version: str
    permissions: dict  # permission key -> {label, why, scopes, required}

    def configured(self) -> bool: ...
    def authorize_url(self, state: str, code_challenge: str, scopes: list[str]) -> str: ...
    def exchange_code(self, code: str, code_verifier: str) -> dict: ...
    def refresh(self, refresh_token: str) -> dict: ...
    def revoke(self, token: str) -> bool: ...
    def fetch_account(self, access_token: str) -> tuple[str, str]: ...

    def scopes_for(self, perms: list[str]) -> list[str]:
        out: list[str] = []
        for p in perms:
            for s in self.permissions[p]["scopes"]:
                if s not in out:
                    out.append(s)
        return out

    def permissions_granted(self, perms: list[str], granted_scopes: set[str]) -> list[str]:
        return [p for p in perms if set(self.permissions[p]["scopes"]) <= granted_scopes]


REGISTRY: dict[str, Provider] = {}


def register(p: Provider):
    REGISTRY[p.key] = p
    return p
