# AGENTS.md

## Обзор проекта

`mail-autoconfig` — небольшой HTTP-сервер на Bun, который выдаёт настройки почтовых серверов для Thunderbird, Outlook, Apple Mail, K-9 Mail и других клиентов по протоколам autoconfig/autodiscover. Дополнительно проект предоставляет веб-редактор мультидоменной конфигурации.

Сервер не подключается к IMAP/SMTP и не проверяет почтовые учётные записи: он только генерирует XML на основании локальной конфигурации. HTTPS, DNS и доступность самих почтовых серверов настраиваются отдельно.

Основные технологии:

- **Bun 1.x** — runtime, HTTP-сервер (`serve` из `bun`), выполнение TypeScript/TSX и транспиляция клиентского скрипта.
- **TypeScript, ESM** — весь исходный код выполняется напрямую, отдельного этапа сборки или бандлинга нет.
- **React 19 / react-dom** — серверный рендеринг HTML редактора через `renderToReadableStream`.
- **Valibot** — схемы конфигурации, проверка сохраняемых данных и нормализация email.
- **Docker / Docker Compose** — контейнерная разработка и развёртывание.

Это не React SPA: после SSR интерактивность обеспечивает отдельный обычный TypeScript-скрипт с DOM API. Гидратации React на клиенте нет.

## Структура и ответственность модулей

- `server.ts` — точка входа; HTTP-маршрутизация, CORS, Basic Auth, health check, SOAP-заглушка и запуск Bun-сервера.
- `config.ts` — типы и Valibot-схемы; загрузка, проверка, сохранение и `fs.watch`-перезагрузка `domains.json`; ENV-fallback; выбор конфигурации по домену email.
- `templates.ts` — генерация Thunderbird/Mozilla autoconfig XML и Outlook POX autodiscover XML; XML-экранирование значений.
- `editor.tsx` — React-компоненты и inline CSS редактора; SSR всей HTML-страницы.
- `editor-client.ts` — браузерная логика редактора без фреймворка: изменение полей, добавление/удаление доменов, сохранение через API и тестовый autoconfig-запрос. Bun транспилирует файл в JavaScript при запросе `/editor-client.js`.
- `domains.json` — основная рабочая конфигурация доменов и конфигурация по умолчанию.
- `package.json`, `bun.lock` — зависимости и команды Bun; lockfile используется для воспроизводимой установки.
- `tsconfig.json` — строгие настройки TypeScript, `noEmit`, JSX `react-jsx`.
- `Dockerfile` — Alpine-образ `oven/bun:1-alpine`, установка по lockfile и запуск от пользователя `nodejs` с UID 1001.
- `docker-compose.yml` — локальный запуск с пересборкой образа и bind mount конфигурации.
- `docker-compose.prod.yml` — запуск опубликованного образа с усиленными ограничениями контейнера.
- `Makefile` — Docker-команды и curl smoke test.
- `.github/workflows/docker.yml` — единственный CI workflow: сборка и публикация образа в GHCR.
- `README.md` — основная пользовательская документация, включая примеры DNS, Nginx и Caddy.

Файл `.mimocode/plans/1787467943957-proud-eagle.md` — исторический план, а не описание текущего поведения. В частности, его сведения о доступе к редактору без учётных данных и React hydration устарели; при конфликте ориентируйтесь на исходный код.

## Маршруты и поток выполнения

### Публичные маршруты

| Метод | Путь | Поведение |
|---|---|---|
| `GET` | `/health` | JSON со статусом, временем и списком доменов из загруженной при старте конфигурации. |
| `GET` | `/` | Перенаправление `302` на `/editor`. |
| `GET` | `/mail/config-v1.1.xml?emailaddress=user@example.com` | Thunderbird/Mozilla autoconfig XML. |
| `GET` | `/.well-known/autoconfig/mail/config-v1.1.xml?emailaddress=user@example.com` | Тот же autoconfig через well-known URL. |
| `GET` | `/autodiscover/autodiscover.json/v1.0/{email}?Protocol=AutodiscoverV1` | Outlook JSON v2; возвращает URL XML autodiscover. Для других протоколов, включая ActiveSync, возвращает `400 InvalidProtocol`. |
| `POST` | `/autodiscover/autodiscover.xml` | Outlook XML; email извлекается из `<EMailAddress>` в теле запроса. |
| `GET` | `/autodiscover/autodiscover.xml?Email=user@example.com` | GET-вариант Outlook autodiscover; также принимается параметр `email`. |
| `POST` | `/autodiscover/autodiscover.svc` | Статическая SOAP-заглушка с `NoError`, а не реальная конфигурация домена. |
| `OPTIONS` | любой путь | Ответ `204` с CORS-заголовками. |

Autoconfig и autodiscover намеренно не защищены авторизацией, чтобы почтовые клиенты могли их запрашивать. Отсутствующий email обычно даёт `400`, неизвестный маршрут — `404`.

### Маршруты редактора

| Метод | Путь | Поведение |
|---|---|---|
| `GET` | `/editor` | SSR HTML редактора; конфигурация перечитывается из файла. |
| `GET` | `/editor-client.js` | Транспилированный `editor-client.ts`. |
| `GET` | `/api/config` | Текущая конфигурация в JSON. |
| `PUT` | `/api/config` | Проверка JSON через Valibot и синхронная запись в `domains.json`. |

**Все четыре маршрута всегда требуют действительный Basic Auth.** Если `EDITOR_USER` или `EDITOR_PASS` не заданы, доступа без авторизации нет: проверка всегда завершается неудачей и сервер возвращает `401`. Для работы редактора обе переменные обязательны. Это важнее противоречащей формулировки в README, будто авторизация включается только при заданных переменных.

CORS настроен с `Access-Control-Allow-Origin: *`; это не отменяет Basic Auth на API редактора.

## Конфигурация

### `domains.json`

Файл ищется по пути `join(process.cwd(), "domains.json")`, поэтому сервер следует запускать из корня проекта; в контейнере рабочая директория — `/app`.

Структура:

- `domains` — объект, где ключом является домен email, а значением — его настройки.
- `default` — обязательная конфигурация для неизвестных доменов и некорректных email.
- Для каждого домена задаются `displayName`, `displayShortName`, `imap` и `smtp`.
- Для IMAP/SMTP задаются `hostname`, целочисленный `port` от 1 до 65535, `socketType` и `authentication`.
- Допустимые `socketType`: `SSL`, `STARTTLS`, `plain`.
- Допустимые `authentication`: `password-cleartext`, `password-encrypted`, `OAuth2`, `NTLM`, `GSSAPI`.

Email нормализуется через trim + lowercase только для выбора конфигурации. Соответствие ищется в `domains[domain]`, иначе используется `default`.

При старте включается `fs.watch`, поэтому валидные изменения файла подхватываются без перезапуска. Если чтение, JSON или схема невалидны, используется последняя успешно загруженная конфигурация; если её ещё нет — ENV-fallback. Если файл отсутствовал при старте, watcher за ним не создаётся.

ENV-переменные **не переопределяют** успешно загруженный `domains.json`; они формируют только резервную `default`-конфигурацию с пустым `domains`.

### Переменные окружения

| Переменная | Назначение | Значение по умолчанию |
|---|---|---|
| `PORT` | HTTP-порт | `3000` |
| `LOG_REQUESTS` | Логировать метод и путь каждого запроса | `false` |
| `EDITOR_USER` | Логин редактора | нет; без него редактор недоступен |
| `EDITOR_PASS` | Пароль редактора | нет; без него редактор недоступен |
| `DISPLAY_NAME` | Полное отображаемое имя fallback-конфигурации | `Mail Server` |
| `DISPLAY_SHORT_NAME` | Короткое имя | `Mail` |
| `IMAP_HOST` / `SMTP_HOST` | Хосты fallback IMAP/SMTP | `imap.example.com` / `smtp.example.com` |
| `IMAP_PORT` / `SMTP_PORT` | Порты fallback IMAP/SMTP | `993` / `465` |
| `IMAP_SOCKET_TYPE` / `SMTP_SOCKET_TYPE` | Тип соединения | `SSL` |
| `IMAP_AUTH` / `SMTP_AUTH` | Метод аутентификации | `password-cleartext` |

`LOG_REQUESTS` включается только при точном значении строки `true`.

## Локальная разработка и проверки

Необходим Bun 1.x. Для `make test` также нужны `curl`, `head` и `jq`.

```bash
# Установить зависимости строго по lockfile
bun install --frozen-lockfile

# Обычный запуск из корня проекта
bun run start
# Эквивалентно: bun run server.ts

# Режим разработки с перезапуском при изменении исходников
bun run dev

# Запуск с доступным редактором
EDITOR_USER=admin EDITOR_PASS=test bun run start
```

В `package.json` есть только скрипты `start` и `dev`. Нет test-, lint-, format- или build-скриптов. `module` уже указывает на фактическую точку входа `server.ts`.

### TypeScript

Диагностическая команда:

```bash
bunx tsc --noEmit
```

На текущем состоянии репозитория она **не проходит**: `tsconfig.json` содержит только `lib: ["ESNext"]`, поэтому браузерные типы `window`/`document` не подключены; также есть ошибки строгой индексации в `config.ts`, `server.ts` и `editor-client.ts`. Не выдавайте typecheck за успешную обязательную проверку и не относите эти существующие ошибки к своим изменениям без проверки diff.

Линтер, formatter и автоматические unit/integration tests не настроены. Соблюдайте стиль соседнего кода вместо введения нового инструментария без необходимости.

### Smoke test

При запущенном на порту 3000 сервере:

```bash
make test
```

Команда печатает начала ответов двух autoconfig-маршрутов и Outlook autodiscover, форматирует `/health` через `jq` и показывает HTTP-статус `/editor`. Это ручной smoke test, а не полноценный assertion-based test suite. При включённой авторизации статус редактора без учётных данных должен быть `401`.

Полезные точечные проверки:

```bash
curl http://localhost:3000/health
curl "http://localhost:3000/mail/config-v1.1.xml?emailaddress=test@example.com"
curl "http://localhost:3000/.well-known/autoconfig/mail/config-v1.1.xml?emailaddress=test@example.com"
curl -X POST http://localhost:3000/autodiscover/autodiscover.xml \
  -H "Content-Type: text/xml" \
  -d '<Autodiscover><Request><EMailAddress>test@example.com</EMailAddress></Request></Autodiscover>'

# Ожидается 401
curl -i http://localhost:3000/editor

# Ожидается 200; используйте значения, заданные при запуске
curl -u admin:test http://localhost:3000/editor
curl -u admin:test http://localhost:3000/api/config | jq .
```

При изменениях редактора дополнительно проверяйте `/editor-client.js` с теми же учётными данными. Успешный `PUT /api/config` изменяет реальный `domains.json`: перед ручной проверкой сохранения сделайте резервную копию или восстановите файл после неё. Невалидный JSON/конфиг должен возвращать `400` без записи.

## Стиль и правила изменений

- TypeScript/TSX, ES modules, двойные кавычки, точки с запятой и отступ в два пробела — основной стиль существующего кода.
- Используйте Bun runtime и уже установленные зависимости; web-фреймворк, ORM, база данных и отдельный frontend build здесь отсутствуют.
- Сохраняйте разделение ответственности: маршруты в `server.ts`, схемы и состояние конфигурации в `config.ts`, XML в `templates.ts`, SSR в `editor.tsx`, браузерное поведение в `editor-client.ts`.
- При изменении формы конфигурации синхронно обновляйте Valibot-схемы и выводимые типы, обе части редактора, пример `domains.json`, README и проверки. API должен отклонять неподходящие данные до записи файла.
- При изменении XML сохраняйте экранирование строк через `escapeXml`; не вставляйте email, домен или настройки в шаблоны без экранирования.
- Не добавляйте клиентскую React-зависимость или hydration, если задачу можно решить в существующей DOM-модели.
- README и большая часть документации на русском; интерфейс редактора и часть комментариев — на английском. Сохраняйте язык соответствующего файла.

## Docker и развёртывание

### Локальный Docker

```bash
docker build -t mail-autoconfig:latest .
docker compose up -d --build
docker compose logs -f
docker compose down
```

`docker-compose.yml` монтирует `./domains.json` в `/app/domains.json`, публикует `3000:3000` и включает `LOG_REQUESTS=true`. В нём нет активных `EDITOR_USER`/`EDITOR_PASS`, поэтому редактор внутри такого контейнера будет возвращать `401`, пока переменные не заданы.

Makefile использует устаревшую команду с дефисом — `docker-compose` (`make run`, `make stop`, `make logs`, `make clean`, `make prod-run`). На системах только с Compose v2 вызывайте `docker compose` напрямую либо осознанно обновите Makefile. `make build` выполняет обычный `docker build`; `make clean` дополнительно удаляет volumes и локальный образ.

### Production Compose

```bash
docker compose -f docker-compose.prod.yml up -d
```

Файл использует уже опубликованный `ghcr.io/traineratwot/mail-autoconfig-server:sha-f0a9330`, а не локальную сборку. Корневая файловая система контейнера read-only, `/tmp` подключён как tmpfs, включён `no-new-privileges`; health check обращается к `/health`.

Перед реальным развёртыванием обязательно проверьте:

- `EDITOR_PASS: changeme` — публично известный placeholder; замените обе учётные записи на секреты, не коммитьте реальные значения.
- Порт `3000:3000` публикуется на всех интерфейсах хоста по умолчанию, а не только на loopback. Обычно контейнер следует закрыть reverse proxy с HTTPS.
- Сохранение через редактор требует записи в bind-mounted `domains.json`; права хостового файла должны позволять запись пользователю контейнера UID 1001. Read-only корневая ФС сама по себе не делает отдельный bind mount неизменяемым.
- `make prod-build` помечает образ как `ghcr.io/traineratwot/mail-autoconfig:latest`, что не совпадает с именем и тегом в `docker-compose.prod.yml`; при обновлении релиза синхронизируйте их явно.

Встроенного TLS-сервера нет. Для production используйте Nginx/Caddy или другой reverse proxy с HTTPS; примеры находятся в README. Для каждого обслуживаемого домена настройте как минимум DNS `autoconfig.<domain>` и `autodiscover.<domain>`; примеры SRV/MX/SPF/DKIM/DMARC также описаны в README.

### CI/CD

`.github/workflows/docker.yml` запускается только при push в `master` и при тегах `v*`. Workflow через Docker Buildx собирает и отправляет образ в `ghcr.io/${{ github.repository }}` с тегами ветки, semver и SHA; каждая сборка `master` дополнительно обновляет `latest`. Используются `GITHUB_TOKEN` и GitHub Actions cache. Pull request checks, тесты и typecheck в CI отсутствуют.

## Безопасность

- Почтовые XML-маршруты и `/health` публичны по замыслу; health check раскрывает список настроенных доменов.
- Basic Auth сам по себе не шифрует учётные данные. Редактор и API нельзя выставлять наружу по незашифрованному HTTP; используйте HTTPS reverse proxy.
- Храните пароли только в защищённом окружении/secret manager. Docker context исключает `.env` и `.env.*`; `.gitignore` перечисляет `.env` и несколько `*.local`-вариантов, но не произвольные `.env*`. `.env.production` в текущих Compose-файлах не используется.
- Не оставляйте `admin/changeme` из production Compose и не логируйте Authorization-заголовки.
- Не отключайте Valibot-проверку при сохранении конфигурации и не обходите `escapeXml` при генерации ответов.
