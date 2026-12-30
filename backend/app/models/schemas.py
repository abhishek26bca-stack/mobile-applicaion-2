from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field


class ProfileOut(BaseModel):
    id: str
    email: str
    display_name: str | None = None
    role: str
    created_at: datetime
    updated_at: datetime


class ProfileUpdate(BaseModel):
    display_name: str | None = Field(default=None, max_length=120)


class RoleUpdate(BaseModel):
    role: Literal["user", "admin"]


class PlantBase(BaseModel):
    common_name: str = Field(min_length=1, max_length=200)
    scientific_name: str = Field(min_length=1, max_length=200)
    family: str | None = Field(default=None, max_length=120)
    description: str | None = Field(default=None, max_length=10000)
    native_region: str | None = Field(default=None, max_length=200)
    habitat: str | None = Field(default=None, max_length=300)
    bloom_season: str | None = Field(default=None, max_length=120)
    image_url: str | None = Field(default=None, max_length=1000)
    sunlight: str | None = Field(default=None, max_length=120)
    soil: str | None = Field(default=None, max_length=500)
    water: str | None = Field(default=None, max_length=500)
    growing_conditions: str | None = Field(default=None, max_length=5000)
    is_published: bool = True


class PlantCreate(PlantBase):
    pass


class PlantUpdate(BaseModel):
    common_name: str | None = Field(default=None, min_length=1, max_length=200)
    scientific_name: str | None = Field(default=None, min_length=1, max_length=200)
    family: str | None = Field(default=None, max_length=120)
    description: str | None = Field(default=None, max_length=10000)
    native_region: str | None = Field(default=None, max_length=200)
    habitat: str | None = Field(default=None, max_length=300)
    bloom_season: str | None = Field(default=None, max_length=120)
    image_url: str | None = Field(default=None, max_length=1000)
    sunlight: str | None = Field(default=None, max_length=120)
    soil: str | None = Field(default=None, max_length=500)
    water: str | None = Field(default=None, max_length=500)
    growing_conditions: str | None = Field(default=None, max_length=5000)
    is_published: bool | None = None


class PlantOut(BaseModel):
    id: str
    common_name: str
    scientific_name: str
    family: str | None = None
    description: str | None = None
    native_region: str | None = None
    habitat: str | None = None
    bloom_season: str | None = None
    image_url: str | None = None
    sunlight: str | None = None
    soil: str | None = None
    water: str | None = None
    growing_conditions: str | None = None
    is_published: bool
    created_by: str | None = None
    updated_by: str | None = None
    created_at: datetime
    updated_at: datetime
    deleted_at: datetime | None = None


class NoteBase(BaseModel):
    plant_id: str = Field(min_length=1)
    title: str | None = Field(default=None, max_length=200)
    body: str = Field(min_length=1, max_length=20000)
    location_text: str | None = Field(default=None, max_length=300)
    observed_at: datetime | None = None


class NoteCreate(NoteBase):
    client_mutation_id: str | None = None


class NoteUpdate(BaseModel):
    plant_id: str | None = Field(default=None, min_length=1)
    title: str | None = Field(default=None, max_length=200)
    body: str | None = Field(default=None, min_length=1, max_length=20000)
    location_text: str | None = Field(default=None, max_length=300)
    observed_at: datetime | None = None
    base_updated_at: datetime | None = None
    client_mutation_id: str | None = None


class NoteOut(BaseModel):
    id: str
    plant_id: str
    user_id: str
    title: str | None = None
    body: str
    location_text: str | None = None
    observed_at: datetime | None = None
    created_at: datetime
    updated_at: datetime
    deleted_at: datetime | None = None
    client_mutation_id: str | None = None


class FavoriteCreate(BaseModel):
    plant_id: str = Field(min_length=1)
    client_mutation_id: str | None = None


class FavoriteOut(BaseModel):
    user_id: str
    plant_id: str
    created_at: datetime
    updated_at: datetime
    deleted_at: datetime | None = None
    client_mutation_id: str | None = None


class SyncPullRequest(BaseModel):
    device_id: str | None = None
    cursors: dict[str, datetime] = Field(default_factory=dict)
    limit: int = Field(default=500, ge=1, le=2000)


class SyncPullResponse(BaseModel):
    server_time: datetime
    plants: list[PlantOut]
    notes: list[NoteOut]
    favorites: list[FavoriteOut]
    next_cursors: dict[str, datetime]


class SyncPushItem(BaseModel):
    client_mutation_id: str = Field(min_length=1, max_length=100)
    entity_type: Literal["note", "favorite"]
    entity_id: str = Field(min_length=1, max_length=100)
    operation: Literal["create", "update", "delete"]
    base_updated_at: datetime | None = None
    payload: dict[str, Any] = Field(default_factory=dict)


class SyncPushRequest(BaseModel):
    device_id: str | None = None
    mutations: list[SyncPushItem] = Field(default_factory=list, max_length=200)


class SyncPushResult(BaseModel):
    client_mutation_id: str
    entity_type: str
    entity_id: str
    status: Literal["acked", "conflict", "error"]
    record: dict[str, Any] | None = None
    error: str | None = None


class SyncPushResponse(BaseModel):
    server_time: datetime
    results: list[SyncPushResult]
