/**
 * APP WEB DE HOJAS DE VIDA - Aires acondicionados SERVIMANT (formato PS-F-65)
 *
 * Reemplaza al Google Forms. Va en el MISMO proyecto de Apps Script que Dashboard.gs (con Index.html).
 * Modelo de datos (una sola hoja de cálculo, dos pestañas):
 *   - Equipos : la ficha fija de cada equipo (una fila por equipo, editable).
 *   - Eventos : historial. Una fila por evento (evaluación, mejora o modificación,
 *               cambio de accesorios). Los eventos NO se editan: cada hecho es un registro nuevo.
 *
 * ACCESO: cualquiera con el enlace y la CLAVE_APP puede entrar (no necesita cuenta de Google).
 * Al entrar escribe su nombre; ese nombre queda en cada registro ("Registrado por").
 *
 * PUESTA EN MARCHA (una sola vez, la hace el dueño del proyecto):
 * 1. Cambia HV.CLAVE_APP (aquí abajo) por la clave que se les dará a los técnicos.
 *    Debe ser distinta de API.CLAVE (la del dashboard). No subas las claves reales al repositorio.
 * 2. Ejecuta  iniciarSistema  : crea la hoja de cálculo, las pestañas y la carpeta de fotos en Drive.
 * 3. Implementar > Nueva implementación > Aplicación web:
 *      - Ejecutar como: Yo
 *      - Quién tiene acceso: Cualquier persona
 *    La URL /exec es la app (sin parámetros) y también la API del dashboard (con clave).
 * 4. Cada cambio de código: Implementar > Administrar implementaciones > editar > Nueva versión.
 *
 * SEGURIDAD: toda función que llama la página pasa por acceso_(clave); con clave incorrecta no hay
 * datos ni escritura. Cada intento fallido espera 1 segundo.
 *
 * ATENCIÓN: los títulos de las columnas de Eventos son un contrato con Dashboard.gs (ver CLAUDE.md).
 */

var HV = {
  HOJA_EQUIPOS: 'Equipos',
  HOJA_EVENTOS: 'Eventos',
  HOJA_LISTAS: 'Listas',
  HOJA_ABREV: 'Abreviaturas',
  HOJA_PLANTAS: 'Plantas',
  PREFIJO_ID: 'ARG',   // Argos: siempre igual y en la misma posición del ID
  CLAVE_APP: 'CAMBIA_LA_CLAVE_DE_LA_APP',   // clave que escribe el técnico al entrar
  NOMBRE_HOJA_CALCULO: 'HV AA - Hojas de vida de aires acondicionados',
  NOMBRE_CARPETA: 'HV AA - Fotos',
  ZONA: 'America/Bogota',
  G_EVAP: 'Evaluación evaporadora',
  G_COND: 'Evaluación condensadora',
  TIPOS: ['Evaluación', 'Mejora o modificación', 'Cambio de accesorios'],
  CRITICIDADES: ['Bajo', 'Medio', 'Alto'],
  // clave de foto -> título de la columna en Eventos ("Foto de ..." es parte del contrato)
  FOTOS: {
    condensadora: 'Foto de la condensadora',
    manejadora: 'Foto de la manejadora (evaporadora)',
    serpentines: 'Foto de los serpentines',
    actividad: 'Foto de la actividad'
  },
  FOTOS_EVALUACION: ['condensadora', 'manejadora', 'serpentines'],
  MAX_FOTOS_ACTIVIDAD: 6,
  MAX_BASE64: 9000000
};

// [Componente, Criterio de revisión] (mismos del formato PS-F-65)
var COMP_EVAP = [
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
var COMP_COND = [
  ['Estado de carcasas', 'Tornillos completos, sin partes rotas, sin oxidación'],
  ['Amortiguadores o cauchos', 'Cauchos o amortiguadores en buen estado'],
  ['Anclajes', 'Base o pernos bien asegurados, sin partes flojas'],
  ['Serpentín', 'No doblado, sin soldaduras evidentes, no obstruido, fijado correctamente'],
  ['Motor condensador', 'Sin ruidos extraños, sin juego en bujes o rodamientos, carcasa buena'],
  ['Aspas', 'Aspas completas, con su prisionero y cauchos'],
  ['Compresor', 'Sin ruidos extraños, corrientes y amperajes acordes a la placa'],
  ['Contactor', 'Bornes, bobina y cableado en buen estado']
];

// Pestaña Listas: alimenta los desplegables de la app. Una fila por zona; los contratos permitidos
// de esa zona van separados por coma. Se edita directamente en la hoja de cálculo.
var COLS_LISTAS = ['Zona', 'Contratos permitidos'];
var LISTAS_INICIALES = [
  ['Suroccidente - cementos', 'Servicios, Producción'],
  ['Suroccidente - concretos', 'Servicios'],
  ['Concretos Centro', 'Servicios'],
  ['Concretos Noroccidente', 'Servicios'],
  ['Planta Nare', 'Producción'],
  ['Planta Río Claro', 'Servicios']
];

// Pestaña Abreviaturas: se usan para armar el ID del equipo (ARG-<zona>-<contrato>-<código interno>).
// El nombre debe coincidir con el de la pestaña Listas.
var COLS_ABREV = ['Tipo', 'Nombre', 'Abreviatura'];
var ABREV_INICIALES = [
  ['Zona', 'Suroccidente - cementos', 'SCEM'],
  ['Zona', 'Suroccidente - concretos', 'SC'],
  ['Zona', 'Concretos Centro', 'CC'],
  ['Zona', 'Concretos Noroccidente', 'CN'],
  ['Zona', 'Planta Río Claro', 'RC'],
  ['Zona', 'Planta Nare', 'PN'],
  ['Contrato', 'Servicios', 'SER'],
  ['Contrato', 'Producción', 'PR']
];

// Pestaña Plantas: lista de plantas que se despliega según la zona elegida (una fila por zona + planta).
// Las zonas que no aparecen aquí (Planta Nare, Planta Río Claro) no tienen este campo: ya son plantas propias.
var COLS_PLANTAS = ['Zona', 'Planta'];
var PLANTAS_INICIALES = [
  ['Concretos Noroccidente', 'AGREGADOS CANTERAS'], ['Concretos Noroccidente', 'CD MARINILLA (TOCAR)'],
  ['Concretos Noroccidente', 'CDM'], ['Concretos Noroccidente', 'PLANTA CONCRETOS BELLO'],
  ['Concretos Noroccidente', 'PLANTA CONCRETOS MANIZALES'], ['Concretos Noroccidente', 'PLANTA CONCRETOS MEDELLIN'],
  ['Concretos Noroccidente', 'PLANTA CONCRETOS URABA'], ['Concretos Noroccidente', 'PLANTA CONCRETOS TOYO'],
  ['Concretos Noroccidente', 'PLANTA CONCRETOS GIRALDO'], ['Concretos Noroccidente', 'PLANTA CONCRETOS ESTRELLA'],
  ['Concretos Noroccidente', 'PLANTA CONCRETOS PEÑALISA'], ['Concretos Noroccidente', 'PLANTA CONCRETOS MARINILLA'],
  ['Concretos Noroccidente', 'PLANTA CONCRETOS MOVIL SEMILLA'], ['Concretos Noroccidente', 'PLANTA CONCRETOS MOVIL DISTRITO VERA'],
  ['Concretos Noroccidente', 'PLANTA CONCRETOS FLOR DE AGUA'], ['Concretos Noroccidente', 'PLANTA CONCRETOS MOVIL VALLE VERDE'],
  ['Concretos Noroccidente', 'PLANTA CONCRETOS MOVIL CERRO CLARO'], ['Concretos Noroccidente', 'PLANTA CONCRETOS TUNEL'],
  ['Concretos Noroccidente', 'PLANTA CONCRETOS CEJA'],
  ['Concretos Centro', 'CEDI BOGOTA'], ['Concretos Centro', 'MOVIL USME'],
  ['Concretos Centro', 'QUORA (ANTES PLANTA BOGOTA)'], ['Concretos Centro', 'PLANTA CONCRETOS BARRANCABERMEJA'],
  ['Concretos Centro', 'PLANTA CONCRETOS BUCARAMANGA'], ['Concretos Centro', 'PLANTA CONCRETOS CAJICA'],
  ['Concretos Centro', 'PLANTA CONCRETOS CALLE 80'], ['Concretos Centro', 'PLANTA CONCRETOS FLANDES'],
  ['Concretos Centro', 'PLANTA CONCRETOS MADRID'], ['Concretos Centro', 'PLANTA CONCRETOS NEIVA'],
  ['Concretos Centro', 'PLANTA CONCRETOS PUENTE ARANDA'], ['Concretos Centro', 'PLANTA CONCRETOS SALDAÑA'],
  ['Concretos Centro', 'PLANTA CONCRETOS SOACHA'], ['Concretos Centro', 'PLANTA CONCRETOS TUNJA'],
  ['Concretos Centro', 'PLANTA CONCRETOS VILLAVICENCIO'], ['Concretos Centro', 'PLANTA CONCRETOS LA SALLE'],
  ['Concretos Centro', 'SOLUCIONES MODULARES'], ['Concretos Centro', 'PLANTA CONCRETOS CALLE 160'],
  ['Suroccidente - concretos', 'CEDI CALI CENTRO'], ['Suroccidente - concretos', 'CEDI DOSQUEBRADAS'],
  ['Suroccidente - concretos', 'PLANTA CONCRETOS ARROYOHONDO'], ['Suroccidente - concretos', 'PLANTA CONCRETOS ARMENIA'],
  ['Suroccidente - concretos', 'PLANTA CONCRETOS PEREIRA'], ['Suroccidente - concretos', 'PLANTA CONCRETOS MOVIL EDEN DEL PARQUE'],
  ['Suroccidente - concretos', 'PLANTA CONCRETOS MOVIL PARQUE VIVERO'], ['Suroccidente - concretos', 'PLANTA CONCRETOS MOVIL PARQUE DULCE'],
  ['Suroccidente - concretos', 'AGREGADOS SAN MARCOS'],
  ['Suroccidente - cementos', 'Yumbo fabrica'], ['Suroccidente - cementos', 'Planta Calera']
];

// Columna 'Zona' = zona (Concretos Centro...). Columna 'Planta' = planta específica de esa zona (lista de la pestaña Plantas).
var COLS_EQUIPOS = ['ID equipo', 'Zona', 'Planta', 'Código', 'Marca', 'Modelo', 'Capacidad', 'Serie', 'Refrigerante',
  'Ubicación', 'Criticidad del equipo', 'Contrato', 'Estado', 'Creado', 'Creado por', 'Modificado', 'Modificado por'];

function puntajeMaximo_() { return (COMP_EVAP.length + COMP_COND.length) * 5; }

function colsEventos_() {
  var c = ['Marca temporal', 'ID evento', 'ID equipo', 'Registrado por', 'Fecha', 'Hora', 'Tipo de registro',
    'Técnico', 'Contrato', 'Puntaje total (máx. ' + puntajeMaximo_() + ')', 'Calificación (%)'];
  COMP_EVAP.forEach(function (x) { c.push(HV.G_EVAP + ' [' + x[0] + ']'); });
  COMP_COND.forEach(function (x) { c.push(HV.G_COND + ' [' + x[0] + ']'); });
  return c.concat([
    'Evaporadora - Corriente medida (A)', 'Evaporadora - Corriente de placa (A)', 'Evaporadora - Observaciones',
    'Condensadora - Corriente / amperaje medido del compresor (A)',
    'Condensadora - Corriente / amperaje de placa del compresor (A)', 'Condensadora - Observaciones',
    'Descripción del trabajo', 'Observaciones generales de la actividad',
    HV.FOTOS.condensadora, HV.FOTOS.manejadora, HV.FOTOS.serpentines, HV.FOTOS.actividad,
    'Firma operador SERVIMANT - Nombre completo'
  ]);
}

// ===================== PÁGINA =====================
function paginaApp_() {
  return HtmlService.createHtmlOutputFromFile('Index')
      .setTitle('Hojas de vida de aires acondicionados - SERVIMANT')
      .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

// ===================== PUESTA EN MARCHA =====================
function iniciarSistema() {
  var props = PropertiesService.getScriptProperties();
  var ss;
  var existente = props.getProperty('ID_HOJA') ||
    (API.ID_HOJA && API.ID_HOJA.indexOf('PEGA_AQUI') !== 0 ? API.ID_HOJA : '');
  if (existente) {
    ss = SpreadsheetApp.openById(existente);
  } else {
    ss = SpreadsheetApp.create(HV.NOMBRE_HOJA_CALCULO);
  }
  props.setProperty('ID_HOJA', ss.getId());

  asegurarEstructura_(ss);
  var primera = ss.getSheetByName('Hoja 1') || ss.getSheetByName('Sheet1');
  if (primera && ss.getSheets().length > 1) ss.deleteSheet(primera);

  var idCarpeta = props.getProperty('CARPETA_FOTOS');
  var carpeta = null;
  if (idCarpeta) { try { carpeta = DriveApp.getFolderById(idCarpeta); } catch (e) { carpeta = null; } }
  if (!carpeta) {
    carpeta = DriveApp.createFolder(HV.NOMBRE_CARPETA);
    props.setProperty('CARPETA_FOTOS', carpeta.getId());
  }

  Logger.log('HOJA DE CÁLCULO: ' + ss.getUrl());
  Logger.log('CARPETA DE FOTOS: ' + carpeta.getUrl());
  Logger.log('Siguiente: Implementar > Nueva implementación > Aplicación web (Ejecutar como: Yo, acceso: Cualquier persona).');
}

// Crea/migra las pestañas que falten (Equipos, Eventos, Listas, Plantas, Abreviaturas). No borra datos.
// La llama iniciarSistema y también la app al abrirse, así no depende de ejecutar nada a mano tras una actualización.
function asegurarEstructura_(ss) {
  migrarEquipos_(ss);
  prepararHoja_(ss, HV.HOJA_EQUIPOS, COLS_EQUIPOS, ['ID equipo', 'Código', 'Serie', 'Capacidad']);
  prepararHoja_(ss, HV.HOJA_EVENTOS, colsEventos_(), ['ID evento', 'ID equipo', 'Fecha', 'Hora']);
  var hl = prepararHoja_(ss, HV.HOJA_LISTAS, COLS_LISTAS, []);
  if (hl.getLastRow() < 2) {
    hl.getRange(2, 1, LISTAS_INICIALES.length, 2).setValues(LISTAS_INICIALES);
    hl.setColumnWidth(1, 240); hl.setColumnWidth(2, 240);
    hl.getRange(1, 4).setValue('Edita esta tabla para cambiar los desplegables de la app: una fila por zona; ' +
      'en "Contratos permitidos" escribe los contratos de esa zona separados por coma. Los cambios se ven al recargar la app.')
      .setFontStyle('italic').setWrap(false);
  }
  var hp = prepararHoja_(ss, HV.HOJA_PLANTAS, COLS_PLANTAS, []);
  if (hp.getLastRow() < 2) {
    hp.getRange(2, 1, PLANTAS_INICIALES.length, 2).setValues(PLANTAS_INICIALES);
    hp.setColumnWidth(1, 240); hp.setColumnWidth(2, 340);
    hp.getRange(1, 4).setValue('Plantas que se despliegan al elegir la zona (una fila por zona + planta). ' +
      'La zona debe escribirse igual que en la pestaña Listas. Las zonas que no estén aquí no piden planta.')
      .setFontStyle('italic').setWrap(false);
  }
  var ha = prepararHoja_(ss, HV.HOJA_ABREV, COLS_ABREV, []);
  if (ha.getLastRow() < 2) {
    ha.getRange(2, 1, ABREV_INICIALES.length, 3).setValues(ABREV_INICIALES);
    ha.setColumnWidth(1, 100); ha.setColumnWidth(2, 240); ha.setColumnWidth(3, 120);
    ha.getRange(1, 5).setValue('Abreviaturas del ID de cada equipo: ' + HV.PREFIJO_ID + '-ZONA-CONTRATO-CÓDIGO. ' +
      'Si agregas una zona o contrato en la pestaña Listas, agrega aquí su abreviatura (el nombre debe ser igual).')
      .setFontStyle('italic').setWrap(false);
  }
  corregirAbreviaturasAntiguas_(ha);
}

// ¿Falta alguna pestaña, o la hoja Equipos es la versión antigua, o las abreviaturas tienen el error inicial?
function estructuraCompleta_(ss) {
  var nombres = [HV.HOJA_EQUIPOS, HV.HOJA_EVENTOS, HV.HOJA_LISTAS, HV.HOJA_PLANTAS, HV.HOJA_ABREV];
  for (var i = 0; i < nombres.length; i++) if (!ss.getSheetByName(nombres[i])) return false;
  var eq = ss.getSheetByName(HV.HOJA_EQUIPOS);
  var enc = eq.getLastColumn() ? eq.getRange(1, 1, 1, eq.getLastColumn()).getValues()[0].map(String) : [];
  if (enc.indexOf('Zona') < 0) return false;
  var ha = ss.getSheetByName(HV.HOJA_ABREV);
  var filas = ha.getLastRow() < 2 ? [] : ha.getRange(2, 1, ha.getLastRow() - 1, 3).getValues().map(function (r) {
    return { tipo: String(r[0]).trim(), nombre: String(r[1]).trim(), abrev: String(r[2]).trim().toUpperCase() };
  });
  return !abrevAntiguas_(filas);
}

// El primer borrador tenía cementos = SC y concretos = CEMCA (error). Solo se corrige si siguen exactamente así.
function abrevAntiguas_(filas) {
  function de(nombre) {
    var f = filas.filter(function (x) { return x.tipo === 'Zona' && norm_(x.nombre) === norm_(nombre); })[0];
    return f ? f.abrev : '';
  }
  return de('Suroccidente - cementos') === 'SC' && de('Suroccidente - concretos') === 'CEMCA';
}

function corregirAbreviaturasAntiguas_(ha) {
  if (ha.getLastRow() < 2) return;
  var rango = ha.getRange(2, 1, ha.getLastRow() - 1, 3);
  var v = rango.getValues();
  var filas = v.map(function (r) { return { tipo: String(r[0]).trim(), nombre: String(r[1]).trim(), abrev: String(r[2]).trim().toUpperCase() }; });
  if (!abrevAntiguas_(filas)) return;
  v.forEach(function (r) {
    if (String(r[0]).trim() !== 'Zona') return;
    if (norm_(r[1]) === norm_('Suroccidente - concretos')) r[2] = 'SC';
    if (norm_(r[1]) === norm_('Suroccidente - cementos')) r[2] = 'SCEM';
  });
  rango.setValues(v);
  Logger.log('Abreviaturas corregidas: concretos = SC, cementos = SCEM.');
}

// Antes la columna 'Planta' guardaba la zona. Se renombra a 'Zona' y se agrega la nueva columna 'Planta' a su derecha.
function migrarEquipos_(ss) {
  var h = ss.getSheetByName(HV.HOJA_EQUIPOS);
  if (!h || h.getLastRow() < 1 || h.getLastColumn() < 1) return;
  var enc = h.getRange(1, 1, 1, h.getLastColumn()).getValues()[0].map(String);
  var i = enc.indexOf('Planta');
  if (enc.indexOf('Zona') >= 0 || i < 0) return;
  h.getRange(1, i + 1).setValue('Zona');
  h.insertColumnAfter(i + 1);
  h.getRange(1, i + 2).setValue('Planta');
  Logger.log('Pestaña Equipos migrada: "Planta" ahora es "Zona" y hay una columna "Planta" nueva.');
}

// Crea la pestaña si no existe y asegura los encabezados (no borra datos existentes).
function prepararHoja_(ss, nombre, encabezados, columnasTexto) {
  var hoja = ss.getSheetByName(nombre) || ss.insertSheet(nombre);
  if (hoja.getLastRow() === 0) {
    hoja.getRange(1, 1, 1, encabezados.length).setValues([encabezados])
        .setFontWeight('bold').setBackground('#142338').setFontColor('#FFFFFF');
    hoja.setFrozenRows(1);
  }
  columnasTexto.forEach(function (h) {
    var i = encabezados.indexOf(h);
    if (i >= 0) hoja.getRange(2, i + 1, hoja.getMaxRows() - 1, 1).setNumberFormat('@');
  });
  return hoja;
}

// ===================== ACCESO A DATOS =====================
function abrir_() {
  var id = PropertiesService.getScriptProperties().getProperty('ID_HOJA') ||
    (API.ID_HOJA && API.ID_HOJA.indexOf('PEGA_AQUI') !== 0 ? API.ID_HOJA : '');
  if (!id) throw new Error('El sistema no está configurado. El dueño debe ejecutar iniciarSistema().');
  return SpreadsheetApp.openById(id);
}

function carpetaFotos_() {
  var id = PropertiesService.getScriptProperties().getProperty('CARPETA_FOTOS');
  if (!id) throw new Error('No hay carpeta de fotos. El dueño debe ejecutar iniciarSistema().');
  return id;
}

function hoja_(nombre) {
  var h = abrir_().getSheetByName(nombre);
  if (!h) throw new Error('Falta la pestaña ' + nombre + '. El dueño debe ejecutar iniciarSistema().');
  return h;
}

// Lee una pestaña como lista de objetos {encabezado: texto visible}; _fila = número de fila; _ts = marca temporal.
function leerObjetos_(hoja) {
  if (hoja.getLastRow() < 2) return [];
  var rango = hoja.getDataRange();
  var textos = rango.getDisplayValues();
  var valores = rango.getValues();
  var enc = textos[0].map(function (h) { return String(h).trim(); });
  var salida = [];
  for (var r = 1; r < textos.length; r++) {
    if (textos[r].join('') === '') continue;
    var o = { _fila: r + 1, _ts: valores[r][0] instanceof Date ? valores[r][0].getTime() : 0 };
    for (var c = 0; c < enc.length; c++) o[enc[c]] = String(textos[r][c]).trim();
    salida.push(o);
  }
  return salida;
}

function ahora_() { return Utilities.formatDate(new Date(), HV.ZONA, 'dd/MM/yyyy HH:mm'); }

function norm_(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
}

// ===================== ACCESO =====================
function acceso_(clave) {
  if (!clave || String(clave) !== HV.CLAVE_APP) {
    Utilities.sleep(1000);
    throw new Error('Clave incorrecta.');
  }
}

// ===================== LISTAS (desplegables) =====================
// [{zona, contratos:[...]}] leído de la pestaña Listas.
function leerListas_() {
  var hoja = abrir_().getSheetByName(HV.HOJA_LISTAS);
  if (!hoja) return [];
  return leerObjetos_(hoja).map(function (f) {
    var contratos = String(f['Contratos permitidos'] || '').split(/[,;\n]/)
        .map(function (x) { return x.trim(); }).filter(Boolean);
    return { zona: String(f['Zona'] || '').trim(), contratos: contratos };
  }).filter(function (l) { return l.zona; });
}

// [{tipo, nombre, abrev}] de la pestaña Abreviaturas (vacío si aún no existe).
function leerAbreviaturas_() {
  var hoja = abrir_().getSheetByName(HV.HOJA_ABREV);
  if (!hoja) return [];
  return leerObjetos_(hoja).map(function (f) {
    return { tipo: String(f['Tipo']).trim(), nombre: String(f['Nombre']).trim(), abrev: String(f['Abreviatura']).trim().toUpperCase() };
  }).filter(function (a) { return a.tipo && a.nombre && a.abrev; });
}

// Arma el ID: ARG-<zona>-<contrato>-<código interno>. Ej: ARG-RC-SER-001.
// El código interno lo escribe el técnico; si es solo número se completa a 3 cifras (1 -> 001).
function generarIdEquipo_(abrevs, zona, contrato, codigo) {
  function buscar(tipo, nombre) {
    var a = abrevs.filter(function (x) { return x.tipo === tipo && norm_(x.nombre) === norm_(nombre); })[0];
    if (!a) throw new Error('Falta la abreviatura de ' + tipo.toLowerCase() + ' "' + nombre + '" en la pestaña ' + HV.HOJA_ABREV + '.');
    return a.abrev;
  }
  var z = buscar('Zona', zona), c = buscar('Contrato', contrato);
  var cod = codigoInterno_(codigo);
  return HV.PREFIJO_ID + '-' + z + '-' + c + '-' + cod;
}

function codigoInterno_(codigo) {
  var cod = String(codigo || '').trim().toUpperCase().replace(/\s+/g, '');
  if (!/^[A-Z0-9-]+$/.test(cod)) throw new Error('El código interno solo puede tener letras, números y guiones (ej: 001).');
  if (/^\d+$/.test(cod) && cod.length < 3) cod = ('000' + cod).slice(-3);
  return cod;
}

// [{zona, plantas:[...]}] de la pestaña Plantas.
function leerPlantas_() {
  var hoja = abrir_().getSheetByName(HV.HOJA_PLANTAS);
  if (!hoja) return [];
  return agruparPlantas_(leerObjetos_(hoja).map(function (f) {
    return { zona: String(f['Zona']).trim(), planta: String(f['Planta']).trim() };
  }));
}

function agruparPlantas_(filas) {
  var grupos = [], idx = {};
  filas.forEach(function (f) {
    if (!f.zona || !f.planta) return;
    var k = norm_(f.zona);
    if (!(k in idx)) { idx[k] = grupos.length; grupos.push({ zona: f.zona, plantas: [] }); }
    var g = grupos[idx[k]];
    if (!g.plantas.some(function (p) { return norm_(p) === norm_(f.planta); })) g.plantas.push(f.planta);   // sin repetidos
  });
  return grupos;
}

// Si la zona tiene lista de plantas, la planta es obligatoria y debe ser de esa lista (devuelve el texto de la lista).
// Si la zona no tiene lista (Nare, Río Claro), devuelve ''.
function validarPlanta_(grupos, zona, planta) {
  var g = grupos.filter(function (x) { return norm_(x.zona) === norm_(zona); })[0];
  if (!g || !g.plantas.length) return '';
  if (!planta) throw new Error('Elige la planta de la zona ' + zona + '.');
  var ok = g.plantas.filter(function (p) { return norm_(p) === norm_(planta); })[0];
  if (!ok) throw new Error('La planta "' + planta + '" no pertenece a la zona ' + zona + '.');
  return ok;
}

// Comprueba que la zona exista y que el contrato esté permitido en esa zona.
// Si la pestaña Listas está vacía no se restringe nada.
function validarZonaContrato_(listas, zona, contrato) {
  if (!listas.length) return;
  var l = listas.filter(function (x) { return norm_(x.zona) === norm_(zona); })[0];
  if (!l) throw new Error('La zona "' + zona + '" no está en la lista. Elige una del desplegable.');
  var ok = l.contratos.some(function (c) { return norm_(c) === norm_(contrato); });
  if (!ok) throw new Error('El contrato "' + contrato + '" no está permitido en ' + l.zona + ' (permitidos: ' + l.contratos.join(', ') + ').');
}

// ===================== FUNCIONES QUE LLAMA LA PÁGINA =====================
function appInit(clave) {
  acceso_(clave);
  var ss = abrir_();
  if (!estructuraCompleta_(ss)) {
    var lock = LockService.getScriptLock();
    lock.waitLock(30000);
    try { asegurarEstructura_(ss); } finally { lock.releaseLock(); }
  }
  return {
    config: {
      listas: leerListas_(),
      abreviaturas: leerAbreviaturas_(),
      plantas: leerPlantas_(),
      prefijoId: HV.PREFIJO_ID,
      tipos: HV.TIPOS,
      criticidades: HV.CRITICIDADES,
      compEvap: COMP_EVAP,
      compCond: COMP_COND,
      puntajeMax: puntajeMaximo_(),
      fotosEvaluacion: HV.FOTOS_EVALUACION,
      maxFotosActividad: HV.MAX_FOTOS_ACTIVIDAD
    },
    equipos: listarEquipos_()
  };
}

// Equipos con su última evaluación (para la lista de la app).
function listarEquipos_() {
  var equipos = leerObjetos_(hoja_(HV.HOJA_EQUIPOS));
  var ultima = {};
  leerObjetos_(hoja_(HV.HOJA_EVENTOS)).forEach(function (e) {
    var id = e['ID equipo'];
    if (!ultima[id]) ultima[id] = { eventos: 0 };
    ultima[id].eventos++;
    if (e['Tipo de registro'] === 'Evaluación' && (!ultima[id].ts || e._ts >= ultima[id].ts)) {
      ultima[id].ts = e._ts;
      ultima[id].fecha = e['Fecha'];
      ultima[id].pct = e['Calificación (%)'];
    }
  });
  return equipos.map(function (q) {
    var u = ultima[q['ID equipo']] || { eventos: 0 };
    return {
      id: q['ID equipo'], zona: q['Zona'], planta: q['Planta'], codigo: q['Código'], marca: q['Marca'], modelo: q['Modelo'],
      capacidad: q['Capacidad'], serie: q['Serie'], refrigerante: q['Refrigerante'], ubicacion: q['Ubicación'],
      criticidad: q['Criticidad del equipo'], contrato: q['Contrato'], estado: q['Estado'] || 'Activo',
      eventos: u.eventos, ultFecha: u.fecha || '', ultPct: u.pct || ''
    };
  });
}

function guardarEquipo(clave, nombre, d) {
  acceso_(clave);
  var quien = txt_(nombre, 80);
  if (!quien) throw new Error('Falta tu nombre.');
  var f = validarEquipo_(d);
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var hoja = hoja_(HV.HOJA_EQUIPOS);
    var actuales = leerObjetos_(hoja);
    var enc = COLS_EQUIPOS;
    if (f.id) {
      var q = actuales.filter(function (x) { return x['ID equipo'] === f.id; })[0];
      if (!q) throw new Error('No se encontró el equipo.');
      // Zona, contrato y código forman el ID: no se cambian al editar (se conservan los de la ficha)
      f.zona = q['Zona']; f.contrato = q['Contrato']; f.codigo = q['Código'];
      f.planta = validarPlanta_(leerPlantas_(), f.zona, f.planta);
      var estado = f.estado || q['Estado'] || 'Activo';
      var nuevo = {
        'ID equipo': f.id, 'Zona': f.zona, 'Planta': f.planta, 'Código': f.codigo, 'Marca': f.marca, 'Modelo': f.modelo,
        'Capacidad': f.capacidad, 'Serie': f.serie, 'Refrigerante': f.refrigerante, 'Ubicación': f.ubicacion,
        'Criticidad del equipo': f.criticidad, 'Contrato': f.contrato, 'Estado': estado,
        'Creado': q['Creado'], 'Creado por': q['Creado por'], 'Modificado': ahora_(), 'Modificado por': quien
      };
      hoja.getRange(q._fila, 1, 1, enc.length).setValues([fila_(enc, nuevo)]);
    } else {
      validarZonaContrato_(leerListas_(), f.zona, f.contrato);
      f.planta = validarPlanta_(leerPlantas_(), f.zona, f.planta);
      f.codigo = codigoInterno_(f.codigo);
      f.id = generarIdEquipo_(leerAbreviaturas_(), f.zona, f.contrato, f.codigo);
      actuales.forEach(function (x) {
        if (x['ID equipo'] === f.id) throw new Error('Ya existe un equipo con el ID ' + f.id + '.');
      });
      hoja.appendRow(fila_(enc, {
        'ID equipo': f.id, 'Zona': f.zona, 'Planta': f.planta, 'Código': f.codigo, 'Marca': f.marca, 'Modelo': f.modelo,
        'Capacidad': f.capacidad, 'Serie': f.serie, 'Refrigerante': f.refrigerante, 'Ubicación': f.ubicacion,
        'Criticidad del equipo': f.criticidad, 'Contrato': f.contrato, 'Estado': 'Activo',
        'Creado': ahora_(), 'Creado por': quien, 'Modificado': '', 'Modificado por': ''
      }));
    }
  } finally {
    lock.releaseLock();
  }
  return { id: f.id, equipos: listarEquipos_() };
}

// Sube UNA foto a Drive (la página las sube de a una y luego registra el evento con los IDs).
function subirFoto(clave, equipoId, tipoFoto, mime, base64) {
  acceso_(clave);
  if (!HV.FOTOS[tipoFoto]) throw new Error('Tipo de foto no válido.');
  if (['image/jpeg', 'image/png', 'image/webp'].indexOf(mime) < 0) throw new Error('Formato de imagen no permitido.');
  if (!base64 || base64.length > HV.MAX_BASE64) throw new Error('La foto es demasiado pesada.');
  var q = leerObjetos_(hoja_(HV.HOJA_EQUIPOS)).filter(function (x) { return x['ID equipo'] === equipoId; })[0];
  if (!q) throw new Error('Equipo no encontrado.');

  var raiz = DriveApp.getFolderById(carpetaFotos_());
  var nombrePlanta = limpiarNombre_(q['Zona']) || 'Sin zona';
  var it = raiz.getFoldersByName(nombrePlanta);
  var carpeta = it.hasNext() ? it.next() : raiz.createFolder(nombrePlanta);
  var ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';
  var sello = Utilities.formatDate(new Date(), HV.ZONA, 'yyyyMMdd-HHmmss');
  var nombre = limpiarNombre_(q['ID equipo']) + '_' + tipoFoto + '_' + sello + '.' + ext;
  var blob = Utilities.newBlob(Utilities.base64Decode(base64), mime, nombre);
  var archivo = carpeta.createFile(blob);
  return { id: archivo.getId() };
}

function limpiarNombre_(s) {
  return String(s || '').replace(/[\\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim().slice(0, 60);
}

function registrarEvento(clave, d) {
  acceso_(clave);
  var equipos = leerObjetos_(hoja_(HV.HOJA_EQUIPOS));
  var q = equipos.filter(function (x) { return x['ID equipo'] === String(d.equipoId); })[0];
  if (!q) throw new Error('Equipo no encontrado.');
  if (norm_(q['Estado']) === 'baja') throw new Error('El equipo está dado de baja.');
  var e = validarEvento_(d);
  e.contrato = q['Contrato'];   // el contrato lo define la ficha del equipo

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var hoja = hoja_(HV.HOJA_EVENTOS);
    var prefijo = 'EV-';
    var n = Math.max(hoja.getLastRow(), 1);
    var idEvento = prefijo + ('00000' + n).slice(-5);
    var o = {
      'Marca temporal': new Date(), 'ID evento': idEvento, 'ID equipo': q['ID equipo'], 'Registrado por': e.tecnico,
      'Fecha': e.fecha, 'Hora': e.hora, 'Tipo de registro': e.tipo, 'Técnico': e.tecnico, 'Contrato': e.contrato,
      'Descripción del trabajo': e.descripcion, 'Observaciones generales de la actividad': e.obsGenerales,
      'Firma operador SERVIMANT - Nombre completo': e.tecnico
    };
    if (e.tipo === 'Evaluación') {
      o['Puntaje total (máx. ' + puntajeMaximo_() + ')'] = e.total;
      o['Calificación (%)'] = e.total / puntajeMaximo_();
      COMP_EVAP.forEach(function (x) { o[HV.G_EVAP + ' [' + x[0] + ']'] = e.evap[x[0]]; });
      COMP_COND.forEach(function (x) { o[HV.G_COND + ' [' + x[0] + ']'] = e.cond[x[0]]; });
      o['Evaporadora - Corriente medida (A)'] = e.evapMedida;
      o['Evaporadora - Corriente de placa (A)'] = e.evapPlaca;
      o['Evaporadora - Observaciones'] = e.obsEvap;
      o['Condensadora - Corriente / amperaje medido del compresor (A)'] = e.condMedida;
      o['Condensadora - Corriente / amperaje de placa del compresor (A)'] = e.condPlaca;
      o['Condensadora - Observaciones'] = e.obsCond;
    }
    Object.keys(HV.FOTOS).forEach(function (k) {
      o[HV.FOTOS[k]] = (e.fotos[k] || []).map(function (id) { return 'https://drive.google.com/open?id=' + id; }).join(', ');
    });
    var enc = colsEventos_();
    var fila = hoja.getLastRow() + 1;
    hoja.getRange(fila, 1, 1, enc.length).setValues([fila_(enc, o)]);
    hoja.getRange(fila, 1).setNumberFormat('dd/MM/yyyy HH:mm:ss');
    var iPct = enc.indexOf('Calificación (%)') + 1;
    if (e.tipo === 'Evaluación') hoja.getRange(fila, iPct).setNumberFormat('0.0%');
    return { id: idEvento, pct: e.tipo === 'Evaluación' ? e.total / puntajeMaximo_() : null, equipos: listarEquipos_() };
  } finally {
    lock.releaseLock();
  }
}

// Historial de un equipo (más reciente primero), sin datos binarios.
function historialEquipo(clave, equipoId) {
  acceso_(clave);
  var enc = colsEventos_();
  var iPuntaje = 'Puntaje total (máx. ' + puntajeMaximo_() + ')';
  return leerObjetos_(hoja_(HV.HOJA_EVENTOS))
      .filter(function (e) { return e['ID equipo'] === String(equipoId); })
      .sort(function (a, b) { return b._ts - a._ts; })
      .map(function (e) {
        var nFotos = 0;
        Object.keys(HV.FOTOS).forEach(function (k) {
          nFotos += (String(e[HV.FOTOS[k]]).match(/[-\w]{25,}/g) || []).length;
        });
        return {
          id: e['ID evento'], tipo: e['Tipo de registro'], fecha: e['Fecha'], hora: e['Hora'], tecnico: e['Técnico'],
          registradoPor: e['Registrado por'], puntaje: e[iPuntaje], pct: e['Calificación (%)'],
          descripcion: e['Descripción del trabajo'],
          obs: [e['Observaciones generales de la actividad'], e['Evaporadora - Observaciones'],
            e['Condensadora - Observaciones']].filter(Boolean).join(' · '),
          fotos: nFotos
        };
      });
}

// ===================== VALIDACIÓN (funciones puras, se prueban con node) =====================
function fila_(encabezados, obj) {
  return encabezados.map(function (h) { return obj[h] === undefined || obj[h] === null ? '' : obj[h]; });
}

function txt_(v, max) { return String(v === undefined || v === null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max || 300); }

function validarEquipo_(d) {
  d = d || {};
  var f = {
    id: txt_(d.id, 20), zona: txt_(d.zona, 80), planta: txt_(d.planta, 80), codigo: txt_(d.codigo, 60), marca: txt_(d.marca, 60),
    modelo: txt_(d.modelo, 60), capacidad: txt_(d.capacidad, 60), serie: txt_(d.serie, 60),
    refrigerante: txt_(d.refrigerante, 40), ubicacion: txt_(d.ubicacion, 120), criticidad: txt_(d.criticidad, 10),
    contrato: txt_(d.contrato, 80), estado: txt_(d.estado, 10)
  };
  var faltan = [];
  [['zona', 'Zona'], ['codigo', 'Código'], ['marca', 'Marca'], ['modelo', 'Modelo'], ['capacidad', 'Capacidad'],
   ['contrato', 'Tipo de contrato'], ['refrigerante', 'Refrigerante'], ['ubicacion', 'Ubicación'], ['criticidad', 'Criticidad']].forEach(function (p) {
    if (!f[p[0]]) faltan.push(p[1]);
  });
  if (faltan.length) throw new Error('Faltan datos obligatorios: ' + faltan.join(', ') + '.');
  if (HV.CRITICIDADES.indexOf(f.criticidad) < 0) throw new Error('Criticidad no válida.');
  if (f.estado && ['Activo', 'Baja'].indexOf(f.estado) < 0) throw new Error('Estado no válido.');
  return f;
}

function calcularPuntaje_(evap, cond) {
  var total = 0;
  COMP_EVAP.forEach(function (x) { total += evap[x[0]]; });
  COMP_COND.forEach(function (x) { total += cond[x[0]]; });
  return total;
}

function validarEvento_(d) {
  d = d || {};
  var tipo = txt_(d.tipo, 40);
  if (HV.TIPOS.indexOf(tipo) < 0) throw new Error('Tipo de registro no válido.');
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(d.fecha || ''));
  if (!m) throw new Error('Fecha no válida.');
  if (!/^\d{2}:\d{2}$/.test(String(d.hora || ''))) throw new Error('Hora no válida.');
  var e = {
    tipo: tipo,
    fecha: m[3] + '/' + m[2] + '/' + m[1],
    hora: String(d.hora),
    tecnico: txt_(d.tecnico, 80),
    contrato: txt_(d.contrato, 80),
    descripcion: txt_(d.descripcion, 1500),
    obsGenerales: txt_(d.obsGenerales, 1500),
    fotos: {}
  };
  if (!e.tecnico) throw new Error('Falta el nombre del técnico.');

  Object.keys(HV.FOTOS).forEach(function (k) {
    var ids = (d.fotos && d.fotos[k]) || [];
    if (!Array.isArray(ids)) ids = [];
    ids = ids.map(String);
    ids.forEach(function (id) { if (!/^[-\w]{25,}$/.test(id)) throw new Error('Foto no válida.'); });
    if (k === 'actividad' && ids.length > HV.MAX_FOTOS_ACTIVIDAD) throw new Error('Máximo ' + HV.MAX_FOTOS_ACTIVIDAD + ' fotos de la actividad.');
    if (k !== 'actividad' && ids.length > 1) ids = ids.slice(0, 1);
    e.fotos[k] = ids;
  });

  if (tipo === 'Evaluación') {
    e.evap = {}; e.cond = {};
    var faltan = 0;
    var leer = function (destino, lista, origen) {
      lista.forEach(function (x) {
        var v = parseInt(origen && origen[x[0]], 10);
        if (isNaN(v) || v < 1 || v > 5) faltan++; else destino[x[0]] = v;
      });
    };
    leer(e.evap, COMP_EVAP, d.evap);
    leer(e.cond, COMP_COND, d.cond);
    if (faltan) throw new Error('Falta calificar ' + faltan + ' componente(s) (de 1 a 5).');
    HV.FOTOS_EVALUACION.forEach(function (k) {
      if (!e.fotos[k].length) throw new Error('Falta la foto: ' + HV.FOTOS[k].replace('Foto de ', '') + '.');
    });
    e.total = calcularPuntaje_(e.evap, e.cond);
    e.evapMedida = txt_(d.evapMedida, 20); e.evapPlaca = txt_(d.evapPlaca, 20);
    e.condMedida = txt_(d.condMedida, 20); e.condPlaca = txt_(d.condPlaca, 20);
    e.obsEvap = txt_(d.obsEvap, 1500); e.obsCond = txt_(d.obsCond, 1500);
  } else if (!e.descripcion) {
    throw new Error('Describe el trabajo realizado.');
  }
  return e;
}
