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
assert.equal(apiMessage([{loc:['body','nombre'],type:'missing',msg:'Field required'}]),'Nombre: Completa este campo.');
assert.equal(apiMessage([{loc:['body','codigo'],type:'other',msg:'Unexpected value'}]),'Código: Revisa este campo.');
assert.equal(apiMessage([{loc:['body'],msg:'Value error, Revisa las fechas.'}]),'Revisa las fechas.');
assert.equal(formatFileSize(19/1024/1024),'19 B');
assert.equal(formatFileSize(0.5),'512 KB');
assert.equal(formatFileSize(2),'2 MB');
assert.equal(apiProblem(new ApiError(403,'Forbidden')).retry,false);
assert.equal(apiProblem(new ApiError(null,'Offline')).retry,true);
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

const prefs = load('lib/profile-preferences.ts');
assert.equal(prefs.profilePrefsKey(42), 'unt_profile_prefs_v1:42');
assert.equal(prefs.validateAvatarFile({ type: 'image/png', size: 1024 }).ok, true);
assert.equal(prefs.validateAvatarFile({ type: 'image/jpeg', size: prefs.MAX_AVATAR_BYTES }).ok, true);
assert.equal(prefs.validateAvatarFile({ type: 'image/svg+xml', size: 512 }).ok, false);
assert.equal(prefs.validateAvatarFile({ type: 'image/png', size: prefs.MAX_AVATAR_BYTES + 1 }).ok, false);
assert.equal(prefs.validateAvatarFile({ type: 'image/png', size: 0 }).ok, false);
assert.equal(prefs.normalizeWebsiteInput('  https://www.unitru.edu.pe  '), 'www.unitru.edu.pe');
assert.equal(prefs.normalizeWebsiteInput('http://docentes.unitru.edu.pe'), 'docentes.unitru.edu.pe');
assert.equal(prefs.getAvatarInitials('Dr. Carlos Mendoza'), 'CM');
assert.equal(prefs.getAvatarInitials('Dra. Ana'), 'A');
assert.equal(prefs.getAvatarInitials(''), 'U');
const parsedDefaults = prefs.parseProfilePreferences(null);
assert.equal(parsedDefaults.account.pais, 'pe');
assert.equal(parsedDefaults.notifications.observacionesDocumentales, true);
assert.equal(parsedDefaults.notifications.avisosCorreo, false);
const parsedCustom = prefs.parseProfilePreferences(
  JSON.stringify({
    account: { telefono: '+51 944 123 456', sitioWeb: 'https://unitru.edu.pe', avatarDataUrl: 'javascript:alert(1)' },
    notifications: { avisosCorreo: true },
  }),
);
assert.equal(parsedCustom.account.telefono, '+51 944 123 456');
assert.equal(parsedCustom.account.sitioWeb, 'unitru.edu.pe');
assert.equal(parsedCustom.account.avatarDataUrl, null);
assert.equal(parsedCustom.notifications.avisosCorreo, true);
assert.equal(parsedCustom.notifications.alertasSeguridad, true);

console.log('PASS valores: plazos, hora de Perú, errores legibles, vista previa y perfil');
