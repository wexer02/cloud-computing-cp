# Project Setup & Execution Guide

This guide provides instructions on how to set up, configure, and run the Multi-Tenant SaaS application on a new or different computer.

---

## 📋 Prerequisites

Choose one of the following setups based on your preference:

### Option A: Docker (Recommended)
- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (macOS / Windows) or Docker Engine + Docker Compose Plugin (Linux).

### Option B: Native / Local Host
- [Node.js](https://nodejs.org/) (v18.x or v20.x+) and `npm`
- [PostgreSQL](https://www.postgresql.org/) (v15.x+)
- [Git](https://git-scm.com/)

---

## 🚀 Method 1: Running with Docker Compose (Recommended)

Docker Compose starts PostgreSQL (with automated schema and RLS initialization), the Express backend, and the Vite frontend with a single command.

### 1. Clone the Repository
```bash
git clone <your-repository-url>
cd cloud-computing
```

### 2. Start Development Environment
```bash
docker compose up --build
```
> **Note:** On older Docker CLI versions, use `docker-compose up --build`.

**Running Services:**
| Service | URL | Description |
| :--- | :--- | :--- |
| **Frontend** | `http://localhost:5173` | React SPA with Hot Module Replacement (HMR) |
| **Backend API** | `http://localhost:3000` | Express REST API with live reload (nodemon) |
| **PostgreSQL** | `localhost:5432` | Postgres 15 database initialized with RLS policies |

---

### 3. (Optional) Run Production Containers
To test production multi-stage builds and Nginx reverse proxy locally:
```bash
docker compose -f docker-compose.prod.yml up --build
```
- **Frontend:** `http://localhost:8080` (Served via Nginx)
- **Backend:** `http://localhost:3000`

---

## 💻 Method 2: Running Locally Without Docker

### Step 1: PostgreSQL Setup

1. Start your local PostgreSQL service.
2. Open `psql` as a superuser:
   ```bash
   psql -U postgres
   ```
3. Create the database and the non-superuser application role:
   ```sql
   CREATE DATABASE saas_db;
   CREATE USER app_user WITH PASSWORD 'app_password' NOSUPERUSER NOBYPASSRLS;
   \c saas_db
   ```
4. Execute the database initialization scripts and migrations in order:
   ```bash
   psql -U postgres -d saas_db -f db/init/01_schema.sql
   psql -U postgres -d saas_db -f db/init/02_auth_functions.sql
   psql -U postgres -d saas_db -f db/migrations/20260817_teams.sql
   psql -U postgres -d saas_db -f db/migrations/20260824_labels_and_tenant_name.sql
   ```

---

### Step 2: Backend Setup

1. Navigate to `backend/`:
   ```bash
   cd backend
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Create a `.env` file in `backend/.env`:
   ```env
   PORT=3000
   DATABASE_URL=postgres://app_user:app_password@localhost:5432/saas_db
   JWT_SECRET=super_secret_jwt_key_12345
   ```
4. Start the backend development server:
   ```bash
   npm run dev
   ```

---

### Step 3: Frontend Setup

1. Open a new terminal and navigate to `frontend/`:
   ```bash
   cd frontend
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Start the Vite development server:
   ```bash
   npm run dev
   ```
4. Open `http://localhost:5173` in your browser.

---

## 🧪 Testing & Tenant Isolation Verification

This project enforces strict PostgreSQL Row-Level Security (RLS) policies. To verify that cross-tenant access is blocked and data isolation holds:

1. Open a terminal in the `backend/` directory.
2. Run the automated test suite:
   ```bash
   node testIsolation.js
   ```
   *(or `npm run test:isolation`)*

---

## 🛠️ Common Troubleshooting

- **Port 5432 / 3000 / 5173 Conflict:**
  Ensure no background Postgres instance or existing Node process is occupying these ports.
- **Resetting Docker Database:**
  If you need to reset the database volume and rerun initialization scripts from scratch:
  ```bash
  docker compose down -v
  docker compose up --build
  ```
- **Permission Errors in Postgres:**
  Ensure the backend connects using `app_user` rather than the `postgres`/`root` owner role so that Row Level Security is enforced.
