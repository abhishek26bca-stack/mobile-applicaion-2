from fastapi import APIRouter

from app.api.v1 import auth_profile, favorites, health, notes, plants, sync

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(auth_profile.router)
api_router.include_router(plants.router)
api_router.include_router(notes.router)
api_router.include_router(favorites.router)
api_router.include_router(sync.router)
