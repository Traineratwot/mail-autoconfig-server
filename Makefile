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
	@echo "Testing Thunderbird autoconfig..."
	@curl -s "http://localhost:3000/mail/config-v1.1.xml?emailaddress=test@example.com" | head -n 5
	@echo "\nTesting health check..."
	@curl -s "http://localhost:3000/health" | jq .

# Продакшен сборка
prod-build:
	docker build -t mail-autoconfig:latest .
	docker tag mail-autoconfig:latest ghcr.io/yourname/mail-autoconfig:latest

# Продакшен запуск
prod-run:
	docker-compose -f docker-compose.prod.yml up -d