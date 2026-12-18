"use strict";

const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const languageCodes = ["en", "pt-AO", "pt-BR", "pt-PT", "fr"];
const catalogs = Object.fromEntries(languageCodes.map((language) => [
  language,
  JSON.parse(readFileSync(
    path.join(__dirname, "..", "src", "assets", "i18n", `${language}.json`),
    "utf8"
  ))
]));

function flatten(value, prefix = "") {
  return Object.entries(value).flatMap(([key, child]) => {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    return typeof child === "string"
      ? [[fullKey, child]]
      : flatten(child, fullKey);
  });
}

function placeholders(value) {
  return [...value.matchAll(/{{\s*(\w+)\s*}}/g)]
    .map((match) => match[1])
    .sort();
}

test("all locale catalogs contain the same keys and interpolation parameters", () => {
  const [baseLanguage, ...otherLanguages] = languageCodes;
  const baseEntries = new Map(flatten(catalogs[baseLanguage]));

  for (const language of otherLanguages) {
    const entries = new Map(flatten(catalogs[language]));
    assert.deepEqual([...entries.keys()].sort(), [...baseEntries.keys()].sort(),
      `${language} has missing or extra translation keys`);

    for (const [key, baseValue] of baseEntries) {
      assert.deepEqual(
        placeholders(entries.get(key)),
        placeholders(baseValue),
        `${language}.${key} has different interpolation parameters`
      );
    }
  }
});

test("UI translation references exist in the locale catalogs", () => {
  const projectDirectory = path.join(__dirname, "..");
  const files = [
    path.join(projectDirectory, "src", "app", "components", "mapa", "mapa.component.html"),
    path.join(projectDirectory, "src", "app", "components", "mapa", "mapa.component.ts"),
    path.join(projectDirectory, "src", "app", "components", "traducao", "traducao.component.html"),
    path.join(projectDirectory, "src", "app", "components", "traducao", "traducao.component.ts"),
    path.join(projectDirectory, "src", "app", "app.component.html"),
    path.join(projectDirectory, "src", "app", "app.component.ts")
  ];
  const referencedKeys = new Set();

  for (const filename of files) {
    const source = readFileSync(filename, "utf8");
    for (const match of source.matchAll(
      /["']((?:app|language|upload|crs|features|status|export|map|errors)(?:\.[\w]+)+)["']/g
    )) {
      referencedKeys.add(match[1]);
    }
  }

  const catalogKeys = new Set(flatten(catalogs.en).map(([key]) => key));
  const missingKeys = [...referencedKeys].filter((key) => !catalogKeys.has(key));
  assert.deepEqual(missingKeys, []);
});
