"""Cifrado de la caché de páginas descargadas de la Federación (GitHub Actions).

La caché incluye páginas de la intranet de la cuenta del club; en un repositorio público solo se guarda
cifrada (AES-256-GCM, clave derivada con PBKDF2-SHA256 de un secreto).
"""
from __future__ import annotations

import base64
import json
import os

from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC

from .common import read_json, sha, write_json

ITERATIONS = 250_000


def key_from_env() -> str | None:
    """Clave de la caché: ENTES_DATA_KEY si existe; si no, la contraseña de la Federación (ya es un secreto)."""
    k = os.environ.get("ENTES_DATA_KEY", "") or os.environ.get("FFM_PASS", "")
    return k if len(k) >= 4 else None


def _derive(passphrase: str, salt: bytes, iterations: int) -> bytes:
    return PBKDF2HMAC(algorithm=hashes.SHA256(), length=32, salt=salt, iterations=iterations).derive(passphrase.encode())


def encrypt(obj, passphrase: str) -> dict:
    salt, iv = os.urandom(16), os.urandom(12)
    data = json.dumps(obj, ensure_ascii=False, separators=(",", ":")).encode()
    ct = AESGCM(_derive(passphrase, salt, ITERATIONS)).encrypt(iv, data, None)
    b64 = lambda b: base64.b64encode(b).decode()  # noqa: E731
    return {"v": 1, "alg": "AES-256-GCM", "kdf": "PBKDF2-SHA256", "iter": ITERATIONS,
            "salt": b64(salt), "iv": b64(iv), "ct": b64(ct)}


def decrypt(blob: dict, passphrase: str):
    d = lambda s: base64.b64decode(s)  # noqa: E731
    pt = AESGCM(_derive(passphrase, d(blob["salt"]), blob["iter"])).decrypt(d(blob["iv"]), d(blob["ct"]), None)
    return json.loads(pt)


def write_encrypted(path, obj, passphrase: str) -> bool:
    """Escribe el fichero cifrado solo si el contenido (o la clave) ha cambiado. Devuelve si se reescribió."""
    from pathlib import Path
    path = Path(path)
    fingerprint = sha(obj)  # no depende de la clave: no filtra nada sobre ella
    cur = read_json(path, {})
    if cur.get("fp") == fingerprint:
        try:
            decrypt(cur, passphrase)  # misma clave: no hace falta reescribir
            return False
        except Exception:  # noqa: BLE001  (clave cambiada)
            pass
    write_json(path, {**encrypt(obj, passphrase), "fp": fingerprint}, compact=True)
    return True


# ---------------------------------------------------------------- caché cifrada (GitHub Actions)
def pack(folder: str, out: str, passphrase: str) -> None:
    """Empaqueta y cifra una carpeta (la caché de páginas descargadas, con datos personales)."""
    import io
    import tarfile
    from pathlib import Path
    buf = io.BytesIO()
    with tarfile.open(fileobj=buf, mode="w:gz") as tar:
        if Path(folder).exists():
            tar.add(folder, arcname=Path(folder).name)
    salt, iv = os.urandom(16), os.urandom(12)
    ct = AESGCM(_derive(passphrase, salt, ITERATIONS)).encrypt(iv, buf.getvalue(), None)
    Path(out).write_bytes(b"ENT1" + salt + iv + ct)


def unpack(path: str, dest_parent: str, passphrase: str) -> bool:
    import io
    import tarfile
    from pathlib import Path
    p = Path(path)
    if not p.exists():
        return False
    raw = p.read_bytes()
    if raw[:4] != b"ENT1":
        return False
    salt, iv, ct = raw[4:20], raw[20:32], raw[32:]
    data = AESGCM(_derive(passphrase, salt, ITERATIONS)).decrypt(iv, ct, None)
    with tarfile.open(fileobj=io.BytesIO(data), mode="r:gz") as tar:
        tar.extractall(dest_parent, filter="data")
    return True


if __name__ == "__main__":
    import sys
    k = key_from_env()
    if not k:
        print("Sin clave (FFM_PASS / ENTES_DATA_KEY): no se usa la caché"); sys.exit(0)
    if sys.argv[1] == "pack":
        pack(sys.argv[2], sys.argv[3], k); print("caché cifrada")
    elif sys.argv[1] == "unpack":
        try:
            print("caché restaurada" if unpack(sys.argv[2], sys.argv[3], k) else "sin caché previa")
        except Exception as e:  # noqa: BLE001
            print(f"no se pudo restaurar la caché ({type(e).__name__}); se descargará de nuevo")
