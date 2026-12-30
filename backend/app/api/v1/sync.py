from fastapi import APIRouter

from app.core.dependencies import CurrentPrincipal, RepoDep
from app.models import SyncPullRequest, SyncPullResponse, SyncPushRequest, SyncPushResponse
from app.services.sync import pull_changes, push_mutations

router = APIRouter(tags=["sync"])


@router.post("/sync/pull", response_model=SyncPullResponse)
def sync_pull(body: SyncPullRequest, principal: CurrentPrincipal, repo: RepoDep) -> SyncPullResponse:
    return pull_changes(
        repo,
        principal.id,
        body,
        include_unpublished=principal.role == "admin",
    )


@router.post("/sync/push", response_model=SyncPushResponse)
def sync_push(body: SyncPushRequest, principal: CurrentPrincipal, repo: RepoDep) -> SyncPushResponse:
    return push_mutations(repo, principal, body)
