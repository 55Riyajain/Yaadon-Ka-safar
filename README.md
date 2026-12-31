# Yaadon Ka Safar — Family Memory Companion

> *Every voice has a story. Every story deserves to live forever.*

A warm, modern, and responsive **React.js** frontend designed to help families record loved ones' voices, preserve written stories and heirloom photographs, explore a chronological family timeline, and rediscover cherished memories across generations.

![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?style=flat-square&logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)
![React Router](https://img.shields.io/badge/React_Router-7-CA4245?style=flat-square&logo=reactrouter&logoColor=white)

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

---

## Pages & Routes

| Page | Route | Description |
| :--- | :--- | :--- |
| Landing Page | `/` | Hero showcase, how it works, featured stories, and footer |
| Login Page | `/login` | Interactive sign-in with slideshow, profile switcher, Password & OTP tabs |
| Signup Page | `/signup` | New account form connected to Create Family Space |
| Family Dashboard | `/dashboard` | Welcome overview, stats, featured memory, and quick actions |
| Create Family Space | `/create-space` | Create and switch between private family archives with live preview |
| Record a Memory | `/record` | Bilingual microphone studio with prompts and audio preview |
| Memory Library | `/library` | Searchable, filterable archive in grid or list view |
| Memory Details | `/memories/:id` | Full photo, audio playback, written story, and transcript tabs |
| Family Timeline | `/timeline` | Memories arranged chronologically by decade |
| Ask Your Family History | `/ask-history` | Demonstration Q&A chat referencing saved memories |
| Family Members | `/members` | Relative profiles with generation filters and saved stories |
| Profile and Settings | `/settings` | Edit profile, language preferences, space settings, and demo reset |

---

## Tech Stack

- **React.js** (JavaScript / JSX)
- **React Router** (`react-router-dom`)
- **Tailwind CSS** (v4 with `@tailwindcss/vite`)
- **Vite**
- **Lucide React** (icons)
- **localStorage** (temporary client-side persistence)

---

## Folder Structure

```text
yaadon-ka-safar/
└── frontend/
    ├── public/
    │   ├── images/
    │   └── icons/
    ├── src/
    │   ├── assets/
    │   │   ├── images/
    │   │   └── icons/
    │   ├── components/
    │   │   ├── Button.jsx
    │   │   ├── FamilyMemberCard.jsx
    │   │   ├── Footer.jsx
    │   │   ├── MemoryCard.jsx
    │   │   ├── Navbar.jsx
    │   │   ├── Sidebar.jsx
    │   │   └── TimelineItem.jsx
    │   ├── data/
    │   │   ├── familyMembers.js
    │   │   └── memories.js
    │   ├── hooks/
    │   │   └── useMemories.js
    │   ├── layouts/
    │   │   └── DashboardLayout.jsx
    │   ├── pages/
    │   │   ├── AskFamilyHistory.jsx
    │   │   ├── CreateFamilySpace.jsx
    │   │   ├── Dashboard.jsx
    │   │   ├── FamilyMembers.jsx
    │   │   ├── FamilyTimeline.jsx
    │   │   ├── LandingPage.jsx
    │   │   ├── Login.jsx
    │   │   ├── MemoryDetails.jsx
    │   │   ├── MemoryLibrary.jsx
    │   │   ├── RecordMemory.jsx
    │   │   ├── Settings.jsx
    │   │   └── Signup.jsx
    │   ├── routes/
    │   │   └── AppRoutes.jsx
    │   ├── App.css
    │   ├── App.jsx
    │   ├── index.css
    │   └── main.jsx
    ├── eslint.config.js
    ├── index.html
    ├── package.json
    ├── README.md
    └── vite.config.js
