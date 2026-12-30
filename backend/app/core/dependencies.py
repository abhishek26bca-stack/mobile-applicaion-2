from typing import Annotated

from fastapi import Depends, Header, HTTPException, Request, status

from app.core.config import Settings, get_settings
from app.core.security import AuthError, AuthPrincipal, decode_supabase_token
from app.db.base import Repository


def get_repo(request: Request) -> Repository:
    return request.app.state.repo


def get_app_settings(request: Request) -> Settings:
    return getattr(request.app.state, "settings", None) or get_settings()


async def get_current_principal(
    request: Request,
    repo: Annotated[Repository, Depends(get_repo)],
    settings: Annotated[Settings, Depends(get_app_settings)],
    authorization: Annotated[str | None, Header()] = None,
    x_dev_user_id: Annotated[str | None, Header(alias="X-Dev-User-Id")] = None,
    x_dev_email: Annotated[str | None, Header(alias="X-Dev-Email")] = None,
    x_dev_role: Annotated[str | None, Header(alias="X-Dev-Role")] = None,
) -> AuthPrincipal:
    user_id: str
    email: str

    if settings.auth_mode == "dev" and x_dev_user_id:
        user_id = x_dev_user_id
        email = x_dev_email or f"{user_id}@local.dev"
        profile = repo.get_profile(user_id)
        if not profile:
            role = x_dev_role if x_dev_role in {"user", "admin"} else "user"
            profile = repo.create_profile(user_id, email, role=role)
        return AuthPrincipal(id=user_id, email=email, role=profile["role"])

    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing bearer token",
            headers={"WWW-Authenticate": "Bearer"},
        )
    token = authorization.split(" ", 1)[1].strip()
    try:
        claims = decode_supabase_token(token, settings)
    except AuthError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=exc.message,
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc

    user_id = str(claims.get("sub") or "")
    if not user_id:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token missing sub claim")
    email = str(claims.get("email") or f"{user_id}@unknown.local")

    profile = repo.get_profile(user_id)
    if not profile:
        profile = repo.create_profile(user_id, email)
    return AuthPrincipal(id=user_id, email=email, role=profile["role"])


CurrentPrincipal = Annotated[AuthPrincipal, Depends(get_current_principal)]
RepoDep = Annotated[Repository, Depends(get_repo)]


async def require_admin(principal: CurrentPrincipal) -> AuthPrincipal:
    if principal.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin role required",
        )
    return principal


AdminPrincipal = Annotated[AuthPrincipal, Depends(require_admin)]
