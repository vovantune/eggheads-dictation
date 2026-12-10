# Документация `eggheads-dictation`

Тематическая карта проектной документации. Короткий канонический вход и гейты — [AGENTS.md](../AGENTS.md) (`CLAUDE.md` — compatibility symlink); структура, лимиты и инкрементальное восстановление доки — [docs/rules/docs-hygiene.md](rules/docs-hygiene.md).

## Правила и рабочий цикл

- [agent-loop.md](agent-loop.md) — единый цикл агентов (режимы, автономность, бинарный триггер `plan review`, фильтр реалистичности, `Learn & Docs Sync`, `Check Map`)
- [agent-planning-loop.md](agent-planning-loop.md) — `full` Planning Loop (только по прямому слову пользователя)
- [rules/git-and-pr.md](rules/git-and-pr.md) — EGGHEADS Fork Contract (`origin` vs `upstream`), PR-only в `main`, независимое ревью по SHA, CI и релизные ограничения
- [rules/docs-hygiene.md](rules/docs-hygiene.md) — гигиена `docs/`, карта единственного владельца, байтовые потолки и правило инкрементального восстановления исторической документации

## Архитектура, разработка и эксплуатация

- [architecture-reference.md](architecture-reference.md) — технический справочник OpenWhispr: архитектура процессов, native-ресурсы, хелперы, React-компоненты/хуки, whisper.cpp, Parakeet, Qdrant+MiniLM, скрипты сборки и детали реализации (1–17)
- [development-guidelines.md](development-guidelines.md) — i18n, добавление новых фич и sidecar-бинарей, чек-лист тестирования, частые проблемы, особенности macOS/Windows/Linux, стиль кода, производительность и безопасность
- [network-allowlist.md](network-allowlist.md) — исходящие сетевые хосты, протоколы, порты и диагностика прокси/TLS

## Корневые пользовательские и эксплуатационные документы

- [README.md](../README.md) — обзор проекта и быстрый старт
- [DEBUG.md](../DEBUG.md) — диагностика и логирование
- [LOCAL_WHISPER_SETUP.md](../LOCAL_WHISPER_SETUP.md) — настройка локального Whisper
- [TROUBLESHOOTING.md](../TROUBLESHOOTING.md) — разбор типовых проблем пользователя
- [SECURITY.md](../SECURITY.md) — политика безопасности и сообщения об уязвимостях
