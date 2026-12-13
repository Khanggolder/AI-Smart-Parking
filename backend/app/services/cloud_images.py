"""Private object storage. Local filesystem remains the default."""
from dataclasses import dataclass
import logging
import os
import re

import httpx
from fastapi import Response
from app.core.errors import APIError

log = logging.getLogger(__name__)


def enabled():
    mode = os.getenv("PARKING_STORAGE", "local")
    if mode not in ("supabase", "local"):
        raise APIError(503, "STORAGE_CONFIG", "Unknown storage mode")
    return mode == "supabase"


@dataclass(frozen=True)
class CloudImage:
    folder: str
    key: str

    def __post_init__(self):
        if self.folder not in ("reference-images", "snapshots") or not re.fullmatch(
            r"[0-9a-f]{32}/[0-9a-f]{32}\.(jpg|png)", self.key
        ):
            raise ValueError("Invalid storage key")

    @property
    def suffix(self):
        return self.key[-4:]

    @property
    def mime(self):
        return "image/jpeg" if self.suffix == ".jpg" else "image/png"

    def request(self, method, data=None):
        url = os.getenv("SUPABASE_URL", "").rstrip("/")
        bucket = os.getenv("SUPABASE_BUCKET", "parking-images")
        token = os.getenv("SUPABASE_SECRET_KEY", "").strip()
        if (not re.fullmatch(r"https://[a-z0-9]{20}\.supabase\.co", url)
                or not re.fullmatch(r"[a-z0-9_-]+", bucket)
                or not token.startswith("sb_secret_") or not token.isprintable() or not token.isascii()):
            raise APIError(503, "STORAGE_CONFIG", "Check server storage settings")
        headers = {"apikey": token}
        route = "authenticated/" if method in ("GET", "HEAD") else ""
        endpoint = f"{url}/storage/v1/object/{route}{bucket}/{self.folder}/{self.key}"
        if method == "POST":
            headers.update({"Content-Type": self.mime, "x-upsert": "false"})
        try:
            result = httpx.request(method, endpoint, headers=headers, content=data,
                                   timeout=25, follow_redirects=False)
        except httpx.HTTPError:
            raise APIError(503, "STORAGE_UNAVAILABLE", "Storage request failed") from None
        if result.status_code == 404 or (result.status_code == 400 and
                b'not found' in result.content.lower()):
            if method != "POST":
                raise FileNotFoundError("Object not found")
        if not result.is_success:
            log.warning("Storage %s returned %d", method, result.status_code)
            raise APIError(502, "STORAGE_ERROR", "Storage operation failed")
        return result.content

    def save(self, data):
        self.request("POST", data)
        return self.key, self

    def read_bytes(self):
        return self.request("GET")

    def unlink(self, missing_ok=False):
        try:
            self.request("DELETE")
        except FileNotFoundError:
            if not missing_ok:
                raise
        except APIError:
            log.warning("Incomplete cleanup of %s/%s", self.folder, self.key)
            raise

    def response(self, error):
        try:
            data = self.read_bytes()
        except FileNotFoundError:
            raise APIError(404, error, "Image unavailable") from None
        return Response(data, media_type=self.mime, headers={
            "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"})
