# Эксплуатация Prime Remote

## Назначение

`prime_remote` — внешний адаптер Paperclip для запуска Prime Agent в активной управляемой SSH-среде. Paperclip управляет подготовкой workspace, runtime assets, отменой, логами и ограниченным мостом к API Paperclip.

Назначенные агенту Paperclip skills материализуются Paperclip, передаются в SSH-среду как runtime assets и добавляются к вызову Prime отдельными аргументами:

```text
prime-agent ... --skill <удалённый-путь-к-скиллу>
```

Адаптер запускает Prime в `--mode json`. Prime печатает JSON-события построчно, а Paperclip сохраняет и отображает видимые дельты ответа, reasoning и начало/промежуточный результат/завершение инструментов. Это штатный поток событий без polling.

## Предварительные требования

- Paperclip core содержит generic extension `supportsRemoteManagedEnvironments`;
- Prime Agent установлен на SSH-хосте;
- SSH-пользователь непривилегированный и имеет выделенную writable-директорию;
- SSH environment имеет `driver=ssh` и статус `active`;
- для SSH используется отдельный ключ, strict host-key checking и pinned `known_hosts`.

> Удалённое SSH-выполнение не является песочницей. Prime обладает правами SSH-пользователя.

## Установка из GitHub

### Через интерфейс Paperclip

1. Откройте **Settings → Adapters** под пользователем instance-admin.
2. Выберите добавление внешнего адаптера из Git-репозитория.
3. Укажите:
   - Repository: `https://github.com/sergeevgit1/paperclip-prime-adapter.git`;
   - Ref: `v0.1.4` для фиксированной проверенной версии либо `main` для текущей версии;
   - путь пакета: корень репозитория.
4. Завершите установку и убедитесь, что отображаются:
   - adapter type: `prime_remote`;
   - source: `external`;
   - remote-managed environment capability: включена.

Не устанавливайте адаптер изменением базы данных Paperclip.

### Из локального исходного каталога

```text
corepack pnpm install --frozen-lockfile
corepack pnpm verify
```

В **Settings → Adapters** укажите локальный путь к каталогу адаптера.

## Создание SSH environment

Создайте отдельную SSH environment со следующими параметрами:

- адрес и порт сервера с Prime;
- отдельный SSH username;
- базовая директория workspace, например `/home/prime/paperclip-workspaces`;
- отдельный private key;
- pinned `known_hosts`;
- включённая строгая проверка host key.

Paperclip переносит введённый private key в secret store и сохраняет только `privateKeySecretRef`. Не добавляйте ключ в конфигурацию агента, Git, логи или issue.

Выполните сохранённый Environment Test. До назначения агентов он должен подтвердить:

- SSH target configured;
- Prime command is resolvable;
- Prime version check passed.

## Настройка агента

Для совместимого агента:

1. Выберите adapter type `prime_remote`.
2. Выберите активную SSH environment как `defaultEnvironmentId`.
3. Задайте модель, prompt и timeout в adapter config этого агента.
4. При необходимости назначьте Paperclip skills через обычный интерфейс назначений скиллов.
5. Для каждого multi-project agent обязательно задайте `projectWorkspaceId`.

Несколько агентов одной компании могут использовать одну SSH environment. Paperclip создаёт run-scoped callback bridge и lease отдельно для каждого запуска.

### Постоянная рабочая директория

По умолчанию Paperclip использует изолированную копию workspace на запуск. Включайте `persistentWorkspace: true` только явно и только на SSH-совместимом execution path:

```json
{
  "persistentWorkspace": true
}
```

В постоянном режиме remote workspace не очищается после каждого запуска. Это удобно для локального состояния агента, но требует контроля доступа и периодической очистки устаревших данных.

## Проверка скиллов

В ручном тестовом запуске попросите Prime:

1. применить назначенный скилл;
2. создать временный marker-файл с текущим run ID;
3. прочитать marker;
4. добавить безопасный комментарий к задаче через callback bridge;
5. удалить marker и завершить работу без коммита, push, deployment, перезапуска сервисов или иных внешних эффектов.

Проверьте:

- финальный статус Paperclip run и exit code;
- тип адаптера, модель и выбранную environment;
- присутствие `--skill <path>` в metadata/логах запуска;
- результат, подтверждающий применение skill;
- комментарий к задаче и итоговое состояние;
- отсутствие marker-файла в локальном и удалённом workspace;
- отсутствие активного процесса Prime для smoke workspace.

## Сборка и проверка

Из корня репозитория:

```text
corepack pnpm install --frozen-lockfile
corepack pnpm verify
```

Ожидаемый результат включает успешные тесты, TypeScript compilation и строку:

```text
prime_remote package verification passed
```

## Обновление

1. Приостановите Prime-агентов и дождитесь отсутствия `queued`/`running` запусков.
2. Сделайте резервную копию БД Paperclip.
3. В **Settings → Adapters** смените Git ref на новый version tag.
4. Выполните Environment Test и один ручной smoke run.
5. Включите heartbeat только после успешного smoke run.

## Откат

1. Приостановите Prime-агентов и отмените активные запуски.
2. Переведите Git ref адаптера на предыдущий проверенный tag.
3. Выполните Environment Test и smoke run.
4. Если адаптер больше не нужен, переназначьте/архивируйте зависимые агенты, затем отключите адаптер через Board.
5. Удаляйте SSH environment и отзывайте ключ только после проверки, что на него больше нет ссылок.

## Безопасность

- Никогда не публикуйте private keys, токены, `.env`, connection strings или production dumps.
- API Paperclip вызывается через ограниченный run-scoped callback bridge; постоянный credential на SSH-хост не передаётся.
- Удалённая runtime-директория со skills должна принадлежать выделенному SSH-пользователю и быть недоступна другим пользователям.
- Перед обновлением/откатом проверяйте отсутствие активных запусков и наличие резервной копии.
