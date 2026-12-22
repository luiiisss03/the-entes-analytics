"""La web se pinta entera con los datos publicados y escapa los textos que vienen de fuera."""
import json
import re
import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
node = pytest.mark.skipif(shutil.which("node") is None, reason="Node.js no disponible")


def _render(*args):
    out = subprocess.run(["node", str(ROOT / "tests" / "render_views.js"), *args], capture_output=True, text=True,
                         encoding="utf-8", timeout=120)
    assert out.returncode == 0, out.stderr
    return json.loads(out.stdout)


@node
def test_all_screens_render_with_real_data():
    r = _render()
    assert r["n"] > 200 and r["errors"] == []


@node
def test_external_text_is_escaped():
    assert _render("--hostil")["errors"] == []


@node
def test_page_starts():
    out = subprocess.run(["node", str(ROOT / "tests" / "start_check.js")], capture_output=True, text=True, encoding="utf-8", timeout=60)
    r = json.loads(out.stdout)
    assert r["scripts"] > 10 and r["errors"] == []


@node
def test_exact_points_match_every_possible_outcome():
    out = subprocess.run(["node", str(ROOT / "tests" / "exact_check.js")], capture_output=True, text=True, encoding="utf-8", timeout=120)
    r = json.loads(out.stdout)
    assert r["cases"] == 1500 and r["bad"] == 0 and r["loose"] == 0


def test_assets_exist_and_share_version():
    html = (ROOT / "site" / "index.html").read_text(encoding="utf-8")
    refs = re.findall(r'(?:src|href)="((?:js|css|assets)/[^"?]+)(?:\?v=(\d+))?"', html)
    assert all((ROOT / "site" / p).exists() for p, _ in refs)
    assert len({v for p, v in refs if p.endswith((".js", ".css"))}) == 1
