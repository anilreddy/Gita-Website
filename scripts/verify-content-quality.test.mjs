import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  mkdtemp,
  mkdir,
  readFile,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const cli = resolve(root, "scripts/verify-content-quality.mjs");

async function withTempDirectory(run) {
  const directory = await mkdtemp(join(tmpdir(), "gita-content-quality-cli-"));
  try {
    await run(directory);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

function runCli(args) {
  return spawnSync(process.execPath, [cli, ...args], {
    cwd: root,
    encoding: "utf8",
    timeout: 30_000,
    env: {
      ...process.env,
      CONTENT_QUALITY_PROVIDER_ORDER: "",
    },
  });
}

function isolatedInputs(directory) {
  return [
    "--data-root",
    join(directory, "data"),
    "--static-root",
    join(directory, "static"),
  ];
}

test("deterministic CLI writes all guarded reports outside protected content roots", async () => {
  await withTempDirectory(async (directory) => {
    const output = join(directory, "reports");
    const result = runCli([
      "--deterministic-only",
      "--as-of",
      "2026-12-14T00:00:00.000Z",
      "--languages",
      "en",
      "--limit",
      "1",
      "--output-dir",
      output,
      ...isolatedInputs(directory),
    ]);
    assert.equal(result.status, 0, result.stderr);
    const summaryStart = result.stdout.indexOf("\n{\n");
    assert.notEqual(summaryStart, -1, "CLI should print its final JSON summary after progress logs");
    const printed = JSON.parse(result.stdout.slice(summaryStart + 1));
    assert.ok(printed.recordCount > 0);
    assert.equal(printed.selectedRecordCount, 1);
    assert.equal(printed.publicationEligible, false);
    assert.equal(printed.humanVerificationClaimed, false);

    const names = [
      "summary.json",
      "summary.md",
      "quality-dashboard.html",
      "language-summary.json",
      "issues.json",
      "agent-disagreements.json",
      "correction-proposals.json",
    ];
    for (const name of names) {
      const text = await readFile(join(output, name), "utf8");
      assert.ok(text.length > 0, `${name} should be written`);
      if (name.endsWith(".json")) assert.doesNotThrow(() => JSON.parse(text));
    }
    const summary = JSON.parse(
      await readFile(join(output, "summary.json"), "utf8"),
    );
    assert.equal(summary.selectedScope.deterministicOnly, true);
    assert.equal(summary.sourceBundle.available, false);
    assert.equal(summary.policy.publicationEligible, false);
    assert.equal(summary.policy.humanVerificationClaimed, false);
    assert.ok(
      summary.limitations.some((item) =>
        item.includes("source-integrity PASS"),
      ),
    );
    const proposalReport = JSON.parse(
      await readFile(join(output, "correction-proposals.json"), "utf8"),
    );
    assert.equal(proposalReport.policy.autoApplied, false);
    assert.equal(proposalReport.policy.published, false);
    assert.match(
      await readFile(join(output, "summary.md"), "utf8"),
      /No record is published/,
    );
    const dashboard = await readFile(
      join(output, "quality-dashboard.html"),
      "utf8",
    );
    assert.match(dashboard, /Automated review only/);
    assert.match(dashboard, /Selected verification scope: languages en/);
    assert.match(dashboard, /no publication approval/i);
    assert.match(dashboard, /source bundle is missing/i);
    assert.doesNotMatch(dashboard, /<script\b/i);
  });
});

test("rejects report directories that resolve into protected repository content", async () => {
  await withTempDirectory(async (directory) => {
    const result = runCli([
      "--deterministic-only",
      "--output-dir",
      resolve(root, "src"),
      ...isolatedInputs(directory),
    ]);
    assert.equal(result.status, 1);
    assert.match(
      result.stderr,
      /must not alias, overwrite, or contain repository\/content inputs/,
    );
  });
});

test("protects Git internals from report, state, and history writes", async () => {
  await withTempDirectory(async (directory) => {
    const protectedOutput = runCli([
      "--deterministic-only",
      "--output-dir",
      join(root, ".git", "quality-reports"),
      ...isolatedInputs(directory),
    ]);
    assert.equal(protectedOutput.status, 1);
    assert.match(
      protectedOutput.stderr,
      /must not alias, overwrite, or contain repository\/content inputs/,
    );
  });
});

test("rejects a symlink alias to a protected root before creating any report files", async () => {
  await withTempDirectory(async (directory) => {
    const alias = join(directory, "protected-alias");
    await symlink(resolve(root, "src"), alias, "dir");
    const result = runCli([
      "--deterministic-only",
      "--output-dir",
      alias,
      ...isolatedInputs(directory),
    ]);
    assert.equal(result.status, 1);
    assert.match(
      result.stderr,
      /must not alias, overwrite, or contain repository\/content inputs/,
    );
    assert.equal(
      await readFile(join(alias, "package.json")).catch(() => null),
      null,
    );
  });
});

test("rejects state/history collisions with input and report paths", async () => {
  await withTempDirectory(async (directory) => {
    const sourcePath = join(directory, "source.json");
    await writeFile(sourcePath, JSON.stringify({ verses: [] }), "utf8");
    const output = join(directory, "reports");
    const inputCollision = runCli([
      "--deterministic-only",
      "--source",
      sourcePath,
      "--state-file",
      sourcePath,
      "--output-dir",
      output,
      ...isolatedInputs(directory),
    ]);
    assert.equal(inputCollision.status, 1);
    assert.match(
      inputCollision.stderr,
      /must not overwrite a repository or content input/,
    );
    assert.deepEqual(JSON.parse(await readFile(sourcePath, "utf8")), {
      verses: [],
    });

    for (const reportName of ["summary.json", "quality-dashboard.html"]) {
      const reportCollision = runCli([
        "--deterministic-only",
        "--state-file",
        join(output, reportName),
        "--output-dir",
        output,
        ...isolatedInputs(directory),
      ]);
      assert.equal(reportCollision.status, 1);
      assert.match(
        reportCollision.stderr,
        /State, history, and report output paths must be distinct/,
      );
    }
  });
});

test("fails closed on malformed state without replacing prior bytes", async () => {
  await withTempDirectory(async (directory) => {
    const output = join(directory, "reports");
    await mkdir(output, { recursive: true });
    const statePath = join(output, "state.json");
    await writeFile(statePath, "{not-json", "utf8");
    const result = runCli([
      "--deterministic-only",
      "--state-file",
      statePath,
      "--output-dir",
      output,
      ...isolatedInputs(directory),
    ]);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Could not read JSON/);
    assert.equal(await readFile(statePath, "utf8"), "{not-json");
  });
});
