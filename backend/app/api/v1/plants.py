from datetime import datetime

from fastapi import APIRouter, HTTPException, Query, status

from app.core.dependencies import AdminPrincipal, CurrentPrincipal, RepoDep
from app.models import PlantCreate, PlantOut, PlantUpdate
from app.services.catalog import ensure_visible_plant

router = APIRouter(tags=["plants"])


@router.get("/plants", response_model=list[PlantOut])
def list_plants(
    principal: CurrentPrincipal,
    repo: RepoDep,
    q: str | None = None,
    region: str | None = None,
    sunlight: list[str] | None = Query(default=None),
    soil: list[str] | None = Query(default=None),
    water: list[str] | None = Query(default=None),
    environment: list[str] | None = Query(default=None),
    updated_since: datetime | None = None,
    limit: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
) -> list[dict]:
    return repo.list_plants(
        q=q,
        region=region,
        sunlight=sunlight,
        soil=soil,
        water=water,
        environment=environment,
        updated_since=updated_since,
        limit=limit,
        offset=offset,
        published_only=principal.role != "admin",
    )


@router.get("/plants/{plant_id}", response_model=PlantOut)
def get_plant(plant_id: str, principal: CurrentPrincipal, repo: RepoDep) -> dict:
    plant = ensure_visible_plant(repo, plant_id)
    if not plant["is_published"] and principal.role != "admin":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Plant not found")
    return plant


@router.post("/admin/plants", response_model=PlantOut, status_code=status.HTTP_201_CREATED)
def create_plant(body: PlantCreate, admin: AdminPrincipal, repo: RepoDep) -> dict:
    return repo.create_plant(body.model_dump(), actor_id=admin.id)


@router.put("/admin/plants/{plant_id}", response_model=PlantOut)
def update_plant(
    plant_id: str, body: PlantUpdate, admin: AdminPrincipal, repo: RepoDep
) -> dict:
    updated = repo.update_plant(
        plant_id, body.model_dump(exclude_unset=True), actor_id=admin.id
    )
    if not updated or updated.get("deleted_at") is not None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Plant not found")
    return updated


@router.delete("/admin/plants/{plant_id}", response_model=PlantOut)
def delete_plant(plant_id: str, admin: AdminPrincipal, repo: RepoDep) -> dict:
    deleted = repo.soft_delete_plant(plant_id, actor_id=admin.id)
    if not deleted:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Plant not found")
    return deleted
