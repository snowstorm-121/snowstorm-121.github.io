import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const routes = [
  "index.html", "2023.html", "2024.html", "2025.html", "after-the-exam.html",
  "choices.html", "graduation.html", "lanqiao.html", "opening-ceremony.html",
  "self-dialogue.html", "sophomore.html", "through-the-fog.html", "twenty-two.html",
  "zhihu.html",
];

const shellAssets = new Set([
  "../assets/reading-theme.js", "../assets/reading-theme.css",
  "../assets/archive-directory.css", "../assets/library.css", "./journal.css", "./reader.mjs",
]);

for (const route of routes) {
  test(`anonymous /living/${route} exposes only the public shell`, async () => {
    const html = await readFile(new URL(`../living/${route}`, import.meta.url), "utf8");
    assert.ok(/<title>人间照影<\/title>/u.test(html), "public title contains only the section name");
    assert.ok(/<meta name="robots" content="noindex(?:, nofollow)?">/u.test(html), "shell requests no indexing");
    assert.ok(!/<(?:article|blockquote|details|iframe|img|object)\b|archive-categor|journal-list|https?:\/\//iu.test(html),
      "shell ships without published entries, their directory, or external addresses");
    for (const [, asset] of html.matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)="([^"]+)"/gu)) {
      assert.ok(shellAssets.has(asset), "shell loads only its local scripts and styles");
    }
    if (html.includes("人间照影暂时关闭")) {
      const text = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/u)?.[1]
        .replace(/<[^>]+>/gu, " ").replace(/\s+/gu, " ").trim();
      assert.equal(text === "人间照影 人间照影暂时关闭。", true, "maintenance main has only the section name and notice");
    }
  });
}
