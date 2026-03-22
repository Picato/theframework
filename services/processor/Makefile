.PHONY: install dev build start typecheck docker-build docker-run

install:
	npm install

dev:
	npm run dev

build:
	npm run build

start:
	npm run start

typecheck:
	npm run typecheck

docker-build:
	docker build -t conek-processor .

docker-run:
	docker run -p 8000:8000 --env-file .env conek-processor
