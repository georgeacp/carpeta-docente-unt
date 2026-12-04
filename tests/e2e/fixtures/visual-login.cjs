const assert = require("node:assert/strict");

function credentials(rol) {
  return { email: rol + "@unitru.edu.pe", password: "qa-visual-fixture-2026" };
}

async function assertVisualBackend(request, base) {
  const response = await request.get(base + "/api/health");
  assert(response.ok(), "No se pudo consultar la instancia ficticia.");
  assert.equal(
    (await response.json()).mode,
    "fictitious-visual-qa",
    "La prueba requiere el backend ficticio visual_app.",
  );
}

async function loginAs(page, base, rol) {
  const account = credentials(rol);
  await page.goto(base + "/login");
  await page.getByRole("heading", { name: "Acceder a su carpeta" }).waitFor();
  await page.locator("#email").fill(account.email);
  await page.locator("#password").fill(account.password);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL("**/" + rol);
}

module.exports = { assertVisualBackend, credentials, loginAs };
