.PHONY: setup backend frontend build run test reset clean

setup:
	cd backend && uv venv --python 3.12 .venv && uv pip install --python .venv/bin/python -r requirements-dev.txt
	cd frontend && npm install

backend:
	cd backend && .venv/bin/uvicorn app.main:app --reload --port 8000

frontend:
	cd frontend && npm run dev

build:
	cd frontend && npm run build

run: build
	cd backend && .venv/bin/uvicorn app.main:app --host 0.0.0.0 --port 8000

test:
	cd backend && .venv/bin/python -m pytest -q

reset:
	curl -s -X POST http://127.0.0.1:8000/api/demo/reset && echo

clean:
	rm -rf frontend/dist backend/data/drw.db backend/data/drw.db-shm backend/data/drw.db-wal
