# Uruchomienie

Wymagania: Python 3.11+ i Node.js 22.12+.

## Przygotowanie projektu

W katalogu głównym projektu (PowerShell):

```powershell
python -m venv .venv
.\.venv\Scripts\python -m pip install -r requirements.txt
.\.venv\Scripts\python scripts/prepare_wavetables.py --download
npm.cmd --prefix frontend install
```

## Backend

W katalogu głównym projektu:

```powershell
.\.venv\Scripts\python -m uvicorn server.main:app --host 127.0.0.1 --port 8000 --reload
```

## Frontend

W drugim terminalu, w katalogu głównym projektu:

```powershell
npm.cmd --prefix frontend run dev
```

Otwórz http://localhost:5173. Dokumentacja API: http://127.0.0.1:8000/docs.

Zatrzymanie: `Ctrl+C` w obu terminalach.
