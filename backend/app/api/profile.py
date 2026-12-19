import asyncio
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Response, status
from pydantic import BaseModel

from app.core.auth import AuthenticatedUser, get_current_user
from app.core.config import Settings, get_settings
from app.schemas.profile import (
    AchievementInput,
    CareerProfile,
    CareerProfileUpdate,
    CertificationInput,
    EducationInput,
    ExperienceInput,
    MasterProfileResponse,
    ProfileSectionName,
    ProjectInput,
    SkillInput,
)
from app.services.supabase_client import SupabaseClient

router = APIRouter(prefix="/api/v1/profile", tags=["profile"])

SECTION_SCHEMAS: dict[ProfileSectionName, type[BaseModel]] = {
    "education": EducationInput,
    "experience": ExperienceInput,
    "projects": ProjectInput,
    "skills": SkillInput,
    "certifications": CertificationInput,
    "achievements": AchievementInput,
}

SECTION_ORDERING: dict[ProfileSectionName, str] = {
    "education": "sort_order.asc,created_at.desc",
    "experience": "sort_order.asc,created_at.desc",
    "projects": "sort_order.asc,created_at.desc",
    "skills": "category.asc,name.asc",
    "certifications": "created_at.desc",
    "achievements": "created_at.desc",
}


def _client(user: AuthenticatedUser, settings: Settings) -> SupabaseClient:
    return SupabaseClient(settings=settings, access_token=user.access_token)


def _validate_section_payload(section: ProfileSectionName, payload: dict[str, Any]) -> dict[str, Any]:
    schema = SECTION_SCHEMAS[section]
    validated = schema.model_validate(payload)
    return validated.model_dump()


@router.get("", response_model=MasterProfileResponse)
async def get_master_profile(
    user: AuthenticatedUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> MasterProfileResponse:
    db = _client(user, settings)

    try:
        profile_rows = await db.select(
            "career_profiles",
            params={"user_id": f"eq.{user.id}", "limit": "1"},
        )
    except Exception:
        profile_rows = []
    if not profile_rows:
        # Ensure parent public.users row exists before inserting career_profiles (handles pre-migration users)
        try:
            user_rows = await db.select("users", params={"id": f"eq.{user.id}", "limit": "1"})
            if not user_rows:
                await db.insert(
                    "users",
                    {"id": user.id, "email": user.email, "full_name": user.full_name},
                    upsert=True,
                    on_conflict="id",
                )
            inserted = await db.insert(
                "career_profiles",
                {
                    "user_id": user.id,
                    "email": user.email,
                    "full_name": user.full_name,
                },
                upsert=True,
                on_conflict="user_id",
            )
            profile_row = inserted[0]
        except Exception:
            profile_row = {
                "user_id": user.id,
                "email": user.email,
                "full_name": user.full_name,
                "target_roles": [],
                "preferred_locations": [],
            }
    else:
        profile_row = profile_rows[0]

    try:
        education, experience, projects, skills, certifications, achievements = await asyncio.gather(
            db.select("education", params={"user_id": f"eq.{user.id}", "order": SECTION_ORDERING["education"]}),
            db.select("experience", params={"user_id": f"eq.{user.id}", "order": SECTION_ORDERING["experience"]}),
            db.select("projects", params={"user_id": f"eq.{user.id}", "order": SECTION_ORDERING["projects"]}),
            db.select("skills", params={"user_id": f"eq.{user.id}", "order": SECTION_ORDERING["skills"]}),
            db.select("certifications", params={"user_id": f"eq.{user.id}", "order": SECTION_ORDERING["certifications"]}),
            db.select("achievements", params={"user_id": f"eq.{user.id}", "order": SECTION_ORDERING["achievements"]}),
        )
    except Exception:
        education, experience, projects, skills, certifications, achievements = [], [], [], [], [], []

    return MasterProfileResponse.model_validate(
        {
            "profile": profile_row,
            "education": education,
            "experience": experience,
            "projects": projects,
            "skills": skills,
            "certifications": certifications,
            "achievements": achievements,
        }
    )


@router.put("", response_model=CareerProfile)
async def update_career_profile(
    payload: CareerProfileUpdate,
    user: AuthenticatedUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> CareerProfile:
    db = _client(user, settings)
    data = payload.model_dump(exclude_unset=True)
    data["user_id"] = user.id

    rows = await db.insert(
        "career_profiles",
        data,
        upsert=True,
        on_conflict="user_id",
    )
    return CareerProfile.model_validate(rows[0])


@router.post("/{section}", status_code=status.HTTP_201_CREATED)
async def create_section_item(
    section: ProfileSectionName,
    payload: dict[str, Any],
    user: AuthenticatedUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> dict[str, Any]:
    validated = _validate_section_payload(section, payload)
    validated["user_id"] = user.id

    db = _client(user, settings)
    rows = await db.insert(section, validated)
    return rows[0]


@router.put("/{section}/{item_id}")
async def update_section_item(
    section: ProfileSectionName,
    item_id: str,
    payload: dict[str, Any],
    user: AuthenticatedUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> dict[str, Any]:
    validated = _validate_section_payload(section, payload)
    db = _client(user, settings)

    rows = await db.update(
        section,
        validated,
        filters={"id": f"eq.{item_id}", "user_id": f"eq.{user.id}"},
    )
    if not rows:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"{section.capitalize()} entry not found.",
        )
    return rows[0]


@router.delete("/{section}/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_section_item(
    section: ProfileSectionName,
    item_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> Response:
    db = _client(user, settings)
    rows = await db.delete(
        section,
        filters={"id": f"eq.{item_id}", "user_id": f"eq.{user.id}"},
    )
    if not rows:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"{section.capitalize()} entry not found.",
        )
    return Response(status_code=status.HTTP_204_NO_CONTENT)
