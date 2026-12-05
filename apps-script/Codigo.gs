/**
 * FORMULARIO: FORMATO DE EVALUACIÓN INICIAL DE AIRE ACONDICIONADO (Hoja de vida AA)
 * Código: PS-F-65 | Versión 1 | Fecha: 11/02/2025 | SERVIMANT SAS
 *
 * CÓMO USAR:
 * 1. Entra a https://script.google.com y crea un proyecto nuevo.
 * 2. Pega todo este código en Código.gs (reemplaza lo que haya).
 * 3. Selecciona la función  crearFormularioEvaluacionAA  y pulsa "Ejecutar".
 * 4. Autoriza los permisos (Formularios, Hojas de cálculo, Drive y Activadores).
 * 5. Revisa el "Registro de ejecución": salen el enlace para llenar el formulario,
 *    el enlace para editarlo y el enlace de la hoja de cálculo.
 * 6. PASO MANUAL (fotos): Apps Script no puede crear preguntas de "Carga de archivos".
 *    Agrégalas a mano en la sección "6. REGISTRO FOTOGRÁFICO" (instrucciones al final del log).
 *    Hazlo ANTES de recibir la primera respuesta.
 *
 * Las respuestas llegan a una hoja de cálculo (una fila por evaluación). Además, el script
 * instala un activador que calcula en cada envío las columnas "Puntaje total" y
 * "Calificación (%)", igual que las fórmulas del Excel (suma de puntos / 85).
 */

// ===================== CONFIGURACIÓN =====================
var CONFIG = {
  TITULO_FORM: 'PS-F-65 Evaluación inicial de aire acondicionado',
  NOMBRE_HOJA_CALCULO: 'PS-F-65 Respuestas Evaluación AA',
  ID_HOJA_EXISTENTE: '',   // Opcional: ID de un Google Sheets existente
  RECOGER_CORREO: false,   // true = registra el correo de quien responde
  PLANTAS: [],             // Opcional: ej. ['Incauca', 'Providencia']. Vacío = texto libre
  TECNICOS: [],            // Opcional: ej. ['Juan Pérez', 'Ana Gómez']. Vacío = texto libre
  PUNTAJE_MAXIMO: 85       // 17 componentes x 5 puntos (igual que el Excel)
};

// Escala de ESTADO del formato (columnas 5, 4, 3, 2, 1)
var ESCALA = ['5', '4', '3', '2', '1'];
var AYUDA_ESCALA = 'Califique de 5 a 1 (5 = mejor estado, 1 = peor estado). Una opción por componente.';

// Títulos de las grillas (se usan también para calcular la calificación)
var TITULO_GRILLA_EVAP = 'Evaluación evaporadora';
var TITULO_GRILLA_COND = 'Evaluación condensadora';

// ===================== ÍTEMS DEL CHECKLIST =====================
// [Componente, Descripción / criterio de revisión]
var EVAPORADORA = [
  ['Estado de filtros', 'Revisar que esté en buen estado, no rotos, no quebrados'],
  ['Estado de carcasas', 'Tornillos completos, sin partes rotas'],
  ['Estado de bandejas y drenajes', 'Salidas en buen estado, no rotas'],
  ['Estado de blower', 'Aspas completas, con su prisionero y cauchos'],
  ['Serpentín', 'No doblado, sin soldaduras evidentes, no obstruido, fijado correctamente'],
  ['Tarjeta electrónica', 'No sulfatada, sin quemones en pistas, integrados en buen estado, sin cables sueltos o pelados'],
  ['Bornes de conexión eléctrica', 'No rotos ni fisurados, con tornillería completa'],
  ['Polo a tierra', 'Circuito independiente y partes metálicas con polo a tierra'],
  ['Corriente medida y por placa', 'Medir la corriente del equipo y comparar con datos de placa']
];

var CONDENSADORA = [
  ['Estado de carcasas', 'Tornillos completos, sin partes rotas, sin oxidación'],
  ['Amortiguadores o cauchos', 'Cauchos o amortiguadores en buen estado'],
  ['Anclajes', 'Base o pernos bien asegurados, sin partes flojas'],
  ['Serpentín', 'No doblado, sin soldaduras evidentes, no obstruido, fijado correctamente'],
  ['Motor condensador', 'Sin ruidos extraños, sin juego en bujes o rodamientos, carcasa buena'],
  ['Aspas', 'Aspas completas, con su prisionero y cauchos'],
  ['Compresor', 'Sin ruidos extraños, corrientes y amperajes acordes a la placa'],
  ['Contactor', 'Bornes, bobina y cableado en buen estado']
];

// ===================== FUNCIÓN PRINCIPAL =====================
function crearFormularioEvaluacionAA() {
  var form = FormApp.create(CONFIG.TITULO_FORM);

  form.setDescription(
    'SERVIMANT SAS - NIT: 890406430-7\n' +
    'SISTEMA DE GESTIÓN INTEGRAL HSEQ\n' +
    'FORMATO DE EVALUACIÓN INICIAL DE AIRE ACONDICIONADO\n' +
    'Código: PS-F-65 | Versión 1 | Fecha: 11/02/2025'
  );
  form.setCollectEmail(CONFIG.RECOGER_CORREO);
  form.setProgressBar(true);
  form.setShowLinkToRespondAgain(true);
  form.setConfirmationMessage('Evaluación registrada correctamente. Gracias.');

  // ---------- SECCIÓN 1: DATOS GENERALES ----------
  form.addSectionHeaderItem().setTitle('1. Datos generales del equipo');

  form.addDateItem().setTitle('Fecha').setRequired(true);
  form.addTimeItem().setTitle('Hora').setRequired(true);
  agregarListaOTexto_(form, 'Planta', CONFIG.PLANTAS, true);
  form.addTextItem().setTitle('Contrato').setRequired(true);
  agregarListaOTexto_(form, 'Técnico', CONFIG.TECNICOS, true);
  form.addTextItem().setTitle('Refrigerante').setHelpText('Ej: R-410A, R-22').setRequired(true);
  form.addTextItem().setTitle('Marca').setRequired(true);
  form.addTextItem().setTitle('Capacidad').setHelpText('Ej: 24000 BTU / 2 TR').setRequired(true);
  form.addTextItem().setTitle('Modelo').setRequired(true);
  form.addTextItem().setTitle('Código').setHelpText('Código interno del equipo').setRequired(true);
  form.addTextItem().setTitle('Serie').setRequired(true);
  form.addTextItem().setTitle('Ubicación').setRequired(true);

  form.addMultipleChoiceItem()
      .setTitle('Criticidad del equipo')
      .setChoiceValues(['Bajo', 'Medio', 'Alto'])
      .setRequired(true);

  // ---------- SECCIÓN 2: EVAPORADORA ----------
  form.addPageBreakItem()
      .setTitle('2. EVAPORADORA (Frecuencia: Programado)')
      .setHelpText(AYUDA_ESCALA + '\n\nCriterios de revisión:\n' + listarCriterios_(EVAPORADORA));

  agregarGrilla_(form, TITULO_GRILLA_EVAP, EVAPORADORA);

  form.addTextItem()
      .setTitle('Evaporadora - Corriente medida (A)')
      .setRequired(false);
  form.addTextItem()
      .setTitle('Evaporadora - Corriente de placa (A)')
      .setRequired(false);
  form.addParagraphTextItem().setTitle('Evaporadora - Observaciones').setRequired(false);

  // ---------- SECCIÓN 3: CONDENSADORA ----------
  form.addPageBreakItem()
      .setTitle('3. CONDENSADORA (Frecuencia: Programado)')
      .setHelpText(AYUDA_ESCALA + '\n\nCriterios de revisión:\n' + listarCriterios_(CONDENSADORA));

  agregarGrilla_(form, TITULO_GRILLA_COND, CONDENSADORA);

  form.addTextItem()
      .setTitle('Condensadora - Corriente / amperaje medido del compresor (A)')
      .setRequired(false);
  form.addTextItem()
      .setTitle('Condensadora - Corriente / amperaje de placa del compresor (A)')
      .setRequired(false);
  form.addParagraphTextItem().setTitle('Condensadora - Observaciones').setRequired(false);

  // ---------- SECCIÓN 4: OTRAS ACTIVIDADES ----------
  form.addPageBreakItem().setTitle('4. OTRAS ACTIVIDADES');

  form.addParagraphTextItem()
      .setTitle('Observaciones generales de la actividad')
      .setRequired(false);

  // ---------- SECCIÓN 5: REGISTRO FOTOGRÁFICO (adicional) ----------
  // Apps Script NO puede crear preguntas de "Carga de archivos".
  // Esta sección queda lista y las 3 preguntas se agregan a mano (ver instrucciones al final del log).
  form.addPageBreakItem()
      .setTitle('5. REGISTRO FOTOGRÁFICO (obligatorio)')
      .setHelpText(
        'Debe adjuntar como mínimo 3 fotos del equipo:\n' +
        '1) Condensadora\n' +
        '2) Manejadora (evaporadora)\n' +
        '3) Serpentines\n\n' +
        'Es necesario iniciar sesión con una cuenta de Google para subir las fotos.'
      );

  // ---------- SECCIÓN 6: FIRMAS ----------
  form.addPageBreakItem()
      .setTitle('6. FIRMAS')
      .setHelpText('Google Forms no permite firma manuscrita; se registra el nombre y la confirmación de cada firmante.');

  form.addTextItem().setTitle('Firma operador SERVIMANT - Nombre completo').setRequired(true);
  form.addCheckboxItem()
      .setTitle('Confirmación operador SERVIMANT')
      .setChoiceValues(['Confirmo que la información diligenciada es veraz'])
      .setRequired(true);

  form.addTextItem().setTitle('Firma cliente - Nombre completo').setRequired(false);
  form.addCheckboxItem()
      .setTitle('Confirmación cliente')
      .setChoiceValues(['Recibo el servicio a satisfacción'])
      .setRequired(false);

  // ---------- DESTINO: GOOGLE SHEETS ----------
  var ss;
  if (CONFIG.ID_HOJA_EXISTENTE) {
    ss = SpreadsheetApp.openById(CONFIG.ID_HOJA_EXISTENTE);
  } else {
    ss = SpreadsheetApp.create(CONFIG.NOMBRE_HOJA_CALCULO);
  }
  form.setDestination(FormApp.DestinationType.SPREADSHEET, ss.getId());

  // ---------- ACTIVADOR: CALIFICACIÓN AUTOMÁTICA ----------
  ScriptApp.newTrigger('alEnviarRespuesta')
      .forSpreadsheet(ss)
      .onFormSubmit()
      .create();

  Logger.log('FORMULARIO (enlace para llenar): ' + form.getPublishedUrl());
  Logger.log('FORMULARIO (enlace para editar): ' + form.getEditUrl());
  Logger.log('HOJA DE CÁLCULO: ' + ss.getUrl());
  Logger.log('');
  Logger.log('PASO MANUAL OBLIGATORIO - FOTOS (Apps Script no puede crear esta pregunta):');
  Logger.log('1. Abre el enlace para editar el formulario.');
  Logger.log('2. En la sección "5. REGISTRO FOTOGRÁFICO", pulsa "Agregar pregunta" (+) 3 veces.');
  Logger.log('3. Tipo de pregunta: "Carga de archivos" (acepta el mensaje de Drive).');
  Logger.log('4. Títulos: "Foto de la condensadora", "Foto de la manejadora (evaporadora)", "Foto de los serpentines".');
  Logger.log('5. En cada una: activa "Obligatorio", elige "Imagen" como tipo permitido y el tamaño máximo.');
  Logger.log('6. Verifica que las 3 preguntas queden DENTRO de la sección 5 (antes de la sección 6. FIRMAS).');
  Logger.log('7. Hazlo antes de recibir la primera respuesta.');
}

// ===================== CALIFICACIÓN AUTOMÁTICA =====================
/**
 * Se ejecuta en cada envío. Replica el Excel:
 *   Puntaje total = suma de las calificaciones (5 a 1) de los 17 componentes
 *   Calificación (%) = Puntaje total / 85
 */
function alEnviarRespuesta(e) {
  var hoja = e.range.getSheet();
  var fila = e.range.getRow();
  var valores = e.namedValues;

  var total = 0;
  for (var clave in valores) {
    if (clave.indexOf(TITULO_GRILLA_EVAP + ' [') === 0 ||
        clave.indexOf(TITULO_GRILLA_COND + ' [') === 0) {
      var n = parseInt(valores[clave][0], 10);
      if (!isNaN(n)) total += n;
    }
  }

  var colPuntaje = columnaPorEncabezado_(hoja, 'Puntaje total (máx. ' + CONFIG.PUNTAJE_MAXIMO + ')');
  var colPct = columnaPorEncabezado_(hoja, 'Calificación (%)');

  hoja.getRange(fila, colPuntaje).setValue(total);
  hoja.getRange(fila, colPct)
      .setValue(total / CONFIG.PUNTAJE_MAXIMO)
      .setNumberFormat('0.0%');
}

// ===================== FUNCIONES AUXILIARES =====================
function agregarGrilla_(form, titulo, items) {
  var filas = items.map(function (it) { return it[0]; });
  form.addGridItem()
      .setTitle(titulo)
      .setHelpText(AYUDA_ESCALA)
      .setRows(filas)
      .setColumns(ESCALA)
      .setRequired(true);
}

function listarCriterios_(items) {
  return items.map(function (it) { return '• ' + it[0] + ': ' + it[1]; }).join('\n');
}

function agregarListaOTexto_(form, titulo, opciones, requerido) {
  if (opciones && opciones.length > 0) {
    form.addListItem().setTitle(titulo).setChoiceValues(opciones).setRequired(requerido);
  } else {
    form.addTextItem().setTitle(titulo).setRequired(requerido);
  }
}

// Busca una columna por su encabezado (fila 1); si no existe, la crea al final.
function columnaPorEncabezado_(hoja, encabezado) {
  var ultima = hoja.getLastColumn();
  var encabezados = hoja.getRange(1, 1, 1, ultima).getValues()[0];
  for (var i = 0; i < encabezados.length; i++) {
    if (encabezados[i] === encabezado) return i + 1;
  }
  hoja.getRange(1, ultima + 1).setValue(encabezado).setFontWeight('bold');
  return ultima + 1;
}
