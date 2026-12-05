# Resumen de cambios (estilo commit) · Proyecto HV AA SERVIMANT

> Pégalo al inicio de una conversación nueva. Estado al 4 de diciembre de 2026. Carpeta del proyecto: `Desktop\HV AA PLANEACION`. El detalle completo y las reglas están en `CLAUDE.md` y `README.md` de esa carpeta: pídele a Claude que los lea primero.

## Título

Reemplazar el Google Forms por una app web de Apps Script (hoja de vida de aires acondicionados, formato PS-F-65) y conectar el dashboard a las tablas nuevas.

## Qué se hizo

**1. App de registro (reemplaza al Forms)**
- Servidor `apps-script/App.gs` e interfaz `apps-script/Index.html` (HtmlService, pensada para celular).
- Flujo: lista de equipos → ficha → historial → nuevo registro.
- Tres tipos de registro por equipo, sin editar los anteriores (queda historial): **Evaluación** (17 componentes de 1 a 5, puntaje sobre 85 y %), **Mejora o modificación** y **Cambio de accesorios**. Solo la evaluación lleva puntaje.
- Fotos subidas desde la app a Drive, una subcarpeta por zona, nombradas con el ID del equipo. La evaluación exige 3 (condensadora, manejadora, serpentines). Las demás tienen fotos opcionales de la actividad (máx. 6).
- Se **quitaron** el campo "Nombre de quien recibe por el cliente" y la casilla "información veraz"; ya no bloquean el guardado.

**2. Acceso**
- Cualquiera con el enlace y la clave puede entrar, **sin cuenta de Google**. Al entrar escribe su nombre (queda en "Registrado por"). Hay botón Mostrar/Ocultar clave.
- Una sola implementación: Ejecutar como *Yo*, acceso *Cualquier persona*. La misma URL `/exec` sirve la app (sin parámetros) y la API del dashboard (con `clave`).
- **Dos claves distintas:** `HV.CLAVE_APP` en `App.gs` (técnicos, para registrar) y `API.CLAVE` en `Dashboard.gs` (dashboard, solo ver). Cada intento fallido espera 1 s.

**3. Desplegables editables desde la hoja de cálculo**
- Pestaña `Listas`: una fila por zona con sus contratos permitidos. Reglas (CONTEXTO #1): Nare solo Producción; Río Claro, Suroccidente-concretos, Concretos Centro y Concretos Noroccidente solo Servicios; Suroccidente-cementos con ambos (la nota no decía nada).
- Pestaña `Plantas` (CONTEXTO #3): plantas que se despliegan según la zona. Nare y Río Claro no piden planta (ya son plantas propias). Se eliminaron duplicados (CDM, Edén del Parque) y se dejó `CD MARINILLA (TOCAR)` tal cual.
- Pestaña `Abreviaturas`: abreviaturas de zona y contrato para armar el ID.
- El servidor valida zona/contrato/planta; no se puede saltar desde el navegador.

**4. ID automático del equipo** (CONTEXTO #2)
- Formato `ARG-<zona>-<contrato>-<código interno>`, ejemplo `ARG-RC-SER-001`. `ARG` fijo.
- Zonas: SC = Suroccidente-concretos, **SCEM** = Suroccidente-cementos, CC, CN, RC, PN. Contratos: SER, PR.
- El código interno lo escribe el técnico (letras, números y guiones; si es solo número se completa a 3 cifras). Hay vista previa del ID mientras escribe.
- Zona, contrato y código **no se pueden cambiar al editar** (cambiarían el ID y dejarían huérfano el historial). La planta sí.

**5. Zona y Planta como campos separados**
- Hoja Equipos: columnas `ID equipo | Zona | Planta | Código | …`. La columna antigua `Planta` (que guardaba la zona) se renombra a `Zona` y se inserta la nueva `Planta`. La migración es automática al abrir la app (`asegurarEstructura_`, que también crea las pestañas que falten), sin borrar datos.

**6. Dashboard**
- `Dashboard.gs` ahora lee `Equipos` + `Eventos` (ya no el Forms). Agrupa por ID de equipo. Los equipos sin evaluación aparecen con calificación vacía; los dados de baja no. Mejoras y cambios de accesorios se muestran como historial en la ficha.
- "Resumen por planta" reemplazado por **filtro con botones grandes**: tarjetas por zona y, al elegir una zona con plantas, una segunda fila de plantas. Filtra el listado al instante; pulsar de nuevo quita el filtro; botón "Ver todas las zonas". La tabla tiene columnas Zona y Planta.
- En cada registro del dashboard, `planta` = zona y `sede` = planta específica.
- Se refresca solo cada 5 minutos (se decidió dejarlo así) y con el botón Actualizar.

**7. Calidad y documentación**
- `tools/test_procesar.js` cubre `procesar_`, las validaciones, el armado del ID, las plantas por zona y la migración de abreviaturas. Pasa. No hay Node instalado: se corrió en el navegador del panel con un shim de `require`.
- `README.md` y `CLAUDE.md` reescritos al nuevo esquema.
- `.gitignore` ahora ignora `dashboard-publicar/` (copia del dashboard con la URL real).

## Archivos (qué cambió)

| Archivo | Estado |
|---|---|
| `apps-script/App.gs` | **Nuevo**: servidor de la app |
| `apps-script/Index.html` | **Nuevo**: interfaz de la app |
| `apps-script/Dashboard.gs` | Reescrito: `doGet` único, lee Equipos + Eventos |
| `apps-script/Codigo.gs` | **Obsoleto** (creaba el Forms). No ejecutar `crearFormularioEvaluacionAA()` |
| `dashboard/index.template.html` y `dashboard/dist/index.html` | Filtro por zona y planta, historial, columnas Zona y Planta |
| `tools/test_procesar.js`, `tools/test_dashboard.py` | Actualizados al nuevo modelo |
| `CLAUDE.md`, `README.md`, `.gitignore` | Actualizados |
| `CONTEXTO #1/2/3.txt`, `FORMULARIO ACTUAL.txt` | Insumos del usuario (sin versionar) |

Nada se ha subido a git: todo está sin commit.

## Reglas que no hay que romper

1. Los títulos de columnas de `Eventos` son un contrato entre `App.gs` (`colsEventos_`), `Dashboard.gs` (`procesar_`) y el dashboard.
2. Calificación = suma de 17 componentes / 85. `puntajeMaximo_()` en `App.gs` debe coincidir con `API.PUNTAJE_MAXIMO` en `Dashboard.gs` (la prueba lo comprueba).
3. Los eventos no se editan; la ficha del equipo sí (menos zona, contrato y código).
4. **Secretos fuera del repositorio:** clave de la app, clave del dashboard, ID de la hoja, enlace de la carpeta de fotos y la URL `/exec` reales. Los archivos llevan texto de ejemplo (`CAMBIA_ESTA_CLAVE`, `CAMBIA_LA_CLAVE_DE_LA_APP`, `PEGA_AQUI_...`).
5. Para el dashboard se edita `dashboard/index.template.html`, no `dist/`, y luego se corre `python dashboard/build.py`.
6. Al pegar `App.gs` o `Dashboard.gs` en Apps Script vuelven las claves de ejemplo: copiar antes la real y reescribirla.

## Cómo se despliega y se actualiza

- **App y API:** en script.google.com, pegar `App.gs`, `Dashboard.gs` e `Index.html` (nombre exacto `Index`). Ejecutar `iniciarSistema` la primera vez. Implementar como Aplicación web (*Yo* / *Cualquier persona*). Tras cualquier cambio: Implementar → Administrar implementaciones → editar → **Nueva versión**. **Hay que pegar todos los archivos que cambien**, también `Dashboard.gs`.
- **Dashboard:** `dashboard/dist/index.html` trae un marcador de URL. Se crea una copia con la URL real reemplazando `PEGA_AQUI_LA_URL_DE_LA_APLICACION_WEB` y se abre con doble clic o se sube a Netlify. Esa copia vive en `dashboard-publicar/` (ignorada por git).
- **Cambiar claves:** línea `CLAVE_APP` en `App.gs` o `CLAVE` en `Dashboard.gs`, y nueva versión.

## Estado actual

- Funciona en Apps Script real: ingreso con clave, creación de equipos con desplegables e ID, y dashboard con filtro por zona y planta.
- **Sin confirmar en real:** subida de las 3 fotos desde un celular y que el dashboard muestre esas fotos.

## Pendientes

1. Probar fotos desde un celular y verlas en el dashboard.
2. Borrar o corregir los equipos de prueba antiguos (códigos 12, 25 y 34) que usan el formato anterior.
3. Cargar los equipos reales (carga masiva a la pestaña Equipos, o pantalla de importación).
4. Confirmar `CD MARINILLA (TOCAR)` y los contratos de Suroccidente-cementos.
5. Hacer que el dashboard muestre el ID completo del equipo, no solo el código interno.
6. Hoy cualquiera con la clave de la app puede dar de baja un equipo; evaluar una clave de administrador.
7. Idea sin decidir: poder anular un evento sin borrarlo.
8. Hacer el commit (nada está versionado todavía).
