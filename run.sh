#!/usr/bin/env bash
# Quick-start script for Linux/macOS
# Usage: ./run.sh

set -e

cd "$(dirname "$0")"

PYTHON=${PYTHON:-python3}
VENV_DIR=".venv"

echo "=== B2B Extension Forge (Python) ==="
echo ""

# Check python
if ! command -v $PYTHON &> /dev/null; then
  echo "✗ Python 3 not found. Please install Python 3.10+ first."
  exit 1
fi

PY_VER=$($PYTHON -c 'import sys; print(f"{sys.version_info.major}.{sys.version_info.minor}")')
echo "→ Python found: $PY_VER"

# Create venv if not exists
if [ ! -d "$VENV_DIR" ]; then
  echo "→ Creating virtual environment..."
  $PYTHON -m venv "$VENV_DIR"
fi

# Activate venv
echo "→ Activating venv..."
source "$VENV_DIR/bin/activate"

# Install deps
echo "→ Installing dependencies..."
pip install -q --upgrade pip
pip install -q -r requirements.txt
echo "  ✓ Dependencies installed"

# Start server — defaults to 0.0.0.0:8000 (accessible from internet)
PORT=${PORT:-8000}
HOST=${HOST:-0.0.0.0}
echo ""
echo "=============================================="
echo "  B2B Extension Forge is starting"
echo "  → Local:   http://localhost:$PORT"
echo "  → Network: http://0.0.0.0:$PORT  (accessible from internet)"
echo "  → API:     /api/extensions, /api/build, /healthz"
echo "  → Press Ctrl+C to stop"
echo "=============================================="
echo ""

exec python -m backend.app
