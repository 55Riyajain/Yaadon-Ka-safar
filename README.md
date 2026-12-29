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

> **Note:** This repository includes a FastAPI backend with PostgreSQL/Supabase support. The frontend still uses demonstration data and `localStorage`; it is not yet connected to the backend API.

### Backend Database Setup

Copy `backend/.env.example` to `backend/.env` and replace the placeholders with your PostgreSQL/Supabase connection details and required backend secrets. The backend loads this file regardless of the working directory. Never commit `backend/.env`; install the PostgreSQL driver with `python -m pip install -r backend/requirements.txt`.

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
