"""Root CLI/server launcher for CineGlass on port 8000."""

from __future__ import annotations

import argparse
import os
import socket
import sys

import uvicorn


def _check_port_available(host: str, port: int) -> bool:
    test_host = "127.0.0.1" if host in {"0.0.0.0", "::"} else host
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.settimeout(0.5)
        return sock.connect_ex((test_host, port)) != 0


def main() -> None:
    parser = argparse.ArgumentParser(description="Launch CineGlass streaming interface")
    parser.add_argument("--host", default=os.environ.get("CINEGLASS_HOST", "0.0.0.0"))
    parser.add_argument("--port", type=int, default=int(os.environ.get("CINEGLASS_PORT", "8000")))
    parser.add_argument("--moviebox-url", default=os.environ.get("MOVIEBOX_API_URL", "http://127.0.0.1:8001"))
    parser.add_argument("--tunnel", action="store_true", help="Start Cloudflare Quick Tunnel on boot")
    args = parser.parse_args()

    if not _check_port_available(args.host, args.port):
        print(
            f"\n\033[31mError:\033[0m Port {args.port} is already in use. "
            f"Run with another port: \033[36mcineglass --port 8080\033[0m\n",
            file=sys.stderr,
            flush=True,
        )
        sys.exit(1)

    os.environ["CINEGLASS_PORT"] = str(args.port)
    os.environ["MOVIEBOX_API_URL"] = args.moviebox_url
    if args.tunnel:
        os.environ["CINEGLASS_TUNNEL"] = "1"

    try:
        uvicorn.run(
            "backend.app:app",
            host=args.host,
            port=args.port,
            log_level="warning",
            access_log=False,
        )
    except Exception as exc:
        print(f"\n\033[31mCineGlass failed to start:\033[0m {exc}\n", file=sys.stderr, flush=True)
        sys.exit(1)


if __name__ == "__main__":
    main()
