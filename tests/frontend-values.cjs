const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('../frontend/node_modules/typescript');

require.extensions['.ts'] = function compileTs(moduleRef, filename) {
  const compiled = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022},
  });
  moduleRef._compile(compiled.outputText, filename);
};

function load(relative) {
  const file = path.resolve(__dirname, '../frontend/src', relative);
  return require(file);
}

const {academicDeadline, validateSemester, formatAcademicDeadline, addMonthsIso, suggestSemesterName, plazoVigentePorHito} = load('lib/academic-dates.ts');
const {apiMessage} = load('lib/api-message.ts');
const {formatFileSize} = load('utils/format-file-size.ts');
const {ApiError, apiProblem} = load('lib/api-error.ts');
assert.equal(academicDeadline('2028-07-30','23:59'),'2028-07-31T04:59:00.000Z');
assert.equal(addMonthsIso('2026-12-03', 4), '2027-04-03');
assert.equal(addMonthsIso('2026-10-31', 4), '2027-02-28');
assert.equal(addMonthsIso('2027-10-31', 4), '2028-02-29');
assert.equal(suggestSemesterName('2027-04-01'), '2027-I');
assert.equal(suggestSemesterName('2026-12-03'), '2026-II');
const vig = plazoVigentePorHito(
  [{codigo:'inicio',fecha_limite:'2026-08-15T04:59:00Z'},{codigo:'cierre',fecha_limite:'2026-12-01T04:59:00Z'}],
  [
    {alcance:'curso_semestre',hito_codigo:'inicio',fecha_limite_nueva:'2026-08-25T04:59:00Z'},
    {alcance:'carpeta',hito_codigo:'cierre',fecha_limite_nueva:'2026-12-10T04:59:00Z'},
  ],
);
assert.equal(vig[0].fecha_limite, '2026-08-25T04:59:00Z');
assert.equal(vig[1].fecha_limite, '2026-12-01T04:59:00Z');
assert.throws(()=>validateSemester('2028-08-01','2028-07-30','2028-07-30'));
assert.throws(()=>validateSemester('2028-04-01','2028-07-30','2028-07-29'));
assert.ok(formatAcademicDeadline('2026-10-28T23:08:00Z').includes('6:08'));
assert.equal(apiMessage([{loc:['body','fecha_limite'],type:'timezone_aware',msg:'Input should have timezone info'}]),'Fecha límite: Indica una fecha con zona horaria.');
assert.equal(apiMessage([{loc:['body'],msg:'Value error, Revisa las fechas.'}]),'Revisa las fechas.');
assert.equal(formatFileSize(19/1024/1024),'19 B');
assert.equal(formatFileSize(0.5),'512 KB');
assert.equal(formatFileSize(2),'2 MB');
assert.equal(apiProblem(new ApiError(403,'Forbidden')).retry,false);
assert.equal(apiProblem(new ApiError(null,'Offline')).retry,true);
const {getTranslation} = load('lib/i18n/translations.ts');
assert.equal(getTranslation('es','docente.foldersCount',{count:1}),'1 carpeta');
assert.equal(getTranslation('en','revisor.results',{count:1}),'1 result');
assert.equal(getTranslation('es','modules.configuracion'),'Hitos y plazos');
assert.equal(getTranslation('en','modules.configuracion'),'Milestones and deadlines');
assert.equal(getTranslation('es','modules.formatos'),'Formatos');
assert.equal(getTranslation('en','modules.formatos'),'Format templates');
const api = load('lib/api.ts');
assert.equal(typeof api.tipoVistaPrevia, 'function');
assert.equal(api.tipoVistaPrevia('silabo.pdf'), 'pdf');
assert.equal(api.tipoVistaPrevia('SILABO.PDF'), 'pdf');
assert.equal(api.tipoVistaPrevia('evidencia.png'), 'image');
assert.equal(api.tipoVistaPrevia('foto.jpg'), 'image');
assert.equal(api.tipoVistaPrevia('captura.JPEG'), 'image');
assert.equal(api.tipoVistaPrevia('formato.docx'), null);
assert.equal(api.tipoVistaPrevia('registro.xlsx'), null);
assert.equal(api.tipoVistaPrevia('presentacion.pptx'), null);
assert.equal(api.tipoVistaPrevia('sin_extension'), null);
assert.equal(api.tipoVistaPrevia(''), null);
console.log('PASS valores: plazos, hora de Perú, errores legibles, traducciones y vista previa');
