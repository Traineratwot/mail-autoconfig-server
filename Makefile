.PHONY: build run stop logs clean test

# Сборка образа
build:
	docker build -t mail-autoconfig:latest .

# Запуск в dev режиме
run:
	docker-compose up -d

# Остановка
stop:
	docker-compose down

# Логи
logs:
	docker-compose logs -f

# Полная очистка
clean:
	docker-compose down -v
	docker rmi mail-autoconfig:latest

# Тест
test:
	@echo "=== Testing Thunderbird autoconfig ==="
	@curl -s "http://localhost:3000/mail/config-v1.1.xml?emailaddress=test@example.com" | head -n 10
	@echo ""
	@echo "=== Testing .well-known ==="
	@curl -s "http://localhost:3000/.well-known/autoconfig/mail/config-v1.1.xml?emailaddress=test@example.com" | head -n 10
	@echo ""
	@echo "=== Testing Outlook autodiscover ==="
	@curl -s -X POST http://localhost:3000/autodiscover/autodiscover.xml \
		-H "Content-Type: text/xml" \
		-d '<Autodiscover xmlns="http://schemas.microsoft.com/exchange/autodiscover/outlook/requestschema/2006"><Request><EMailAddress>test@example.com</EMailAddress><AcceptableResponseSchema>http://schemas.microsoft.com/exchange/autodiscover/outlook/responseschema/2006a</AcceptableResponseSchema></Request></Autodiscover>' | head -n 10
	@echo ""
	@echo "=== Testing health check ==="
	@curl -s http://localhost:3000/health | jq .
	@echo ""
	@echo "=== Testing editor (requires auth if EDITOR_USER set) ==="
	@curl -s -o /dev/null -w "Editor status: %{http_code}\n" http://localhost:3000/editor

# Продакшен сборка
prod-build:
	docker build -t mail-autoconfig:latest .
	docker tag mail-autoconfig:latest ghcr.io/traineratwot/mail-autoconfig:latest

# Продакшен запуск
prod-run:
	docker-compose -f docker-compose.prod.yml up -d
