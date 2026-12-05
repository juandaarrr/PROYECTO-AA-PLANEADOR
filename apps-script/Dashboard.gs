/**
 * SERVICIO DE DATOS DEL DASHBOARD - Hojas de vida de aires acondicionados (PS-F-65)
 *
 * Este archivo se agrega al MISMO proyecto de Apps Script donde está Codigo.gs
 * (Archivo > Nuevo > Script, nómbralo Dashboard).
 *
 * PASOS:
 * 1. Rellena ID_HOJA y CLAVE aquí abajo.
 *    - ID_HOJA: en la URL de la hoja de respuestas, el texto entre /d/ y /edit.
 *    - CLAVE: la clave que pedirá el dashboard al entrar.
 * 2. Ejecuta la función  probarServicio  una vez (acepta los permisos nuevos: Drive y conexión externa).
 *    Revisa el registro: debe decir cuántos registros leyó.
 * 3. Implementar > Nueva implementación > tipo "Aplicación web":
 *      - Ejecutar como: Yo
 *      - Quién tiene acceso: Cualquier persona
 *    Copia la URL que termina en /exec y pégala en index.html (constante API_URL).
 * 4. Cada vez que cambies este código: Implementar > Administrar implementaciones >
 *    editar (lápiz) > Versión: Nueva versión > Implementar. La URL no cambia.
 *
 * SEGURIDAD: sin la clave correcta el servicio no devuelve datos ni fotos.
 */

var API = {
  ID_HOJA: 'PEGA_AQUI_EL_ID_DE_LA_HOJA_DE_RESPUESTAS',
  NOMBRE_PESTANA: '',                 // Opcional. Vacío = detecta la pestaña de respuestas
  CLAVE: 'CAMBIA_ESTA_CLAVE',
  PUNTAJE_MAXIMO: 85
};

// ===================== PUNTO DE ENTRADA WEB =====================
function doGet(e) {
  var p = (e && e.parameter) || {};
  try {
    if (!p.clave || p.clave !== API.CLAVE) {
      Utilities.sleep(800);
      return json_({ ok: false, error: 'clave' });
    }
    if (p.accion === 'foto') {
      return json_(obtenerFoto_(String(p.id || ''), p.tam));
    }
    var regs = leerRegistros_();
    return json_({ ok: true, actualizado: new Date().toISOString(), registros: regs });
  } catch (err) {
    return json_({ ok: false, error: 'servidor', detalle: String(err) });
  }
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
      .setMimeType(ContentService.MimeType.JSON);
}

// ===================== LECTURA DE LA HOJA =====================
function leerRegistros_() {
  var ss = SpreadsheetApp.openById(API.ID_HOJA);
  var hoja = API.NOMBRE_PESTANA ? ss.getSheetByName(API.NOMBRE_PESTANA) : encontrarHoja_(ss);
  if (!hoja || hoja.getLastRow() < 2) return [];
  var rango = hoja.getDataRange();
  return procesar_(rango.getValues(), rango.getDisplayValues());
}

function encontrarHoja_(ss) {
  var hojas = ss.getSheets();
  for (var i = 0; i < hojas.length; i++) {
    if (hojas[i].getLastColumn() === 0) continue;
    var a1 = String(hojas[i].getRange(1, 1).getValue());
    if (a1 === 'Marca temporal' || a1 === 'Timestamp') return hojas[i];
  }
  return hojas[0];
}

/**
 * Convierte las filas de la hoja en registros listos para el dashboard.
 * valores: getValues()  |  textos: getDisplayValues() (fechas/horas tal como se ven)
 */
function procesar_(valores, textos) {
  var enc = textos[0].map(function (h) { return String(h).trim(); });
  var idx = {};
  enc.forEach(function (h, i) { if (!(h in idx)) idx[h] = i; });

  function t(fila, nombre) {
    var i = idx[nombre];
    return i === undefined ? '' : String(fila[i]).trim();
  }

  var reGrilla = /^(Evaluación evaporadora|Evaluación condensadora) \[(.*)\]$/;
  var columnasFoto = [];
  enc.forEach(function (h, i) { if (h.indexOf('Foto de') === 0) columnasFoto.push({ nombre: h, i: i }); });

  var salida = [];
  for (var r = 1; r < textos.length; r++) {
    var fila = textos[r];
    if (fila.join('') === '') continue;

    var evap = [], cond = [], total = 0, n = 0, bajos = 0;
    enc.forEach(function (h, i) {
      var m = reGrilla.exec(h);
      if (!m) return;
      var v = parseInt(fila[i], 10);
      var item = { componente: m[2], valor: isNaN(v) ? null : v };
      (m[1] === 'Evaluación evaporadora' ? evap : cond).push(item);
      if (item.valor !== null) {
        total += item.valor;
        n++;
        if (item.valor <= 2) bajos++;
      }
    });

    var fotos = columnasFoto.map(function (c) {
      var ids = String(fila[c.i]).match(/[-\w]{25,}/g) || [];
      return { etiqueta: c.nombre.replace(/^Foto de (la |los |el )?/, ''), ids: ids };
    }).filter(function (f) { return f.ids.length > 0; });

    var ts = valores[r][0] instanceof Date ? valores[r][0].getTime() : 0;

    salida.push({
      fila: r + 1,
      ts: ts,
      registrado: textos[r][0],
      fecha: t(fila, 'Fecha'),
      hora: t(fila, 'Hora'),
      planta: t(fila, 'Planta'),
      contrato: t(fila, 'Contrato'),
      tecnico: t(fila, 'Técnico'),
      refrigerante: t(fila, 'Refrigerante'),
      marca: t(fila, 'Marca'),
      capacidad: t(fila, 'Capacidad'),
      modelo: t(fila, 'Modelo'),
      codigo: t(fila, 'Código'),
      serie: t(fila, 'Serie'),
      ubicacion: t(fila, 'Ubicación'),
      criticidad: t(fila, 'Criticidad del equipo'),
      puntaje: n > 0 ? total : null,
      puntajeMax: API.PUNTAJE_MAXIMO,
      pct: n > 0 ? total / API.PUNTAJE_MAXIMO : null,
      componentesBajos: bajos,
      evaporadora: evap,
      condensadora: cond,
      evapCorrienteMedida: t(fila, 'Evaporadora - Corriente medida (A)'),
      evapCorrientePlaca: t(fila, 'Evaporadora - Corriente de placa (A)'),
      condCorrienteMedida: t(fila, 'Condensadora - Corriente / amperaje medido del compresor (A)'),
      condCorrientePlaca: t(fila, 'Condensadora - Corriente / amperaje de placa del compresor (A)'),
      obsEvaporadora: t(fila, 'Evaporadora - Observaciones'),
      obsCondensadora: t(fila, 'Condensadora - Observaciones'),
      obsGenerales: t(fila, 'Observaciones generales de la actividad'),
      operador: t(fila, 'Firma operador SERVIMANT - Nombre completo'),
      cliente: t(fila, 'Firma cliente - Nombre completo'),
      fotos: fotos
    });
  }
  return salida;
}

// ===================== FOTOS =====================
function obtenerFoto_(id, tam) {
  if (!/^[-\w]{25,}$/.test(id)) return { ok: false, error: 'foto' };

  // Solo se entregan archivos que realmente estén en la hoja de respuestas
  var permitidos = {};
  leerRegistros_().forEach(function (reg) {
    reg.fotos.forEach(function (f) { f.ids.forEach(function (x) { permitidos[x] = true; }); });
  });
  if (!permitidos[id]) return { ok: false, error: 'foto' };

  var archivo = DriveApp.getFileById(id);
  var blob = null;
  if (tam === 'full') {
    blob = miniaturaDrive_(id, 1400) || archivo.getBlob();
  } else {
    blob = archivo.getThumbnail() || miniaturaDrive_(id, 320);
  }
  if (!blob) return { ok: false, error: 'foto' };
  return {
    ok: true,
    mime: blob.getContentType() || 'image/jpeg',
    data: Utilities.base64Encode(blob.getBytes())
  };
}

// Pide a Drive una miniatura de tamaño px (más liviana que la foto original del celular)
function miniaturaDrive_(id, px) {
  try {
    var cab = { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() };
    var r = UrlFetchApp.fetch(
      'https://www.googleapis.com/drive/v3/files/' + id + '?fields=thumbnailLink&supportsAllDrives=true',
      { headers: cab, muteHttpExceptions: true });
    var link = JSON.parse(r.getContentText()).thumbnailLink;
    if (!link) return null;
    var img = UrlFetchApp.fetch(link.replace(/=s\d+$/, '=s' + px), { muteHttpExceptions: true });
    return img.getResponseCode() === 200 ? img.getBlob() : null;
  } catch (e) {
    return null;
  }
}

// ===================== PRUEBA MANUAL =====================
function probarServicio() {
  var regs = leerRegistros_();
  Logger.log('Registros leídos: ' + regs.length);
  if (regs.length) {
    var u = regs[regs.length - 1];
    Logger.log('Último: ' + u.planta + ' | ' + u.codigo + ' | calificación ' +
      (u.pct === null ? 'sin datos' : Math.round(u.pct * 1000) / 10 + '%') +
      ' | fotos: ' + u.fotos.length);
  }
}
