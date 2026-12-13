#!/usr/bin/env bash
# Mac and Linux: ./start.sh
set -e
cd "$(dirname "$0")"
[ -x apps/api/.venv/bin/python ] || python3 -m venv apps/api/.venv
PY=apps/api/.venv/bin/python
$PY -m pip install -q --disable-pip-version-check -r apps/api/requirements.txt
$PY scripts/setup_env.py
$PY scripts/build_web.py
$PY scripts/run.py
