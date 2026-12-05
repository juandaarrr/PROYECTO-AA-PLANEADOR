#!/usr/bin/env python3
"""Genera dashboard/dist/index.html a partir de index.template.html.

- Incrusta el logo (assets/logo-servimant-transparente.png) como base64 para que
  el dashboard sea UN solo archivo que se pueda arrastrar a Netlify.
- Opcional: pasa la URL del servicio para dejarla ya puesta en el archivo generado:
      python3 dashboard/build.py "https://script.google.com/macros/s/XXXX/exec"
  Sin argumento, queda el texto de ejemplo y se pega a mano en API_URL.

IMPORTANTE: no guardes la URL real ni la clave en el repositorio.
dist/index.html se sube con el texto de ejemplo; la URL real se pone al desplegar.
"""
import base64
import pathlib
import sys

RAIZ = pathlib.Path(__file__).resolve().parent
PLANTILLA = RAIZ / "index.template.html"
LOGO = RAIZ / "assets" / "logo-servimant-transparente.png"
SALIDA = RAIZ / "dist" / "index.html"
MARCA_URL = "PEGA_AQUI_LA_URL_DE_LA_APLICACION_WEB"


def main():
    html = PLANTILLA.read_text(encoding="utf-8")
    logo = base64.b64encode(LOGO.read_bytes()).decode("ascii")
    html = html.replace("__LOGO__", logo)
    if len(sys.argv) > 1:
        html = html.replace(MARCA_URL, sys.argv[1])
    SALIDA.parent.mkdir(exist_ok=True)
    SALIDA.write_text(html, encoding="utf-8")
    print(f"Generado {SALIDA} ({len(html) // 1024} KB)")


if __name__ == "__main__":
    main()
