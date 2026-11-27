# Mail Autoconfig Server

[![Docker](https://img.shields.io/badge/docker-%230db7ed.svg?style=for-the-badge&logo=docker&logoColor=white)](https://github.com/traineratwot/mail-autoconfig/pkgs/container/mail-autoconfig)
[![Bun](https://img.shields.io/badge/Bun-%23000000.svg?style=for-the-badge&logo=bun&logoColor=white)](https://bun.sh)
[![License](https://img.shields.io/badge/license-MIT-blue.svg?style=for-the-badge)](LICENSE)

Автоматическая конфигурация почтовых клиентов (Thunderbird, Outlook, Apple Mail, K-9 Mail) через autoconfig/autodiscover протоколы.

## Возможности

- **Thunderbird/Mozilla** autoconfig (`/mail/config-v1.1.xml`)
- **.well-known** autoconfig (`/.well-known/autoconfig/mail/config-v1.1.xml`)
- **Outlook** autodiscover (JSON v2 + POST/GET `/autodiscover/autodiscover.xml`)
- **Apple Mail** поддержка через autoconfig + .well-known
- **K-9 Mail / Thunderbird for Android** поддержка через autoconfig
- **Мультидомен** — один сервер обслуживает разные домены с разными настройками
- **Веб-редактор** конфигурации с React SSR
- **Basic Auth** для защиты редактора
- **Hot-reload** — изменение domains.json применяется без перезапуска
- **Valibot** валидация конфигурации и пользовательского ввода
- Docker контейнер (Alpine-based)
- Health check endpoint
- CORS поддержка

## Быстрый старт

### Docker Run

```bash
docker run -d \
  --name mail-autoconfig \
  -p 3000:3000 \
  -v ./domains.json:/app/domains.json \
  ghcr.io/traineratwot/mail-autoconfig:latest
```

### Локальный запуск

```bash
bun install
bun run server.ts

# Или в dev режиме с hot reload
bun --watch run server.ts
```

## Конфигурация

### Мультидомен (domains.json)

Основной способ конфигурации — файл `domains.json`:

```json
{
  "domains": {
    "example.com": {
      "displayName": "Example Mail",
      "displayShortName": "Example",
      "imap": { "hostname": "imap.example.com", "port": 993, "socketType": "SSL", "authentication": "password-cleartext" },
      "smtp": { "hostname": "smtp.example.com", "port": 465, "socketType": "SSL", "authentication": "password-cleartext" }
    },
    "another-domain.ru": {
      "displayName": "Another Mail",
      "displayShortName": "Another",
      "imap": { "hostname": "imap.another-domain.ru", "port": 993, "socketType": "SSL", "authentication": "password-cleartext" },
      "smtp": { "hostname": "smtp.another-domain.ru", "port": 587, "socketType": "STARTTLS", "authentication": "password-cleartext" }
    }
  },
  "default": {
    "displayName": "Mail Server",
    "displayShortName": "Mail",
    "imap": { "hostname": "imap.example.com", "port": 993, "socketType": "SSL", "authentication": "password-cleartext" },
    "smtp": { "hostname": "smtp.example.com", "port": 465, "socketType": "SSL", "authentication": "password-cleartext" }
  }
}
```

- `domains` — настройки для конкретных доменов (email → domain → config)
- `default` — конфигурация по умолчанию для неизвестных доменов
- Файл перезагружается автоматически при изменении (hot-reload)
- Если `domains.json` не найден, используется конфигурация из ENV переменных

### ENV переменные (fallback)

| Переменная | Описание | По умолчанию |
|------------|----------|--------------|
| `PORT` | Порт сервера | `3000` |
| `LOG_REQUESTS` | Логирование запросов | `false` |
| `EDITOR_USER` | Логин для редактора (Basic Auth) | - |
| `EDITOR_PASS` | Пароль для редактора (Basic Auth) | - |
| **Display** |
| `DISPLAY_NAME` | Полное имя сервера | `Mail Server` |
| `DISPLAY_SHORT_NAME` | Короткое имя | `Mail` |
| **IMAP** |
| `IMAP_HOST` | IMAP сервер | `imap.example.com` |
| `IMAP_PORT` | IMAP порт | `993` |
| `IMAP_SOCKET_TYPE` | Тип шифрования (`SSL`/`STARTTLS`) | `SSL` |
| `IMAP_AUTH` | Тип аутентификации | `password-cleartext` |
| **SMTP** |
| `SMTP_HOST` | SMTP сервер | `smtp.example.com` |
| `SMTP_PORT` | SMTP порт | `465` |
| `SMTP_SOCKET_TYPE` | Тип шифрования (`SSL`/`STARTTLS`) | `SSL` |
| `SMTP_AUTH` | Тип аутентификации | `password-cleartext` |

### Авторизация редактора

Если заданы `EDITOR_USER` и `EDITOR_PASS`, редактор (`/editor`) и API (`/api/config`) защищены Basic Auth:

```bash
EDITOR_USER=admin EDITOR_PASS=secret bun run server.ts
```

Автоconfig/autodiscover эндпоинты **не защищены** — они должны быть доступны для почтовых клиентов.

## API Endpoints

### Автоconfig (почтовые клиенты) — без авторизации

| Метод | URL | Клиент |
|-------|-----|--------|
| `GET` | `/mail/config-v1.1.xml?emailaddress={email}` | Thunderbird, K-9 Mail, Apple Mail |
| `GET` | `/.well-known/autoconfig/mail/config-v1.1.xml?emailaddress={email}` | Apple Mail, новые Thunderbird |
| `GET` | `/autodiscover/autodiscover.json/v1.0/{email}?Protocol=AutodiscoverV1` | Новый Outlook (JSON v2) |
| `POST` | `/autodiscover/autodiscover.xml` | Outlook |
| `GET` | `/autodiscover/autodiscover.xml?Email={email}` | Outlook (GET fallback) |
| `POST` | `/autodiscover/autodiscover.svc` | Outlook SOAP |

### Утилиты — без авторизации

| Метод | URL | Описание |
|-------|-----|----------|
| `GET` | `/health` | Health check |
| `GET` | `/` | Redirect → `/editor` |

### Редактор — с авторизацией

| Метод | URL | Описание |
|-------|-----|----------|
| `GET` | `/editor` | Веб-редактор конфигурации |
| `GET` | `/api/config` | Получить конфигурацию (JSON) |
| `PUT` | `/api/config` | Сохранить конфигурацию |

## Настройка DNS

### A записи для autoconfig/autodiscover

```
autoconfig.example.com    A    YOUR_SERVER_IP
autodiscover.example.com  A    YOUR_SERVER_IP
```

### DNS SRV записи (RFC 6186 + RFC 8314)

Для поддержки Apple Mail, K-9 Mail и других клиентов, использующих DNS-обнаружение:

```
_imaps._tcp        SRV 0 1 993  imap.example.com.
_imap._tcp         SRV 0 1 143  imap.example.com.
_submissions._tcp  SRV 0 1 465  smtp.example.com.
_submission._tcp   SRV 0 1 587  smtp.example.com.
```

### MX записи

```
@    MX  10  mx1.example.com.
@    MX  20  mx2.example.com.
```

### SPF/DKIM/DMARC (рекомендуется)

```
@         TXT    "v=spf1 include:spf.example.com ~all"
_dmarc     TXT    "v=DMARC1; p=quarantine; rua=mailto:dmarc@example.com"
```

## Настройка веб-сервера

### Nginx

```nginx
server {
    listen 80;
    server_name autoconfig.example.com autodiscover.example.com;
    return 301 https://$server_name$request_uri;
}

server {
    listen 443 ssl http2;
    server_name autoconfig.example.com autodiscover.example.com;

    ssl_certificate /etc/letsencrypt/live/example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/example.com/privkey.pem;

    location / {
        proxy_pass http://localhost:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

### Caddy

```caddy
autoconfig.example.com, autodiscover.example.com {
    reverse_proxy localhost:3000
}
```

## Тестирование

```bash
# Health check
curl http://localhost:3000/health

# Thunderbird autoconfig
curl "http://localhost:3000/mail/config-v1.1.xml?emailaddress=user@example.com"

# .well-known autoconfig
curl "http://localhost:3000/.well-known/autoconfig/mail/config-v1.1.xml?emailaddress=user@example.com"

# Outlook autodiscover JSON v2 (для нового Outlook)
curl "http://localhost:3000/autodiscover/autodiscover.json/v1.0/user@example.com?Protocol=AutodiscoverV1"

# Outlook autodiscover XML
curl -X POST http://localhost:3000/autodiscover/autodiscover.xml \
  -H "Content-Type: text/xml" \
  -d '<Autodiscover xmlns="http://schemas.microsoft.com/exchange/autodiscover/outlook/requestschema/2006"><Request><EMailAddress>user@example.com</EMailAddress><AcceptableResponseSchema>http://schemas.microsoft.com/exchange/autodiscover/outlook/responseschema/2006a</AcceptableResponseSchema></Request></Autodiscover>'

# API конфигурации
curl http://localhost:3000/api/config | jq .

# Веб-редактор
open http://localhost:3000/editor
```

## Структура проекта

```
mail-autoconfig/
├── server.ts           # Основной сервер (роутинг, авторизация)
├── config.ts           # Valibot схемы, загрузка domains.json, hot-reload
├── templates.ts        # XML-шаблоны Thunderbird + Outlook
├── editor.tsx          # React SSR компонент редактора
├── editor-client.ts    # Клиентский JavaScript для редактора
├── domains.json        # Конфигурация доменов
├── package.json        # Зависимости
├── tsconfig.json       # TypeScript конфигурация
├── Dockerfile          # Docker образ
├── docker-compose.yml  # Docker Compose
├── docker-compose.prod.yml
├── Makefile            # Команды сборки/запуска
└── README.md           # Документация
```

## Почтовые клиенты

### Thunderbird

1. Откройте Thunderbird
2. Добавьте новый аккаунт
3. Введите email и пароль
4. Thunderbird автоматически найдет настройки через `autoconfig.example.com`

### Outlook

1. Откройте Outlook
2. Файл → Добавить учетную запись
3. Введите email
4. Outlook автоматически найдет настройки через `autodiscover.example.com`

### Apple Mail (iOS/macOS)

1. Настройки → Почта → Учетные записи
2. Добавить учетную запись → Другое
3. Введите email
4. Mail автоматически найдет настройки через `autoconfig.example.com` или `.well-known`

### K-9 Mail / Thunderbird for Android

1. Установите K-9 Mail (или Thunderbird for Android)
2. Добавьте аккаунт
3. Введите email
4. Приложение найдет настройки через autoconfig или DNS SRV

## Troubleshooting

### Почтовый клиент не находит настройки

1. Проверьте DNS записи:
```bash
dig autoconfig.example.com
dig autodiscover.example.com
dig _imaps._tcp.example.com SRV
```

2. Проверьте доступность сервера:
```bash
curl -v http://autoconfig.example.com/health
```

### Outlook не работает

Outlook требует HTTPS для autodiscover. Убедитесь, что настроен SSL сертификат.

Новый Outlook сначала запрашивает JSON v2. Для IMAP/SMTP сервер отвечает на `Protocol=AutodiscoverV1` ссылкой на XML, а на `Protocol=ActiveSync` возвращает `400 InvalidProtocol`, чтобы клиент перешёл к XML autodiscover. Проверьте оба шага:

```bash
curl "https://autodiscover.example.com/autodiscover/autodiscover.json/v1.0/user@example.com?Protocol=AutodiscoverV1"
curl -X POST "https://autodiscover.example.com/autodiscover/autodiscover.xml" \
  -H "Content-Type: text/xml" \
  -d '<Autodiscover><Request><EMailAddress>user@example.com</EMailAddress></Request></Autodiscover>'
```

Если автоматическая настройка в конкретной версии Outlook всё равно не завершается, используйте ручное добавление IMAP-аккаунта: поддержка IMAP autodiscover зависит от версии и сценария Outlook.

## Лицензия

MIT License
