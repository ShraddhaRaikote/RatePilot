import os
from pathlib import Path
from fastapi import Response

from starlette.exceptions import HTTPException
from starlette.staticfiles import StaticFiles

from .main import app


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
    return {
        "supabaseUrl": os.getenv("SUPABASE_URL", ""),
        "supabasePublishableKey": os.getenv("SUPABASE_PUBLISHABLE_KEY", ""),
    }


app.mount("/", AngularFiles(directory=os.getenv("RATEPILOT_WEB_DIR", "web"), html=True))
