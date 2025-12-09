# tests/e2e/test_api.py

# Pytest-based API end-to-end tests for LCB services (KV, File Storage, Functions, Queue).

# Expects environment variable BASE_URL (e.g. http://localhost:8080)

import os

import time

import uuid

import requests

import pytest

BASE = os.getenv("BASE_URL", "http://localhost:8080")

EVIDENCE_DIR = os.getenv("EVIDENCE_DIR", "evidence/e2e")

os.makedirs(EVIDENCE_DIR, exist_ok=True)

def _jpath(obj):

    return obj.json() if hasattr(obj, "json") else obj

def save_resp(name, resp):

    path = f"{EVIDENCE_DIR}/{int(time.time())}_{name}.json"

    try:

        with open(path, "w", encoding="utf-8") as fh:

            fh.write(resp.text)

    except Exception:

        with open(path, "w") as fh:

            fh.write(str(resp))

    return path

def test_health():

    r = requests.get(f"{BASE}/health")

    save_resp("health", r)

    assert r.status_code == 200

    assert "status" in r.json()

def test_kv_put_get_delete():

    key = f"test-kv-{uuid.uuid4().hex[:8]}"

    payload = {"value": "hello-world"}

    put = requests.put(f"{BASE}/api/kv/{key}", json=payload)

    save_resp("kv_put", put)

    assert put.status_code in (200,201)

    get = requests.get(f"{BASE}/api/kv/{key}")

    save_resp("kv_get", get)

    assert get.status_code == 200

    assert get.json().get("value") == "hello-world"

    delete = requests.delete(f"{BASE}/api/kv/{key}")

    save_resp("kv_delete", delete)

    assert delete.status_code in (200,204)

def test_file_upload_download():

    bucket = f"test-bucket-{uuid.uuid4().hex[:6]}"

    # create bucket

    cb = requests.post(f"{BASE}/api/file-storage/buckets", json={"name": bucket})

    save_resp("bucket_create", cb)

    assert cb.status_code in (200,201)

    # upload file

    files = {"file": ("hello.txt", b"hello lcb")}

    up = requests.post(f"{BASE}/api/file-storage/buckets/{bucket}/files", files=files)

    save_resp("file_upload", up)

    assert up.status_code in (200,201)

    # download

    dl = requests.get(f"{BASE}/api/file-storage/buckets/{bucket}/files/hello.txt")

    save_resp("file_download", dl)

    assert dl.status_code == 200

    assert b"hello lcb" in dl.content

def test_function_invoke():

    # create a simple function (if API supports create); fallback: call known endpoint

    func_create = requests.post(f"{BASE}/api/functions", json={"name":"smoke-fn","code":"exports.handler = () => ({'ok':true});"})

    save_resp("fn_create", func_create)

    # accept 200/201 or 409 if exists

    assert func_create.status_code in (200,201,409)

    # invoke

    # pick id from response if available

    fid = (func_create.json().get("id") if func_create.status_code in (200,201) else "smoke-fn")

    inv = requests.post(f"{BASE}/api/functions/{fid}/invoke", json={})

    save_resp("fn_invoke", inv)

    assert inv.status_code == 200

    assert inv.json()  # returns something

def test_queue_push_pop():

    qname = f"test-queue-{uuid.uuid4().hex[:6]}"

    push = requests.post(f"{BASE}/api/queue/{qname}/push", json={"payload":"msg-1"})

    save_resp("queue_push", push)

    assert push.status_code in (200,201)

    pop = requests.post(f"{BASE}/api/queue/{qname}/pop")

    save_resp("queue_pop", pop)

    assert pop.status_code == 200

    assert "msg-1" in (pop.json().get("payload") or "")

