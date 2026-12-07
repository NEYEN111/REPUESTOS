"""Extract non-sensitive audit observations for local classroom evidence cards."""

import argparse
import hashlib
import json
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo


CONTROLS = {
    "H01": ("propiedad", "voucher", "reintento"),
    "H02": ("guardia-externa", "atributos-cookie-https-en-memoria"),
    "H06": ("registro", "hash", "migracion-hash"),
    "H08": ("decision-de-pago", "estado-pedido", "subida", "pago"),
    "H09": ("archivo-no-imagen", "subida", "voucher"),
    "H10": ("persistencia", "error-inesperado", "csv"),
}


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--archive", required=True, type=Path)
    parser.add_argument("--h05", required=True, type=Path)
    parser.add_argument("--h03", required=True, type=Path)
    args = parser.parse_args()
    functional_path = args.archive / "funcionales.json"
    functional = json.loads(functional_path.read_text(encoding="utf-8"))
    h05 = json.loads(args.h05.read_text(encoding="utf-8"))
    h03 = json.loads(args.h03.read_text(encoding="utf-8"))
    entries = {}
    for finding, controls in CONTROLS.items():
        entries[finding] = {
            "kind": "Registro funcional archivado",
            "source": "funcionales.json",
            "recordedAt": functional["fecha"],
            "sha256": digest(functional_path),
            "controls": [
                {"name": name, "record": functional["controles"][name]}
                for name in controls
            ],
        }
    entries["H03"] = {
        "kind": "Comprobación HTTP local",
        "source": args.h03.name,
        "recordedAt": h03["date"],
        "sha256": digest(args.h03),
        "controls": [{"name": "Rutas locales comprobadas", "record": h03["routes"]}],
    }
    entries["H05"] = {
        "kind": "Versiones del entorno local",
        "source": args.h05.name,
        "recordedAt": h05["after"]["date"],
        "sha256": digest(args.h05),
        "controls": [
            {"name": "Paquetes antes", "record": h05["before"]["packages"]},
            {"name": "Paquetes después", "record": h05["after"]["packages"]},
            {"name": "Comprobaciones posteriores", "record": {
                "pipCheck": h05["after"]["pipCheck"],
                "multipartHTTP": h05["after"]["multipart"],
                "conversion": h05["after"]["converted"],
                "autoridadesCA": h05["after"]["certificateAuthorities"],
                "inventario": h05["after"]["preservedInventory"],
            }},
        ],
    }
    output = Path(__file__).resolve().parents[1] / "frontend/public/evidencia-fuentes.json"
    output.write_text(json.dumps({
        "generatedAt": datetime.now(ZoneInfo("America/Lima")).isoformat(),
        "findings": entries,
    }, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"{len(entries)} fichas de evidencia local: {output}")


if __name__ == "__main__":
    main()
