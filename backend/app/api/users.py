from fastapi import APIRouter, Depends

from app.core.auth import AuthenticatedUser, get_current_user
from app.core.config import Settings, get_settings
from app.schemas.profile import OnboardingUpdate, UserMeResponse
from app.services.supabase_client import SupabaseClient

router = APIRouter(prefix="/api/v1/me", tags=["users"])


def _client(user: AuthenticatedUser, settings: Settings) -> SupabaseClient:
    return SupabaseClient(settings=settings, access_token=user.access_token)


@router.get("", response_model=UserMeResponse)
async def get_me(
    user: AuthenticatedUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> UserMeResponse:
    db = _client(user, settings)
    rows = await db.select("users", params={"id": f"eq.{user.id}", "limit": "1"})

    if not rows:
        # Ensure user + career_profile rows exist even if trigger ran before migration
        inserted = await db.insert(
            "users",
            {
                "id": user.id,
                "email": user.email,
                "full_name": user.full_name,
            },
            upsert=True,
            on_conflict="id",
        )
        await db.insert(
            "career_profiles",
            {
                "user_id": user.id,
                "email": user.email,
                "full_name": user.full_name,
            },
            upsert=True,
            on_conflict="user_id",
        )
        row = inserted[0]
    else:
        row = rows[0]

    return UserMeResponse.model_validate(row)


@router.put("/onboarding", response_model=UserMeResponse)
async def complete_onboarding(
    payload: OnboardingUpdate,
    user: AuthenticatedUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> UserMeResponse:
    db = _client(user, settings)

    # Upsert user profile with onboarding metadata
    user_rows = await db.insert(
        "users",
        {
            "id": user.id,
            "email": user.email,
            "full_name": payload.full_name.strip(),
            "country": payload.country.strip(),
            "language": payload.language.strip(),
            "career_level": payload.career_level,
            "onboarding_completed": True,
        },
        upsert=True,
        on_conflict="id",
    )

    # Seed career_profiles full_name if empty
    existing_profiles = await db.select(
        "career_profiles",
        params={"user_id": f"eq.{user.id}", "limit": "1"},
    )
    if not existing_profiles:
        await db.insert(
            "career_profiles",
            {
                "user_id": user.id,
                "email": user.email,
                "full_name": payload.full_name.strip(),
            },
            upsert=True,
            on_conflict="user_id",
        )
    elif not existing_profiles[0].get("full_name"):
        await db.update(
            "career_profiles",
            {"full_name": payload.full_name.strip()},
            filters={"user_id": f"eq.{user.id}"},
        )

    return UserMeResponse.model_validate(user_rows[0])
