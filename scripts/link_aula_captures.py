"""Attach local evidence-card screenshots without changing archived observations."""

import json
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1] / "frontend/public"
SOURCE = ROOT / "owasp-hallazgos.json"
CAPTIONS = {
    "H01": "Ficha documental del control de titularidad, comprobante y reintento; registro funcional archivado.",
    "H02": "Ficha documental del rechazo por origen y los atributos de cookie comprobados en memoria.",
    "H03": "Ficha de rutas del aula: comprobación HTTP local de documentación y pantalla de práctica.",
    "H05": "Ficha de versiones antes y después y comprobaciones del entorno local actualizado.",
    "H06": "Ficha documental de longitud, hash y migración de una cuenta de práctica; sin secretos.",
    "H08": "Ficha documental de decisión, transición, comprobante y confirmación de pago.",
    "H09": "Ficha documental del rechazo de archivo y procesamiento del comprobante válido.",
    "H10": "Ficha documental de errores controlados e importación de catálogo.",
}


def main():
    payload = json.loads(SOURCE.read_text(encoding="utf-8"))
    seen = set()
    for finding in payload["findings"]:
        code = finding["id"]
        if code not in CAPTIONS:
            continue
        filename = f"roda-evidencia-{code.lower()}.png"
        if not (ROOT / "assets" / filename).is_file():
            raise FileNotFoundError(filename)
        review = finding["review"]
        review["capture"] = {
            "url": "/assets/" + filename,
            "alt": f"Ficha local de evidencia {code}, antes, después y resultados contrastables.",
            "width": 1540,
            "height": 1250,
            "caption": CAPTIONS[code] + " No representa una captura de tráfico HTTP en vivo.",
        }
        review["recordUrl"] = f"/evidencia.html?hallazgo={code}"
        review["captureNote"] = (
            "Captura de la ficha de evidencia local enlazada abajo. El registro original está identificado "
            "por nombre, fecha y SHA-256; la condición anterior proviene de revisión de código cuando así se indica. "
            "No se dispone de una captura original del intercambio HTTP para este hallazgo."
        )
        seen.add(code)
    if seen != set(CAPTIONS):
        raise ValueError(f"Hallazgos ausentes: {set(CAPTIONS) - seen}")
    SOURCE.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"{len(seen)} capturas documentales enlazadas")


if __name__ == "__main__":
    main()
