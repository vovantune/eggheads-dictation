const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");
const AGENTS = path.join(ROOT, "AGENTS.md");
const CLAUDE = path.join(ROOT, "CLAUDE.md");

const ANTIGRAVITY_RULE_FILE_MAX_BYTES = 24_000;
const CODEX_PROJECT_DOC_MAX_BYTES = 32 * 1024;
const AGENTS_MD_MAX_BYTES = 22_000;

// Разделы docs и правил, на которые AGENTS.md ссылается по имени: переименование раздела рвёт маршрут молча.
const ROUTED_SECTIONS = {
  "docs/rules/git-and-pr.md": [
    "## EGGHEADS Fork Contract",
    "## Pull Request и независимое ревью",
    "## CI и релизные ограничения",
  ],
  "docs/rules/docs-hygiene.md": [
    "## Таблица единственного владельца (Single-Owner)",
    "## Бюджеты и запреты",
    "## Инкрементальное восстановление исторической документации",
  ],
  "docs/architecture-reference.md": [
    "## Architecture Overview",
    "## File Structure and Responsibilities",
    "## Key Implementation Details",
  ],
  "docs/development-guidelines.md": [
    "## Internationalization (i18n) — REQUIRED",
    "## Adding New Features",
    "## Common Issues and Solutions",
    "## Platform-Specific Notes",
    "## Security Considerations",
  ],
  "docs/network-allowlist.md": ["## Required by default"],
};

test("AGENTS.md is canonical regular file within client doc limits", () => {
  assert.equal(AGENTS_MD_MAX_BYTES, 22_000);
  assert.ok(AGENTS_MD_MAX_BYTES <= ANTIGRAVITY_RULE_FILE_MAX_BYTES);
  assert.ok(AGENTS_MD_MAX_BYTES <= CODEX_PROJECT_DOC_MAX_BYTES);

  const stat = fs.lstatSync(AGENTS);
  assert.equal(stat.isSymbolicLink(), false, "AGENTS.md должен быть обычным каноническим файлом");
  assert.equal(stat.isFile(), true);

  const size = fs.readFileSync(AGENTS).length;
  assert.ok(
    size <= AGENTS_MD_MAX_BYTES,
    `AGENTS.md ${size} байт (> ${AGENTS_MD_MAX_BYTES}): Antigravity обрежет хвост на 24 000 B (а при >32 KiB и Codex). Перенеси предметное правило в docs/*.md или docs/rules/*.md и оставь короткий маршрут.`
  );
});

test("CLAUDE.md is a relative compatibility symlink to AGENTS.md", () => {
  const stat = fs.lstatSync(CLAUDE);
  assert.equal(
    stat.isSymbolicLink(),
    true,
    "CLAUDE.md должен оставаться compatibility symlink на AGENTS.md"
  );
  assert.equal(fs.readlinkSync(CLAUDE), "AGENTS.md");
  assert.deepEqual(fs.readFileSync(CLAUDE), fs.readFileSync(AGENTS));
});

test("every doc and rule referenced in AGENTS.md exists", () => {
  const text = fs.readFileSync(AGENTS, "utf8");
  const docPaths = [...new Set([...text.matchAll(/`(docs\/[A-Za-z0-9_./-]+\.md)`/g)].map((m) => m[1]))];
  const rulePaths = docPaths.filter((p) => p.startsWith("docs/rules/"));

  assert.ok(docPaths.length > 0, "AGENTS.md должен маршрутизировать в docs/*.md");
  assert.ok(rulePaths.length > 0, "AGENTS.md должен маршрутизировать в docs/rules/*.md");
  assert.equal(text.includes(".codex/rules/"), false);
  assert.equal(text.includes(".cursor/rules/"), false);

  const missing = docPaths.filter((rel) => !fs.existsSync(path.join(ROOT, rel))).sort();
  assert.deepEqual(missing, []);
});

test("routed sections named in AGENTS.md exist in target docs", () => {
  const agents = fs.readFileSync(AGENTS, "utf8");

  for (const [relPath, headings] of Object.entries(ROUTED_SECTIONS)) {
    assert.ok(agents.includes(relPath), `AGENTS.md не ссылается на ${relPath}`);
    const absPath = path.join(ROOT, relPath);
    const chunks = [fs.readFileSync(absPath, "utf8")];
    const topicDir = path.join(ROOT, relPath.slice(0, -3));
    if (fs.existsSync(topicDir) && fs.statSync(topicDir).isDirectory()) {
      for (const name of fs.readdirSync(topicDir).sort()) {
        if (name.endsWith(".md")) {
          chunks.push(fs.readFileSync(path.join(topicDir, name), "utf8"));
        }
      }
    }
    const combined = "\n" + chunks.join("\n\n") + "\n";
    for (const heading of headings) {
      assert.ok(combined.includes(`\n${heading}\n`), `${relPath}: нет раздела ${heading}`);
      const title = heading.replace(/^#+\s+/, "");
      assert.ok(agents.includes(title), `AGENTS.md не ведёт в раздел «${title}»`);
    }
  }
});
