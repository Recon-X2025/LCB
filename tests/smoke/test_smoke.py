# tests/smoke/test_smoke.py

# Quick health-checks and critical-path API checks

import os, requests

BASE = os.getenv("BASE_URL", "http://localhost:8080")

def test_health():

    r = requests.get(f"{BASE}/health")

    assert r.status_code == 200

def test_readme_or_home():

    r = requests.get(BASE)

    assert r.status_code in (200,401,302)

