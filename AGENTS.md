# eggheads-dictation agent instructions

Отвечай пользователю на русском языке (технические имена, пути и идентификаторы оставляй как есть), если пользователь не попросил другой язык.

## Source of Truth

- `AGENTS.md` — канонический короткий вход и однострочные гейты репозитория (**≤ 22 000 байт**, цель ≤ 18 000 байт); `CLAUDE.md` — compatibility symlink на `AGENTS.md`.
- Обязательные проектные правила живут в `docs/rules/*.md`, живая документация — в `docs/*.md` (полная карта — `docs/README.md`). Карта единых владельцев, потолки размеров и запреты — `docs/rules/docs-hygiene.md` («Таблица единственного владельца (Single-Owner)», «Бюджеты и запреты»).
- Рабочий цикл агентов — `docs/agent-loop.md`; `full` Planning Loop и его runtime-wiring — `docs/agent-planning-loop.md` и `.ai-loop/config.yml`.
- Runtime-артефакты цикла — в игнорируемом `.ai-loop/runs/`; утверждённые планы `full` Planning Loop — в `plans/<task-slug>.md`.

## Core Rules

- Решения обосновывай кодом, командами, логами, тестами, продуктовым эффектом или другими наблюдаемыми фактами — не интуицией.
- В задачах на анализ, ревью и диагностику не меняй файлы без явного поручения на реализацию.
- Не правь `node_modules`, vendored-зависимости и исходники сторонних библиотек: вноси патч в родительский проект, если нет доказанного отсутствия практической альтернативы и явного одобрения пользователя.
- Сначала находи корневую причину и владельца поведения; держи изменения сфокусированными, небольшими и обратимыми.

## Гейты форка, PR и релизов

- Контракт форка (`origin` = `vovantune/eggheads-dictation`, `upstream` = `OpenWhispr/openwhispr`, запрет push в `upstream`, сохранение upstream mergeability) — `docs/rules/git-and-pr.md`, «EGGHEADS Fork Contract».
- Все изменения (включая docs, конфиги и правила) идут в `main` только через PR с независимым ревью и финальным QA по точному head SHA; прямой push запрещён — `docs/rules/git-and-pr.md`, «Pull Request и независимое ревью».
- CI/релизные границы (запрет включать тяжёлые сборки/signing/notarization/helper-workflows без решения пользователя, сохранение лёгких PR-гейтов, Node 24 из `.nvmrc` для lockfile, защита байт-закреплённого `docs/agent-loop.md` от глобального Prettier) — `docs/rules/git-and-pr.md`, «CI и релизные ограничения».

## EGGHEADS Product Defaults

- В штатном MVP-потоке пользователь не должен вручную вставлять сервисные токены.
- Дефолтный поток подключения: кнопка подключения → browser/auth handoff → desktop callback → защищённое хранилище токенов (`test/eggheads-auth.test.js`).
- Дефолты endpoint, моделей и провайдеров держи в одном источнике истины.
- Не показывай пользователю в UI сырые токены, API-ключи, stack traces, внутренние ID или внутренние детали провайдеров.
- В сборках `EGGHEADS_DICTATION_ONLY = true` отключённые поверхности (локальные модели, встречи, заметки, агенты, BYOK-ключи, streaming preview) должны оставаться закрытыми fail-closed — контракт закреплён в `test/eggheads-dictation-only.test.js`.

## Обязательное чтение и маршрутизация по зоне правки

До правки зоны сначала прочитай указанный раздел (он обязателен, как этот файл) и не читай всю справку целиком ради узкой задачи:

- **Packaging / signing / CI:** workflows `.github/workflows/`, `electron-builder*.json`, entitlements, helper-бинари и `docs/rules/git-and-pr.md` («CI и релизные ограничения»).
- **Auth / connect / secrets:** browser auth handoff, desktop callback, `safeStorage` (`userData/secure-keys/`), IPC, жизненный цикл токена (`test/eggheads-auth.test.js`) и `docs/development-guidelines.md` («Security Considerations»).
- **Transcription / audio / native helpers / sidecars:** recorder hooks, audio IPC, whisper/parakeet helpers, FFmpeg paths, cleanup временных файлов, `docs/architecture-reference.md` («Architecture Overview», «File Structure and Responsibilities», «Key Implementation Details») и `docs/development-guidelines.md` («Adding New Features», «Common Issues and Solutions», «Platform-Specific Notes»).
- **UI / settings / i18n:** React-компоненты, settings store/hooks, shadcn/Radix, существующие конвенции layout и `docs/development-guidelines.md` («Internationalization (i18n) — REQUIRED»).
- **Providers / models / network:** model registry, provider registry, inference scopes, source-of-truth config (`docs/architecture-reference.md`, «Key Implementation Details») и `docs/network-allowlist.md` («Required by default»).
- **Agent loop / rules / docs:** `docs/agent-loop.md`, `docs/agent-planning-loop.md`, `docs/rules/docs-hygiene.md`, `docs/rules/git-and-pr.md`, полная карта — `docs/README.md`.

## Agent Workflow

- Режим (`direct` / `loop`), автономность в рамках задачи, обязательный `plan review` по триггеру, фильтр реалистичности, `Learn & Docs Sync`, `Check Map` и лимит 5 полных проходов QA — `docs/agent-loop.md` (не дублируй здесь).
- `full` планирование (`docs/agent-planning-loop.md`) запускается только по прямому слову пользователя.
- При правке `docs/agent-loop.md`, `docs/agent-planning-loop.md` или `.ai-loop/` обязательно запускай `npm run test:ai-loop`; при правке `AGENTS.md`, `docs/` или правил — `npm run test:docs`.
- Для средних и крупных задач сначала исследуй контекст, затем UX (для user-visible изменений), затем минимальный дизайн/спеку; дальше действуй по двум сценариям `docs/agent-loop.md` (автономная реализация после `plan review` при поручении «сделай», пауза на согласование при запросе плана или выходе за scope/полномочия).
- UX работы с пользователем — chat-first: не проси пользователя вручную запускать CLI-команды или копировать промпты. Не используй ручной copy-paste fallback и не симулируй независимый QA последовательными ролями одного агента.
- Делегирование идёт по `$delegate-by-risk`. Главный агент удерживает scope, решения и финальную интеграцию; субагентам давай узкие независимые задачи, не запускай параллельные правки одного файла и требуй сжатый отчёт (важные файлы, факты, риски, рекомендации — без больших дампов кода и сырых логов).
- Временный workaround для клиента Claude Code (`heron_brook` / anthropics/claude-code#80988): пока системный промпт клиента запрещает `AgentTool` без запроса пользователя, перед параллельным запуском субагентов одной строкой назови их число, зоны и цель и дождись одного подтверждения на текущую задачу (убрать после фикса клиента).
- Для длинных задач веди компактное рабочее состояние (цель, решения, ключевые файлы, выполненные проверки, остаток); после compaction продолжай от него и текущего diff.

## Documentation & Incremental Recovery

- Долгоживущие знания, дорогие к переоткрытию (CI, релиз, особенности среды, внешние потребители, причины неочевидных решений), фиксируются в репо в том же изменении (не в памяти клиента и без пересказа очевидного из кода) — правила, бюджеты и Single-Owner см. `docs/rules/docs-hygiene.md`.
- **Инкрементальное восстановление документации:** при каждом продуктовом или техническом инкременте, если затронутая подсистема/контракт ещё не описаны в `docs/` или устарели, автор в рамках `Learn & Docs Sync` до финального QA обязан создать или актуализировать компактный живой документ по этой зоне и сослаться на него в `docs/README.md`; финальный QA проверяет этот шаг (`docs/rules/docs-hygiene.md`, «Инкрементальное восстановление исторической документации»).

## Validation

- **Запрет тяжёлых прогонов на локальном Mac:** НЕ запускай на локальном Mac полные тяжёлые тест-сьюты, полные сборки Electron (`npm run build*`, `npm run dist`, `npm run pack`), массовые скачивания нативных бинарей (`npm run download:*:all`) и тяжёлую компиляцию нативных модулей — на машине параллельно работают несколько агентских сред. Передавай это ограничение в Context Pack всем субагентам и ревьюерам.
- Локально выполняй только быстрые точечные проверки по затронутым файлам; полные сборки и тяжёлые контуры относятся к CI или выделенной сборочной среде:

```bash
npm run test:ai-loop                                              # пин docs/agent-loop.md и контракты .ai-loop/
npm run test:docs                                                 # бюджет AGENTS.md, symlink CLAUDE.md, гигиена docs/ и ссылок
node --test test/eggheads-auth.test.js test/eggheads-dictation-only.test.js
node --test test/helpers/<target>.test.js                         # точечный unit-тест
npm run i18n:check                                                # при правке локалей / UI-строк
git diff --check                                                  # до коммита
```

## Secret Policy

- Никогда не коммить `.env`, локальные токены (`ehd_*`, API-ключи провайдеров, `GITHUB_TOKEN`), `userData/secure-keys/`, сертификаты/профили подписания кода (`.p12`, `.mobileprovision`) и реальные пользовательские данные.
- Секреты приложения хранятся зашифрованными через Electron `safeStorage` в `userData/secure-keys/` (`docs/development-guidelines.md`, «Security Considerations»); проверяй diff на отсутствие секретов перед коммитом и push.
