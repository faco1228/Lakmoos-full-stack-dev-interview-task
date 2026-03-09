.PHONY: up down clean dev logs start

# Start everything — backend, database and frontend
start:
	docker compose up -d --build
	cd frontend && npm install && npm run dev

# Start backend + database only
up:
	docker compose up -d --build

# Stop containers (data preserved)
down:
	docker compose down

# Stop containers and delete all DB data
clean:
	docker compose down -v

# Start frontend dev server only
dev:
	cd frontend && npm install && npm run dev

# Show backend logs
logs:
	docker compose logs -f backend