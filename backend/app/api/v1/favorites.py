from fastapi import APIRouter, HTTPException, Response, status

from app.core.dependencies import CurrentPrincipal, RepoDep
from app.models import FavoriteCreate, FavoriteOut
from app.services.catalog import ensure_visible_plant

router = APIRouter(tags=["favorites"])


@router.get("/favorites", response_model=list[FavoriteOut])
def list_favorites(principal: CurrentPrincipal, repo: RepoDep) -> list[dict]:
    return repo.list_favorites(principal.id)


@router.post("/favorites", response_model=FavoriteOut, status_code=status.HTTP_201_CREATED)
def add_favorite(body: FavoriteCreate, principal: CurrentPrincipal, repo: RepoDep) -> dict:
    try:
        ensure_visible_plant(repo, body.plant_id)
        return repo.set_favorite(
            principal.id,
            body.plant_id,
            active=True,
            client_mutation_id=body.client_mutation_id,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.delete("/favorites/{plant_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_favorite(plant_id: str, principal: CurrentPrincipal, repo: RepoDep) -> Response:
    repo.set_favorite(principal.id, plant_id, active=False)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
