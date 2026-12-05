// Prueba de la lógica de Dashboard.gs (procesar_) y de las validaciones de App.gs con datos simulados.
// Uso: node tools/test_procesar.js
const fs = require('fs');
const path = require('path');
const assert = require('assert');

global.ContentService = {}; global.Utilities = {}; global.SpreadsheetApp = {};
global.DriveApp = {}; global.UrlFetchApp = {}; global.ScriptApp = {};
global.PropertiesService = {}; global.Session = {}; global.LockService = {}; global.HtmlService = {};
global.Logger = { log: console.log };

const leer = f => fs.readFileSync(path.join(__dirname, '..', 'apps-script', f), 'utf8');
eval(leer('Dashboard.gs') + leer('App.gs') +
  ';global.procesar_ = procesar_; global.validarEvento_ = validarEvento_; global.validarEquipo_ = validarEquipo_;' +
  'global.colsEventos_ = colsEventos_; global.COLS_EQUIPOS = COLS_EQUIPOS; global.COMP_EVAP = COMP_EVAP; global.COMP_COND = COMP_COND;' +
  'global.puntajeMaximo_ = puntajeMaximo_; global.validarZonaContrato_ = validarZonaContrato_; global.LISTAS_INICIALES = LISTAS_INICIALES; global.generarIdEquipo_ = generarIdEquipo_; global.ABREV_INICIALES = ABREV_INICIALES; global.agruparPlantas_ = agruparPlantas_; global.validarPlanta_ = validarPlanta_; global.PLANTAS_INICIALES = PLANTAS_INICIALES; global.abrevAntiguas_ = abrevAntiguas_;');

// ---------- 1. Contrato de columnas: App.gs escribe lo que Dashboard.gs lee ----------
assert.strictEqual(puntajeMaximo_(), 85);
assert.strictEqual(puntajeMaximo_(), API.PUNTAJE_MAXIMO, 'PUNTAJE_MAXIMO de ambos .gs debe coincidir');
const encEv = colsEventos_();
assert.strictEqual(encEv.filter(h => /^Evaluación (evaporadora|condensadora) \[/.test(h)).length, 17);
assert.ok(encEv.filter(h => h.startsWith('Foto de ')).length === 4);

// ---------- 2. procesar_ con Equipos + Eventos ----------
const idA = '1AbCdEfGhIjKlMnOpQrStUvWxYz012345';
const idB = 'ZZbCdEfGhIjKlMnOpQrStUvWxYz012345';
const eq = [COLS_EQUIPOS,
  ['EQ-0001', 'Incauca', 'Sede Uno', 'AA-01', 'LG', 'X1', '24000', 'S1', 'R-410A', 'Taller', 'Alto', 'C1', 'Activo', '', '', '', ''],
  ['EQ-0002', 'Incauca', '', 'AA-02', 'Samsung', 'Y2', '12000', '', 'R-22', 'Oficina', 'Bajo', 'C1', 'Activo', '', '', '', ''],
  ['EQ-0003', 'Incauca', '', 'AA-03', 'Carrier', 'Z3', '36000', '', 'R-22', 'Bodega', 'Medio', 'C1', 'Baja', '', '', '', '']];

function filaEvento(o) {
  return encEv.map(h => (o[h] === undefined ? '' : String(o[h])));
}
const gEv = {}, gCo = {};
COMP_EVAP.forEach(c => { gEv['Evaluación evaporadora [' + c[0] + ']'] = 5; });
COMP_COND.forEach(c => { gCo['Evaluación condensadora [' + c[0] + ']'] = 1; });
const evals = filaEvento(Object.assign({
  'Marca temporal': '04/12/2026 8:10:00', 'ID evento': 'EV-00002', 'ID equipo': 'EQ-0001', Fecha: '04/12/2026', Hora: '08:05',
  'Tipo de registro': 'Evaluación', 'Técnico': 'Ana', 'Foto de la condensadora': 'https://drive.google.com/open?id=' + idA,
  'Foto de los serpentines': 'https://drive.google.com/open?id=' + idA + ', https://drive.google.com/open?id=' + idB,
  'Evaporadora - Corriente medida (A)': '7'
}, gEv, gCo));
const mejora = filaEvento({
  'Marca temporal': '05/12/2026 9:00:00', 'ID evento': 'EV-00003', 'ID equipo': 'EQ-0001', Fecha: '05/12/2026', Hora: '09:00',
  'Tipo de registro': 'Cambio de accesorios', 'Técnico': 'Ana', 'Descripción del trabajo': 'Cambio de capacitor',
  'Foto de la actividad': 'https://drive.google.com/open?id=' + idB
});
const deBaja = filaEvento({ 'Marca temporal': '05/12/2026 9:00:00', 'ID equipo': 'EQ-0003', 'Tipo de registro': 'Evaluación' });
const textos = [encEv, evals, mejora, deBaja];
const valores = textos.map((f, i) => (i === 0 ? f : f.map((x, j) => (j === 0 ? new Date(2026, 11, 4 + i, 8) : x))));

const out = procesar_(valores, textos, eq);
assert.strictEqual(out.registros.length, 2, 'una evaluación + un equipo sin evaluación (el de baja no sale)');
const r = out.registros.find(x => x.equipoId === 'EQ-0001');
assert.strictEqual(r.puntaje, 9 * 5 + 8 * 1);
assert.strictEqual(r.componentesBajos, 8);
assert.ok(Math.abs(r.pct - 53 / 85) < 1e-9);
assert.strictEqual(r.evaporadora.length, 9);
assert.strictEqual(r.condensadora.length, 8);
assert.strictEqual(r.planta, 'Incauca');
assert.strictEqual(r.sede, 'Sede Uno');
assert.strictEqual(r.codigo, 'AA-01');
assert.deepStrictEqual(r.fotos.map(f => f.etiqueta), ['condensadora', 'serpentines']);
assert.strictEqual(r.fotos[1].ids.length, 2);
const sin = out.registros.find(x => x.equipoId === 'EQ-0002');
assert.strictEqual(sin.sinEval, true);
assert.strictEqual(sin.pct, null);
assert.strictEqual(out.otros.length, 1);
assert.strictEqual(out.otros[0].tipo, 'Cambio de accesorios');
assert.strictEqual(out.otros[0].fotos[0].etiqueta, 'actividad');
console.log('OK procesar_: puntaje', r.puntaje, 'de', r.puntajeMax, '=>', (r.pct * 100).toFixed(1) + '%');

// Sin hoja de eventos todavía: los equipos igual aparecen
const vacio = procesar_([[]], [[]], eq);
assert.strictEqual(vacio.registros.length, 2);
assert.strictEqual(vacio.otros.length, 0);

// ---------- 3. Validaciones de App.gs ----------
const calif = v => { const o = {}; COMP_EVAP.forEach(c => { o[c[0]] = v; }); return o; };
const califC = v => { const o = {}; COMP_COND.forEach(c => { o[c[0]] = v; }); return o; };
const base = { equipoId: 'EQ-0001', tipo: 'Evaluación', fecha: '2026-12-04', hora: '08:05', tecnico: 'Ana',
  evap: calif(4), cond: califC(3),
  fotos: { condensadora: [idA], manejadora: [idB], serpentines: [idA] } };

const ok = validarEvento_(base);
assert.strictEqual(ok.total, 9 * 4 + 8 * 3);
assert.strictEqual(ok.fecha, '04/12/2026');

assert.throws(() => validarEvento_(Object.assign({}, base, { evap: calif(4), cond: Object.assign(califC(3), { Contactor: 9 }) })), /calificar/);
assert.throws(() => validarEvento_(Object.assign({}, base, { fotos: { condensadora: [idA] } })), /Falta la foto/);
validarEvento_(Object.assign({}, base, { confirma: false }));   // ya no hay casilla de confirmación que bloquee el guardado
assert.throws(() => validarEvento_(Object.assign({}, base, { fecha: '04/12/2026' })), /Fecha/);
assert.throws(() => validarEvento_(Object.assign({}, base, { tipo: 'Otro' })), /Tipo/);
assert.throws(() => validarEvento_(Object.assign({}, base, { fotos: { condensadora: ['../x'], manejadora: [idB], serpentines: [idA] } })), /Foto no válida/);
assert.throws(() => validarEvento_({ tipo: 'Mejora o modificación', fecha: '2026-12-04', hora: '08:00', tecnico: 'Ana' }), /Describe/);
const m = validarEvento_({ tipo: 'Mejora o modificación', fecha: '2026-12-04', hora: '08:00', tecnico: 'Ana',
  descripcion: 'Nueva base', fotos: { actividad: [idA, idB] } });
assert.strictEqual(m.total, undefined, 'una mejora no lleva puntaje');
assert.strictEqual(m.fotos.actividad.length, 2);

const f = validarEquipo_({ zona: ' Incauca ', codigo: 'AA-09', marca: 'LG', modelo: 'M', capacidad: '1 TR',
  contrato: 'Servicios', refrigerante: 'R-22', ubicacion: 'Taller', criticidad: 'Alto' });
assert.throws(() => validarEquipo_({ zona: 'Incauca', codigo: 'AA-09', marca: 'LG', modelo: 'M', capacidad: '1 TR',
  refrigerante: 'R-22', ubicacion: 'Taller', criticidad: 'Alto' }), /Tipo de contrato/);

// Reglas de zona/contrato (nota de CONTEXTO #1)
const listas = LISTAS_INICIALES.map(r => ({ zona: r[0], contratos: r[1].split(',').map(x => x.trim()) }));
validarZonaContrato_(listas, 'Planta Nare', 'Producción');
validarZonaContrato_(listas, 'planta rio claro', 'servicios');           // sin importar mayúsculas ni tildes
validarZonaContrato_(listas, 'Suroccidente - cementos', 'Producción');
assert.throws(() => validarZonaContrato_(listas, 'Planta Nare', 'Servicios'), /no está permitido/);
assert.throws(() => validarZonaContrato_(listas, 'Concretos Centro', 'Producción'), /no está permitido/);
assert.throws(() => validarZonaContrato_(listas, 'Otra zona', 'Servicios'), /no está en la lista/);
validarZonaContrato_([], 'Cualquiera', 'Cualquiera');                     // lista vacía: sin restricción
assert.strictEqual(f.zona, 'Incauca');
assert.throws(() => validarEquipo_({ planta: 'X' }), /Faltan datos/);
assert.throws(() => validarEquipo_(Object.assign({}, f, { criticidad: 'Extremo' })), /Criticidad/);
// ID del equipo: ARG-<zona>-<contrato>-<código> (CONTEXTO #2)
const ab = ABREV_INICIALES.map(r => ({ tipo: r[0], nombre: r[1], abrev: r[2] }));
assert.strictEqual(generarIdEquipo_(ab, 'Planta Río Claro', 'Servicios', '001'), 'ARG-RC-SER-001');
assert.strictEqual(generarIdEquipo_(ab, 'Planta Nare', 'Producción', '12'), 'ARG-PN-PR-012', 'números cortos se completan a 3 cifras');
assert.strictEqual(generarIdEquipo_(ab, 'suroccidente - concretos', 'servicios', 'aa 7'), 'ARG-SC-SER-AA7');
assert.strictEqual(generarIdEquipo_(ab, 'Suroccidente - cementos', 'Producción', '5'), 'ARG-SCEM-PR-005');
assert.strictEqual(generarIdEquipo_(ab, 'Concretos Centro', 'Servicios', '1234'), 'ARG-CC-SER-1234');
assert.throws(() => generarIdEquipo_(ab, 'Zona nueva', 'Servicios', '001'), /abreviatura de zona/);
assert.throws(() => generarIdEquipo_(ab, 'Planta Nare', 'Otro', '001'), /abreviatura de contrato/);
assert.throws(() => generarIdEquipo_(ab, 'Planta Nare', 'Producción', '0/1'), /letras, números y guiones/);
assert.throws(() => generarIdEquipo_(ab, 'Planta Nare', 'Producción', ''), /letras, números y guiones/);
// Planta según la zona (CONTEXTO #3)
const gr = agruparPlantas_(PLANTAS_INICIALES.map(r => ({ zona: r[0], planta: r[1] })));
const g = z => gr.find(x => x.zona === z).plantas;
assert.strictEqual(gr.length, 4, 'Nare y Río Claro no tienen lista');
assert.strictEqual(g('Concretos Noroccidente').length, 19);
assert.strictEqual(g('Concretos Centro').length, 18);
assert.strictEqual(g('Suroccidente - concretos').length, 9);
assert.deepStrictEqual(g('Suroccidente - cementos'), ['Yumbo fabrica', 'Planta Calera']);
assert.strictEqual(validarPlanta_(gr, 'Concretos Centro', 'planta concretos tunja'), 'PLANTA CONCRETOS TUNJA', 'devuelve el texto de la lista');
assert.throws(() => validarPlanta_(gr, 'Concretos Centro', ''), /Elige la planta/);
assert.throws(() => validarPlanta_(gr, 'Concretos Centro', 'PLANTA CONCRETOS BELLO'), /no pertenece/, 'Bello es de Noroccidente');
assert.strictEqual(validarPlanta_(gr, 'Planta Nare', ''), '', 'Nare no pide planta');
assert.strictEqual(validarPlanta_(gr, 'Planta Río Claro', 'x'), '');
// los duplicados del archivo original se eliminan
const dup = agruparPlantas_([{ zona: 'Z', planta: 'CDM' }, { zona: 'Z', planta: 'cdm' }, { zona: 'Z', planta: 'Otra' }]);
assert.deepStrictEqual(dup[0].plantas, ['CDM', 'Otra']);
// Corrección de abreviaturas: solo se detecta el error inicial exacto (cementos=SC y concretos=CEMCA)
assert.strictEqual(abrevAntiguas_([{ tipo: 'Zona', nombre: 'Suroccidente - cementos', abrev: 'SC' }, { tipo: 'Zona', nombre: 'Suroccidente - concretos', abrev: 'CEMCA' }]), true);
assert.strictEqual(abrevAntiguas_(ab), false, 'las abreviaturas nuevas no se tocan');
assert.strictEqual(abrevAntiguas_([{ tipo: 'Zona', nombre: 'Suroccidente - cementos', abrev: 'XX' }, { tipo: 'Zona', nombre: 'Suroccidente - concretos', abrev: 'CEMCA' }]), false, 'si el usuario ya la editó, no se pisa');
console.log('OK validaciones de App.gs');
