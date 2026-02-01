# Mail Autoconfig Server

[![Docker](https://img.shields.io/badge/docker-%230db7ed.svg?style=for-the-badge&logo=docker&logoColor=white)](https://github.com/traineratwot/mail-autoconfig/pkgs/container/mail-autoconfig)
[![Bun](https://img.shields.io/badge/Bun-%23000000.svg?style=for-the-badge&logo=bun&logoColor=white)](https://bun.sh)
[![License](https://img.shields.io/badge/license-MIT-blue.svg?style=for-the-badge)](LICENSE)

Автоматическая конфигурация почтовых клиентов (Thunderbird, Outlook, Apple Mail) через autoconfig/autodiscover протоколы.

## 🚀 Возможности

- ✅ **Thunderbird/Mozilla** autoconfig (`/mail/config-v1.1.xml`)
- ✅ **Outlook** autodiscover (`/autodiscover/autodiscover.xml`)
- ✅ **Apple Mail** поддержка через autoconfig
- ✅ Конфигурация через ENV переменные
- ✅ Docker контейнер (Alpine-based, ~50MB)
- ✅ Health check endpoint
- ✅ CORS поддержка
- ✅ Минимальное потребление ресурсов

## 📦 Быстрый старт

### Docker Run

```bash
docker run -d \
  --name mail-autoconfig \
  -p 3000:3000 \
  -e IMAP_HOST=imap.timeweb.ru \
  -e SMTP_HOST=smtp.timeweb.ru \
  -e DISPLAY_NAME="My Mail Server" \
  ghcr.io/traineratwot/mail-autoconfig:latest
```

### Docker Compose

Создайте `docker-compose.yml`:

```yaml
version: '3.8'

services:
  mail-autoconfig:
    image: ghcr.io/traineratwot/mail-autoconfig:latest
    container_name: mail-autoconfig
    restart: unless-stopped
    ports:
      - "3000:3000"
    environment:
      # Основные настройки
      PORT: 3000
      DISPLAY_NAME: "Timeweb Cloud Mail"
      DISPLAY_SHORT_NAME: "Timeweb"
      
      # IMAP
      IMAP_HOST: imap.timeweb.ru
      IMAP_PORT: 993
      IMAP_SOCKET_TYPE: SSL
      
      # SMTP
      SMTP_HOST: smtp.timeweb.ru
      SMTP_PORT: 465
      SMTP_SOCKET_TYPE: SSL
      
      # Опционально
      LOG_REQUESTS: "true"
```

Запуск:

```bash
docker-compose up -d
```

## ⚙️ Конфигурация

### Переменные окружения

| Переменная | Описание | По умолчанию |
|------------|----------|--------------|
| `PORT` | Порт сервера | `3000` |
| `LOG_REQUESTS` | Логирование запросов | `false` |
| **Display** |
| `DISPLAY_NAME` | Полное имя сервера | `Mail Server` |
| `DISPLAY_SHORT_NAME` | Короткое имя | `Mail` |
| **IMAP** |
| `IMAP_HOST` | IMAP сервер | `imap.timeweb.ru` |
| `IMAP_PORT` | IMAP порт | `993` |
| `IMAP_SOCKET_TYPE` | Тип шифрования (`SSL`/`STARTTLS`) | `SSL` |
| `IMAP_AUTH` | Тип аутентификации | `password-cleartext` |
| **SMTP** |
| `SMTP_HOST` | SMTP сервер | `smtp.timeweb.ru` |
| `SMTP_PORT` | SMTP порт | `465` |
| `SMTP_SOCKET_TYPE` | Тип шифрования (`SSL`/`STARTTLS`) | `SSL` |
| `SMTP_AUTH` | Тип аутентификации | `password-cleartext` |

### Примеры конфигураций

#### Timeweb Cloud (SSL)

```bash
IMAP_HOST=imap.timeweb.ru
IMAP_PORT=993
IMAP_SOCKET_TYPE=SSL

SMTP_HOST=smtp.timeweb.ru
SMTP_PORT=465
SMTP_SOCKET_TYPE=SSL
```

#### Timeweb Cloud (STARTTLS)

```bash
IMAP_HOST=imap.timeweb.ru
IMAP_PORT=143
IMAP_SOCKET_TYPE=STARTTLS

SMTP_HOST=smtp.timeweb.ru
SMTP_PORT=587
SMTP_SOCKET_TYPE=STARTTLS
```

#### Gmail

```bash
IMAP_HOST=imap.gmail.com
IMAP_PORT=993
IMAP_SOCKET_TYPE=SSL

SMTP_HOST=smtp.gmail.com
SMTP_PORT=465
SMTP_SOCKET_TYPE=SSL
```

#### Яндекс

```bash
IMAP_HOST=imap.yandex.ru
IMAP_PORT=993
IMAP_SOCKET_TYPE=SSL

SMTP_HOST=smtp.yandex.ru
SMTP_PORT=465
SMTP_SOCKET_TYPE=SSL
```

## 🌐 Настройка DNS

Для автоматической настройки почтовых клиентов добавьте DNS записи:

### 1. MX записи (для приема почты)

```
@    MX  10  mx1.timeweb.ru.
@    MX  20  mx2.timeweb.ru.
```

### 2. A записи для autoconfig/autodiscover

```
autoconfig.example.com    A    YOUR_SERVER_IP
autodiscover.example.com  A    YOUR_SERVER_IP
```

### 3. SPF запись (рекомендуется)

```
@    TXT    "v=spf1 include:spf.timeweb.ru ~all"
```

### 4. DKIM и DMARC (опционально)

```
default._domainkey    TXT    "v=DKIM1; k=rsa; p=YOUR_PUBLIC_KEY"
_dmarc                TXT    "v=DMARC1; p=quarantine; rua=mailto:dmarc@example.com"
```

## 🔧 Настройка веб-сервера

### Nginx

```nginx
server {
    listen 80;
    server_name autoconfig.example.com autodiscover.example.com;

    # Редирект на HTTPS (опционально)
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

### Apache

```apache
<VirtualHost *:80>
    ServerName autoconfig.example.com
    ServerAlias autodiscover.example.com

    ProxyPreserveHost On
    ProxyPass / http://localhost:3000/
    ProxyPassReverse / http://localhost:3000/
</VirtualHost>

<VirtualHost *:443>
    ServerName autoconfig.example.com
    ServerAlias autodiscover.example.com

    SSLEngine on
    SSLCertificateFile /etc/letsencrypt/live/example.com/fullchain.pem
    SSLCertificateKeyFile /etc/letsencrypt/live/example.com/privkey.pem

    ProxyPreserveHost On
    ProxyPass / http://localhost:3000/
    ProxyPassReverse / http://localhost:3000/
</VirtualHost>
```

### Traefik (Docker)

```yaml
version: '3.8'

services:
  mail-autoconfig:
    image: ghcr.io/traineratwot/mail-autoconfig:latest
    environment:
      IMAP_HOST: imap.timeweb.ru
      SMTP_HOST: smtp.timeweb.ru
    labels:
      - "traefik.enable=true"
      - "traefik.http.routers.autoconfig.rule=Host(`autoconfig.example.com`) || Host(`autodiscover.example.com`)"
      - "traefik.http.routers.autoconfig.entrypoints=websecure"
      - "traefik.http.routers.autoconfig.tls.certresolver=letsencrypt"
      - "traefik.http.services.autoconfig.loadbalancer.server.port=3000"
```

### Caddy

```caddy
autoconfig.example.com, autodiscover.example.com {
    reverse_proxy localhost:3000
}
```

## 📡 API Endpoints

### Health Check

```bash
GET /health
```

**Ответ:**
```json
{
  "status": "ok",
  "service": "mail-autoconfig",
  "timestamp": "2024-01-15T10:30:00.000Z",
  "config": {
    "imap": "imap.timeweb.ru:993",
    "smtp": "smtp.timeweb.ru:465"
  }
}
```

### Thunderbird Autoconfig

```bash
GET /mail/config-v1.1.xml?emailaddress=user@example.com
```

**Ответ:**
```xml
<?xml version="1.0" encoding="UTF-8"?>
<clientConfig version="1.1">
  <emailProvider id="example.com">
    <domain>example.com</domain>
    <displayName>Timeweb Cloud Mail</displayName>
    <displayShortName>Timeweb</displayShortName>
    <incomingServer type="imap">
      <hostname>imap.timeweb.ru</hostname>
      <port>993</port>
      <socketType>SSL</socketType>
      <authentication>password-cleartext</authentication>
      <username>user@example.com</username>
    </incomingServer>
    <outgoingServer type="smtp">
      <hostname>smtp.timeweb.ru</hostname>
      <port>465</port>
      <socketType>SSL</socketType>
      <authentication>password-cleartext</authentication>
      <username>user@example.com</username>
    </outgoingServer>
  </emailProvider>
</clientConfig>
```

### Outlook Autodiscover

```bash
POST /autodiscover/autodiscover.xml
Content-Type: text/xml

<Autodiscover xmlns="http://schemas.microsoft.com/exchange/autodiscover/outlook/requestschema/2006">
  <Request>
    <EMailAddress>user@example.com</EMailAddress>
    <AcceptableResponseSchema>http://schemas.microsoft.com/exchange/autodiscover/outlook/responseschema/2006a</AcceptableResponseSchema>
  </Request>
</Autodiscover>
```

## 🧪 Тестирование

### Curl

```bash
# Health check
curl http://localhost:3000/health

# Thunderbird autoconfig
curl "http://localhost:3000/mail/config-v1.1.xml?emailaddress=test@example.com"

# Outlook autodiscover
curl -X POST http://localhost:3000/autodiscover/autodiscover.xml \
  -H "Content-Type: text/xml" \
  -d '<Autodiscover xmlns="http://schemas.microsoft.com/exchange/autodiscover/outlook/requestschema/2006">
    <Request>
      <EMailAddress>test@example.com</EMailAddress>
      <AcceptableResponseSchema>http://schemas.microsoft.com/exchange/autodiscover/outlook/responseschema/2006a</AcceptableResponseSchema>
    </Request>
  </Autodiscover>'
```

### Почтовые клиенты

#### Thunderbird

1. Откройте Thunderbird
2. Добавьте новый аккаунт
3. Введите email и пароль
4. Thunderbird автоматически найдет настройки через `autoconfig.example.com`

#### Outlook

1. Откройте Outlook
2. Файл → Добавить учетную запись
3. Введите email
4. Outlook автоматически найдет настройки через `autodiscover.example.com`

#### Apple Mail (iOS/macOS)

1. Настройки → Почта → Учетные записи
2. Добавить учетную запись → Другое
3. Введите email
4. Mail автоматически найдет настройки через `autoconfig.example.com`

## 🔍 Мониторинг

### Docker Health Check

```bash
docker ps
# Должен показывать "healthy" в статусе
```

### Логи

```bash
# Docker logs
docker logs -f mail-autoconfig

# Docker Compose logs
docker-compose logs -f mail-autoconfig
```

### Prometheus метрики (TODO)

Планируется добавить endpoint `/metrics` для Prometheus.

## 🛠️ Разработка

### Локальный запуск

```bash
# Клонируйте репозиторий
git clone https://github.com/traineratwot/mail-autoconfig.git
cd mail-autoconfig

# Установите Bun (если еще не установлен)
curl -fsSL https://bun.sh/install | bash

# Установите зависимости
bun install

# Создайте .env файл
cp .env.example .env

# Запустите сервер
bun run server.ts

# Или в dev режиме с hot reload
bun --watch server.ts
```

### Сборка Docker образа

```bash
# Локальная сборка
docker build -t mail-autoconfig:local .

# Multi-platform сборка
docker buildx build --platform linux/amd64,linux/arm64 -t mail-autoconfig:latest .
```

### Структура проекта

```
mail-autoconfig/
├── server.ts           # Основной сервер
├── package.json        # Зависимости
├── Dockerfile          # Docker образ
├── docker-compose.yml  # Docker Compose конфигурация
├── .env.example        # Пример переменных окружения
├── .dockerignore       # Исключения для Docker
└── README.md           # Документация
```

## 📊 Производительность

- **Размер образа**: ~50MB (Alpine-based)
- **Потребление памяти**: ~30-50MB
- **Время запуска**: <1s
- **Обработка запросов**: ~1000 req/s

## 🔒 Безопасность

- ✅ Запуск от непривилегированного пользователя
- ✅ Read-only файловая система
- ✅ No new privileges
- ✅ Health checks
- ✅ Минимальный attack surface (Alpine)

## 🐛 Troubleshooting

### Контейнер не запускается

```bash
# Проверьте логи
docker logs mail-autoconfig

# Проверьте переменные окружения
docker inspect mail-autoconfig | grep -A 20 Env
```

### Почтовый клиент не находит настройки

1. Проверьте DNS записи:
```bash
dig autoconfig.example.com
dig autodiscover.example.com
```

2. Проверьте доступность сервера:
```bash
curl -v http://autoconfig.example.com/health
```

3. Проверьте SSL сертификат (если используется HTTPS)

### Outlook не работает

Outlook требует HTTPS для autodiscover. Убедитесь, что:
- Настроен SSL сертификат
- `autodiscover.example.com` доступен по HTTPS

## 📝 Лицензия

MIT License - см. [LICENSE](LICENSE)

## 🤝 Вклад в проект

Pull requests приветствуются! Для больших изменений сначала откройте issue для обсуждения.

## 📧 Поддержка

- **Issues**: [GitHub Issues](https://github.com/traineratwot/mail-autoconfig/issues)
- **Discussions**: [GitHub Discussions](https://github.com/traineratwot/mail-autoconfig/discussions)

## 🌟 Благодарности

- [Bun](https://bun.sh) - Быстрый JavaScript runtime
- [Timeweb Cloud](https://timeweb.cloud) - Облачный хостинг

## 📚 Полезные ссылки

- [Mozilla Autoconfig](https://wiki.mozilla.org/Thunderbird:Autoconfiguration)
- [Microsoft Autodiscover](https://docs.microsoft.com/en-us/exchange/client-developer/web-service-reference/autodiscover-web-service-reference-for-exchange)
- [Apple Mail Configuration](https://developer.apple.com/business/documentation/Configuration-Profile-Reference.pdf)

---

Made with ❤️ by [traineratwot](https://github.com/traineratwot)