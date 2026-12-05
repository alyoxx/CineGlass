"""Root CLI/server launcher for CineGlass on port 8000."""

from __future__ import annotations

import argparse
import os
import uvicorn


def main() -> None:
    parser = argparse.ArgumentParser(description="Launch CineGlass local streaming interface")
    parser.add_argument("--host", default=os.environ.get("CINEGLASS_HOST", "0.0.0.0"))
    parser.add_argument("--port", type=int, default=int(os.environ.get("CINEGLASS_PORT", "8000")))
    parser.add_argument("--moviebox-url", default=os.environ.get("MOVIEBOX_API_URL", "http://127.0.0.1:8001"))
    args = parser.parse_args()

    os.environ["CINEGLASS_PORT"] = str(args.port)
    os.environ["MOVIEBOX_API_URL"] = args.moviebox_url

    uvicorn.run(
        "backend.app:app",
        host=args.host,
        port=args.port,
        log_level="warning",
        access_log=False,
    )


if __name__ == "__main__":
    main()
