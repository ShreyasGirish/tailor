from typing import Any
from urllib.parse import quote

import httpx

from app.core.config import Settings


class SupabaseError(RuntimeError):
    """Raised when a Supabase PostgREST or Storage request fails."""

    def __init__(self, message: str, status_code: int = 500) -> None:
        super().__init__(message)
        self.status_code = status_code


class SupabaseClient:
    """Thin async Supabase REST + Storage client forwarding the user's JWT.

    Forwarding the caller's Bearer JWT ensures Supabase Row-Level Security (RLS)
    is strictly enforced on every database query and storage object operation.
    """

    def __init__(self, settings: Settings, access_token: str) -> None:
        if not settings.supabase_configured:
            raise SupabaseError("Supabase is not configured on the backend.", status_code=503)
        self._base_url = settings.supabase_url or ""
        self._anon_key = settings.supabase_anon_key or ""
        self._access_token = access_token

    def _headers(self, extra: dict[str, str] | None = None) -> dict[str, str]:
        headers = {
            "apikey": self._anon_key,
            "Authorization": f"Bearer {self._access_token}",
            "Content-Type": "application/json",
            "Accept": "application/json",
        }
        if extra:
            headers.update(extra)
        return headers

    def _raise_for_error(self, response: httpx.Response, context: str) -> None:
        if response.is_success:
            return
        try:
            payload = response.json()
            message = payload.get("message") or payload.get("error") or payload.get("detail") or response.text
        except ValueError:
            message = response.text or f"HTTP {response.status_code}"
        raise SupabaseError(f"{context}: {message}", status_code=response.status_code)

    async def select(
        self,
        table: str,
        *,
        params: dict[str, str] | None = None,
    ) -> list[dict[str, Any]]:
        url = f"{self._base_url}/rest/v1/{table}"
        async with httpx.AsyncClient(timeout=15.0) as client:
            response = await client.get(url, headers=self._headers(), params=params or {})
        self._raise_for_error(response, f"Failed reading {table}")
        data = response.json()
        return data if isinstance(data, list) else []

    async def insert(
        self,
        table: str,
        payload: dict[str, Any] | list[dict[str, Any]],
        *,
        on_conflict: str | None = None,
        upsert: bool = False,
    ) -> list[dict[str, Any]]:
        url = f"{self._base_url}/rest/v1/{table}"
        prefer_parts = ["return=representation"]
        if upsert:
            prefer_parts.append("resolution=merge-duplicates")
        params: dict[str, str] = {}
        if on_conflict:
            params["on_conflict"] = on_conflict
        async with httpx.AsyncClient(timeout=15.0) as client:
            response = await client.post(
                url,
                headers=self._headers({"Prefer": ",".join(prefer_parts)}),
                params=params,
                json=payload,
            )
        self._raise_for_error(response, f"Failed inserting into {table}")
        data = response.json()
        return data if isinstance(data, list) else [data]

    async def update(
        self,
        table: str,
        payload: dict[str, Any],
        *,
        filters: dict[str, str],
    ) -> list[dict[str, Any]]:
        url = f"{self._base_url}/rest/v1/{table}"
        async with httpx.AsyncClient(timeout=15.0) as client:
            response = await client.patch(
                url,
                headers=self._headers({"Prefer": "return=representation"}),
                params=filters,
                json=payload,
            )
        self._raise_for_error(response, f"Failed updating {table}")
        data = response.json()
        return data if isinstance(data, list) else []

    async def delete(
        self,
        table: str,
        *,
        filters: dict[str, str],
    ) -> list[dict[str, Any]]:
        url = f"{self._base_url}/rest/v1/{table}"
        async with httpx.AsyncClient(timeout=15.0) as client:
            response = await client.delete(
                url,
                headers=self._headers({"Prefer": "return=representation"}),
                params=filters,
            )
        self._raise_for_error(response, f"Failed deleting from {table}")
        data = response.json()
        return data if isinstance(data, list) else []

    async def upload_file(
        self,
        bucket: str,
        path: str,
        content: bytes,
        content_type: str,
    ) -> str:
        encoded_path = quote(path, safe="/")
        url = f"{self._base_url}/storage/v1/object/{bucket}/{encoded_path}"
        headers = {
            "apikey": self._anon_key,
            "Authorization": f"Bearer {self._access_token}",
            "Content-Type": content_type,
            "x-upsert": "true",
        }
        async with httpx.AsyncClient(timeout=30.0) as client:
            response = await client.post(url, headers=headers, content=content)
        self._raise_for_error(response, "Failed uploading resume file to Storage")
        return path

    async def delete_file(self, bucket: str, path: str) -> None:
        encoded_path = quote(path, safe="/")
        url = f"{self._base_url}/storage/v1/object/{bucket}/{encoded_path}"
        headers = {
            "apikey": self._anon_key,
            "Authorization": f"Bearer {self._access_token}",
        }
        async with httpx.AsyncClient(timeout=15.0) as client:
            await client.delete(url, headers=headers)
