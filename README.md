# Hoja de vida de aires acondicionados - SERVIMANT (PS-F-65)

Sistema para registrar evaluaciones de aires acondicionados y verlas en un dashboard.

```
Formulario (Google Forms)  ->  Hoja de respuestas (Google Sheets)  ->  Servicio (Apps Script)  ->  Dashboard (Netlify)
```

## Estructura

| Carpeta | Contenido |
|---|---|
| `apps-script/Codigo.gs` | Crea el formulario PS-F-65, la hoja de respuestas y el activador que calcula el puntaje. |
| `apps-script/Dashboard.gs` | Servicio web (`doGet`) con clave: devuelve los registros en JSON y las fotos en base64. |
| `dashboard/index.template.html` | Fuente del dashboard (logo como marcador `__LOGO__`). |
| `dashboard/build.py` | Genera `dashboard/dist/index.html` con el logo incrustado. |
| `dashboard/dist/index.html` | Dashboard listo para arrastrar a Netlify (con `API_URL` de ejemplo). |
| `dashboard/assets/` | Logo SERVIMANT: original (fondo gris) y versión con fondo transparente. |
| `docs/` | Formato oficial PS-F-65 en Excel. |
| `tools/` | Pruebas con datos simulados. |

## Puesta en marcha

1. **Formulario:** en script.google.com pega `Codigo.gs` y ejecuta `crearFormularioEvaluacionAA`. Sale el enlace del formulario y de la hoja en el registro.
2. **Fotos (paso manual):** en la sección "5. REGISTRO FOTOGRÁFICO" agrega 3 preguntas de *Carga de archivos* (condensadora, manejadora, serpentines), obligatorias y solo imagen. Apps Script no puede crearlas.
3. **Servicio:** agrega `Dashboard.gs` al mismo proyecto. Rellena `ID_HOJA` y `CLAVE`, ejecuta `probarServicio`, y en Implementar > Nueva implementación > Aplicación web (Ejecutar como: Yo, Acceso: Cualquier persona) copia la URL `/exec`.
4. **Dashboard:** `python3 dashboard/build.py` y abre `dashboard/dist/index.html`; pega tu URL en `API_URL`. Sube el archivo a Netlify.

Cada vez que cambies `Dashboard.gs`: Implementar > Administrar implementaciones > editar > Nueva versión. La URL no cambia.

## Seguridad

- La clave, el ID de la hoja y la URL real **no se guardan en este repositorio**; están como texto de ejemplo.
- Sin la clave correcta el servicio no entrega datos ni fotos.

## Pruebas

```bash
node tools/test_procesar.js          # lógica del servicio con una fila simulada
python3 tools/test_dashboard.py      # dashboard en un navegador con API simulada (requiere playwright)
```
