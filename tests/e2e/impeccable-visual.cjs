const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require('../../frontend/node_modules/playwright');
const {base,user,seed,catalogo,folder} = require('./impeccable.cjs');
async function main() {
  const output=process.env.UI_QA_ARTIFACTS || path.resolve('.impeccable/review/final');
  await fs.mkdir(output,{recursive:true});
  const browser=await chromium.launch({channel:'chrome',headless:true});
  const errors=[];
  try {
    for(const role of ['docente','revisor','admin']) {
      const context=await browser.newContext({viewport:{width:1440,height:1000}});await seed(context,{...user,rol:role});
      const data=structuredClone(folder);
      data.curso.nombre='Curso ficticio con nombre extenso de ingeniería y documentación académica';
      await context.route('**/api/auth/me',r=>r.fulfill({json:{...user,rol:role,nombre:'QA Nombre institucional extenso para comprobar adaptación de contenidos'}}));
      await context.route('**/api/admin/catalogo',r=>r.fulfill({json:catalogo}));
      await context.route('**/api/carpetas/*',r=>r.fulfill({json:data}));
      await context.route('**/api/formatos',r=>r.fulfill({json:[]}));
      const page=await context.newPage();page.setDefaultNavigationTimeout(120000);page.on('pageerror',e=>errors.push(e.message));
      const createLabels = {
        '/admin/cursos':'Nuevo curso',
        '/admin/asignaciones':'Nueva asignación',
        '/admin/semestres':'Nuevo semestre',
        '/admin/usuarios':'Nuevo usuario',
      };
      const routes = role === 'admin'
        ? ['/admin/cursos', '/admin/asignaciones', '/admin/semestres', '/admin/usuarios', '/profile/account']
        : [`/${role}/carpeta/1`, '/profile/account'];
      for(const route of routes) {
        await page.goto(base+route);
        const captureName = route.split('/').filter(Boolean).join('-');
        const createLabel = createLabels[route];
        if(route.includes('profile')) await page.getByText(user.email,{exact:true}).waitFor();
        else if(createLabel) await page.getByRole('button',{name:createLabel,exact:true}).waitFor();
        else await page.getByRole('button',{name:'Actualizar carpeta',exact:true}).waitFor();
        for(const width of [360,768,1440]) {
          await page.setViewportSize({width,height:width === 360 ? 640 : 1000});
          assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,`Overflow ${route} ${width}`);
          await page.screenshot({path:path.join(output,`${role}-${captureName}-${width}.png`),fullPage:true});
          await page.locator('main').evaluate(el=>el.scrollTop=el.scrollHeight);
          await page.screenshot({path:path.join(output,`${role}-${captureName}-${width}-lower.png`),fullPage:true});
          await page.locator('main').evaluate(el=>el.scrollTop=0);
          if (createLabel) {
            await page.getByRole('button',{name:createLabel,exact:true}).click();
            const dialog = page.getByRole('dialog',{name:createLabel,exact:true});
            await dialog.getByRole('button',{name:'Cancelar',exact:true}).scrollIntoViewIfNeeded();
            const box = await dialog.boundingBox();
            assert(box && box.x >= 0 && box.x + box.width <= width && box.y >= 0 && box.y + box.height <= (width === 360 ? 640 : 1000), `Diálogo visible a ${width}px`);
            await page.screenshot({path:path.join(output,`${role}-${captureName}-dialog-${width}.png`),fullPage:true});
            await page.keyboard.press('Escape');
            await dialog.waitFor({state:'hidden'});
          }
        }
        await page.getByRole('button',{name:'Tema',exact:true}).click();
        await page.locator('html[data-theme="dark"]').waitFor();
        await page.screenshot({path:path.join(output,`${role}-${captureName}-dark.png`),fullPage:true});
        if (createLabel) {
          await page.getByRole('button',{name:createLabel,exact:true}).click();
          const dialog = page.getByRole('dialog',{name:createLabel,exact:true});
          await dialog.waitFor();
          const appearance = (element) => {
            const panel = getComputedStyle(element);
            const backdrop = getComputedStyle(element.parentElement.parentElement);
            return { surface: panel.backgroundColor, overlay: backdrop.backgroundColor, blur: backdrop.backdropFilter };
          };
          const createAppearance = await dialog.evaluate(appearance);
          assert.equal(createAppearance.surface, 'rgb(9, 9, 11)');
          assert.match(createAppearance.overlay, /0[, ]+0[, ]+0(?:, | \/ )0\.7\)$/);
          assert.match(createAppearance.blur, /blur\(/);
          if (route === '/admin/usuarios') {
            await dialog.getByLabel('Nombre completo', {exact:true}).waitFor();
            await dialog.getByLabel('Correo institucional', {exact:true}).waitFor();
          }
          await page.screenshot({path:path.join(output,captureName+'-dialog-dark.png')});
          await page.keyboard.press('Escape');
          await dialog.waitFor({state:'hidden'});
          if (route === '/admin/usuarios') {
            await page.getByRole('button',{name:`Editar usuario ${user.nombre}`,exact:true}).click();
            const edit = page.getByRole('dialog',{name:'Editar usuario',exact:true});
            assert.equal(await edit.getByLabel('Nombre completo',{exact:true}).inputValue(),user.nombre);
            assert.equal(await edit.getByLabel('Correo institucional',{exact:true}).inputValue(),user.email);
            assert.deepEqual(await edit.evaluate(appearance),createAppearance);
            await page.screenshot({path:path.join(output,'admin-usuarios-edit-dark.png')});
            await edit.getByRole('button',{name:'Cerrar',exact:true}).click();
            await edit.waitFor({state:'hidden'});
          }
        }
        if (route === '/admin/cursos') {
          const account = page.getByRole('button',{name:'Mi cuenta',exact:true});
          await account.click();
          const logout = page.getByRole('menuitem',{name:'Cerrar sesión',exact:true});
          await logout.waitFor();
          assert.equal(await page.locator('aside').getByText('Cerrar sesión',{exact:true}).count(),0);
          await page.screenshot({path:path.join(output,'cuenta-dark.png')});
          await page.keyboard.press('Escape');
          await logout.waitFor({state:'hidden'});
        }
        await page.getByRole('button',{name:'Tema',exact:true}).click();
        await page.emulateMedia({reducedMotion:'reduce'});
        await page.keyboard.press('Tab');
        assert.notEqual(await page.evaluate(()=>document.activeElement?.tagName),'BODY');
        await page.evaluate(()=>document.documentElement.style.zoom='2');
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,`Reflow ${route}`);
        await page.screenshot({path:path.join(output,`${role}-${captureName}-zoom200.png`),fullPage:true});
        await page.evaluate(()=>document.documentElement.style.zoom='');
      }
      await context.close();
    }
    assert.deepEqual(errors,[]);console.log('PASS visual: 360/768/1440, oscuro, teclado, movimiento reducido y zoom de contenido al 200%; capturas en '+output);
  } finally {await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
