"""Run an existing classroom database on the loopback interface."""

import argparse
import json
import os
import sqlite3
from contextlib import closing
from importlib.metadata import version
from pathlib import Path

import uvicorn


def main():
    parser = argparse.ArgumentParser(description="Inicia RODA con la base SQLite de práctica.")
    parser.add_argument("database", type=Path)
    parser.add_argument("--port", type=int, default=18781)
    args = parser.parse_args()
    database = args.database.resolve(strict=True)
    root = Path(__file__).resolve().parent
    if (root / ".env").exists():
        parser.error("El aula local debe iniciarse desde su copia aislada, sin archivo .env.")
    if database.name != "aula.sqlite" or not database.is_file():
        parser.error("Elige el archivo aula.sqlite de la práctica.")
    with closing(sqlite3.connect(database.as_uri() + "?mode=ro", uri=True)) as connection:
        practice = connection.execute("SELECT sku FROM products WHERE id = 1").fetchone()
        accounts = connection.execute(
            "SELECT role FROM users WHERE email IN ('admin@aula.test', 'cliente@aula.test')"
        ).fetchall()
    if practice != ("AUD-FIL-01",) or set(accounts) != {("admin",), ("cliente",)}:
        parser.error("El archivo seleccionado no contiene el producto y las cuentas del aula.")

    locked = dict(
        line.split("==", 1)
        for line in (root / "requirements-aula-local.txt").read_text(encoding="utf-8").splitlines()
        if "==" in line
    )
    packages = ("certifi", "pillow", "python-multipart")
    actual = {name: version(name) for name in packages}
    if any(actual[name] != locked[name] for name in packages):
        parser.error("Instala las versiones de requirements-aula-local.txt en el entorno del aula.")
    os.environ.update(
        RODA_AULA="1",
        RODA_FORCE_SQLITE="1",
        DATABASE_PATH=str(database),
        ASSISTANT_ENABLED="false",
        DEMO_ACCESS_ENABLED="false",
    )
    print("Dependencias del aula: " + json.dumps(actual), flush=True)
    uvicorn.run("backend.app:app", host="127.0.0.1", port=args.port, access_log=False)


if __name__ == "__main__":
    main()
