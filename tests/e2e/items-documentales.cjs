const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { chromium } = require("../../frontend/node_modules/playwright");
const { base, user, seed, catalogo } = require("./impeccable.cjs");

const semestres = [{ id: 91, nombre: "2026-II" }, { id: 92, nombre: "2027-I" }];
const nombres = [
  "Información general", "Declaración de carga horaria", "Sílabo por competencias",
  "F2 · Socialización de sílabo", "Asistencia del estudiante", "Reporte de calificaciones",
  "Guías de aprendizaje", "Instrumentos de evaluación", "Evidencias de OVA", "Nivel de avance silábico",
];
const formato = { id: 9, titulo: "Plantilla de sílabo", nombre_archivo: "silabo-qa.pdf", disponible: true, plantilla_id: 3 };
const items = nombres.map((nombre, i) => ({
  id: i + 1, codigo: i === 1 ? "carga_horaria" : String(i), nombre, orden: i + 1,
  descripcion: i === 2 ? "Usa la plantilla del sílabo de tu experiencia curricular para completar la documentación del semestre." : null,
  obligatoria: true, tipos_permitidos: "pdf,docx", editable: true, formatos: i === 2 ? [formato] : [],
}));
const output = process.env.UI_QA_ARTIFACTS;

async function prepare(browser, rol, width) {
  const context = await browser.newContext({ viewport: { width, height: 900 }, acceptDownloads: true });
  const account = { ...user, rol };
  await seed(context, account);
  await context.route("**/api/auth/me", (route) => route.fulfill({ json: account }));
  await context.route("**/api/formatos/items-documentales*", (route) => {
    const semestre_id = Number(new URL(route.request().url()).searchParams.get("semestre_id")) || 91;
    const visibles = rol === "admin" ? items.map((item) => item.id === 4
      ? { ...item, formatos: [{ ...formato, id: 10, titulo: "Plantilla de socialización", disponible: false, plantilla_id: item.id }] }
      : item) : items;
    return route.fulfill({ json: { semestre_id, semestres, items: visibles } });
  });
  await context.route("**/api/formatos/9/descargar", (route) => route.fulfill({
    contentType: "application/pdf", body: "%PDF-1.4\nQA",
  }));
  return context;
}

async function catalogoDocente(browser) {
  const context = await prepare(browser, "docente", 390);
  try {
    const page = await context.newPage();
    await page.goto(base + "/formatos");
    await page.waitForURL("**/items-documentales");
    await page.getByRole("table", { name: "Ítems documentales" }).waitFor();
    assert.equal(await page.getByRole("button", { name: /Semestre/ }).count(), 0);
    assert.equal(await page.getByRole("link", { name: "Formatos sin vincular" }).count(), 0);
    assert.equal(await page.getByRole("row").count(), 11);
    assert.equal(await page.getByRole("link", { name: "Formatos", exact: true }).count(), 0);
    const sinArchivo = page.getByRole("button", { name: "Descargar plantilla de Declaración de carga horaria", exact: true });
    assert.equal(await sinArchivo.getAttribute("title"), "Solicitar en secretaría del departamento");
    assert.equal(await sinArchivo.isDisabled(), true);
    assert.equal(await sinArchivo.innerText(), "");
    const descargar = page.getByRole("button", { name: "Descargar Plantilla de sílabo", exact: true });
    assert.equal(await page.getByText("Plantilla de sílabo", { exact: true }).count(), 0);
    assert.equal(await descargar.innerText(), "");
    assert.equal(await descargar.locator("svg").count(), 1);
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      descargar.click(),
    ]);
    assert.equal(download.suggestedFilename(), "silabo-qa.pdf");
    assert.match(await fs.readFile(await download.path(), "utf8"), /%PDF/);
    if (output) await page.screenshot({ path: path.join(output, "items-documentales-mobile.png") });
  } finally {
    await context.close();
  }
}

async function administracion(browser) {
  const context = await prepare(browser, "admin", 1440);
  const cursos = catalogo.cursos;
  const curso = cursos[0].id;
  let bloqueada = true;
  let aplicada = false;
  let fecha = "2026-12-15T22:00:00Z";
  let guardados = 0;
  const vista = {
    items: [{ id: 3, nombre: "Sílabo por competencias" }],
    hitos: [{ id: 93, nombre: "Cierre integral" }],
    carpetas: [
      { id: 1, seccion: "QA-A", estado: "en_progreso", pendientes: [3], documentos: [
        { id: 71, nombre: "evidencia.pdf", version: 1, item_anterior: "Sílabo anterior", disponible: true, destinos: [3], sugerencia: 3 },
      ] },
      { id: 2, seccion: "QA-B", estado: "observada", pendientes: [3], documentos: [] },
    ],
  };
  await context.route("**/api/admin/catalogo", (r) => r.fulfill({ json: { ...catalogo, semestres: [{ ...semestres[0], activo: true }] } }));
  const prefix = "**/api/admin/cursos/" + curso + "/semestres/91";
  await context.route(prefix + "/configuracion", (r) => {
    if (r.request().method() === "PUT") {
      guardados++;
      [{ fecha_limite: fecha }] = r.request().postDataJSON().hitos;
    }
    return r.fulfill({ json: {
      curso_id: curso, semestre_id: 91, version: 2 + guardados, bloqueada: false,
      hitos: [{ id: 93, codigo: "cierre", fecha_limite: fecha, item_ids: [] }],
    } });
  });
  await context.route("**/api/admin/prorrogas*", (r) => r.fulfill({ json: { prorrogas: [] } }));
  await context.route(prefix + "/migracion-catalogo", async (r) => {
    if (r.request().method() === "POST") {
      assert.deepEqual(r.request().postDataJSON(), { token: "vigente", correspondencias: [{ documento_id: 71, plantilla_id: 3 }] });
      aplicada = true;
      return r.fulfill({ json: { ok: true, cambio_id: 1 } });
    }
    return r.fulfill({ json: {
      ...vista,
      carpetas: vista.carpetas.map((c) => c.id === 2 && !bloqueada ? { ...c, estado: "en_progreso" } : c),
      aplicada, puede_aplicar: !bloqueada && !aplicada, token: bloqueada ? "bloqueado" : "vigente",
      motivo: bloqueada ? "Termine las revisiones y subsanaciones de todas las secciones antes de migrar." : null,
    } });
  });
  try {
    const page = await context.newPage();
    await page.goto(base + "/admin/plantillas");
    await page.getByRole("table", { name: "Ítems documentales" }).waitFor();
    assert.equal(await page.getByRole("button", { name: /Semestre/ }).count(), 0);
    assert.equal(await page.getByRole("link", { name: "Formatos sin vincular" }).count(), 0);
    assert.equal(await page.getByRole("row").count(), 11);
    const archivoVacio = page.getByRole("button", { name: "Descargar Plantilla de socialización", exact: true });
    assert.equal(await archivoVacio.getAttribute("title"), "Archivo pendiente de reemplazo");
    assert.equal(await archivoVacio.isDisabled(), true);
    const silabo = page.getByRole("row").filter({ hasText: "Sílabo por competencias" });
    const sinArchivo = page.getByRole("row").filter({ hasText: "Información general" });
    const accionesSinArchivo = sinArchivo.getByRole("cell").last().getByRole("button");
    assert.equal(await accionesSinArchivo.count(), 4);
    for (const accion of ["Descargar", "Editar", "Eliminar"]) {
      const icono = sinArchivo.getByRole("button", { name: `${accion} plantilla de Información general`, exact: true });
      assert.equal(await icono.isVisible(), true);
      assert.equal(await icono.isDisabled(), true);
      assert.equal(await icono.innerText(), "");
    }
    assert.equal(await sinArchivo.getByRole("button", { name: "Subir plantilla de Información general" }).isEnabled(), true);
    const subir = silabo.getByRole("button", { name: "Subir plantilla de Sílabo por competencias", exact: true });
    assert.equal(await subir.innerText(), "");
    assert.equal(await subir.locator("svg").count(), 1);
    const posiciones = (fila) => fila.getByRole("cell").last().getByRole("button").evaluateAll((buttons) =>
      buttons.map((button) => {
        const bounds = button.getBoundingClientRect();
        const grupo = button.closest(".overflow-x-auto").getBoundingClientRect();
        const fila = button.closest("tr").getBoundingClientRect();
        return {
          x: bounds.x, y: bounds.y, right: bounds.right, groupRight: grupo.right,
          desviacion: Math.abs(bounds.y + bounds.height / 2 - (fila.y + fila.height / 2)),
        };
      }),
    );
    for (const ancho of [1440, 390]) {
      await page.setViewportSize({ width: ancho, height: 900 });
      for (const fila of [silabo, sinArchivo]) {
        const iconos = await posiciones(fila);
        assert.equal(iconos.length, 4);
        assert.equal(new Set(iconos.map((icono) => icono.y)).size, 1);
        assert(iconos.every((icono) => icono.desviacion <= 1));
        assert(iconos.every((icono, i) => icono.right <= Math.min(ancho, icono.groupRight) &&
          (i === 0 || icono.x > iconos[i - 1].x)));
      }
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await subir.click();
    const nuevo = page.getByRole("dialog", { name: "Nuevo formato", exact: true });
    await nuevo.getByText("Sílabo por competencias", { exact: true }).waitFor();
    await nuevo.getByRole("button", { name: "Cancelar", exact: true }).click();
    const tema = page.getByRole("button", { name: "Tema", exact: true });
    if (await page.locator("html").getAttribute("data-theme") !== "dark") await tema.click();
    await page.locator("html[data-theme='dark']").waitFor();
    if (output) await page.screenshot({ path: path.join(output, "items-documentales-admin.png") });

    await page.goto(base + "/admin/configuracion");
    const abrir = page.getByRole("button", { name: "Revisar migración de ítems", exact: true });
    await abrir.click();
    const dialog = page.getByRole("dialog", { name: "Migración de ítems documentales", exact: true });
    await dialog.getByText(/Termine las revisiones y subsanaciones/).waitFor();
    assert.equal(await dialog.getByRole("button", { name: "Migrar todo el curso" }).count(), 0);
    await dialog.getByRole("button", { name: "Cancelar", exact: true }).click();
    bloqueada = false;
    const fechaLimite = page.getByLabel(/Fecha límite \(hora de Perú\)/);
    const migrar = dialog.getByRole("button", { name: "Migrar todo el curso", exact: true });
    const descartar = dialog.getByRole("checkbox", { name: "Descartar los cambios sin guardar al migrar" });
    await fechaLimite.fill("2026-12-16T17:00");
    await abrir.click();
    await descartar.waitFor();
    assert.equal(await migrar.isDisabled(), true);
    assert.equal(aplicada, false);
    await dialog.getByRole("button", { name: "Cancelar", exact: true }).click();
    assert.equal(await fechaLimite.inputValue(), "2026-12-16T17:00");
    await page.getByRole("button", { name: "Guardar configuración", exact: true }).click();
    await page.getByText("Configuración guardada.", { exact: true }).waitFor();
    assert.equal(guardados, 1);
    await abrir.click();
    await migrar.waitFor();
    assert.equal(await migrar.isEnabled(), true);
    assert.equal(await descartar.count(), 0);
    await dialog.getByRole("button", { name: "Cancelar", exact: true }).click();
    await fechaLimite.fill("2026-12-17T17:00");
    await abrir.click();
    await dialog.getByRole("button", { name: /evidencia\.pdf · versión 1/ }).click();
    await page.getByRole("option", { name: "Sílabo por competencias (sugerido)", exact: true }).click();
    if (output) await page.screenshot({ path: path.join(output, "migracion-items-curso.png") });
    assert.equal(await migrar.isDisabled(), true);
    await descartar.focus();
    await page.keyboard.press("Space");
    await migrar.click();
    await dialog.waitFor({ state: "hidden" });
    assert(aplicada);
    assert.equal(await fechaLimite.inputValue(), "2026-12-16T17:00");
  } finally {
    await context.close();
  }
}

async function main() {
  if (output) await fs.mkdir(output, { recursive: true });
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    await catalogoDocente(browser);
    await administracion(browser);
    console.log("PASS: catálogo, descarga, gestión de plantillas y vista previa de migración.");
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
