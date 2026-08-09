# Paperclip Prime Remote Adapter

Внешний адаптер Paperclip для запуска Prime Agent в управляемой SSH-среде.

Paperclip отвечает за подготовку рабочей директории, передачу runtime assets, отмену запуска, журналирование и ограниченный мост к API Paperclip. На удалённую машину не передаётся постоянный ключ Paperclip.

## Возможности

- запуск `prime-agent` через SSH managed environment;
- модели Prime из конфигурации агента;
- изолированная рабочая директория запуска либо явный постоянный workspace;
- передача instructions bundle;
- назначенные агенту Paperclip skills материализуются и передаются Prime как `--skill <путь>`;
- ограниченный run-scoped API bridge для работы Prime с Paperclip;
- отмена, тайм-ауты и потоковые логи через Paperclip;
- потоковое отображение ответа, reasoning и lifecycle инструментов Prime через JSON event stream.

> SSH-среда не является песочницей: Prime имеет права SSH-пользователя. Используйте отдельного непривилегированного пользователя, отдельный ключ и выделенную директорию.

## Требования

- Paperclip с поддержкой внешних адаптеров и remote managed environments;
- активная SSH environment (`driver=ssh`) в Paperclip;
- Prime Agent на удалённом сервере;
- `prime-agent` доступен указанному SSH-пользователю;
- Node.js 22+ и Corepack — только если адаптер устанавливается из исходников.

## Быстрая установка из GitHub

В интерфейсе Paperclip откройте **Settings → Adapters** и добавьте внешний адаптер из Git-репозитория:

- Repository: `https://github.com/sergeevgit1/paperclip-prime-adapter.git`
- Ref: `v0.1.4` — рекомендуемый воспроизводимый вариант, либо `main` для самой свежей версии.

После установки убедитесь, что отображаются:

- type: `prime_remote`;
- source: `external`;
- поддержка remote managed environment.

Подробная инструкция: [`docs/operations.md`](docs/operations.md).

## Установка из локального каталога

Для разработки или закрытой сети:

```text
corepack pnpm install --frozen-lockfile
corepack pnpm verify
```

Далее в **Settings → Adapters** укажите путь к каталогу адаптера.

## Настройка агента

1. Создайте активную SSH environment в Paperclip. Укажите выделенного SSH-пользователя, ключ, pinned `known_hosts` и рабочую директорию, например `/home/prime/paperclip-workspaces`.
2. Выполните Environment Test. Он должен подтвердить SSH-подключение и успешный `prime-agent --version`.
3. У агента выберите adapter type `prime_remote`, модель Prime и созданную SSH environment.
4. Назначьте агенту нужные Paperclip skills обычным способом в Paperclip.
5. Выполните ручной smoke run без коммитов, деплоя или внешних побочных действий.

Для постоянной рабочей директории задайте `persistentWorkspace: true` в конфигурации адаптера только на SSH-совместимом пути. По умолчанию каждый запуск использует изолированную временную копию.

## Проверка перед публикацией изменений

```text
corepack pnpm verify
```

Проверка запускает тесты, проверку типов, сборку и инспекцию содержимого пакета.

## Безопасность

- Не добавляйте SSH-ключи, ключи API, `.env` и production connection strings в Git.
- Секрет SSH environment хранится в secret store Paperclip, а не в конфигурации агента.
- Проверяйте remote workspace и права SSH-пользователя перед включением heartbeat.
- Содержимое назначенных skills доставляется в управляемую runtime-директорию удалённой среды.

## Лицензия

См. [`LICENSE`](LICENSE).
