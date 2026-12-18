# StudyAI — AI-Powered Personalized Learning & Assessment Platform

StudyAI is a web application built to help students turn their lecture notes, textbooks, and study handouts (PDF, DOCX, TXT) into structured summaries, interactive flashcards, AI-generated practice quizzes, personalized exam timetables, performance analytics, and an interactive study assistant.

---

## What Each Part Does (In Simple Terms)

- **Frontend (`frontend/` folder):** The visual website you interact with in your web browser (built with React).
- **Backend (`backend/` folder):** The engine behind the scenes that reads your uploaded files, saves your progress, grades quizzes, and talks to the AI (built with Python and FastAPI).
- **Database (`backend/studyai.db`):** A private local file that securely stores your student account, uploaded notes, flashcards, quiz scores, and study schedules. You can also switch it to PostgreSQL later by changing one line in `.env`.
- **Uploads (`uploads/` folder):** Safely stores the study files you upload.

---

## Project Folder Structure

```text
studyAI/
├── backend/
│   ├── app/
│   │   ├── ai/          # LLM integration (OpenAI / Gemini / Demo Mode)
│   │   ├── database/    # SQLAlchemy database connection
│   │   ├── models/      # 10+ database tables (Users, Documents, Quizzes, etc.)
│   │   ├── routes/      # REST API endpoints
│   │   ├── schemas/     # Request & response validation
│   │   ├── services/    # Auth, PDF/DOCX/TXT extraction, Scheduler, Analytics
│   │   ├── config.py
│   │   └── main.py
│   ├── tests/           # Automated backend test suite
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/  # Logo, Layout, Demo Mode banner
│   │   ├── hooks/       # Login session manager
│   │   ├── pages/       # Dashboard, Materials, Summaries, Flashcards, Quizzes, Planner, Analytics, Assistant, Settings
│   │   ├── services/    # API communication
│   │   ├── App.jsx
│   │   ├── index.css
│   │   └── main.jsx
│   ├── index.html
│   ├── package.json
│   └── vite.config.js
├── uploads/
├── .env.example
├── .env
├── start_backend.bat    # Easy 1-click backend starter for Windows
├── start_frontend.bat   # Easy 1-click frontend starter for Windows
└── README.md
```

---

## How to Run StudyAI on Windows 11 Pro

### Easiest Way (Double-Click Scripts)

1. Open the folder `c:\Users\hi\studyAI` in **File Explorer**.
2. Double-click **`start_backend.bat`**. A black command window will open and show `Uvicorn running on http://127.0.0.1:8000`. Keep this window open.
3. Double-click **`start_frontend.bat`**. A second window will open and show `Local: http://localhost:5173/`. Keep this window open too.
4. Open **Microsoft Edge** or **Google Chrome** and go to:
   **`http://localhost:5173`**

---

### Running Manually in Terminal (PowerShell)

If you prefer typing commands yourself:

#### Terminal 1 — Start the Backend Server
1. Open **PowerShell** (or Windows Terminal).
2. Run:
   ```powershell
   cd c:\Users\hi\studyAI\backend
   .\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
   ```
3. Expected output: `Uvicorn running on http://127.0.0.1:8000`.

#### Terminal 2 — Start the Frontend Server
1. Open a **second** PowerShell window.
2. Run:
   ```powershell
   cd c:\Users\hi\studyAI\frontend
   npm.cmd run dev
   ```
   *(Note: Using `npm.cmd` avoids Windows PowerShell script execution policy warnings.)*
3. Expected output: `Local: http://localhost:5173/`.
4. Open your browser to `http://localhost:5173`.

---

## Connecting a Real AI API Key (Optional)

Out of the box, StudyAI runs in **Demo Mode** when no API key is set—it still reads your actual uploaded PDF/DOCX/TXT files and extracts summaries, flashcards, quiz questions, and Q&A excerpts so you can test every feature immediately (and clearly labels Demo Mode in the interface).

To enable full Generative AI with OpenAI or Google Gemini:

1. Open the file `c:\Users\hi\studyAI\.env` in **Notepad**.
2. Paste **one** of the following:
   - For Google Gemini:
     ```env
     AI_PROVIDER=gemini
     GEMINI_API_KEY=your_gemini_api_key_here
     ```
   - For OpenAI:
     ```env
     AI_PROVIDER=openai
     OPENAI_API_KEY=your_openai_api_key_here
     ```
3. Save the file and restart `start_backend.bat`.

---

## Fresh Installation Instructions (If Setting Up on Another PC)

1. Install **Python 3.12** and **Node.js (LTS)**.
2. Backend setup:
   ```powershell
   cd c:\Users\hi\studyAI\backend
   python -m venv .venv
   .\.venv\Scripts\python.exe -m pip install -r requirements.txt
   ```
3. Frontend setup:
   ```powershell
   cd c:\Users\hi\studyAI\frontend
   npm.cmd install
   ```
4. Copy `.env.example` to `.env` in `c:\Users\hi\studyAI\`.

---

## Running Automated Tests

To verify all backend APIs, database models, file uploads, quizzes, study planner, and analytics:

```powershell
cd c:\Users\hi\studyAI\backend
.\.venv\Scripts\python.exe -m pytest -v
```

To verify the frontend production build:

```powershell
cd c:\Users\hi\studyAI\frontend
npm.cmd run build
```
