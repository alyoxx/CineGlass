#!/usr/bin/env bash
set -euo pipefail

# CineGlass One-Line Installer
# Usage: curl -sSL https://raw.githubusercontent.com/alyoxx/CineGlass/main/install.sh | bash

CINEGLASS_REPO="${CINEGLASS_REPO:-https://github.com/alyoxx/CineGlass.git}"
MOVIEBOX_REPO="https://github.com/walterwhite-69/Moviebox-API.git"

INSTALL_ROOT="${HOME}/.cineglass"
APP_DIR="${INSTALL_ROOT}/app"
MOVIEBOX_DIR="${INSTALL_ROOT}/Moviebox-API"
VENV_DIR="${INSTALL_ROOT}/venv"
MOVIEBOX_VENV="${INSTALL_ROOT}/moviebox-venv"

GOLD='\033[38;5;221m'
CYAN='\033[0;36m'
GREEN='\033[0;32m'
RED='\033[0;31m'
DIM='\033[2m'
RESET='\033[0m'

log_step() {
  printf "${GOLD}▸${RESET} %s\n" "$1"
}

log_ok() {
  printf "${GREEN}✓${RESET} %s\n" "$1"
}

log_err() {
  printf "${RED}✗${RESET} %s\n" "$1" >&2
}

printf "\n${GOLD}  ✦ CineGlass Installer${RESET}\n"
printf "  ${DIM}Apple-inspired Frosted Glass UI + TVmaze + Moviebox-API${RESET}\n\n"

# 1. Check prerequisites
log_step "Checking system prerequisites (git, python3, venv)..."
for cmd in git python3; do
  if ! command -v "$cmd" >/dev/null 2>&1; then
    log_err "Missing required dependency: $cmd. Please install it first."
    exit 1
  fi
done

PY_VERSION=$(python3 -c 'import sys; print(f"{sys.version_info.major}.{sys.version_info.minor}")')
PY_OK=$(python3 -c 'import sys; print(int(sys.version_info >= (3, 10)))')
if [ "$PY_OK" != "1" ]; then
  log_err "Python 3.10+ is required (found ${PY_VERSION})."
  exit 1
fi

if ! python3 -m venv --help >/dev/null 2>&1; then
  log_err "python3-venv is missing. Install it (e.g. sudo apt install python3-venv) and retry."
  exit 1
fi
log_ok "Python ${PY_VERSION}, git, and venv are ready."

mkdir -p "$INSTALL_ROOT"

# 2. Clone or update CineGlass
log_step "Installing CineGlass into ${APP_DIR}..."
if [ -d "${APP_DIR}/.git" ]; then
  git -C "$APP_DIR" pull --ff-only
else
  git clone --depth 1 "$CINEGLASS_REPO" "$APP_DIR"
fi

# 3. Clone or update walterwhite-69/Moviebox-API
log_step "Installing walterwhite-69/Moviebox-API into ${MOVIEBOX_DIR}..."
if [ -d "${MOVIEBOX_DIR}/.git" ]; then
  git -C "$MOVIEBOX_DIR" pull --ff-only
else
  git clone --depth 1 "$MOVIEBOX_REPO" "$MOVIEBOX_DIR"
fi

# 4. Provision isolated virtual environments
log_step "Creating isolated Python virtual environment for CineGlass..."
python3 -m venv "$VENV_DIR"
"${VENV_DIR}/bin/pip" install --upgrade pip >/dev/null
"${VENV_DIR}/bin/pip" install -r "${APP_DIR}/requirements.txt" >/dev/null
log_ok "CineGlass backend dependencies installed."

log_step "Creating isolated Python virtual environment for Moviebox-API..."
python3 -m venv "$MOVIEBOX_VENV"
"${MOVIEBOX_VENV}/bin/pip" install --upgrade pip >/dev/null
if [ -f "${MOVIEBOX_DIR}/requirements.txt" ]; then
  "${MOVIEBOX_VENV}/bin/pip" install -r "${MOVIEBOX_DIR}/requirements.txt" >/dev/null
fi
log_ok "Moviebox-API dependencies installed."

# 5. Install cloudflared binary for optional public Cloudflare Tunnel sharing
BIN_LOCAL_DIR="${INSTALL_ROOT}/bin"
if ! command -v cloudflared >/dev/null 2>&1 && [ ! -x "${BIN_LOCAL_DIR}/cloudflared" ]; then
  ARCH=$(uname -m)
  OS_NAME=$(uname -s)
  CF_URL=""
  if [ "$OS_NAME" = "Linux" ]; then
    case "$ARCH" in
      x86_64|amd64) CF_URL="https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64" ;;
      aarch64|arm64) CF_URL="https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-arm64" ;;
    esac
  fi
  if [ -n "$CF_URL" ]; then
    log_step "Installing cloudflared for Cloudflare Quick Tunnel..."
    mkdir -p "$BIN_LOCAL_DIR"
    if curl -fsSL "$CF_URL" -o "${BIN_LOCAL_DIR}/cloudflared"; then
      chmod +x "${BIN_LOCAL_DIR}/cloudflared"
      log_ok "cloudflared ready."
    else
      rm -f "${BIN_LOCAL_DIR}/cloudflared"
    fi
  fi
fi

# 6. Build frontend bundle if neither dist/ nor backend/static/ exists and npm is available
if [ ! -f "${APP_DIR}/dist/index.html" ] && [ ! -f "${APP_DIR}/backend/static/index.html" ]; then
  if command -v npm >/dev/null 2>&1; then
    log_step "Building CineGlass frontend assets..."
    (cd "$APP_DIR" && npm install --silent && npm run build --silent)
    log_ok "Frontend bundle built."
  else
    log_err "Frontend static bundle missing and npm is not installed. Please install Node.js 20+ or pull latest CineGlass."
  fi
fi

# 6. Install global `cineglass` launcher command
BIN_TARGET="/usr/local/bin/cineglass"
if [ ! -w "/usr/local/bin" ]; then
  mkdir -p "${HOME}/.local/bin"
  BIN_TARGET="${HOME}/.local/bin/cineglass"
fi

cat > "$BIN_TARGET" <<'EOF'
#!/usr/bin/env bash
set -euo pipefail

INSTALL_ROOT="${HOME}/.cineglass"
APP_DIR="${INSTALL_ROOT}/app"
MOVIEBOX_DIR="${INSTALL_ROOT}/Moviebox-API"
VENV_PY="${INSTALL_ROOT}/venv/bin/python"

if [ "${1:-}" = "--update" ]; then
  echo "Updating CineGlass and Moviebox-API..."
  git -C "$APP_DIR" pull --ff-only
  git -C "$MOVIEBOX_DIR" pull --ff-only
  "${INSTALL_ROOT}/venv/bin/pip" install -r "${APP_DIR}/requirements.txt" >/dev/null
  if [ -f "${MOVIEBOX_DIR}/requirements.txt" ]; then
    "${INSTALL_ROOT}/moviebox-venv/bin/pip" install -r "${MOVIEBOX_DIR}/requirements.txt" >/dev/null
  fi
  if command -v npm >/dev/null 2>&1 && [ -f "${APP_DIR}/package.json" ]; then
    (cd "$APP_DIR" && npm install --silent && npm run build --silent)
  fi
  echo "Update complete."
  exit 0
fi

export MOVIEBOX_API_DIR="${MOVIEBOX_API_DIR:-$MOVIEBOX_DIR}"
cd "$APP_DIR"
exec "$VENV_PY" "${APP_DIR}/main.py" "$@"
EOF

chmod +x "$BIN_TARGET"
log_ok "Installed executable command at ${BIN_TARGET}."

if [[ "$BIN_TARGET" == "${HOME}/.local/bin/"* ]] && [[ ":${PATH}:" != *":${HOME}/.local/bin:"* ]]; then
  printf "\n${GOLD}Note:${RESET} Add ~/.local/bin to your PATH to run 'cineglass' anywhere:\n"
  printf "  ${CYAN}export PATH=\"\$HOME/.local/bin:\$PATH\"${RESET}\n"
fi

printf "\n${GREEN}  ✦ CineGlass is ready!${RESET}\n"
printf "  Run ${CYAN}cineglass${RESET} in your terminal, then open ${CYAN}http://127.0.0.1:8000${RESET}\n\n"
