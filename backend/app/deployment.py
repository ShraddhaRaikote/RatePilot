import json
import os
from pathlib import Path
from fastapi import Response

from starlette.exceptions import HTTPException
from starlette.staticfiles import StaticFiles

from .main import app

DEFAULT_WEB_DIR = Path(__file__).resolve().parents[1] / "web"
ANGULAR_BUILD_DIR = Path(__file__).resolve().parents[2] / "frontend" / "ratepilot" / "dist" / "ratepilot" / "browser"
WEB_DIR = Path(os.environ["RATEPILOT_WEB_DIR"]) if "RATEPILOT_WEB_DIR" in os.environ else (
    DEFAULT_WEB_DIR if DEFAULT_WEB_DIR.is_dir() else ANGULAR_BUILD_DIR
)

class AngularFiles(StaticFiles):
    async def get_response(self, path, scope):
        try:
            return await super().get_response(path, scope)
        except HTTPException as exc:
            if (exc.status_code != 404 or scope["method"] not in {"GET", "HEAD"}
                    or Path(path).parts[:1] == ("api",) or Path(path).suffix
                    or b"text/html" not in dict(scope["headers"]).get(b"accept", b"")):
                raise
            return await super().get_response("index.html", scope)


@app.get("/ratepilot-config.json", include_in_schema=False)
def browser_configuration(response: Response):
    response.headers["Cache-Control"] = "no-store"
    url = os.getenv("SUPABASE_URL")
    key = os.getenv("SUPABASE_PUBLISHABLE_KEY")
    if url or key:
        return {"supabaseUrl": url or "", "supabasePublishableKey": key or ""}
    try:
        public = json.loads((WEB_DIR / "ratepilot-config.json").read_text(encoding="utf-8"))
        return {"supabaseUrl": public.get("supabaseUrl", ""), "supabasePublishableKey": public.get("supabasePublishableKey", "")}
    except (OSError, ValueError):
        return {"supabaseUrl": "", "supabasePublishableKey": ""}


app.mount("/", AngularFiles(directory=WEB_DIR, html=True, check_dir=False))
