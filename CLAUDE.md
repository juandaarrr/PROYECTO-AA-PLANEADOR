# Proyecto HV AA SERVIMANT - contexto para Claude Code

Idioma: responder y comentar el código en español. Usuario: Juan David Rojas Hormaza.

## Qué es
App web de Apps Script (HtmlService) para llevar la hoja de vida de cada aire acondicionado según el formato **PS-F-65** (ver `docs/PS-F-65_formato_actualizado.xlsx`): equipos, evaluaciones, mejoras y cambios de accesorios, con fotos en Drive. Datos en una hoja de Google Sheets (pestañas Equipos, Eventos, Listas, Abreviaturas y Plantas) y un dashboard público protegido con clave, alojado en Netlify. **Reemplazó al Google Forms** (decisión de dic. 2026; los 4 registros de prueba del Forms se descartaron).

## Archivos
- `apps-script/App.gs`: servidor de la app. `iniciarSistema()` (crea hoja, pestañas, carpeta de fotos), `acceso_(clave)` (cada función que llama la página lo exige), `appInit`, `guardarEquipo(clave, nombre, d)`, `subirFoto`, `registrarEvento`, `historialEquipo`; validaciones puras `validarEquipo_`/`validarEvento_`. El ID de la hoja y la carpeta se guardan en las propiedades del script.
- `apps-script/Index.html`: interfaz de la app (mobile-first). Reduce las fotos en el navegador (1600 px) y las sube una a una.
- `apps-script/Dashboard.gs`: `doGet` único (sin parámetro `clave`/`accion` sirve la app; con clave, la API del dashboard). `procesar_(valoresEventos, textosEventos, textosEquipos)` une la ficha del equipo con sus eventos.
- `apps-script/Codigo.gs`: **obsoleto** (creaba el Forms). No ejecutar `crearFormularioEvaluacionAA()`.
- `dashboard/index.template.html`: fuente del dashboard. **Se edita este archivo**, no `dist/`.
- `dashboard/build.py`: genera `dashboard/dist/index.html` (logo incrustado). Correrlo después de cada cambio de la plantilla y subir `dist/index.html` también al commit.
- `tools/`: pruebas con datos simulados.

## Despliegue y acceso
- **Una sola implementación**: Ejecutar como *Yo*, acceso *Cualquiera*. La misma URL `/exec` es la app (sin parámetros) y la API del dashboard (con `clave`).
- **Dos claves**: `HV.CLAVE_APP` (técnicos, escribir) en `App.gs` y `API.CLAVE` (dashboard, solo ver) en `Dashboard.gs`. Decisión del usuario: cualquiera con el enlace y la clave debe poder registrar equipos, sin cuenta de Google. Por eso no hay usuarios ni roles: el técnico escribe su nombre al entrar y queda en "Registrado por" / "Creado por".
- Al correr como el dueño, las fotos quedan en su Drive y el dashboard las lee sin problemas de permisos.
- Hay que publicar "Nueva versión" cuando cambie el código.
- **Pegar TODOS los `.gs` que cambien** (`App.gs`, `Dashboard.gs`) más `Index.html`. Una vez se olvidó `Dashboard.gs` y el dashboard mostró la planta como zona. Al pegar `Dashboard.gs`/`App.gs` vuelven las claves de ejemplo: copiar antes la clave real y reescribirla.
- La copia del dashboard con la URL real vive en `dashboard-publicar/` (ignorada por git). Se regenera desde `dashboard/dist/index.html` reemplazando `PEGA_AQUI_LA_URL_DE_LA_APLICACION_WEB`.

## Reglas que no se deben romper
1. **Los títulos de columnas de la pestaña Eventos son un contrato** entre `App.gs` (`colsEventos_`), `Dashboard.gs` (`procesar_`) y el dashboard. Si se cambian, cambiar los tres. Los que importan:
   - Grillas: `Evaluación evaporadora [<componente>]` y `Evaluación condensadora [<componente>]` (valores 1 a 5).
   - Fotos: columnas que empiezan por `Foto de ` (celdas con enlaces de Drive separados por coma).
   - `ID equipo`, `Tipo de registro` (Evaluación / Mejora o modificación / Cambio de accesorios), Fecha, Hora, Técnico, Contrato, corrientes y observaciones.
   - Pestaña Equipos: `ID equipo`, Zona, Planta, Código, Marca, Modelo, Capacidad, Serie, Refrigerante, Ubicación, `Criticidad del equipo`, Contrato, Estado (Activo/Baja).
2. **Cálculo de la calificación:** suma de los 17 componentes dividida entre 85 (igual que el Excel: filas 33 y 34). `App.gs` lo deriva del número de componentes (`puntajeMaximo_()`); `API.PUNTAJE_MAXIMO` en `Dashboard.gs` debe coincidir (la prueba lo comprueba). Solo las evaluaciones llevan puntaje; mejoras y cambios quedan sin él.
3. **Desplegables (pestaña `Listas`):** una fila por zona con sus *Contratos permitidos* separados por coma; el dueño la edita en la hoja y la app la lee al cargar. En la ficha del equipo, Zona y Tipo de contrato son desplegables y solo se activan los contratos de la zona (regla de `CONTEXTO #1.txt`: Nare solo Producción; Río Claro, Suroccidente-concretos, Concretos Centro y Concretos Noroccidente solo Servicios; Suroccidente-cementos sin regla dada, queda con ambos). El servidor lo valida (`validarZonaContrato_`). Los eventos toman el contrato de la ficha.
4. **ID del equipo** (`CONTEXTO #2.txt`): se arma solo al crear, `ARG-<zona>-<contrato>-<código interno>` (ej. `ARG-RC-SER-001`). `ARG` es fijo (`HV.PREFIJO_ID`); las abreviaturas de zona y contrato están en la pestaña editable `Abreviaturas` (Tipo, Nombre, Abreviatura; el nombre debe ser igual al de `Listas`). Valores definitivos: Suroccidente-concretos = SC, Suroccidente-cementos = SCEM (el primer borrador los tenía al revés y con CEMCA; `corregirAbreviaturasAntiguas_` arregla una hoja que conserve exactamente ese error). Si falta una abreviatura, el servidor rechaza el alta con un mensaje claro. El código interno lo escribe el técnico (letras, números y guiones; si es solo número se completa a 3 cifras). **Zona, contrato y código no se pueden cambiar al editar** (cambiarían el ID y dejarían huérfano el historial); el servidor conserva los de la ficha. Las fotos se nombran con el ID. Los equipos creados antes con `EQ-0001` conservan su ID.
5. **Zona vs. Planta** (`CONTEXTO #3.txt`): en Equipos, la columna `Zona` es la zona (Concretos Centro, Planta Nare…) y `Planta` es la planta específica, que se despliega según la zona desde la pestaña editable `Plantas` (Zona, Planta). Las zonas sin filas ahí (Nare, Río Claro) no piden planta; las que sí tienen, la exigen y el servidor valida que pertenezca a la zona (`validarPlanta_`). La planta sí se puede editar; la zona no. La estructura se asegura sola: `appInit` llama a `asegurarEstructura_` si falta alguna pestaña o la hoja Equipos es antigua (renombra `Planta` a `Zona` e inserta la nueva `Planta`), así que tras actualizar el código no hace falta ejecutar nada a mano (`iniciarSistema` hace lo mismo y además crea hoja y carpeta la primera vez). En el dashboard, el campo `planta` de cada registro sigue siendo la **zona** (así agrupa) y la planta específica llega como `sede`. Textos de `CONTEXTO #3`: se eliminaron duplicados (CDM, Edén del Parque) y se dejó `CD MARINILLA (TOCAR)` tal cual, pendiente de confirmar.
6. **Los eventos no se editan:** cada hecho es una fila nueva (historial). La ficha del equipo sí se edita. Equipos dados de baja no aparecen en el dashboard ni admiten registros.
7. **Fotos:** se guardan en la carpeta de Drive, una subcarpeta por planta, con nombre `CODIGO_tipo_fecha-hora.jpg`. La API solo entrega fotos que estén registradas en la hoja.
8. **Secretos:** `CLAVE`, `ID_HOJA` y la URL `/exec` reales no van al repositorio. Los archivos llevan texto de ejemplo (`CAMBIA_ESTA_CLAVE`, `PEGA_AQUI_...`). Antes de cada commit, revisar con `git diff --cached` que no haya una URL `/exec` real ni la clave real.

## Dashboard: filtro por zona y planta
En lugar del "Resumen por planta" hay botones grandes: primero una tarjeta por **zona** y, al elegir una zona que tiene plantas, una segunda fila con sus **plantas** (solo las que ya tienen equipos; Nare y Río Claro no muestran segunda fila). Pulsar filtra el listado de abajo al instante; pulsar de nuevo quita el filtro; hay un botón "Ver todas las zonas". Los equipos de una zona con plantas pero sin planta asignada aparecen como "Sin planta asignada". El estado vive en `filtro = { q, zona, sede, crit }` de la plantilla; en cada registro `planta` es la zona y `sede` la planta específica.

## Marca SERVIMANT (aplicada en el dashboard)
- Colores: azul `#0183D4`, verde `#6AB50D`, azul marino `#142338`, gris muy claro `#E7E7E7` (el fondo del logo original es `#E6E6E6`), gris oscuro de texto `#263445`. El verde es acento (botones, barra), no fondo dominante.
- Tipografías: titulares Oswald (mayúsculas), subtítulos y botones Montserrat, texto Inter.
- Botones: rectangulares con radio 8 px; primario verde con texto blanco, secundario con borde.
- Logo: no deformar, no recolorear, no redibujar. `logo-servimant-transparente.png` se obtuvo quitando solo el fondo gris uniforme del original. Sobre azul marino las letras delgadas azules tienen contraste justo; si existe una versión oficial blanca o transparente, preferirla.
- Colores de estado de la calificación: verde desde `UMBRAL_BUENO` (80), ámbar desde `UMBRAL_MEDIO` (60), rojo por debajo. Configurables arriba del `<script>`.

## Pendientes
1. Importar los equipos reales de las plantas (carga masiva a la pestaña Equipos o pantalla de importación).
2. Cualquier persona con la clave puede dar de baja un equipo; si hace falta, separar una clave de administrador.
3. Idea sin decidir: marcar un evento como corrección (anular) sin borrarlo.
4. Verificado en Apps Script real (dic. 2026): ingreso, creación de equipos con desplegables, ID, dashboard con filtro por zona y planta. **Sin confirmar en real:** subida de las 3 fotos desde un celular y que el dashboard muestre esas fotos.
5. Equipos de prueba antiguos (códigos 12, 25, 34) con ID/zona del formato anterior: borrarlos o corregirlos a mano en la hoja.
6. Confirmar `CD MARINILLA (TOCAR)` y la regla de contratos de Suroccidente-cementos (se dejó con Servicios y Producción).
7. Dashboard: aún muestra el código interno, no el ID completo del equipo.

## Cómo probar
- `node tools/test_procesar.js`: `procesar_` (Equipos + Eventos) y validaciones de `App.gs`, con datos simulados. Si no hay Node, se puede ejecutar la misma prueba en un navegador con un shim de `require`.
- `python3 tools/test_dashboard.py`: abre `dist/index.html` en un navegador con una API simulada, comprueba login, tabla, detalle y fotos, y guarda capturas en `tools/screens/` (requiere `pip install playwright` y un Chrome; variable `CHROME_PATH` opcional).
- No hay forma de ejecutar Apps Script en local; los cambios en `.gs` se prueban pegándolos en script.google.com. `Index.html` se probó con un `google.script.run` simulado (flujo completo: ficha, evaluación, fotos, registro).
