// Prueba de la lógica de Dashboard.gs (procesar_) con una fila simulada.
// Uso: node tools/test_procesar.js
const fs = require('fs');
const path = require('path');
const assert = require('assert');

global.ContentService = {}; global.Utilities = {}; global.SpreadsheetApp = {};
global.DriveApp = {}; global.UrlFetchApp = {}; global.ScriptApp = {};
global.Logger = { log: console.log };

const codigo = fs.readFileSync(path.join(__dirname, '..', 'apps-script', 'Dashboard.gs'), 'utf8');
eval(codigo + ';global.procesar_ = procesar_;');

const enc = ['Marca temporal', 'Fecha', 'Hora', 'Planta', 'Contrato', 'Técnico', 'Refrigerante', 'Marca', 'Capacidad',
  'Modelo', 'Código', 'Serie', 'Ubicación', 'Criticidad del equipo',
  'Evaluación evaporadora [Estado de filtros]', 'Evaluación evaporadora [Serpentín]',
  'Evaluación condensadora [Compresor]', 'Evaluación condensadora [Contactor]',
  'Evaporadora - Corriente medida (A)', 'Evaporadora - Observaciones', 'Observaciones generales de la actividad',
  'Foto de la condensadora', 'Foto de la manejadora (evaporadora)', 'Foto de los serpentines'];
const id1 = '1AbCdEfGhIjKlMnOpQrStUvWxYz012345';
const id2 = 'ZZbCdEfGhIjKlMnOpQrStUvWxYz012345';
const fila = ['04/12/2026 8:10:00', '04/12/2026', '8:05:00', 'Incauca', 'C1', 'Ana', 'R-410A', 'LG', '24000', 'X1',
  'AA-01', 'S1', 'Taller', 'Alto', '5', '4', '2', '1', '7', 'filtro sucio', 'todo ok',
  'https://drive.google.com/open?id=' + id1, '',
  'https://drive.google.com/open?id=' + id1 + ', https://drive.google.com/open?id=' + id2];

const valores = [enc, fila.map((x, i) => (i === 0 ? new Date(2026, 11, 4, 8, 10) : x))];
const out = procesar_(valores, [enc, fila]);

assert.strictEqual(out.length, 1);
const r = out[0];
assert.strictEqual(r.puntaje, 12);
assert.strictEqual(r.componentesBajos, 2);
assert.ok(Math.abs(r.pct - 12 / 85) < 1e-9);
assert.strictEqual(r.evaporadora.length, 2);
assert.strictEqual(r.condensadora.length, 2);
assert.deepStrictEqual(r.fotos.map(f => f.etiqueta), ['condensadora', 'serpentines']);
assert.strictEqual(r.fotos[1].ids.length, 2);
console.log('OK: procesar_ calcula puntaje', r.puntaje, 'de', r.puntajeMax, '=>', (r.pct * 100).toFixed(1) + '%');
