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

const shell = await readFile(new URL("../living/index.html", import.meta.url), "utf8");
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
    assert.ok(html === shell, "every legacy route serves the same locked document");
    assert.ok(html.includes('<script type="module" src="./reader.mjs"></script>'));
    assert.ok(html.includes('<meta name="referrer" content="no-referrer">'));
    const policy = html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/u)?.[1].split("; ");
    for (const rule of ["default-src 'none'", "script-src 'self'", "connect-src 'self'", "form-action 'none'", "base-uri 'none'"]) {
      assert.ok(policy?.includes(rule), rule);
    }
    const form = html.match(/<form id="unlock" autocomplete="off">([\s\S]*?)<\/form>/u)?.[1];
    assert.ok(form?.includes('<input id="passphrase" type="password" autocomplete="off" required disabled>'));
    assert.ok(form.includes('<button id="submit" type="submit" disabled>解锁</button>'));
    assert.ok(form.includes('role="alert"') && form.includes("JavaScript"));
    assert.ok(html.includes('<div id="content" tabindex="-1"></div>'));
  });
}
