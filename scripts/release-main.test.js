"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync } = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { getVersionBump, sourceBranchFromMergeSubject } = require("./release-main");

test("reads supported GitHub pull request merge subjects", () => {
  assert.equal(
    sourceBranchFromMergeSubject("Merge pull request #12 from octocat/bugfix/map-load"),
    "bugfix/map-load"
  );
  assert.equal(
    sourceBranchFromMergeSubject("Merge pull request #13 from octocat/feature/new-tool"),
    "feature/new-tool"
  );
  assert.equal(
    sourceBranchFromMergeSubject("Merge pull request #14 from octocat/release/v1.2.3"),
    "release/v1.2.3"
  );
});

test("ignores commits that do not identify a supported pull request branch", () => {
  assert.equal(sourceBranchFromMergeSubject("chore: release v1.2.3"), null);
  assert.equal(sourceBranchFromMergeSubject("feat: add something"), null);
  assert.equal(
    sourceBranchFromMergeSubject("Merge pull request #15 from octocat/hotfix/urgent"),
    null
  );
  assert.equal(
    sourceBranchFromMergeSubject("Merge pull request #16 from octocat/support/v1.x"),
    null
  );
});

test("maps branch prefixes to semantic version increments", () => {
  assert.equal(getVersionBump("feature/new-tool"), "minor");
  assert.equal(getVersionBump("bugfix/map-load"), "patch");
  assert.equal(getVersionBump("breaking/new-format"), "major");
});

test("prepares a version commit and tag for a merged bugfix", () => {
  const projectDirectory = path.resolve(__dirname, "..");
  const tempDirectory = mkdtempSync(path.join(os.tmpdir(), "release-main-"));
  const currentVersion = JSON.parse(readFileSync(
    path.join(projectDirectory, "package.json"),
    "utf8"
  )).version;
  const [major, minor, patch] = currentVersion.split(".").map(Number);
  const expectedVersion = `${major}.${minor}.${patch + 1}`;

  try {
    mkdirSync(path.join(tempDirectory, "scripts"));
    cpSync(path.join(projectDirectory, "package.json"), path.join(tempDirectory, "package.json"));
    cpSync(path.join(projectDirectory, "package-lock.json"), path.join(tempDirectory, "package-lock.json"));
    cpSync(
      path.join(projectDirectory, "scripts/release-main.js"),
      path.join(tempDirectory, "scripts/release-main.js")
    );

    const git = (args) => execFileSync("git", args, {
      cwd: tempDirectory,
      encoding: "utf8"
    });
    git(["init", "-q"]);
    git(["config", "user.name", "Release test"]);
    git(["config", "user.email", "release-test@example.com"]);
    git(["add", "package.json", "package-lock.json", "scripts/release-main.js"]);
    git(["commit", "-qm", "Merge pull request #1 from octocat/bugfix/map-load"]);

    execFileSync(process.execPath, ["scripts/release-main.js"], {
      cwd: tempDirectory,
      env: { ...process.env, GITHUB_REF_NAME: "main" },
      stdio: "ignore"
    });

    const packageJson = JSON.parse(readFileSync(path.join(tempDirectory, "package.json"), "utf8"));
    const packageLock = JSON.parse(readFileSync(path.join(tempDirectory, "package-lock.json"), "utf8"));
    assert.equal(packageJson.version, expectedVersion);
    assert.equal(packageLock.version, packageJson.version);
    assert.equal(packageLock.packages[""].version, packageJson.version);
    assert.equal(
      git(["tag", "--list", `v${expectedVersion}`]).trim(),
      `v${expectedVersion}`
    );
  } finally {
    rmSync(tempDirectory, { recursive: true, force: true });
  }
});
