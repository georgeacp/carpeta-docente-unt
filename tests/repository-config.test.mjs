import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

const root = new URL("../", import.meta.url);

function withRepositoryIgnore(t) {
  const cwd = mkdtempSync(join(tmpdir(), "carpeta-docente-ignore-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));

  function git(...args) {
    const result = spawnSync(
      "git",
      ["-c", `core.excludesFile=${join(cwd, "unused-excludes")}`, ...args],
      { cwd, encoding: "utf8", timeout: 5000 },
    );
    assert.ifError(result.error);
    return result;
  }

  const init = git("init", "--quiet", "--template=");
  assert.equal(init.status, 0, init.stderr);
  copyFileSync(new URL(".gitignore", root), join(cwd, ".gitignore"));

  return (path, shouldIgnore) => {
    const result = git("check-ignore", "--no-index", "--", path);
    assert.equal(result.status, shouldIgnore ? 0 : 1, `${path}: ${result.stderr}`);
  };
}

test("Git ignores local Codex settings only under the root .codex directory", (t) => {
  const checkIgnore = withRepositoryIgnore(t);
  checkIgnore(".codex/hooks.json", true);
  checkIgnore(".codex/profiles/local.toml", true);
  checkIgnore("frontend/.codex/hooks.json", false);
  checkIgnore(".codex.example/hooks.json", false);
});

test("Git still ignores the local Impeccable workspace", (t) => {
  const checkIgnore = withRepositoryIgnore(t);
  checkIgnore(".impeccable/workspace.json", true);
});

function readSkillCatalog() {
  const { skills } = JSON.parse(readFileSync(new URL("skills-lock.json", root), "utf8"));
  const readme = readFileSync(new URL("README.md", root), "utf8");
  const documentedSkills = new Set(
    Array.from(readme.matchAll(/^\s*- `([\w-]+)`:/gm), ([, name]) => name),
  );
  return { skills, documentedSkills };
}

test("the retired Git workflow skill is absent from the catalog, README, and skill files", () => {
  const retired = "git-workflow-and-versioning";
  const { skills, documentedSkills } = readSkillCatalog();
  assert.equal(Object.hasOwn(skills, retired), false, "remove the lock entry");
  assert.equal(documentedSkills.has(retired), false, "remove the README listing");
  assert.equal(existsSync(new URL(`.agents/skills/${retired}/SKILL.md`, root)), false);
});

test("the two retained skills are registered, documented, and present locally", () => {
  const { skills, documentedSkills } = readSkillCatalog();
  for (const name of ["impeccable", "web-design-guidelines"]) {
    assert.ok(Object.hasOwn(skills, name), `${name} is missing from the lock file`);
    assert.ok(documentedSkills.has(name), `${name} is missing from the README list`);
    assert.ok(statSync(new URL(`.agents/skills/${name}/SKILL.md`, root)).isFile(), name);
  }
});
