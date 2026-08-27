install:
	cd backend && pip install -r requirements.txt
	cd frontend && npm install

migrate:
	cd backend && alembic upgrade head

dev:
	cd backend && uvicorn main:app --reload --port 8000 &
	cd frontend && npm run dev

test:
	cd backend && pytest tests/ -v

build:
	cd frontend && npm run build
