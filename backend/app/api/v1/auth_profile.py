from fastapi import APIRouter, HTTPException, status

from app.core.dependencies import AdminPrincipal, CurrentPrincipal, RepoDep
from app.models import ProfileOut, ProfileUpdate, RoleUpdate

router = APIRouter(tags=["profile"])


@router.get("/me", response_model=ProfileOut)
def get_me(principal: CurrentPrincipal, repo: RepoDep) -> dict:
    profile = repo.get_profile(principal.id)
    if not profile:
        profile = repo.create_profile(principal.id, principal.email)
    return profile


@router.patch("/me", response_model=ProfileOut)
def update_me(body: ProfileUpdate, principal: CurrentPrincipal, repo: RepoDep) -> dict:
    profile = repo.update_profile(principal.id, body.model_dump(exclude_unset=True))
    if not profile:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Profile not found")
    return profile


@router.get("/admin/users", response_model=list[ProfileOut])
def list_users(
    _admin: AdminPrincipal, repo: RepoDep, limit: int = 100, offset: int = 0
) -> list[dict]:
    return repo.list_profiles(limit=min(limit, 200), offset=max(offset, 0))


@router.patch("/admin/users/{user_id}/role", response_model=ProfileOut)
def set_user_role(
    user_id: str, body: RoleUpdate, admin: AdminPrincipal, repo: RepoDep
) -> dict:
    target = repo.get_profile(user_id)
    if not target:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    if target["role"] == "admin" and body.role != "admin" and repo.count_admins() <= 1:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="Cannot remove the last admin"
        )
    if user_id == admin.id and body.role != "admin" and repo.count_admins() <= 1:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="Cannot remove the last admin"
        )
    updated = repo.update_role(user_id, body.role)
    return updated
