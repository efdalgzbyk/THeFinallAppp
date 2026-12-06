import argparse
import os
import sys

# Ensure frozen PyInstaller bundle finds bundled app package
if getattr(sys, "frozen", False):
    base = getattr(sys, "_MEIPASS", os.path.dirname(sys.executable))
    if base not in sys.path:
        sys.path.insert(0, base)

import uvicorn
from app.main import app


def main() -> None:
    parser = argparse.ArgumentParser(description="FinPulse Local Backend Server")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8765)
    args = parser.parse_args()

    uvicorn.run(
        app,
        host=args.host,
        port=args.port,
        log_level="info",
        access_log=False,
    )


if __name__ == "__main__":
    main()
