"""Build simulator + custom extension generator (Python).

Mirrors the TypeScript /api/build endpoint: given an extension id (catalog)
or a custom description, stream NDJSON events that the front-end renders as
a live terminal with step-by-step progress.

Event types:
    start          — {extension meta, files (with content)}
    step-start     — {index, label, detail?}
    step-progress  — {index, progress, line}
    step-done      — {index, status: success|warn}
    complete       — {extensionId}
"""

from __future__ import annotations

import asyncio
import json
import random
import secrets
from typing import AsyncIterator, Dict, Any, List, Optional

from .data import find_extension, Extension, ExtFile, BuildStep


def _ext_summary(ext: Extension, is_custom: bool) -> Dict[str, Any]:
    """Metadata sent in the `start` event (no file contents)."""
    return {
        "id": ext.id,
        "name": ext.name,
        "nameFa": ext.name_fa,
        "icon": ext.icon,
        "accent": ext.accent,
        "version": ext.version,
        "type": ext.type,
        "isCustom": is_custom,
        "category": ext.category,
        "categoryFa": ext.category_fa,
        "permissions": ext.permissions,
        "features": ext.features,
        "preview": ext.preview,
    }


def _fake_logs_for_step(label: str, ext: Extension) -> List[str]:
    """Three short fake log lines for each step to make the terminal feel real."""
    if "manifest" in label:
        return [
            f"$ forge manifest --id {ext.id}",
            f"  ✓ manifest_version=3, permissions={len(ext.permissions)}",
            "  → writing dist/manifest.json",
        ]
    if "ZIP" in label or "بسته‌بندی" in label:
        return [
            "$ forge pack --format=zip",
            "  ✓ 6 files, 142 KB",
            f"  → dist/{ext.id}-{ext.version}.zip",
        ]
    if "Deploy" in label:
        return [
            "$ forge deploy --env=production",
            f"  ✓ build #{1 + random.randint(1, 99)}",
            "  → live in seller panel",
        ]
    if "API" in label or "اتصال" in label:
        return [
            "$ forge connect --api=marketplace",
            "  ✓ 200 OK · 142ms",
            "  → token rotated",
        ]
    if "UI" in label or "ساخت" in label:
        return [
            "$ forge ui --render=react",
            "  ✓ bundle 38 KB",
            "  → preview ready",
        ]
    return [
        f'$ forge step "{label}"',
        "  ✓ ok",
        "  → done",
    ]


async def stream_build_events(
    ext: Extension, is_custom: bool
) -> AsyncIterator[str]:
    """Async generator yielding NDJSON lines (one JSON object per line, \\n-terminated)."""

    def emit(obj: Dict[str, Any]) -> str:
        return json.dumps(obj, ensure_ascii=False) + "\n"

    files_payload = [
        {"path": f.path, "language": f.language, "content": f.content}
        for f in ext.files
    ]

    yield emit({
        "type": "start",
        "extension": _ext_summary(ext, is_custom),
        "files": files_payload,
    })

    steps = list(ext.build_steps)
    for i, step in enumerate(steps):
        yield emit({
            "type": "step-start",
            "index": i,
            "label": step.label,
            "detail": step.detail,
        })

        logs = _fake_logs_for_step(step.label, ext)
        slices = 3
        for k in range(1, slices + 1):
            await asyncio.sleep(max(0.04, step.duration_ms / 1000.0 / slices))
            yield emit({
                "type": "step-progress",
                "index": i,
                "progress": round(k / slices * 100),
                "line": logs[k - 1] if k - 1 < len(logs) else "",
            })

        # 8% chance to surface a non-fatal warning — keeps things real
        warn = random.random() < 0.08
        status = "warn" if warn else "success"
        yield emit({"type": "step-done", "index": i, "status": status})

    yield emit({"type": "complete", "extensionId": ext.id})


def build_custom_extension(
    name: Optional[str],
    description: Optional[str],
    ext_type: Optional[str],
    permissions: Optional[List[str]],
) -> Extension:
    """Synthesise an Extension object from a user's free-form description."""
    ext_id = "custom-" + secrets.token_hex(3)
    safe_name = (name or "Custom Extension").strip()
    safe_desc = (description or "Custom-built seller tool").strip()
    perms = list(dict.fromkeys((permissions or []) + ["storage"]))  # dedupe, keep order
    final_type = ext_type if ext_type in ("seller-extension", "seller-panel") else "seller-extension"

    import json as _json

    manifest_content = (
        '{\n'
        '  "manifest_version": 3,\n'
        f'  "name": {_json.dumps(safe_name, ensure_ascii=False)},\n'
        '  "version": "0.1.0",\n'
        f'  "description": {_json.dumps(safe_desc, ensure_ascii=False)},\n'
        f'  "permissions": {_json.dumps(perms, indent=2, ensure_ascii=False)},\n'
        '  "action": { "default_popup": "popup.html" },\n'
        '  "background": { "service_worker": "background.js" }\n'
        '}\n'
    )

    popup_html = (
        '<!DOCTYPE html>\n'
        '<html lang="fa" dir="rtl">\n'
        '<head>\n'
        '  <meta charset="UTF-8" />\n'
        f'  <title>{safe_name}</title>\n'
        '</head>\n'
        '<body>\n'
        f'  <h1>{safe_name}</h1>\n'
        f'  <p>{safe_desc}</p>\n'
        '  <script src="popup.js"></script>\n'
        '</body>\n'
        '</html>\n'
    )

    popup_js = (
        f"// {safe_name}\n"
        f"// {safe_desc}\n"
        "document.addEventListener(\"DOMContentLoaded\", () => {\n"
        "  console.log(\"ready\");\n"
        "});\n"
    )

    background_js = (
        "chrome.runtime.onInstalled.addListener(() => {\n"
        f'  console.log("[{safe_name}] installed");\n'
        "});\n"
    )

    return Extension(
        id=ext_id,
        name=safe_name,
        name_fa=safe_name,
        short_desc=safe_desc,
        description=safe_desc,
        category="Custom",
        category_fa="سفارشی",
        type=final_type,
        icon="puzzle",
        accent="orange",
        popularity=0,
        rating=0,
        installs="—",
        version="0.1.0",
        permissions=perms,
        features=[
            "ساخته شده با توضیحات کاربر",
            "کد اولیه آماده توسعه",
            "قابل نصب روی مرورگر",
        ],
        files=[
            ExtFile("manifest.json", "json", manifest_content),
            ExtFile("popup.html", "html", popup_html),
            ExtFile("popup.js", "javascript", popup_js),
            ExtFile("background.js", "javascript", background_js),
        ],
        build_steps=[
            BuildStep("تحلیل توضیحات کاربر", 800, "extracting intent"),
            BuildStep("استنتاج پرمیشن‌ها", 600, ", ".join(perms)),
            BuildStep("تولید manifest.json", 500),
            BuildStep("ساخت popup.html + popup.js", 900),
            BuildStep("تولید background.js", 600),
            BuildStep("بسته‌بندی ZIP", 500),
            BuildStep("امضای دیجیتال و انتشار", 800),
        ],
    )


def resolve_build_request(body: Dict[str, Any]):
    """Given the POST body, return (Extension, is_custom) or (None, False) if not found."""
    if body.get("id"):
        ext = find_extension(body["id"])
        return (ext, False) if ext else (None, False)
    if body.get("custom"):
        c = body["custom"]
        ext = build_custom_extension(
            name=c.get("name"),
            description=c.get("description"),
            ext_type=c.get("type"),
            permissions=c.get("permissions"),
        )
        return ext, True
    return None, False
