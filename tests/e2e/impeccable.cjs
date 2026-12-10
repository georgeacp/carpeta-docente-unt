const assert = require('node:assert/strict');
const { chromium } = require('../../frontend/node_modules/playwright');
const base = process.env.UI_QA_FRONTEND || 'http://localhost:3000';
assert.equal(new URL(base).port, '3000');
const user = { id: 99101, nombre: 'QA Perfil Ficticio', email: 'qa-perfil@unitru.edu.pe', rol: 'docente', escuela: 'Escuela QA', categoria: 'Categoría QA' };
async function seed(context, usuario = user) {
  await context.addInitScript((u) => {
    localStorage.setItem('unt_jwt_token', 'qa-token');
    localStorage.setItem('unt_user', JSON.stringify({...u, nombre: 'Dato anterior'}));
  }, usuario);
}
async function profile(browser) {
  for (const rol of ['docente', 'revisor', 'admin']) {
    const context = await browser.newContext();
    await seed(context, {...user, rol});
    let fail = true;
    await context.route('**/api/auth/me', r => r.fulfill({status: fail ? 500 : 200, json: fail ? {detail:'QA error'} : {...user, rol}}));
    const page = await context.newPage(); page.setDefaultTimeout(60000); page.setDefaultNavigationTimeout(120000);
    await page.goto(`${base}/profile/account`);
    await page.getByRole('alert').filter({hasText:'No se pudo consultar'}).waitFor();
    fail = false;
    await page.getByRole('button', {name:'Volver a intentar',exact:true}).click();
    await page.getByText(user.email, {exact:true}).waitFor();
    const accountRegion = page.getByRole('region', {name:'Perfil institucional'});
    await accountRegion.getByText(user.escuela, {exact:true}).waitFor();
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('unt_user')).nombre), user.nombre);

    const phoneInput = accountRegion.getByLabel('Teléfono', {exact:true});
    await phoneInput.fill('+51 944 000 111');
    await accountRegion.getByRole('button', {name:'Cancelar',exact:true}).click();
    assert.equal(await phoneInput.inputValue(), '');

    await phoneInput.fill('+51 944 000 222');
    await accountRegion.getByLabel('Sitio web', {exact:true}).fill('https://www.unitru.edu.pe');
    await accountRegion.getByRole('button', {name:'Guardar cambios',exact:true}).click();
    await page.reload();
    await page.getByText(user.email, {exact:true}).waitFor();
    assert.equal(await accountRegion.getByLabel('Teléfono', {exact:true}).inputValue(), '+51 944 000 222');
    assert.equal(await accountRegion.getByLabel('Sitio web', {exact:true}).inputValue(), 'www.unitru.edu.pe');
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('unt_user')).nombre), user.nombre);

    const profileNav = page.getByRole('navigation', {name:'Secciones del perfil'});
    await profileNav.getByRole('link', {name:/Notificaciones/}).click();
    await page.waitForURL('**/profile/notification');
    await page.getByRole('heading', {name:'Notificaciones',exact:true}).waitFor();
    const mailSwitch = page.getByRole('checkbox', {name:'Avisos por correo institucional',exact:true});
    assert.equal(await mailSwitch.isChecked(), false);
    await mailSwitch.click({force:true});
    assert.equal(await mailSwitch.isChecked(), true);
    await page.reload();
    await page.getByRole('heading', {name:'Notificaciones',exact:true}).waitFor();
    assert.equal(await page.getByRole('checkbox', {name:'Avisos por correo institucional',exact:true}).isChecked(), true);

    await page.getByRole('navigation', {name:'Secciones del perfil'})
      .getByRole('link', {name:/Seguridad/}).click();
    await page.waitForURL('**/profile/security');
    await page.getByRole('heading', {name:'Seguridad',exact:true}).waitFor();

    await context.route('**/api/auth/logout', r => r.fulfill({status: 500, json: {detail:'QA logout error'}}));
    await page.getByRole('button', {name:'Administrar',exact:true}).click();
    const sessionsDialog = page.getByRole('dialog', {name:'Sesiones activas',exact:true});
    await sessionsDialog.waitFor();
    await sessionsDialog.getByRole('button', {name:'Cerrar sesión en todos los dispositivos',exact:true}).click();
    await sessionsDialog.getByRole('alert').filter({hasText:'QA logout error'}).waitFor();
    assert.equal(await page.evaluate(() => localStorage.getItem('unt_jwt_token')), 'qa-token');
    await sessionsDialog.getByRole('button', {name:'Cerrar',exact:true}).last().click();
    await sessionsDialog.waitFor({state:'hidden'});

    await context.route('**/api/auth/cambiar-contrasena', async r => {
      // Clear the session after the request starts and before the client receives its response.
      await page.evaluate(() => localStorage.removeItem('unt_jwt_token'));
      await r.fulfill({status: 200, json: {access_token: 'replaced-token', usuario: {...user, rol}, mensaje: 'OK'}});
    });
    await page.getByRole('button', {name:'Cambiar',exact:true}).click();
    const pwdDialog = page.getByRole('dialog', {name:'Cambiar contraseña',exact:true});
    await pwdDialog.waitFor();
    await pwdDialog.getByLabel('Contraseña actual', {exact:true}).fill('clave-anterior-1234');
    await pwdDialog.getByLabel('Nueva contraseña (mínimo 12 caracteres)', {exact:true}).fill('clave-nueva-12345');
    await pwdDialog.getByLabel('Confirmar nueva contraseña', {exact:true}).fill('clave-nueva-12345');
    await pwdDialog.getByRole('button', {name:'Actualizar contraseña',exact:true}).click();
    await pwdDialog.waitFor({state:'hidden'});
    await page.getByText('Contraseña actualizada. Las demás sesiones han sido revocadas.', {exact:true}).waitFor();
    assert.equal(await page.evaluate(() => localStorage.getItem('unt_jwt_token')), null);

    await page.evaluate(() => localStorage.setItem('unt_jwt_token', 'qa-token'));
    await context.unroute('**/api/auth/logout');
    await context.route('**/api/auth/logout', r => r.fulfill({status: 200, json: {ok: true}}));
    await page.goto(`${base}/profile/account`);
    await page.getByRole('button', {name:'Cerrar sesión',exact:true}).click();
    await page.waitForURL('**/login');
    assert.equal(await page.evaluate(() => localStorage.getItem('unt_jwt_token')), null);
    await context.close();
  }
}

const catalogo = {
  usuarios: [{...user, rol:'docente'}],
  cursos: [{id:99102,codigo:'QA-01',nombre:'Curso ficticio QA',ciclo:1,escuela:'Escuela QA'}],
  semestres: [{id:99103,nombre:'QA-I',inicio:'2027-04-01',fin:'2027-07-30',fecha_limite:'2027-07-31T04:59:00Z',activo:true}],
  plantillas: [], asignaciones: [],
};

async function assignmentPending(browser) {
  const context = await browser.newContext({
    viewport: {width: 360, height: 800}, colorScheme: 'dark', reducedMotion: 'reduce',
  });
  const admin = {...user, rol: 'admin'};
  await seed(context, admin);
  await context.route('**/api/auth/me', route => route.fulfill({json: admin}));
  await context.route('**/api/admin/catalogo', route => route.fulfill({json: catalogo}));
  let releaseResponse;
  let requests = 0;
  let response = new Promise(resolve => { releaseResponse = resolve; });
  await context.route('**/api/admin/asignaciones', async route => {
    requests++;
    await route.fulfill(await response);
  });

  try {
    const page = await context.newPage();
    await page.goto(base + '/admin/asignaciones');
    await page.getByRole('button', {name: 'Nueva asignación', exact: true}).click();
    const dialog = page.getByRole('dialog', {name: 'Nueva asignación', exact: true});
    const section = dialog.getByLabel('Sección', {exact: true});
    const submit = dialog.getByRole('button', {name: 'Asignar y generar carpeta', exact: true});
    await section.fill('QA');
    const initialWidth = (await submit.boundingBox()).width;
    const sent = page.waitForRequest(request => request.url().endsWith('/api/admin/asignaciones'));
    await submit.click();
    const pending = dialog.getByRole('button', {name: 'Creando carpeta…', exact: true});
    await pending.waitFor();
    assert(await pending.isDisabled());
    assert(await pending.evaluate(button => button === document.activeElement));
    assert.equal((await pending.boundingBox()).width, initialWidth);
    assert.equal(await pending.locator('[aria-hidden="true"]').evaluate(icon => getComputedStyle(icon).animationName), 'none');
    const status = dialog.getByRole('status');
    assert.equal(await status.textContent(), 'Creando carpeta…');
    assert.equal(await dialog.locator('#asignacion-feedback').textContent(), '');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Escape');
    assert(await dialog.isVisible());
    await sent;
    releaseResponse({status: 400, json: {detail: 'QA asignación ya registrada'}});
    await dialog.getByRole('alert').filter({hasText: 'QA asignación ya registrada'}).waitFor();
    assert.equal(requests, 1);
    assert(await submit.isEnabled());
    assert.equal(await section.inputValue(), 'QA');
    assert.equal(await status.textContent(), '');

    response = new Promise(resolve => { releaseResponse = resolve; });
    await section.focus();
    const resent = page.waitForRequest(request => request.url().endsWith('/api/admin/asignaciones'));
    await section.press('Enter');
    await resent;
    await pending.waitFor();
    assert.equal(await status.textContent(), 'Creando carpeta…');
    assert(await pending.isDisabled());
    releaseResponse({status: 400, json: {detail: 'QA asignación ya registrada'}});
    await dialog.getByRole('alert').filter({hasText: 'QA asignación ya registrada'}).waitFor();
    assert.equal(await status.textContent(), '');
    assert.equal(requests, 2);
  } finally {
    releaseResponse({status: 400, json: {detail: 'QA asignación ya registrada'}});
    await context.close();
  }
}

async function adminForms(browser) {
  const context = await browser.newContext(); await seed(context,{...user,rol:'admin'});
  const catalog = structuredClone(catalogo);
  await context.route('**/api/admin/catalogo', r => r.fulfill({json:catalog}));
  let requests = 0, fail = true;
  await context.route('**/api/admin/cursos', async r => {
    requests++;
    await new Promise(resolve => setTimeout(resolve, 400));
    if (fail) {
      await r.fulfill({status:400,json:{detail:'QA código ya registrado'}});
      return;
    }
    const course = {id:99104,...r.request().postDataJSON()};
    catalog.cursos.push(course);
    await r.fulfill({json:course});
  });
  const page = await context.newPage(); page.setDefaultTimeout(60000); page.setDefaultNavigationTimeout(120000);
  const sections = {
    asignaciones:'Nueva asignación',
    usuarios:'Nuevo usuario',
    semestres:'Nuevo semestre',
  };
  for (const [name, label] of Object.entries(sections)) {
    const listUrl = base + '/admin/' + name;
    await page.goto(listUrl);
    const create = page.getByRole('button',{name:label,exact:true});
    await create.waitFor();
    assert.equal(await page.locator('main form').count(),0);
    await create.click();
    const createDialog = page.getByRole('dialog',{name:label,exact:true});
    await createDialog.waitFor();
    assert.equal(page.url(),listUrl);
    const unlabeled = await createDialog.locator('input, select, textarea').evaluateAll(fields => fields.filter(f => !f.labels?.length).length);
    assert.equal(unlabeled,0,`Etiquetas: ${name}`);
    await createDialog.getByRole('button',{name:'Cancelar',exact:true}).click();
    await createDialog.waitFor({state:'hidden'});
    assert.equal(page.url(),listUrl);
    assert(await create.evaluate(el => el === document.activeElement));
  }
  await page.goto(`${base}/admin/cursos`);
  const createCourse = page.getByRole('button',{name:'Nuevo curso',exact:true});
  const dialog = page.getByRole('dialog',{name:'Nuevo curso',exact:true});
  await createCourse.waitFor();
  assert.equal(await page.locator('main form').count(),0);
  await createCourse.focus();
  await page.keyboard.press('Enter');
  await dialog.waitFor();
  await page.keyboard.press('Escape');
  await dialog.waitFor({state:'hidden'});
  assert(await createCourse.evaluate(el => el === document.activeElement));
  await createCourse.click();
  await page.getByLabel(/^Código/).fill('QA-TEST');
  await page.getByLabel('Nombre de la asignatura', {exact:true}).fill('Curso ficticio de prueba');
  await page.locator('#curso').evaluate(form => {form.requestSubmit();form.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));});
  await page.locator('#curso').getByRole('alert').filter({hasText:'QA código ya registrado'}).waitFor();
  assert.equal(requests,1); assert.equal(await page.getByLabel(/^Código/).inputValue(),'QA-TEST');
  await page.getByLabel(/^Código/).click();
  await page.locator('label[for="admin-curCodigo"]').click();
  assert.equal(await page.locator('#admin-curCodigo').evaluate(el => el === document.activeElement),true);
  fail=false;
  await page.getByRole('button',{name:'Guardar curso',exact:true}).click();
  await dialog.waitFor({state:'hidden'});
  await page.getByRole('cell',{name:'QA-TEST',exact:true}).waitFor();
  assert.equal(requests,2);
  await createCourse.click();
  assert.equal(await page.getByLabel(/^Código/).inputValue(),'');

  await context.route('**/api/formatos/items-documentales', r => r.fulfill({json:{
    semestre_id:null, semestres:[], items:[],
  }}));
  await page.goto(base + '/admin/plantillas/nuevo');
  await page.waitForURL('**/admin/plantillas');
  await page.getByRole('heading',{name:'Ítems documentales',exact:true}).waitFor();
  await context.close();
}


async function semesterDeadline(browser) {
  const context = await browser.newContext({timezoneId:'Asia/Tokyo'}); await seed(context,{...user,rol:'admin'});
  await context.route('**/api/admin/catalogo',r => r.fulfill({json:catalogo}));
  let saved;
  await context.route('**/api/admin/semestres',async r => {saved = r.request().postDataJSON();await r.fulfill({json:{id:99105}});});
  const page = await context.newPage();page.setDefaultNavigationTimeout(120000);
  await page.goto(`${base}/admin`);
  await page.goto(`${base}/admin/semestres`);
  await page.getByRole('button',{name:'Nuevo semestre',exact:true}).click();
  await page.getByLabel('Fecha de inicio',{exact:true}).fill('2028-04-01');
  assert.equal(await page.getByLabel('Fecha de término',{exact:true}).inputValue(),'2028-08-01');
  await page.getByLabel('Fecha de término',{exact:true}).fill('2028-07-30');
  assert.equal(await page.getByLabel('Fecha límite de cierre (hora de Perú)',{exact:true}).inputValue(),'2028-07-30');
  await page.getByLabel('Hora límite (hora de Perú)',{exact:true}).fill('22:30');
  await page.getByRole('button',{name:'Crear y activar semestre',exact:true}).click();
  await page.getByRole('dialog',{name:'Nuevo semestre',exact:true}).waitFor({state:'hidden'});
  assert.ok(page.url().endsWith('/admin/semestres'));
  assert.equal(saved.fecha_limite,'2028-07-31T03:30:00.000Z');
  await context.close();
}


const folder = require('./fixtures/folder.json');
async function recovery(browser) {
  for (const role of ['docente','revisor']) {
    const context = await browser.newContext();await seed(context,{...user,rol:role});
    await context.route('**/api/formatos', r => r.fulfill({json:[]}));
    let code=500;
    await context.route('**/api/carpetas/*',r => code === 0 ? r.abort('failed') : r.fulfill({status:code,json:code===200?folder:{detail:'QA fallo'}}));
    await context.route('**/api/carpetas/mis-carpetas', r => r.fulfill({json:[]}));
    await context.route('**/api/revision/carpetas*', r => r.fulfill({json:{carpetas:[]}}));
    const page=await context.newPage();page.setDefaultNavigationTimeout(120000);
    const now = new Date();
    await page.clock.setFixedTime(now);
    for (const [status,title] of [[401,'Tu sesión ha caducado'],[403,'No tienes acceso'],[404,'No se encontró el recurso'],[500,'No se pudo cargar la información'],[0,'No se pudo cargar la información']]) {
      code=status;await page.goto(`${base}/${role}/carpeta/1`);
      await page.getByRole('alert').getByText(title,{exact:true}).waitFor();
      assert.equal(await page.getByRole('button',{name:'Volver a intentar',exact:true}).count(),status===500||status===0?1:0);
    }
    code=200;await page.getByRole('button',{name:'Volver a intentar',exact:true}).click();
    await page.getByRole('button',{name:/^Ver historial/}).waitFor();
    assert.equal(await page.getByRole('button',{name:'Actualizar carpeta'}).count(),0);
    await page.clock.setFixedTime(new Date(now.getTime() + 31000));
    await page.getByRole('navigation',{name:'Ruta de navegación'})
      .getByRole('link',{name:role === 'docente' ? 'Mis carpetas' : 'Entregas pendientes',exact:true}).click();
    await page.waitForURL(`**/${role}`);
    code=500;
    await page.goBack();
    await page.getByText('Se muestran los últimos datos disponibles; no se pudieron actualizar.',{exact:true}).waitFor();
    assert.ok(await page.getByText(folder.curso.nombre,{exact:false}).count());
    code=200;await page.getByRole('button',{name:'Volver a intentar',exact:true}).click();
    await page.getByRole('alert').filter({hasText:'No se pudo cargar la información'}).waitFor({state:'detached'});
    await context.close();
  }
  const context=await browser.newContext();await seed(context,{...user,rol:'admin'});
  let code=500;
  await context.route('**/api/admin/catalogo',r=>r.fulfill({status:code,json:code===200?catalogo:{detail:'QA catálogo'}}));
  const page=await context.newPage();await page.goto(`${base}/admin/asignaciones`);
  await page.getByRole('alert').getByText('No se pudo cargar la información',{exact:true}).waitFor();
  assert.equal(await page.locator('form').count(),0);
  code=200;await page.getByRole('button',{name:'Volver a intentar',exact:true}).click();
  await page.getByRole('button',{name:'Nueva asignación',exact:true}).waitFor();
  await context.close();
}


async function reviewProgress(browser) {
  const context=await browser.newContext(); await seed(context,{...user,rol:'revisor'});
  const data=structuredClone(folder); const delivery=data.ciclo.entregas[0];
  await context.route('**/api/carpetas/*',r=>r.fulfill({json:data}));
  let fail=true;
  await context.route('**/api/revision/entregas/*/documentos/*',r=>{
    if(fail) return r.fulfill({status:500,json:{detail:'QA evaluación fallida'}});
    const id=Number(r.request().url().split('/').pop());
    Object.assign(delivery.detalles.find(d=>d.id===id),r.request().postDataJSON());
    return r.fulfill({json:data});
  });
  const page=await context.newPage();page.setDefaultNavigationTimeout(120000);
  await page.goto(`${base}/revisor/carpeta/1`);
  const count=delivery.detalles.length;
  const progress=n=>page.getByRole('status').filter({hasText:`${n}/${count} documentos evaluados`});
  await progress(0).waitFor();
  await page.getByRole('button',{name:'Siguiente pendiente',exact:true}).click();
  await page.waitForFunction(id => document.activeElement?.id === `review-document-${id}`, delivery.detalles[1].id);
  await page.getByRole('navigation',{name:'Documentos de la entrega'}).getByRole('button').first().click();
  const first=page.getByRole('region',{name:delivery.detalles[0].titulo,exact:true});
  assert.equal(await first.getByRole('button',{name:'Guardar observación',exact:true}).isDisabled(),true);
  await first.getByRole('textbox').fill('QA observación fundamentada');
  await first.getByRole('button',{name:'Guardar observación',exact:true}).click();
  await page.getByText('QA evaluación fallida',{exact:true}).first().waitFor();
  await progress(0).waitFor();
  fail=false;
  await first.getByRole('button',{name:'Guardar observación',exact:true}).click();
  await progress(1).waitFor();
  for(let i=1;i<count;i++) {
    await page.getByRole('navigation',{name:'Documentos de la entrega'}).getByRole('button').nth(i).click();
    const item=page.getByRole('region',{name:delivery.detalles[i].titulo,exact:true});
    await item.getByRole('button',{name:'Marcar conforme',exact:true}).click();
    await progress(i+1).waitFor();
  }
  assert.equal(await page.getByRole('button',{name:'Concluir dictamen de la entrega',exact:true}).isEnabled(),true);
  assert.equal(await page.getByRole('button',{name:'Siguiente pendiente',exact:true}).isDisabled(),true);
  await context.close();
}


async function reviewWorkspace(browser) {
  const context=await browser.newContext();await seed(context,{...user,rol:'revisor'});
  const data=structuredClone(folder);data.ciclo.entregas[0].detalles.forEach(d=>{d.dictamen='aprobado';d.comentario=null;});
  await context.route('**/api/carpetas/*',r=>r.fulfill({json:data}));
  const page=await context.newPage();page.setDefaultNavigationTimeout(120000);
  await page.goto(`${base}/profile/account`);
  await page.goto(`${base}/revisor/carpeta/1`);
  const index=page.getByRole('navigation',{name:'Documentos de la entrega'});
  await index.waitFor();
  await page.evaluate(() => window.history.pushState(window.history.state, '', '?qa-history=1'));
  await page.getByRole('textbox',{name:'Comentario de evaluación (obligatorio para observar)',exact:true}).fill('QA borrador no guardado');
  assert.equal(await page.locator('textarea').count(),1);
  assert.equal(await page.getByRole('button',{name:'Concluir dictamen de la entrega',exact:true}).isDisabled(),true);
  await index.getByRole('button').nth(1).click();
  await page.getByRole('textbox',{name:'Comentario de evaluación (obligatorio para observar)',exact:true}).fill('QA segundo borrador');
  await index.getByRole('button').first().click();
  assert.equal(await page.locator('textarea').inputValue(),'QA borrador no guardado');
  await page.getByRole('button',{name:'Biblioteca e historial',exact:true}).click();
  await page.getByRole('dialog',{name:'Comentarios sin guardar'}).waitFor();
  await page.getByRole('button',{name:'Permanecer',exact:true}).click();
  assert.equal(await page.locator('textarea').inputValue(),'QA borrador no guardado');
  let unload=false;
  page.once('dialog',async dialog=>{unload=dialog.type()==='beforeunload';await dialog.dismiss();});
  await page.reload({timeout:4000}).catch(()=>{});
  assert.equal(unload,true,'Advertencia al recargar');
  await page.goBack({waitUntil:'commit'}).catch(()=>{});
  await page.getByRole('dialog',{name:'Comentarios sin guardar'}).waitFor();
  await page.getByRole('button',{name:'Permanecer',exact:true}).click();
  assert.ok(page.url().includes('/revisor/carpeta/1'));
  await page.getByRole('button',{name:'Biblioteca e historial',exact:true}).click();
  await page.getByRole('button',{name:'Descartar y continuar',exact:true}).click();
  assert.equal(await page.locator('textarea').count(),0);
  await page.getByRole('button',{name:'Entrega en revisión',exact:true}).click();
  assert.equal(await page.locator('textarea').inputValue(),'');
  await page.locator('textarea').fill('QA salir por enlace');
  await page.locator('a[href="/profile"]').first().click();
  await page.getByRole('dialog',{name:'Comentarios sin guardar'}).waitFor();
  await page.getByRole('button',{name:'Permanecer',exact:true}).click();
  assert.ok(page.url().includes('/revisor/carpeta/1'));
  await page.getByRole('button',{name:'Mi cuenta',exact:true}).click();
  await page.getByRole('menuitem',{name:'Cerrar sesión',exact:true}).click();
  await page.getByRole('dialog',{name:'Comentarios sin guardar'}).waitFor();
  await page.getByRole('button',{name:'Permanecer',exact:true}).click();
  assert.equal(await page.evaluate(()=>localStorage.getItem('unt_jwt_token')),'qa-token');
  await page.getByRole('button',{name:'Descartar comentarios sin guardar',exact:true}).click();
  assert.equal(await page.getByRole('button',{name:'Concluir dictamen de la entrega',exact:true}).isEnabled(),true);
  await context.close();
}

async function catalogCache(browser) {
  const context = await browser.newContext({viewport:{width:1440,height:900}});
  await seed(context, {...user,rol:'admin'});
  const page = await context.newPage();
  const initialTime = new Date();
  await page.clock.setFixedTime(initialTime);
  const nav = page.getByRole('navigation',{name:'Navegación principal'});
  const skeleton = page.locator('[data-loading-layout]');
  let reads = 0;
  let response;
  let finishRead;
  function holdRead() {
    response = new Promise(resolve => { finishRead = resolve; });
  }
  holdRead();
  await context.route('**/api/admin/catalogo', async route => {
    reads++;
    await route.fulfill(await response);
  });
  try {
    await page.goto(base + '/admin/cursos');
    await skeleton.waitFor();
    await nav.getByRole('link',{name:'Semestres',exact:true}).click();
    await page.waitForURL('**/admin/semestres');
    await skeleton.waitFor();
    assert.equal(reads,1);
    finishRead({json:catalogo});
    await page.getByRole('cell',{name:'QA-I',exact:true}).waitFor();
    await nav.getByRole('link',{name:'Cursos',exact:true}).click();
    await page.getByRole('cell',{name:'QA-01',exact:true}).waitFor();
    assert.equal(reads,1);
    assert.equal(await skeleton.count(),0);

    await page.clock.setFixedTime(new Date(initialTime.getTime()+61000));
    holdRead();
    await nav.getByRole('link',{name:'Semestres',exact:true}).click();
    await page.getByRole('cell',{name:'QA-I',exact:true}).waitFor();
    await page.waitForFunction(() => document.querySelector('[aria-current="page"]')?.textContent?.trim() === 'Semestres');
    assert.equal(await skeleton.count(),0);
    finishRead({json:{...catalogo,semestres:[{...catalogo.semestres[0],nombre:'QA-II'}]}});
    await page.getByRole('cell',{name:'QA-II',exact:true}).waitFor();
    assert.equal(reads,2);

    holdRead();
    await page.evaluate((account) => {
      localStorage.setItem('unt_user', JSON.stringify(account));
      localStorage.setItem('unt_jwt_token', 'qa-second-session');
      window.dispatchEvent(new StorageEvent('storage', {key:'unt_jwt_token', newValue:'qa-second-session'}));
    }, {...user,id:99109,rol:'admin'});
    await skeleton.waitFor();
    assert.equal(await page.getByRole('cell',{name:'QA-II',exact:true}).count(),0);
    finishRead({json:catalogo});
    await page.getByRole('cell',{name:'QA-I',exact:true}).waitFor();
    assert.equal(reads,3);

    await page.clock.setFixedTime(new Date(initialTime.getTime()+122000));
    holdRead();
    await nav.getByRole('link',{name:'Cursos',exact:true}).click();
    await page.getByRole('cell',{name:'QA-01',exact:true}).waitFor();
    finishRead({status:403,json:{detail:'Acceso no autorizado'}});
    await page.locator('main').getByRole('alert').waitFor();
    await page.getByRole('cell',{name:'QA-01',exact:true}).waitFor({state:'hidden'});
    assert.equal(reads,4);
  } finally {
    finishRead({json:catalogo});
    await context.close();
  }
}

async function publicAuth(browser) {
  for (const rol of ['admin', 'docente', 'revisor']) {
    const context = await browser.newContext();
    try {
      await seed(context, {...user, rol});
      await context.route('**/api/**', route => route.fulfill({status: 404, json: {detail: 'Ruta QA no configurada'}}));
      await context.route('**/api/auth/me', route => route.fulfill({json: {...user, rol}}));
      const page = await context.newPage();
      for (const ruta of ['/login', '/recuperar-contrasena']) {
        await page.goto(base + ruta);
        await page.waitForURL(base + '/' + rol);
        assert.equal(await page.getByLabel('Correo institucional', {exact: true}).count(), 0);
        assert.equal(await page.evaluate(() => localStorage.getItem('unt_jwt_token')), 'qa-token');
      }
    } finally {
      await context.close();
    }
  }

  const context = await browser.newContext({viewport: {width: 360, height: 800}});
  try {
    await seed(context, {...user, rol: 'admin'});
    const solicitudes = [];
    await context.route('**/api/**', route => {
      solicitudes.push(route.request().method());
      return route.fulfill({status: 401, json: {detail: 'Sesión expirada'}});
    });
    const page = await context.newPage();
    await page.goto(base + '/login');
    await page.getByRole('heading', {name: 'Acceder a su carpeta'}).waitFor();
    assert.equal(await page.evaluate(() => localStorage.getItem('unt_jwt_token')), null);
    await page.getByRole('link', {name: '¿Olvidó su contraseña?'}).click();
    await page.waitForURL(base + '/recuperar-contrasena');
    const correo = page.getByLabel('Correo institucional', {exact: true});
    const enviar = page.getByRole('button', {name: 'Simular solicitud de recuperación'});
    await page.getByText('Ingrese su correo institucional para simular una solicitud de recuperación. No se enviará ningún correo.').waitFor();
    await correo.fill('qa-recuperacion@example.test');
    await enviar.click();
    await page.getByRole('alert').filter({hasText: '@unitru.edu.pe'}).waitFor();
    await correo.fill('qa-recuperacion@unitru.edu.pe');
    await correo.press('Enter');
    await page.getByRole('status').filter({hasText: 'Simulación completada'}).waitFor();
    assert.match(await page.getByRole('status').textContent(), /no se enviará ningún correo/i);
    assert.deepEqual(solicitudes, ['GET']);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.getByRole('link', {name: 'Volver a iniciar sesión'}).click();
    await page.waitForURL(base + '/login');
    await page.getByRole('heading', {name: 'Acceder a su carpeta'}).waitFor();
    await context.route('**/api/auth/login', route => route.fulfill({json: {
      access_token: 'qa-nueva-sesion', usuario: {...user, rol: 'admin'},
    }}));
    await context.route('**/api/auth/me', route => route.fulfill({json: {...user, rol: 'admin'}}));
    await page.getByLabel('Correo institucional', {exact: true}).fill(user.email);
    await page.getByLabel('Contraseña', {exact: true}).fill('clave-ficticia-qa');
    await page.getByRole('button', {name: 'Iniciar sesión', exact: true}).click();
    await page.waitForURL(base + '/admin');
  } finally {
    await context.close();
  }
}

async function main() {
  const browser = await chromium.launch({channel:'chrome',headless:true});
  try {
    if (!process.argv[2] || process.argv[2] === 'auth') { await publicAuth(browser); console.log('PASS acceso público: redirección por rol, sesión expirada y formulario de recuperación'); }
    if (!process.argv[2] || process.argv[2] === 'cache') { await catalogCache(browser); console.log('PASS caché: skeleton, petición en curso compartida, vigencia, actualización de fondo y pérdida de permisos'); }
    if (!process.argv[2] || process.argv[2] === 'recovery') { await recovery(browser); console.log('PASS recuperación: red, 401/403/404/500, datos previos y catálogo'); }
    if (!process.argv[2] || process.argv[2] === 'review') { await reviewProgress(browser); console.log('PASS revisión: avance persistido, siguiente pendiente y bloqueo de dictamen'); }
    if (!process.argv[2] || process.argv[2] === 'workspace') { await reviewWorkspace(browser); console.log('PASS espacio de revisión: borradores, panel único, cambios de área, enlaces, Atrás y recarga'); }
    if (!process.argv[2] || process.argv[2] === 'profile') { await profile(browser); console.log('PASS perfil: roles, recuperación, rutas antiguas y cierre de sesión'); }
    if (!process.argv[2] || process.argv[2] === 'semester') { await semesterDeadline(browser); console.log('PASS semestre: año nuevo, zona de navegador independiente y UTC correcto'); }
    if (!process.argv[2] || process.argv[2] === 'admin') { await adminForms(browser); console.log('PASS administración: etiquetas, bloqueo de envío, error y reintento'); }
    if (!process.argv[2] || process.argv[2] === 'pending') { await assignmentPending(browser); console.log('PASS asignación: espera en el botón, bloqueo de reenvío y recuperación tras error'); }
  }
  finally { await browser.close(); }
}
if (require.main === module) main().catch(e => {console.error(e);process.exitCode=1;});
module.exports = {base,user,seed,profile,catalogo,adminForms,folder};

