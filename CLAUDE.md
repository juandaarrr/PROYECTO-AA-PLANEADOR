# Proyecto HV AA SERVIMANT - contexto para Claude Code

Idioma: responder y comentar el código en español. Usuario: Juan David Rojas Hormaza.

## Qué es
Formulario de Google Forms (creado con Apps Script) para evaluar aires acondicionados según el formato **PS-F-65** (ver `docs/PS-F-65_formato_actualizado.xlsx`), hoja de Google Sheets con las respuestas, y un dashboard público protegido con clave, alojado en Netlify.

## Archivos
- `apps-script/Codigo.gs`: `crearFormularioEvaluacionAA()` crea formulario + hoja + activador `alEnviarRespuesta` (puntaje y %).
- `apps-script/Dashboard.gs`: `doGet` (API con clave). Acciones: datos (por defecto) y `accion=foto&id=...&tam=mini|full`.
- `dashboard/index.template.html`: fuente del dashboard. **Se edita este archivo**, no `dist/`.
- `dashboard/build.py`: genera `dashboard/dist/index.html` (logo incrustado). Correrlo después de cada cambio de la plantilla y subir `dist/index.html` también al commit.
- `tools/`: pruebas con datos simulados.

## Reglas que no se deben romper
1. **Los títulos de las preguntas son un contrato** entre formulario, hoja y dashboard. Si se cambian, hay que cambiar también `Dashboard.gs` (`procesar_`) y la función `alEnviarRespuesta`. Los que importan:
   - Grillas: `Evaluación evaporadora [<componente>]` y `Evaluación condensadora [<componente>]` (columnas 5, 4, 3, 2, 1).
   - Fotos: preguntas que empiezan por `Foto de ` (condensadora, manejadora (evaporadora), serpentines).
   - Datos: Fecha, Hora, Planta, Contrato, Técnico, Refrigerante, Marca, Capacidad, Modelo, Código, Serie, Ubicación, Criticidad del equipo, y las de corriente y observaciones (ver `procesar_`).
2. **Cálculo de la calificación:** suma de los 17 componentes (escala 5 a 1) dividida entre `PUNTAJE_MAXIMO` = 85 (igual que el Excel: filas 33 y 34). Si cambia el número de componentes, ajustar el 85 en ambos `.gs`.
3. **Nunca volver a ejecutar `crearFormularioEvaluacionAA()` sobre el formulario en uso:** crea otro formulario y otra hoja. Los cambios se hacen editando el formulario existente.
4. **Apps Script no puede crear preguntas de "Carga de archivos".** Se agregan a mano en la sección 5 del formulario. La hoja guarda enlaces de Drive de cada foto; el servicio solo entrega fotos que estén en la hoja.
5. **Secretos:** `CLAVE`, `ID_HOJA` y la URL `/exec` reales no van al repositorio. Los archivos llevan texto de ejemplo (`CAMBIA_ESTA_CLAVE`, `PEGA_AQUI_...`). Antes de cada commit, revisar con `git diff --cached` que no haya una URL `/exec` real ni la clave real.
6. El servicio se vuelve a publicar con "Nueva versión" cada vez que cambia `Dashboard.gs`.

## Marca SERVIMANT (aplicada en el dashboard)
- Colores: azul `#0183D4`, verde `#6AB50D`, azul marino `#142338`, gris muy claro `#E7E7E7` (el fondo del logo original es `#E6E6E6`), gris oscuro de texto `#263445`. El verde es acento (botones, barra), no fondo dominante.
- Tipografías: titulares Oswald (mayúsculas), subtítulos y botones Montserrat, texto Inter.
- Botones: rectangulares con radio 8 px; primario verde con texto blanco, secundario con borde.
- Logo: no deformar, no recolorear, no redibujar. `logo-servimant-transparente.png` se obtuvo quitando solo el fondo gris uniforme del original. Sobre azul marino las letras delgadas azules tienen contraste justo; si existe una versión oficial blanca o transparente, preferirla.
- Colores de estado de la calificación: verde desde `UMBRAL_BUENO` (80), ámbar desde `UMBRAL_MEDIO` (60), rojo por debajo. Configurables arriba del `<script>`.

## Datos reales observados (diciembre 2026)
- 4 registros de prueba. Plantas: Fábrica Yumbo, Planta Calera, Planta Nare. **Hora y Serie llegan vacías** en todos (pendiente de investigar si no se llenan o si el encabezado de la hoja es distinto).
- Fechas llegan como texto `d/m/aaaa` (se usa `getDisplayValues`).
- Calificaciones entre 38 % y 67 %.

## Pendientes y propuestas (no aprobadas aún, confirmar con el usuario)
1. **Historial por equipo:** agregar al formulario la pregunta "Tipo de registro" (evaluación / mejora o modificación / cambio de accesorios) con secciones según la respuesta. Un registro nuevo por cada evento, sin editar los anteriores. En los registros sin evaluación, "Puntaje total" y "Calificación (%)" deben quedar **vacíos**, no 0 (hoy `alEnviarRespuesta` escribe 0). Mostrar el historial en la ficha del equipo.
2. **Agrupar equipos por Código + Planta** (hoy `código|serie`; como la serie viene vacía, dos plantas con el mismo código se mezclarían). Cambiar en `cargar()` de la plantilla.
3. Elegir el equipo de una lista (para no repetir marca, modelo, capacidad) en cada registro.
4. Renombrar las fotos al enviar (`CODIGO_condensadora_fecha.jpg`) y guardarlas por planta (idea ofrecida, sin decidir).
5. Investigar Hora y Serie vacías.

## Cómo probar
- `node tools/test_procesar.js`: lógica de `procesar_` con una fila simulada.
- `python3 tools/test_dashboard.py`: abre `dist/index.html` en un navegador con una API simulada, comprueba login, tabla, detalle y fotos, y guarda capturas en `tools/screens/` (requiere `pip install playwright` y un Chrome; variable `CHROME_PATH` opcional).
- No hay forma de ejecutar Apps Script en local; los cambios en `.gs` se prueban pegándolos en script.google.com.
