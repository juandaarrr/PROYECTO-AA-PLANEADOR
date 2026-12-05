#!/usr/bin/env python3
"""Prueba del dashboard en un navegador real con una API simulada.

Uso:  python3 tools/test_dashboard.py
Requiere: pip install playwright (y un Chrome; si no lo encuentra, define CHROME_PATH).
Genera capturas en tools/screens/.
"""
import base64
import json
import os
import pathlib
import sys
import tempfile
from urllib.parse import parse_qs, urlparse

from playwright.sync_api import sync_playwright

RAIZ = pathlib.Path(__file__).resolve().parent.parent
HTML = RAIZ / "dashboard" / "dist" / "index.html"
LOGO = RAIZ / "dashboard" / "assets" / "logo-servimant-transparente.png"
PANTALLAS = RAIZ / "tools" / "screens"
API = "https://script.google.com/macros/s/TEST/exec"
CLAVE = "ok"


def registro(fila, cod, planta, crit, vals, ts, serie=None, fotos=True):
    ev = [{"componente": c, "valor": v} for c, v in zip(["Estado de filtros", "Serpentín", "Polo a tierra"], vals[:3])]
    co = [{"componente": c, "valor": v} for c, v in zip(["Compresor", "Contactor"], vals[3:])]
    tot = sum(vals) * 17 // 5
    return dict(
        fila=fila, ts=ts, registrado="04/12/2026 8:10", fecha="04/12/2026", hora="8:05", planta=planta,
        contrato="C1", tecnico="Ana", refrigerante="R-410A", marca="LG", capacidad="24000 BTU", modelo="X1",
        codigo=cod, serie=serie or f"S{fila}", ubicacion=f"Taller {fila}", criticidad=crit, puntaje=tot,
        puntajeMax=85, pct=tot / 85, componentesBajos=sum(1 for v in vals if v <= 2), evaporadora=ev,
        condensadora=co, evapCorrienteMedida="7", evapCorrientePlaca="8", condCorrienteMedida="",
        condCorrientePlaca="", obsEvaporadora="Filtro sucio, se limpió", obsCondensadora="",
        obsGenerales="Sin novedad", operador="Ana Pérez", cliente="Cliente SA",
        fotos=[{"etiqueta": "condensadora", "ids": ["A" * 30 + str(fila)]},
               {"etiqueta": "serpentines", "ids": ["B" * 30 + str(fila)]}] if fotos else [],
    )


REGISTROS = [
    registro(2, "AA-01", "Incauca", "Alto", [5, 4, 5, 5, 4], 3, "S1"),
    registro(3, "AA-02", "Incauca", "Medio", [3, 2, 2, 1, 2], 2),
    registro(4, "AA-03", "Providencia", "Bajo", [4, 4, 4, 3, 5], 1),
    registro(5, "AA-01", "Incauca", "Alto", [3, 3, 3, 3, 3], 0, "S1", fotos=False),
]


def main():
    png = base64.b64encode(LOGO.read_bytes()).decode()
    html = HTML.read_text(encoding="utf-8").replace("PEGA_AQUI_LA_URL_DE_LA_APLICACION_WEB", API)
    tmp = pathlib.Path(tempfile.mkdtemp()) / "index.html"
    tmp.write_text(html, encoding="utf-8")
    PANTALLAS.mkdir(parents=True, exist_ok=True)

    def api(route):
        q = parse_qs(urlparse(route.request.url).query)
        if q.get("clave", [""])[0] != CLAVE:
            cuerpo = {"ok": False, "error": "clave"}
        elif q.get("accion", [""])[0] == "foto":
            cuerpo = {"ok": True, "mime": "image/png", "data": png}
        else:
            cuerpo = {"ok": True, "actualizado": "2026-12-04T11:00:00Z", "registros": REGISTROS}
        route.fulfill(status=200, content_type="application/json",
                      headers={"access-control-allow-origin": "*"}, body=json.dumps(cuerpo))

    errores = []
    with sync_playwright() as p:
        opciones = {"args": ["--no-sandbox"]}
        if os.environ.get("CHROME_PATH"):
            opciones["executable_path"] = os.environ["CHROME_PATH"]
        b = p.chromium.launch(**opciones)
        pg = b.new_page(viewport={"width": 1100, "height": 800})
        pg.on("pageerror", lambda e: errores.append(str(e)))
        pg.route("https://script.google.com/**", api)
        pg.route("https://fonts.g*/**", lambda r: r.abort())
        pg.goto(tmp.as_uri())

        pg.fill("#clave", "mala")
        pg.click("#btnEntrar")
        pg.wait_for_timeout(400)
        assert "incorrecta" in pg.inner_text("#loginErr"), "debe rechazar la clave mala"

        pg.fill("#clave", CLAVE)
        assert pg.get_attribute("#clave", "type") == "password"
        pg.click("#btnVer")
        assert pg.get_attribute("#clave", "type") == "text", "Mostrar debe revelar la clave"
        pg.click("#btnVer")
        pg.screenshot(path=str(PANTALLAS / "1_login.png"))

        pg.click("#btnEntrar")
        pg.wait_for_timeout(600)
        assert pg.locator(".pl").count() == 2, "dos plantas en el resumen"
        pg.screenshot(path=str(PANTALLAS / "2_resumen_tabla.png"), full_page=True)

        pg.click("#tbody tr >> nth=0")
        pg.wait_for_timeout(600)
        assert pg.locator("#modal:not([hidden])").count() == 1
        pg.screenshot(path=str(PANTALLAS / "3_detalle.png"))
        b.close()

    assert not errores, errores
    print("OK: login, ver clave, resumen, tabla y detalle. Capturas en", PANTALLAS)


if __name__ == "__main__":
    sys.exit(main())
