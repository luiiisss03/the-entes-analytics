"""La validación previa a publicar debe aceptar los datos actuales y rechazar datos rotos."""
import json
import shutil

import pytest

from entes import validate
from entes.common import SITE_DATA, write_json


def _copy(tmp_path):
    if not (SITE_DATA / "league.json").exists():
        pytest.skip("sin salidas generadas")
    d = tmp_path / "data"
    shutil.copytree(SITE_DATA, d)
    return d


def test_current_outputs_pass(tmp_path):
    assert validate.check(_copy(tmp_path)) == []


def test_detects_inconsistent_points(tmp_path):
    d = _copy(tmp_path)
    lg = json.loads((d / "league.json").read_text(encoding="utf-8"))
    lg["standings"][0]["points"] += 5
    write_json(d / "league.json", lg)
    assert any("puntos" in e for e in validate.check(d))


def test_detects_truncated_file(tmp_path):
    d = _copy(tmp_path)
    txt = (d / "predictions.json").read_text(encoding="utf-8")
    (d / "predictions.json").write_text(txt[: len(txt) // 2], encoding="utf-8")
    assert any("JSON" in e for e in validate.check(d))


def test_detects_missing_file(tmp_path):
    d = _copy(tmp_path)
    (d / "model.json").unlink()
    assert any("model.json" in e for e in validate.check(d))


def test_atomic_write_leaves_no_temp(tmp_path):
    write_json(tmp_path / "x.json", {"a": 1})
    assert json.loads((tmp_path / "x.json").read_text(encoding="utf-8")) == {"a": 1}
    assert not list(tmp_path.glob("*.tmp"))
