const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");

const RULE_MAX_BYTES = 20_000;
const DOC_MAX_BYTES = 80_000;
const CORE_FILE_MAX_BYTES = {
  "docs/agent-loop.md": 20_000,
  ".ai-loop/prompts/qa-reviewer.md": 10_000,
};

const FORBIDDEN_DOC_NAME_RE =
  /(202\d-\d\d|-(live-qa|constructor-qa|context-qa|fix|repair|smoke)(?:\.md)?$)/i;
const RETIRED_RULE_REF_RE =
  /\.codex\/(?:rules|agents)\/|\.cursor\/rules\/|\b[A-Za-z0-9_-]+\.mdc\b|\breview-mr-master\.md\b/;

const FENCED_CODE_RE = /```[\s\S]*?```/g;
const LINK_OR_CODE_RE = /\[[^\]]+\]\(([^)\s]+)\)|`[^`\n]+`/g;

const SPECIAL_DOC_SUBDIRS = new Set(["rules", "adr"]);
const RETIRED_DIRS = [".codex/rules", ".codex/agents", ".cursor/rules"];
const RETIRED_REF_ALLOWED_FILES = new Set([
  "docs/rules/docs-hygiene.md",
  "test/docs-hygiene.test.js",
  "test/agents-md-budget.test.js",
  "test/ai-loop-contract.test.js",
]);
const SCAN_EXTENSIONS = new Set([".md", ".js", ".mjs", ".yml", ".yaml", ".json"]);

function toPosix(relPath) {
  return relPath.split(path.sep).join("/");
}

function walkFiles(root, relRoot, predicate) {
  const base = path.join(root, relRoot);
  if (!fs.existsSync(base)) return [];
  const baseStat = fs.lstatSync(base);
  if (baseStat.isSymbolicLink()) return [];
  if (baseStat.isFile()) {
    const posix = toPosix(relRoot);
    return predicate(posix) ? [posix] : [];
  }

  const results = [];
  const visit = (dirAbs, dirRel) => {
    for (const entry of fs.readdirSync(dirAbs).sort()) {
      const childAbs = path.join(dirAbs, entry);
      const childStat = fs.lstatSync(childAbs);
      if (childStat.isSymbolicLink()) continue;
      const childRel = dirRel ? `${dirRel}/${entry}` : entry;
      if (childStat.isDirectory()) {
        if (entry === "node_modules" || entry === "runs" || entry === ".git") continue;
        visit(childAbs, childRel);
      } else if (childStat.isFile() && predicate(childRel)) {
        results.push(childRel);
      }
    }
  };
  visit(base, toPosix(relRoot));
  return results;
}

function checkDocsHygiene(root) {
  const errors = [];

  // 1. Запрет каталогов .codex/rules, .codex/agents, .cursor/rules и файла review-mr-master.md.
  for (const retiredDir of RETIRED_DIRS) {
    if (fs.existsSync(path.join(root, retiredDir))) {
      errors.push(`${retiredDir}: запрещён — все правила живут в docs/rules/*.md`);
    }
  }
  for (const candidate of ["review-mr-master.md", "docs/review-mr-master.md"]) {
    if (fs.existsSync(path.join(root, candidate))) {
      errors.push(`${candidate}: устаревшая команда запрещена`);
    }
  }

  // 2. Структура, имена и размеры всех docs/**/*.md.
  const docsRoot = path.join(root, "docs");
  if (fs.existsSync(docsRoot) && fs.statSync(docsRoot).isDirectory()) {
    for (const name of fs.readdirSync(docsRoot).sort()) {
      const entryPath = path.join(docsRoot, name);
      const stat = fs.lstatSync(entryPath);
      if (stat.isSymbolicLink() || !stat.isDirectory()) continue;
      const hubPath = path.join(docsRoot, `${name}.md`);
      if (!SPECIAL_DOC_SUBDIRS.has(name) && !fs.existsSync(hubPath)) {
        errors.push(`docs/${name}/: подкаталог без парного хаба docs/${name}.md`);
      }
    }

    for (const rel of walkFiles(root, "docs", (p) => p.endsWith(".md"))) {
      const abs = path.join(root, rel);
      if (FORBIDDEN_DOC_NAME_RE.test(path.basename(rel))) {
        errors.push(`${rel}: одноразовое/датированное имя запрещено в docs/`);
      }
      const size = fs.readFileSync(abs).length;
      if (rel.startsWith("docs/rules/")) {
        if (size > RULE_MAX_BYTES) {
          errors.push(`${rel}: ${size} B > лимита правила ${RULE_MAX_BYTES} B`);
        }
      } else if (size > DOC_MAX_BYTES) {
        errors.push(
          `${rel}: ${size} B > лимита ${DOC_MAX_BYTES} B — вынеси разделы в docs/<topic>/*.md`
        );
      }
    }
  }

  // 2b. Жёсткие потолки ключевых файлов правил и процесса.
  for (const [rel, maxBytes] of Object.entries(CORE_FILE_MAX_BYTES)) {
    const abs = path.join(root, rel);
    if (fs.existsSync(abs) && !fs.lstatSync(abs).isSymbolicLink()) {
      const size = fs.readFileSync(abs).length;
      if (size > maxBytes) {
        errors.push(
          `${rel}: ${size} B > лимита ${maxBytes} B — не копируй чужие правила, сошлись на единственного владельца из docs/rules/docs-hygiene.md`
        );
      }
    }
  }

  // 3. Запрет упоминаний устаревших путей правил и команд в зонах правил/доков/тестов.
  const scanRoots = ["AGENTS.md", "README.md", "docs", ".ai-loop", "test"];
  for (const sroot of scanRoots) {
    const files = walkFiles(root, sroot, (p) => SCAN_EXTENSIONS.has(path.extname(p)));
    for (const rel of files) {
      if (RETIRED_REF_ALLOWED_FILES.has(rel)) continue;
      if (path.basename(rel) === "review-mr-master.md") {
        errors.push(`${rel}: устаревшая команда запрещена`);
        continue;
      }
      const text = fs.readFileSync(path.join(root, rel), "utf8");
      const match = text.match(RETIRED_RULE_REF_RE);
      if (match) {
        errors.push(`${rel}: найдена устаревшая ссылка на ${JSON.stringify(match[0])}`);
      }
    }
  }

  // 4. Целостность локальных markdown-ссылок.
  const mdRoots = ["AGENTS.md", "README.md", "docs", ".ai-loop"];
  for (const mroot of mdRoots) {
    for (const rel of walkFiles(root, mroot, (p) => p.endsWith(".md"))) {
      const abs = path.join(root, rel);
      const text = fs.readFileSync(abs, "utf8").replace(FENCED_CODE_RE, "");
      for (const match of text.matchAll(LINK_OR_CODE_RE)) {
        const rawTarget = match[1];
        if (!rawTarget) continue;
        const target = rawTarget.split("#", 1)[0].split("?", 1)[0];
        if (!target || target.includes("<") || target.includes(">")) continue;
        if (/^(?:https?:|mailto:|codex:)/i.test(target)) continue;
        const resolved = target.startsWith("/")
          ? path.join(root, target.slice(1))
          : path.resolve(path.dirname(abs), target);
        if (!fs.existsSync(resolved)) {
          errors.push(`${rel}: битая ссылка ${JSON.stringify(rawTarget)} -> ${resolved}`);
        }
      }
    }
  }

  return errors;
}

test("repository docs and rules satisfy hygiene contract", () => {
  const errors = checkDocsHygiene(ROOT);
  assert.deepEqual(errors, [], errors.join("\n"));
});

test("hygiene canaries catch every violation class", () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "eggheads-dictation-hygiene-"));
  try {
    fs.mkdirSync(path.join(tmpRoot, "docs", "rules"), { recursive: true });
    fs.mkdirSync(path.join(tmpRoot, ".ai-loop", "prompts"), { recursive: true });
    fs.writeFileSync(path.join(tmpRoot, "AGENTS.md"), "See [rule](docs/rules/ok.md)\n", "utf8");
    fs.writeFileSync(path.join(tmpRoot, "docs", "rules", "ok.md"), "# OK\n", "utf8");
    assert.deepEqual(checkDocsHygiene(tmpRoot), []);

    // 1. Датированный отчёт в docs/
    const dated = path.join(tmpRoot, "docs", "audit-2026-10-01.md");
    fs.writeFileSync(dated, "# report\n", "utf8");
    assert.ok(checkDocsHygiene(tmpRoot).some((e) => e.includes("датированное")));
    fs.unlinkSync(dated);

    // 2. Файл > 80 КБ в docs/
    const huge = path.join(tmpRoot, "docs", "huge.md");
    fs.writeFileSync(huge, "a".repeat(DOC_MAX_BYTES + 1), "utf8");
    assert.ok(checkDocsHygiene(tmpRoot).some((e) => e.includes("docs/huge.md")));
    fs.unlinkSync(huge);

    // 3. Правило > 20 КБ в docs/rules/
    const hugeRule = path.join(tmpRoot, "docs", "rules", "big.md");
    fs.writeFileSync(hugeRule, "a".repeat(RULE_MAX_BYTES + 1), "utf8");
    assert.ok(checkDocsHygiene(tmpRoot).some((e) => e.includes("docs/rules/big.md")));
    fs.unlinkSync(hugeRule);

    // 4. Подкаталог без хаба docs/<topic>.md
    const orphanDir = path.join(tmpRoot, "docs", "orphan");
    fs.mkdirSync(orphanDir);
    fs.writeFileSync(path.join(orphanDir, "part.md"), "# part\n", "utf8");
    assert.ok(checkDocsHygiene(tmpRoot).some((e) => e.includes("без парного хаба")));
    fs.rmSync(orphanDir, { recursive: true, force: true });

    // 5. Битая локальная ссылка
    const badLink = path.join(tmpRoot, "docs", "badlink.md");
    fs.writeFileSync(badLink, "See [x](missing.md)\n", "utf8");
    assert.ok(checkDocsHygiene(tmpRoot).some((e) => e.includes("битая ссылка")));
    fs.unlinkSync(badLink);

    // 6. Возврат .codex/rules/ и .cursor/rules/
    const codexRules = path.join(tmpRoot, ".codex", "rules");
    fs.mkdirSync(codexRules, { recursive: true });
    assert.ok(checkDocsHygiene(tmpRoot).some((e) => e.includes(".codex/rules")));
    fs.rmSync(path.join(tmpRoot, ".codex"), { recursive: true, force: true });

    const cursorRules = path.join(tmpRoot, ".cursor", "rules");
    fs.mkdirSync(cursorRules, { recursive: true });
    assert.ok(checkDocsHygiene(tmpRoot).some((e) => e.includes(".cursor/rules")));
    fs.rmSync(path.join(tmpRoot, ".cursor"), { recursive: true, force: true });

    // 7. Возврат review-mr-master.md и устаревшая ссылка
    const retiredCmd = path.join(tmpRoot, "review-mr-master.md");
    fs.writeFileSync(retiredCmd, "# old\n", "utf8");
    assert.ok(checkDocsHygiene(tmpRoot).some((e) => e.includes("review-mr-master.md")));
    fs.unlinkSync(retiredCmd);

    const retiredRef = path.join(tmpRoot, "docs", "leak.md");
    fs.writeFileSync(retiredRef, "Use sdlc-task-flow.mdc\n", "utf8");
    assert.ok(checkDocsHygiene(tmpRoot).some((e) => e.includes("устаревшая ссылка")));
    fs.unlinkSync(retiredRef);

    // 8. Превышение потолков ключевых файлов (agent-loop.md и qa-reviewer.md)
    const loopDoc = path.join(tmpRoot, "docs", "agent-loop.md");
    fs.writeFileSync(loopDoc, "a".repeat(CORE_FILE_MAX_BYTES["docs/agent-loop.md"] + 1), "utf8");
    assert.ok(checkDocsHygiene(tmpRoot).some((e) => e.includes("docs/agent-loop.md")));
    fs.unlinkSync(loopDoc);

    const qaPrompt = path.join(tmpRoot, ".ai-loop", "prompts", "qa-reviewer.md");
    fs.writeFileSync(
      qaPrompt,
      "a".repeat(CORE_FILE_MAX_BYTES[".ai-loop/prompts/qa-reviewer.md"] + 1),
      "utf8"
    );
    assert.ok(checkDocsHygiene(tmpRoot).some((e) => e.includes(".ai-loop/prompts/qa-reviewer.md")));
    fs.unlinkSync(qaPrompt);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});
