import assert from "node:assert/strict";
import test from "node:test";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const cliPath = resolve(root, "scripts/audit-phase8-content.mjs");

function runCLI(args) {
  return spawnSync(process.execPath, [cliPath, ...args], {
    cwd: root,
    encoding: "utf8",
  });
}

test("protects repository content roots even when audit input roots are overridden", () => {
  const temporaryRoot = mkdtempSync(resolve(tmpdir(), "phase8-audit-"));
  const output = resolve(
    root,
    "data",
    `.phase8-audit-protection-${process.pid}-${Date.now()}.json`,
  );
  try {
    assert.equal(existsSync(output), false);
    const result = runCLI([
      "--data-root",
      resolve(temporaryRoot, "alternate-data"),
      "--static-root",
      resolve(temporaryRoot, "alternate-static"),
      "--json-out",
      output,
    ]);
    assert.equal(result.error, undefined);
    assert.equal(result.status, 1);
    assert.match(
      result.stderr,
      /must not point inside repository or configured content data roots/,
    );
    assert.equal(existsSync(output), false);
  } finally {
    rmSync(temporaryRoot, { recursive: true, force: true });
    rmSync(output, { force: true });
  }
});

test("protects repository content roots reached through a symlink", (t) => {
  const temporaryRoot = mkdtempSync(resolve(tmpdir(), "phase8-audit-link-"));
  const alias = resolve(temporaryRoot, "content-alias");
  const output = resolve(alias, "phase8-audit-report.json");
  try {
    try {
      symlinkSync(resolve(root, "static/data"), alias, "dir");
    } catch (error) {
      if (["EPERM", "EACCES", "ENOSYS"].includes(error?.code)) {
        t.skip(`symbolic links are unavailable: ${error.message}`);
        return;
      }
      throw error;
    }
    const result = runCLI(["--json-out", output]);
    assert.equal(result.error, undefined);
    assert.equal(result.status, 1);
    assert.match(
      result.stderr,
      /must not point inside repository or configured content data roots/,
    );
    assert.equal(existsSync(output), false);
  } finally {
    rmSync(temporaryRoot, { recursive: true, force: true });
  }
});

test("refuses to overwrite an explicitly supplied source bundle", () => {
  const temporaryRoot = mkdtempSync(resolve(tmpdir(), "phase8-audit-source-"));
  const sourcePath = resolve(temporaryRoot, "source.json");
  const sourceContent = '{"fixture":"preserve this input"}\n';
  writeFileSync(sourcePath, sourceContent, "utf8");
  try {
    const result = runCLI(["--source", sourcePath, "--json-out", sourcePath]);
    assert.equal(result.error, undefined);
    assert.equal(result.status, 1);
    assert.match(
      result.stderr,
      /must not point inside repository or configured content data roots/,
    );
    assert.equal(readFileSync(sourcePath, "utf8"), sourceContent);
  } finally {
    rmSync(temporaryRoot, { recursive: true, force: true });
  }
});
