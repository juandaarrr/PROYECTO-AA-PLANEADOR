/**
 * SERVICIO DE DATOS DEL DASHBOARD - Hojas de vida de aires acondicionados (PS-F-65)
 *
 * Este archivo va en el MISMO proyecto de Apps Script que App.gs e Index.html.
 * Lee las pestañas Equipos y Eventos que llena la app web (ya no el Google Forms).
 *
 * PASOS:
 * 1. Rellena CLAVE aquí abajo (la que pedirá el dashboard al entrar).
 *    El ID de la hoja lo guarda iniciarSistema() (App.gs); ID_HOJA solo se usa si quieres
 *    forzar una hoja concreta.
 * 2. Ejecuta la función  probarServicio  una vez (acepta los permisos: Drive y conexión externa).
 *    Revisa el registro: debe decir cuántos equipos leyó.
 * 3. Implementar > Nueva implementación > tipo "Aplicación web" (implementación "Dashboard"):
 *      - Ejecutar como: Yo
 *      - Quién tiene acceso: Cualquier persona
 *    Copia la URL que termina en /exec y pégala en index.html del dashboard (constante API_URL).
 *    (La app de los técnicos es OTRA implementación del mismo proyecto, con "Ejecutar como:
 *    usuario que accede". Ver App.gs.)
 * 4. Cada vez que cambies este código: Implementar > Administrar implementaciones >
 *    editar (lápiz) > Versión: Nueva versión > Implementar, en AMBAS implementaciones.
 *
 * SEGURIDAD: sin la clave correcta el servicio no devuelve datos ni fotos.
 */

var API = {
  ID_HOJA: 'PEGA_AQUI_EL_ID_DE_LA_HOJA',   // Opcional: normalmente lo guarda iniciarSistema()
  CLAVE: 'CAMBIA_ESTA_CLAVE',
  PUNTAJE_MAXIMO: 85
};

// ===================== PUNTO DE ENTRADA WEB =====================
// Un solo doGet para las dos implementaciones del proyecto:
//   - Sin parámetros "clave" ni "accion"  -> la app web de hojas de vida (App.gs + Index.html).
//   - Con clave                           -> API de datos del dashboard.
function doGet(e) {
  var p = (e && e.parameter) || {};
  if (p.clave === undefined && p.accion === undefined) return paginaApp_();
  try {
    if (!p.clave || p.clave !== API.CLAVE) {
      Utilities.sleep(800);
      return json_({ ok: false, error: 'clave' });
    }
    if (p.accion === 'foto') {
      return json_(obtenerFoto_(String(p.id || ''), p.tam));
    }
    var d = leerDatos_();
    return json_({ ok: true, actualizado: new Date().toISOString(), registros: d.registros, otros: d.otros });
  } catch (err) {
    return json_({ ok: false, error: 'servidor', detalle: String(err) });
  }
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
      .setMimeType(ContentService.MimeType.JSON);
}

// ===================== LECTURA DE LAS HOJAS =====================
function leerDatos_() {
  var ss = abrir_();
  var hEq = ss.getSheetByName('Equipos');
  var hEv = ss.getSheetByName('Eventos');
  if (!hEq || hEq.getLastRow() < 2) return { registros: [], otros: [] };
  var rEq = hEq.getDataRange().getDisplayValues();
  if (!hEv || hEv.getLastRow() < 1) return procesar_([[]], [[]], rEq);
  var rango = hEv.getDataRange();
  return procesar_(rango.getValues(), rango.getDisplayValues(), rEq);
}

/**
 * Convierte las filas de las hojas en registros listos para el dashboard.
 *   valores / textos : Eventos (getValues / getDisplayValues; fechas y horas tal como se ven)
 *   textosEq         : Equipos (getDisplayValues)
 * Devuelve:
 *   registros : una entrada por cada EVALUACIÓN (con los datos actuales de la ficha del equipo) y,
 *               para equipos sin evaluaciones, una entrada vacía (sinEval: true) para que aparezcan.
 *   otros     : mejoras/modificaciones y cambios de accesorios (historial del equipo).
 * Los equipos dados de baja no se incluyen.
 */
function procesar_(valores, textos, textosEq) {
  var encEq = textosEq[0].map(function (h) { return String(h).trim(); });
  var fichas = {}, orden = [];
  for (var q = 1; q < textosEq.length; q++) {
    var o = {};
    for (var c = 0; c < encEq.length; c++) o[encEq[c]] = String(textosEq[q][c]).trim();
    if (!o['ID equipo'] || /^baja$/i.test(o['Estado'])) continue;
    fichas[o['ID equipo']] = o;
    orden.push(o['ID equipo']);
  }

  var enc = (textos[0] || []).map(function (h) { return String(h).trim(); });
  var idx = {};
  enc.forEach(function (h, i) { if (!(h in idx)) idx[h] = i; });
  function t(fila, nombre) {
    var i = idx[nombre];
    return i === undefined ? '' : String(fila[i]).trim();
  }

  var reGrilla = /^(Evaluación evaporadora|Evaluación condensadora) \[(.*)\]$/;
  var columnasFoto = [];
  enc.forEach(function (h, i) { if (h.indexOf('Foto de') === 0) columnasFoto.push({ nombre: h, i: i }); });

  var registros = [], otros = [], conEval = {};
  for (var r = 1; r < textos.length; r++) {
    var fila = textos[r];
    if (fila.join('') === '') continue;
    var idEq = t(fila, 'ID equipo');
    var f = fichas[idEq];
    if (!f) continue;   // evento de un equipo dado de baja o desconocido

    var fotos = columnasFoto.map(function (c) {
      var ids = String(fila[c.i]).match(/[-\w]{25,}/g) || [];
      return { etiqueta: c.nombre.replace(/^Foto de (la |los |el )?/, ''), ids: ids };
    }).filter(function (x) { return x.ids.length > 0; });

    var ts = valores[r][0] instanceof Date ? valores[r][0].getTime() : 0;
    var tipo = t(fila, 'Tipo de registro');

    if (tipo !== 'Evaluación') {
      otros.push({
        equipoId: idEq, tipo: tipo, ts: ts, fecha: t(fila, 'Fecha'), hora: t(fila, 'Hora'),
        tecnico: t(fila, 'Técnico'), descripcion: t(fila, 'Descripción del trabajo'),
        obs: t(fila, 'Observaciones generales de la actividad'), fotos: fotos
      });
      continue;
    }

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

    conEval[idEq] = true;
    var reg = base_(f, idEq);
    reg.fila = r + 1;
    reg.ts = ts;
    reg.registrado = textos[r][0];
    reg.fecha = t(fila, 'Fecha');
    reg.hora = t(fila, 'Hora');
    reg.tecnico = t(fila, 'Técnico');
    reg.contrato = t(fila, 'Contrato') || f['Contrato'];
    reg.tipo = tipo;
    reg.puntaje = n > 0 ? total : null;
    reg.pct = n > 0 ? total / API.PUNTAJE_MAXIMO : null;
    reg.componentesBajos = bajos;
    reg.evaporadora = evap;
    reg.condensadora = cond;
    reg.evapCorrienteMedida = t(fila, 'Evaporadora - Corriente medida (A)');
    reg.evapCorrientePlaca = t(fila, 'Evaporadora - Corriente de placa (A)');
    reg.condCorrienteMedida = t(fila, 'Condensadora - Corriente / amperaje medido del compresor (A)');
    reg.condCorrientePlaca = t(fila, 'Condensadora - Corriente / amperaje de placa del compresor (A)');
    reg.obsEvaporadora = t(fila, 'Evaporadora - Observaciones');
    reg.obsCondensadora = t(fila, 'Condensadora - Observaciones');
    reg.obsGenerales = t(fila, 'Observaciones generales de la actividad');
    reg.operador = t(fila, 'Firma operador SERVIMANT - Nombre completo');
    reg.fotos = fotos;
    registros.push(reg);
  }

  // Equipos todavía sin evaluación: se listan igual, con calificación vacía.
  orden.forEach(function (id, k) {
    if (conEval[id]) return;
    var reg = base_(fichas[id], id);
    reg.fila = -(k + 1);
    reg.sinEval = true;
    registros.push(reg);
  });
  return { registros: registros, otros: otros };
}

// Datos de la ficha del equipo + valores vacíos de una evaluación.
function base_(f, idEq) {
  // 'planta' = zona (así la agrupa el dashboard); 'sede' = planta específica de la zona.
  var zona = f['Zona'] !== undefined ? f['Zona'] : f['Planta'];
  return {
    equipoId: idEq, fila: 0, ts: 0, registrado: '', fecha: '', hora: '', tecnico: '', tipo: '',
    planta: zona, sede: f['Zona'] !== undefined ? f['Planta'] : '', contrato: f['Contrato'], refrigerante: f['Refrigerante'], marca: f['Marca'],
    capacidad: f['Capacidad'], modelo: f['Modelo'], codigo: f['Código'], serie: f['Serie'],
    ubicacion: f['Ubicación'], criticidad: f['Criticidad del equipo'],
    puntaje: null, puntajeMax: API.PUNTAJE_MAXIMO, pct: null, componentesBajos: 0,
    evaporadora: [], condensadora: [],
    evapCorrienteMedida: '', evapCorrientePlaca: '', condCorrienteMedida: '', condCorrientePlaca: '',
    obsEvaporadora: '', obsCondensadora: '', obsGenerales: '', operador: '', fotos: []
  };
}

// ===================== FOTOS =====================
function obtenerFoto_(id, tam) {
  if (!/^[-\w]{25,}$/.test(id)) return { ok: false, error: 'foto' };

  // Solo se entregan archivos que realmente estén registrados en las hojas
  var permitidos = {};
  var d = leerDatos_();
  d.registros.concat(d.otros).forEach(function (reg) {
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
  var d = leerDatos_();
  var regs = d.registros;
  Logger.log('Equipos/evaluaciones leídos: ' + regs.length + ' | otros eventos: ' + d.otros.length);
  if (regs.length) {
    var u = regs[regs.length - 1];
    Logger.log('Último: ' + u.planta + ' | ' + u.codigo + ' | calificación ' +
      (u.pct === null ? 'sin datos' : Math.round(u.pct * 1000) / 10 + '%') +
      ' | fotos: ' + u.fotos.length);
  }
}
