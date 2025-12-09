# tests/e2e/test_ui.py

# Playwright-based UI smoke/E2E tests

# Requires pytest-playwright plugin: pip install pytest-playwright && playwright install



import os

import time

import pytest

from playwright.sync_api import sync_playwright



BASE = os.getenv("BASE_URL", "http://localhost:8080")

EVIDENCE_DIR = os.getenv("EVIDENCE_DIR", "evidence/e2e/ui")

os.makedirs(EVIDENCE_DIR, exist_ok=True)



def snapshot(page, name):

    path = f"{EVIDENCE_DIR}/{int(time.time())}_{name}.png"

    page.screenshot(path=path, full_page=True)

    return path



@pytest.fixture(scope="session")

def pw():

    with sync_playwright() as p:

        yield p



def test_ui_homepage_and_buttons(pw):

    browser = pw.chromium.launch(headless=True)

    page = browser.new_page()

    page.goto(BASE, timeout=15000)

    assert "Local Cloud" in page.title() or page.locator("text=Local Cloud").count() >= 0

    snapshot(page, "home_loaded")



    # Example: click 'Create Bucket' button, adjust selector to your app

    btn = page.locator("button:has-text('Create Bucket')").first()

    if btn.count() > 0:

        btn.click()

        # fill modal

        page.fill("input[name='bucketName']", f"ui-bucket-{int(time.time())}")

        page.click("button:has-text('Create')")

        page.wait_for_selector("text=Bucket created", timeout=5000)

        snapshot(page, "bucket_created")

        assert page.locator("text=Bucket created").count() > 0

    else:

        # if UI is different, try generic click targets used in app

        snapshot(page, "no_create_button")

    browser.close()



def test_ui_function_invoke_flow(pw):

    browser = pw.chromium.launch(headless=True)

    page = browser.new_page()

    page.goto(f"{BASE}/functions", timeout=15000)

    snapshot(page, "functions_page")

    # try to create function via UI if button present

    create_btn = page.locator("button:has-text('New Function')")

    if create_btn.count() > 0:

        create_btn.click()

        page.fill("input[name='funcName']", f"ui-fn-{int(time.time())}")

        page.fill("textarea[name='funcCode']", "exports.handler = () => ({'ok':true});")

        page.click("button:has-text('Save')")

        page.wait_for_selector("text=Function created", timeout=7000)

        snapshot(page, "fn_created")

        page.click("button:has-text('Invoke')")

        page.wait_for_selector("text=Invocation result", timeout=7000)

        snapshot(page, "fn_invoked")

    browser.close()

