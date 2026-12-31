# Yaadon Ka Safar — Family Memory Companion

*Every voice has a story. Every story deserves to live forever.*

A private, multilingual family heritage platform for preserving spoken stories, written memories, heirloom photographs, generational family trees, milestones, and printable keepsake Memory Books—across 11 Indian languages.

![React](https://img.shields.io/badge/React-19-231912?style=flat-square&logo=react&logoColor=F6E9DF)
![Vite](https://img.shields.io/badge/Vite-8-B2572E?style=flat-square&logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-594738?style=flat-square&logo=tailwindcss&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-0.115-3E2719?style=flat-square&logo=fastapi&logoColor=white)
![Python](https://img.shields.io/badge/Python-3.10+-736050?style=flat-square&logo=python&logoColor=white)
![Languages](https://img.shields.io/badge/Languages-11-B2572E?style=flat-square)

---

## Table of Contents

- [Overview](#overview)
- [Features](#features)
- [Supported Languages](#supported-languages)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Getting Started](#getting-started)
  - [Prerequisites](#prerequisites)
  - [1. Frontend Setup](#1-frontend-setup)
  - [2. Backend Setup](#2-backend-setup)
  - [Environment Variables](#environment-variables)
- [Available Scripts](#available-scripts)
- [Main Backend API Endpoints](#main-backend-api-endpoints)
- [Local Storage & Fallback Mode](#local-storage--fallback-mode)
- [Security Notes](#security-notes)

---

## Overview

**Yaadon Ka Safar** brings voice memories, photographs, family relationships, and gentle call reminders together in one calm, private workspace designed for multi-generational families.

- **Single-language UI switching**: Selecting a language in **Profile & Settings** or from the top bar switcher updates the entire interface into one language at a time—no mixed bilingual labels.
- **Save & Delete controls everywhere**: Every feature includes localized **Save / Saved** and **Delete** actions with inline **Confirm / Cancel** prompts (never browser `alert`/`confirm` popups).
- **Warm, professional design**: Cream, parchment, espresso, and terracotta heritage palette with crisp hairline borders and clean print styling for keepsake books.

---

## Features

- **Warm Heirloom Design** — Cream and beige canvas, chestnut brown and soft orange accents, editorial serif/sans typography (`Fraunces` & `DM Sans`), and responsive layouts for desktop, tablet, and mobile.
- **Interactive Authentication** — Rotating family memory slideshow on the Login page, quick family profile switcher (**Ananya**, **Dadaji**, **Dadi**), Password and One-Time Code demo login (`2468`), live email validation, Caps Lock detection, Remember Me, and inline Forgot Password flow.
- **Family Dashboard** — Personalized welcome greeting, total memories & voice duration overview, featured story spotlight, recent memories, and quick action shortcuts.
- **Voice Memory Recorder** — Memory title, family member selector (or custom name), **Hindi / English** language toggle, visual microphone button with waveform animation, audio preview player, conversation prompts, and sample photo attachment.
- **Memory Library & Details** — Live search, filter by family member and category, sort options, grid/list toggle, reading prose with drop cap, transcript tab, favorites, copy link, and delete.
- **Family Timeline** — Chronological milestones grouped by decade with decade filters and ascending/descending sort order.
- **Ask Your Family History** — Chat-style interface with example questions, simulated answers grounded in sample memories, and clickable links back to source stories.
- **Family Members & Spaces** — Generation filters, member profiles with their saved memories, invite link copy, add-member modal, and multiple family archive spaces.
- **Client-Side Persistence** — All edits, new memories, spaces, members, and profile changes persist in `localStorage` with a one-click reset option in Settings.

> **Note:** Email/password signup and sign-in use the FastAPI backend. The local test account remains available for previewing the app. Dashboard, family, memory, timeline, and gallery features use their backend endpoints where implemented; other workspace data is still stored in the browser.

### Backend Python Requirements and Database Setup

The backend requires **Python 3.10 or newer**. Install its direct Python dependencies from the repository root:

```bash
python -m pip install -r backend/requirements.txt
```

The root-level `requirements.txt` includes the same backend requirements, so `python -m pip install -r requirements.txt` also works. The backend dependencies are:

| Package in `backend/requirements.txt` | Python module / command | Purpose |
| --- | --- | --- |
| `fastapi` | `fastapi` | REST API framework |
| `uvicorn[standard]` | `uvicorn` | ASGI server used to run the API |
| `SQLAlchemy` | `sqlalchemy` | Database ORM and SQL toolkit |
| `psycopg[binary]` | `psycopg` | PostgreSQL driver |
| `pydantic` | `pydantic` | Request and response validation |
| `pydantic-settings` | `pydantic_settings` | Environment-based application settings |
| `python-dotenv` | `dotenv` | Load settings from `backend/.env` |
| `python-multipart` | `multipart` | Handle uploaded audio and media |
| `email-validator` | `email_validator` | Validate account email addresses |
| `httpx` | `httpx` | HTTP calls to Sarvam and Supabase Storage |
| `bcrypt` | `bcrypt` | Password hashing |
| `PyJWT` | `jwt` | Create and validate authentication tokens |

Python standard-library modules (such as `datetime`, `json`, `logging`, `pathlib`, and `uuid`) are included with Python and do not need separate installation. Transitive packages are installed automatically by pip.

Copy `backend/.env.example` to `backend/.env` and replace the placeholders with your PostgreSQL/Supabase connection details and required backend secrets. The backend loads this file regardless of the working directory. Never commit `backend/.env`.

### Run the connected app locally

1. Configure `backend/.env`, then start the API from the repository root with `python -m uvicorn app.main:app --app-dir backend --reload --port 8000`.
2. Start the frontend with `cd frontend` and `npm run dev`. Vite proxies `/api` requests to `http://127.0.0.1:8000` by default; set `VITE_API_PROXY_TARGET` in `frontend/.env.local` to use a different backend URL.
3. For a separately hosted frontend and API, set `VITE_API_BASE_URL` to the API origin when building the frontend and include the frontend origin in the backend's `ALLOWED_ORIGINS`.
4. For a single Render service, build `frontend/dist` before starting Uvicorn. FastAPI serves the React app and `/api` on the same origin, so leave `VITE_API_BASE_URL` unset. Configure `DATABASE_URL`, `JWT_SECRET_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `SARVAM_API_KEY` in Render's environment.

### Application Routes

| Feature | Route | Description |
| --- | --- | --- |
| **Home / Welcome** | `/` · `/welcome` | Public landing page showcasing every platform feature, generational tree preview, life chapters, and privacy overview. |
| **Family Dashboard** | `/dashboard` | Central overview of archive stats, recent memories, uploaded photos, upcoming events, and quick actions. |
| **Record a Memory** | `/record` | Record live audio, upload clips, or write stories with transcripts, playback, save, and delete controls. |
| **Memory Library** | `/library` | Browse, filter, edit, bookmark/save, play, and delete spoken and written family memories. |
| **Memory Details** | `/memories/:id` | Full view of a memory with audio narration, transcript, linked photos, metadata editing, save, and delete. |
| **Photo Gallery** | `/gallery` | Preserve heirloom photographs, albums, letters, and time capsules in grid or list view with save and delete actions. |
| **Memory Book** | `/memory-book` | Curate selected memories and photos chronologically into custom, print-ready keepsake volumes (print or save as PDF). |
| **Family Tree** | `/members` | Map grandparents, parents, siblings, cousins, and children across generations with photos and relationships. |
| **Family Timeline** | `/timeline` | Explore family milestones, anniversaries, and recorded memories in chronological order. |
| **Call Family More** | `/connect` | Track birthdays, call reminders, reunions, and conversation prompts to stay in touch with relatives. |
| **Ask Family History** | `/ask-history` | Ask grounded questions about your saved family archive and manage saved answers without inventing facts. |
| **Create Family Space** | `/create-space` | Create separate private spaces for maternal, paternal, or extended branches with automatic draft restoration. |
| **Profile & Settings** | `/settings` | Manage user profile, family space privacy, app language (11 languages), local data reset, and sign-out. |

---

## Supported Languages

The interface switches completely to the selected language (synced between the top bar language switcher and **Profile & Settings**):

| Code | Language | Native Name |
| --- | --- | --- |
| `en` | English | English |
| `hi` | Hindi | हिन्दी |
| `mr` | Marathi | मराठी |
| `bn` | Bengali | বাংলা |
| `ta` | Tamil | தமிழ் |
| `te` | Telugu | తెలుగు |
| `gu` | Gujarati | ગુજરાતી |
| `pa` | Punjabi | ਪੰਜਾਬੀ |
| `kn` | Kannada | ಕನ್ನಡ |
| `ml` | Malayalam | മലയാളം |
| `or` | Odia | ଓଡ଼ିଆ |

---

## Tech Stack

### Frontend
- **React 19** + **React Router 7**
- **Vite 8**
- **Tailwind CSS 4** (`@tailwindcss/vite`)
- **Lucide React** icons
- Typography: **Fraunces** (headings) & **DM Sans** (UI/body)

### Backend
- **Python 3.10+** + **FastAPI**
- **SQLAlchemy 2** + **PostgreSQL** (`psycopg[binary]`, Supabase)
- **Supabase Storage** (private bucket with time-limited signed URLs)
- **JWT Authentication** (`PyJWT`, `bcrypt`)
- **Sarvam AI** integrations (`Saaras` STT, `Sarvam 105B` LLM, `Mayura` Translate, `Bulbul` TTS, Document AI, and Voice Agents)

---

## Project Structure

```text
yaadon-ka-safar/
├── frontend/                  # React + Vite + Tailwind CSS application
│   ├── index.html
│   ├── package.json
│   ├── vite.config.js
│   └── src/
│       ├── components/        # Navbar, Sidebar, Button, MemoryCard, SaveDeleteBar, dashboard widgets
│       ├── data/              # Seed/demo metadata and image references
│       ├── hooks/             # useMemories state and localStorage persistence
│       ├── i18n/              # LanguageContext, translations.js, extraLanguages.js, fullUiPacks.js
│       ├── layouts/           # DashboardLayout shell
│       ├── pages/             # All 13 application pages
│       ├── routes/            # AppRoutes.jsx
│       ├── services/          # API client helpers
│       ├── utils/             # Shared formatting & helper utilities
│       ├── App.jsx
│       ├── index.css          # Tailwind v4 @theme design tokens and print styles
│       └── main.jsx
├── backend/                   # Python FastAPI REST API
│   ├── .env.example
│   ├── requirements.txt
│   ├── supabase/              # Database schema / storage resources
│   └── app/
│       ├── models/            # SQLAlchemy models
│       ├── routes/            # Auth, family, tree, memories, photos, gallery, timeline, chat, sarvam
│       ├── schemas/           # Pydantic request/response schemas
│       ├── services/          # Business logic, storage, and Sarvam AI clients
│       ├── utils/             # Security and helper utilities
│       ├── database.py
│       └── main.py
├── public/                    # Static public assets
├── package.json               # Root scripts (serves frontend/ on port 3000)
├── vite.config.ts             # Root Vite configuration
└── README.md
```

---

## Getting Started

### Prerequisites

- **Node.js 18+** and `npm`
- *(Optional, for backend)* **Python 3.10+**, a **Supabase** project (PostgreSQL + private Storage bucket), and a **Sarvam AI** API key

### 1. Frontend Setup

**Option A — Run from project root (serves on port `3000`):**

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

**Option B — Run standalone inside `frontend/` (default Vite port `5173`):**

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`.

### 2. Backend Setup

**macOS / Linux:**

```bash
cd backend
python3 -m venv venv
source venv/bin/activate
pip install --upgrade pip
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload --port 8000
```

**Windows (PowerShell):**

```powershell
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
copy .env.example .env
uvicorn app.main:app --reload --port 8000
```

Once running:
- **Health Check:** `http://127.0.0.1:8000/api/health`
- **Swagger UI Docs:** `http://127.0.0.1:8000/docs`

See [`backend/README.md`](backend/README.md) for detailed Supabase and Sarvam AI setup notes.

### Environment Variables

All **secret API keys** go strictly in **`backend/.env`** (never inside `frontend/` code, and never commit `.env` to Git):

1. Copy `backend/.env.example` to `backend/.env`.
2. Fill in your backend credentials:

| Variable | File | Description |
| --- | --- | --- |
| `ALLOWED_ORIGINS` | `backend/.env` | Comma-separated frontend URLs (e.g., `http://localhost:5173,http://localhost:3000`) |
| `DATABASE_URL` | `backend/.env` | Supabase PostgreSQL connection string (SSL required) |
| `JWT_SECRET_KEY` | `backend/.env` | Strong random secret (32+ chars) for signing auth tokens |
| `SUPABASE_URL` | `backend/.env` | Your Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | `backend/.env` | Server-side Supabase service role key (never expose to frontend) |
| `SUPABASE_STORAGE_BUCKET` | `backend/.env` | Private bucket name (default: `family-memories`) |
| `SARVAM_API_KEY` | `backend/.env` | Server-side Sarvam AI API key for STT, LLM, Translate, and TTS |
| `SARVAM_VOICE_AGENTS_API_KEY` | `backend/.env` | Optional Sarvam Voice Agents / Samvaad key (with `SARVAM_ORG_ID` and `SARVAM_WORKSPACE_ID`) |
| `BACKEND_URL` | root `.env` | Local Vite `/api` proxy target (default: `http://127.0.0.1:8000`) |
| `VITE_API_BASE_URL` | root or `frontend/.env` | Hosted backend URL when running frontend separately (leave empty for local proxy) |

Generate a secure JWT secret with:

```bash
python -c "import secrets; print(secrets.token_urlsafe(48))"
```

*(Note: `GEMINI_API_KEY` in root `.env.example` is only a default platform placeholder; this app routes AI features through Sarvam AI on the backend.)*

---

## Available Scripts

| Scope | Command | Purpose |
| --- | --- | --- |
| Root | `npm run dev` | Start Vite dev server on port `3000` (`0.0.0.0`) |
| Root | `npm run build` | Production build |
| Root | `npm run preview` | Preview production build |
| Root | `npm run lint` | Run TypeScript type check (`tsc --noEmit`) |
| Frontend | `cd frontend && npm run dev` | Start standalone Vite dev server on port `5173` |
| Frontend | `cd frontend && npm run lint` | Run ESLint across `frontend/` |

---

## Main Backend API Endpoints

| Area | Method | Endpoint |
| --- | --- | --- |
| Auth | `POST` | `/api/auth/register` · `/api/auth/login` |
| Auth | `GET` / `PUT` | `/api/auth/me` |
| Family | `GET` / `POST` / `PUT` | `/api/families` · `/api/families/me` · `/api/families/{family_id}` |
| Members | `GET` / `POST` / `PUT` / `DELETE` | `/api/families/{family_id}/members[/{member_id}]` |
| Memories | `GET` / `POST` / `PUT` / `DELETE` | `/api/memories[/{memory_id}]` |
| Sarvam STT / LLM / TTS | `POST` | `/api/memories/{memory_id}/transcribe` · `/generate-story` · `/narrate` |
| Timeline | `GET` | `/api/timeline` |
| Ask History | `POST` | `/api/chat/ask` |
| Sarvam AI Suite | `GET` / `POST` / `DELETE` | `/api/sarvam/*` (capabilities, chat, Prism, Saaras, Bulbul, Dictate, Translate, Document AI, Voices, Dubbing, Samvaad) |

---

## Local Storage & Fallback Mode

When running the frontend **without** the FastAPI backend, the app operates smoothly in local browser mode using `localStorage`:
- Memories, photos, albums, family members, reminders, memory books, saved items, language preference, and space drafts persist locally in the browser.
- You can clear all local data at any time from **Profile & Settings**.
- Backend-only AI capabilities (live server transcription, cloud TTS narration, multi-device sync, and server-side grounded Q&A) require the FastAPI backend and configured API keys.

---

## Security Notes

- Never commit `.env` files, API keys, or secrets to Git.
- Keep `SARVAM_API_KEY`, `SARVAM_VOICE_AGENTS_API_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` strictly on the backend.
- Keep the Supabase Storage bucket private (`SUPABASE_STORAGE_PUBLIC=false`) so media is delivered through signed URLs.
- All `/api/sarvam/*` endpoints require a valid JWT bearer token.
