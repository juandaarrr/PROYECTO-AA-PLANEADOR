# Hoja de vida de aires acondicionados - SERVIMANT (PS-F-65)

Sistema para registrar la hoja de vida de cada aire acondicionado (evaluaciones, mejoras y cambios de accesorios) y verla en un dashboard.

```
App web (Apps Script)  ->  Hoja de cálculo: Equipos + Eventos  ->  API (Apps Script)  ->  Dashboard (Netlify)
        fotos  ->  carpeta de Drive (una subcarpeta por planta)
```

## Estructura

| Carpeta | Contenido |
|---|---|
| `apps-script/App.gs` | Servidor de la app web: crea hoja y carpeta (`iniciarSistema`), valida la clave y guarda equipos, eventos y fotos. |
| `apps-script/Index.html` | Interfaz de la app (celular y escritorio): lista de equipos, ficha, historial y formularios. |
| `apps-script/Dashboard.gs` | `doGet` único: sin clave sirve la app; con clave devuelve los datos del dashboard en JSON y las fotos en base64. |
| `apps-script/Codigo.gs` | **Obsoleto.** Creaba el Google Forms anterior. Se conserva solo como referencia; no ejecutarlo. |
| `dashboard/index.template.html` | Fuente del dashboard (logo como marcador `__LOGO__`). |
| `dashboard/build.py` | Genera `dashboard/dist/index.html` con el logo incrustado. |
| `dashboard/dist/index.html` | Dashboard listo para arrastrar a Netlify (con `API_URL` de ejemplo). |
| `dashboard/assets/` | Logo SERVIMANT: original (fondo gris) y versión con fondo transparente. |
| `docs/` | Formato oficial PS-F-65 en Excel. |
| `tools/` | Pruebas con datos simulados. |

## Modelo de datos

- **Equipos**: una fila por equipo (ficha fija, editable). Se identifica por `ID equipo`, armado solo: `ARG-<zona>-<contrato>-<código interno>` (ej. `ARG-RC-SER-001`); no puede haber dos iguales.
- **Listas**: tabla editable que alimenta los desplegables Zona y Tipo de contrato (una fila por zona, contratos permitidos separados por coma). Se edita en la hoja y se ve al recargar la app.
- **Plantas**: tabla editable (Zona, Planta) que alimenta el desplegable de planta según la zona elegida. Nare y Río Claro no la piden.
- **Abreviaturas**: tabla editable con la abreviatura de cada zona y contrato para armar el ID (`SC`, `RC`, `SER`, `PR`…).
- **Eventos**: una fila por evento, sin editar los anteriores. Tipos: *Evaluación* (17 componentes, puntaje y %), *Mejora o modificación* y *Cambio de accesorios*. Solo las evaluaciones llevan puntaje.

## Puesta en marcha

1. En script.google.com crea un proyecto y agrega `App.gs`, `Dashboard.gs` y `Index.html` (Archivo > Nuevo > HTML, con el nombre `Index`).
2. Define dos claves **distintas**: `HV.CLAVE_APP` en `App.gs` (la de los técnicos, para registrar) y `API.CLAVE` en `Dashboard.gs` (la del dashboard, solo para ver).
3. Abre `App.gs` y ejecuta `iniciarSistema` (crea la hoja, las pestañas y la carpeta de fotos). El registro muestra los enlaces.
4. Implementar > Nueva implementación > Aplicación web, *Ejecutar como: Yo*, acceso *Cualquier persona*. Ejecuta antes `probarServicio` (acepta permisos). Esa URL `/exec` sirve las dos cosas: sin parámetros es la **app**, con `clave` es la **API** del dashboard.
5. Pasa a los técnicos la URL y la `CLAVE_APP`. No necesitan cuenta de Google: al entrar escriben su nombre y la clave.
6. **Dashboard:** pega la URL `/exec` en `API_URL`, `python dashboard/build.py` y sube `dashboard/dist/index.html` a Netlify.

Cada vez que cambies el código: Implementar > Administrar implementaciones > editar > Nueva versión. La URL no cambia.

## Seguridad

- Las claves, el ID de la hoja y la URL real **no se guardan en este repositorio**; están como texto de ejemplo.
- Sin la clave correcta no hay datos, fotos ni escritura (cada intento fallido espera 1 s). Quien tenga la clave de la app puede registrar y editar equipos; cámbiala si alguien deja de trabajar con ustedes.
- La app guarda el nombre que escribe cada técnico (no se verifica con una cuenta). Para cuentas verificadas habría que volver al acceso con Google.

## Pruebas

```bash
node tools/test_procesar.js          # lógica de la API y validaciones de la app con datos simulados
python3 tools/test_dashboard.py      # dashboard en un navegador con API simulada (requiere playwright)
```
