"use strict";

const { execFileSync } = require("node:child_process");
const { readFileSync } = require("node:fs");
const path = require("node:path");

const packagePath = path.join(__dirname, "..", "package.json");
const packageLockPath = path.join(__dirname, "..", "package-lock.json");
const branchPattern =
  /^(?:feature|bugfix|breaking)\/[a-z0-9][a-z0-9._-]*$|^release\/v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

function sourceBranchFromMergeSubject(subject) {
  const match = /^Merge pull request #\d+ from (.+)$/.exec(subject);
  if (!match) return null;
  const tail = match[1];
  const slash = tail.indexOf("/");
  const candidates = slash === -1 ? [tail] : [tail, tail.slice(slash + 1)];
  return candidates.find((candidate) => branchPattern.test(candidate)) || null;
}

function getVersionBump(branch) {
  const prefix = branch.split("/", 1)[0];
  return {
    feature: "minor",
    bugfix: "patch",
    breaking: "major"
  }[prefix];
}

function runGit(args, options = {}) {
  return execFileSync("git", args, {
    cwd: path.join(__dirname, ".."),
    encoding: "utf8",
    ...options
  }).trim();
}

function main() {
  if (process.env.GITHUB_REF_NAME !== "main") {
    throw new Error("O release automático só pode ser executado na branch main.");
  }

  const subject = runGit(["show", "-s", "--format=%s", "HEAD"]);
  const sourceBranch = sourceBranchFromMergeSubject(subject);
  if (!sourceBranch) {
    console.error("Commit não identificado como merge de um PR de release; nenhuma ação necessária.");
    return;
  }

  const packageJson = JSON.parse(readFileSync(packagePath, "utf8"));
  const releaseBranch = sourceBranch.startsWith("release/");

  if (releaseBranch) {
    const requestedVersion = sourceBranch.slice("release/v".length);
    if (packageJson.version !== requestedVersion) {
      throw new Error(
        `A branch ${sourceBranch} não corresponde à versão ${packageJson.version} de package.json.`
      );
    }
  } else {
    const bump = getVersionBump(sourceBranch);
    execFileSync("npm", ["version", bump, "--no-git-tag-version"], {
      cwd: path.join(__dirname, ".."),
      stdio: "ignore"
    });
  }

  const version = JSON.parse(readFileSync(packagePath, "utf8")).version;
  const lock = JSON.parse(readFileSync(packageLockPath, "utf8"));
  if (lock.version !== version || lock.packages[""].version !== version) {
    throw new Error("A versão de package-lock.json não corresponde à versão de package.json.");
  }

  const tag = `v${version}`;
  if (runGit(["tag", "--list", tag])) {
    // Estado estável do fluxo de release por PR-bot: o merge da branch
    // release/vX.Y.Z reencontra a tag que o próprio workflow já publicou.
    console.error(`A tag ${tag} já existe; nenhuma ação necessária.`);
    return;
  }

  if (!releaseBranch) {
    runGit(["config", "user.name", "github-actions[bot]"]);
    runGit(["config", "user.email", "github-actions[bot]@users.noreply.github.com"]);
    runGit(["add", "package.json", "package-lock.json"]);
    runGit(["commit", "-m", `chore: release ${tag}`]);
  }

  runGit(["tag", "-a", tag, "-m", `Release ${tag}`]);
  console.log(tag);
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = { getVersionBump, sourceBranchFromMergeSubject };
