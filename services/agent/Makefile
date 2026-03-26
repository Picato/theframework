.PHONY: dev build start typecheck docker-build docker-run docker-stop

SERVICE_NAME=conek-agent
PORT=8001

# ── Development ───────────────────────────────────────────────

dev:
	npm run dev

build:
	npm run build

start:
	npm run start

typecheck:
	npm run typecheck

install:
	npm install

# ── Docker ────────────────────────────────────────────────────

docker-build:
	docker build -t $(SERVICE_NAME) .

docker-run:
	docker run -d \
		--name $(SERVICE_NAME) \
		--env-file .env \
		-p $(PORT):$(PORT) \
		$(SERVICE_NAME)

docker-stop:
	docker stop $(SERVICE_NAME) && docker rm $(SERVICE_NAME)

docker-logs:
	docker logs -f $(SERVICE_NAME)

docker-restart: docker-stop docker-run

# ── Telegram ──────────────────────────────────────────────────

# Set the Telegram webhook (requires TELEGRAM_BOT_TOKEN and AGENT_SERVICE_URL in .env)
set-webhook:
	@export $$(cat .env | grep -v '^#' | xargs) && \
	curl -X POST "https://api.telegram.org/bot$${TELEGRAM_BOT_TOKEN}/setWebhook" \
		-H "Content-Type: application/json" \
		-d "{\"url\": \"$${AGENT_SERVICE_URL}/webhook/telegram\"}"

delete-webhook:
	@export $$(cat .env | grep -v '^#' | xargs) && \
	curl -X POST "https://api.telegram.org/bot$${TELEGRAM_BOT_TOKEN}/deleteWebhook"

webhook-info:
	@export $$(cat .env | grep -v '^#' | xargs) && \
	curl "https://api.telegram.org/bot$${TELEGRAM_BOT_TOKEN}/getWebhookInfo"
