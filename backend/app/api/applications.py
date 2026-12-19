from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status

from app.core.auth import AuthenticatedUser, get_current_user
from app.core.config import Settings, get_settings
from app.schemas.application import (
    ApplicationCreate,
    ApplicationRecord,
    ApplicationStatus,
    ApplicationUpdate,
)
from app.services.supabase_client import SupabaseClient

router = APIRouter(prefix="/api/v1/applications", tags=["applications"])


def _client(user: AuthenticatedUser, settings: Settings) -> SupabaseClient:
    return SupabaseClient(settings=settings, access_token=user.access_token)


async def _enrich_rows(db: SupabaseClient, user_id: str, rows: list[dict[str, Any]]) -> list[ApplicationRecord]:
    if not rows:
        return []
    job_ids = {str(r["job_id"]) for r in rows if r.get("job_id")}
    resume_ids = {str(r["resume_id"]) for r in rows if r.get("resume_id")}

    job_map: dict[str, str] = {}
    resume_map: dict[str, str] = {}
    if job_ids:
        jobs = await db.select("jobs", params={"user_id": f"eq.{user_id}", "select": "id,raw_description"})
        for j in jobs:
            preview = str(j.get("raw_description") or "").strip().replace("\n", " ")
            job_map[str(j["id"])] = preview[:240] + ("..." if len(preview) > 240 else "")
    if resume_ids:
        resumes = await db.select("resumes", params={"user_id": f"eq.{user_id}", "select": "id,title"})
        for res in resumes:
            resume_map[str(res["id"])] = str(res.get("title") or "Resume")

    records: list[ApplicationRecord] = []
    for row in rows:
        jid = str(row["job_id"]) if row.get("job_id") else None
        rid = str(row["resume_id"]) if row.get("resume_id") else None
        records.append(
            ApplicationRecord.model_validate(
                {
                    **row,
                    "job_description_preview": job_map.get(jid) if jid else None,
                    "resume_title": resume_map.get(rid) if rid else None,
                }
            )
        )
    return records


@router.get("", response_model=list[ApplicationRecord])
async def list_applications(
    status_filter: ApplicationStatus | None = Query(default=None, alias="status"),
    q: str | None = Query(default=None, max_length=120),
    user: AuthenticatedUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> list[ApplicationRecord]:
    db = _client(user, settings)
    params: dict[str, str] = {"user_id": f"eq.{user.id}", "order": "updated_at.desc"}
    if status_filter:
        params["status"] = f"eq.{status_filter}"
    rows = await db.select("applications", params=params)
    records = await _enrich_rows(db, user.id, rows)
    if q and q.strip():
        needle = q.strip().lower()
        records = [
            rec
            for rec in records
            if needle in rec.company.lower()
            or needle in rec.job_title.lower()
            or (rec.notes and needle in rec.notes.lower())
        ]
    return records


@router.post("", response_model=ApplicationRecord, status_code=status.HTTP_201_CREATED)
async def create_application(
    payload: ApplicationCreate,
    user: AuthenticatedUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> ApplicationRecord:
    db = _client(user, settings)
    data = payload.model_dump(mode="json")
    data["user_id"] = user.id
    rows = await db.insert("applications", data)
    enriched = await _enrich_rows(db, user.id, rows)
    return enriched[0]


@router.get("/{app_id}", response_model=ApplicationRecord)
async def get_application(
    app_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> ApplicationRecord:
    db = _client(user, settings)
    rows = await db.select(
        "applications",
        params={"id": f"eq.{app_id}", "user_id": f"eq.{user.id}", "limit": "1"},
    )
    if not rows:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Application not found.")
    enriched = await _enrich_rows(db, user.id, rows)
    return enriched[0]


@router.patch("/{app_id}", response_model=ApplicationRecord)
async def update_application(
    app_id: str,
    payload: ApplicationUpdate,
    user: AuthenticatedUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> ApplicationRecord:
    db = _client(user, settings)
    updates = payload.model_dump(mode="json", exclude_unset=True)
    if not updates:
        return await get_application(app_id, user, settings)
    rows = await db.update(
        "applications",
        updates,
        filters={"id": f"eq.{app_id}", "user_id": f"eq.{user.id}"},
    )
    if not rows:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Application not found.")
    enriched = await _enrich_rows(db, user.id, rows)
    return enriched[0]


@router.delete("/{app_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_application(
    app_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> Response:
    db = _client(user, settings)
    rows = await db.delete(
        "applications",
        filters={"id": f"eq.{app_id}", "user_id": f"eq.{user.id}"},
    )
    if not rows:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Application not found.")
    return Response(status_code=status.HTTP_204_NO_CONTENT)
