from dataclasses import dataclass

import jwt
from jwt import PyJWKClient
from jwt.exceptions import PyJWTError

from app.core.config import Settings, get_settings


@dataclass(frozen=True)
class AuthPrincipal:
    id: str
    email: str
    role: str = "user"


class AuthError(Exception):
    """Raised when credentials are missing or invalid."""

    def __init__(self, message: str = "Invalid or missing authentication token") -> None:
        super().__init__(message)
        self.message = message


_jwk_clients: dict[str, PyJWKClient] = {}


def _get_jwk_client(url: str) -> PyJWKClient:
    if url not in _jwk_clients:
        _jwk_clients[url] = PyJWKClient(url, cache_keys=True)
    return _jwk_clients[url]


def decode_supabase_token(token: str, settings: Settings | None = None) -> dict:
    settings = settings or get_settings()
    try:
        header = jwt.get_unverified_header(token)
    except PyJWTError as exc:
        raise AuthError("Malformed token") from exc

    alg = header.get("alg", "")
    if alg == "none":
        raise AuthError("Unsigned tokens are not accepted")

    try:
        if alg == "HS256":
            if not settings.supabase_jwt_secret:
                raise AuthError("HS256 verification is not configured")
            return jwt.decode(
                token,
                settings.supabase_jwt_secret,
                algorithms=["HS256"],
                audience=settings.supabase_jwt_audience,
                options={"verify_aud": True},
            )

        jwks_url = settings.effective_jwks_url
        if not jwks_url:
            raise AuthError("Supabase JWKS URL is not configured")

        signing_key = _get_jwk_client(jwks_url).get_signing_key_from_jwt(token)
        issuer = f"{settings.supabase_url.rstrip('/')}/auth/v1" if settings.supabase_url else None
        return jwt.decode(
            token,
            signing_key.key,
            algorithms=settings.algorithms,
            audience=settings.supabase_jwt_audience,
            issuer=issuer,
        )
    except PyJWTError as exc:
        raise AuthError("Invalid or expired token") from exc
