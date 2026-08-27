# Cloud Deployment Guide — Multi-Tenant SaaS App

This guide details how to deploy the Multi-Tenant SaaS Project Management application to production on **Google Cloud Platform (GCP)** using **Cloud Run** and **Cloud SQL (PostgreSQL)**, or locally using production Docker containers.

---

## 1. Local Production Verification

Before deploying to GCP, verify the production multi-stage Docker builds locally:

```bash
# Build and start production containers
docker-compose -f docker-compose.prod.yml up --build -d

# Verify containers are running
docker-compose -f docker-compose.prod.yml ps

# Run the automated tenant isolation verification test against production containers
node backend/testIsolation.js
```

The frontend will be available at `http://localhost:8080` (served via Nginx), and the API at `http://localhost:3000`.

---

## 2. Google Cloud Platform Deployment (Cloud Run + Cloud SQL)

### Prerequisites
- GCP Account with an active billing project
- Google Cloud CLI (`gcloud`) installed locally
- Docker installed locally

```bash
# Authenticate gcloud CLI
gcloud auth login
gcloud config set project YOUR_PROJECT_ID
```

---

### Step 1: Create Postgres Database on Cloud SQL

```bash
# Enable required GCP APIs
gcloud services enable sqladmin.googleapis.com run.googleapis.com containerregistry.googleapis.com

# Create PostgreSQL instance (db-f1-micro for free trial / dev)
gcloud sql instances create saas-pg-instance \
    --database-version=POSTGRES_15 \
    --cpu=1 \
    --memory=3840MiB \
    --region=us-central1 \
    --root-password=YourRootPassword123!

# Create the application database
gcloud sql databases create saas_db --instance=saas-pg-instance
```

---

### Step 2: Initialize Database Schema & RLS Policies

Run the initialization scripts (`db/init/01_schema.sql` and `db/init/02_auth_functions.sql`) against Cloud SQL using the Cloud SQL Auth Proxy or `gcloud sql connect`:

```bash
# Connect to Cloud SQL instance
gcloud sql connect saas-pg-instance --user=postgres --database=saas_db
```

In the SQL prompt, execute:
1. `db/init/01_schema.sql` (Creates `app_user` role, RLS policies, tables, `FORCE ROW LEVEL SECURITY`)
2. `db/init/02_auth_functions.sql` (Creates auth helper functions)
3. `db/migrations/20260824_labels_and_tenant_name.sql` (Adds label columns and migration updates)

---

### Step 3: Deploy Backend API to Cloud Run

```bash
# 1. Build and push container to Google Container Registry
gcloud builds submit --tag gcr.io/YOUR_PROJECT_ID/saas-backend:v1 ./backend

# 2. Deploy backend service to Cloud Run
gcloud run deploy saas-backend \
    --image gcr.io/YOUR_PROJECT_ID/saas-backend:v1 \
    --platform managed \
    --region us-central1 \
    --allow-unauthenticated \
    --add-cloudsql-instances YOUR_PROJECT_ID:us-central1:saas-pg-instance \
    --set-env-vars DATABASE_URL="postgres://app_user:app_password@/saas_db?host=/cloudsql/YOUR_PROJECT_ID:us-central1:saas-pg-instance",JWT_SECRET="ProductionSecureJwtSecretKey"
```

Save the output URL of the deployed backend (e.g. `https://saas-backend-xyz-uc.a.run.app`).

---

### Step 4: Deploy Frontend SPA to Cloud Run

```bash
# 1. Build and push frontend container to Container Registry
gcloud builds submit --tag gcr.io/YOUR_PROJECT_ID/saas-frontend:v1 ./frontend

# 2. Deploy frontend service to Cloud Run
gcloud run deploy saas-frontend \
    --image gcr.io/YOUR_PROJECT_ID/saas-frontend:v1 \
    --platform managed \
    --region us-central1 \
    --allow-unauthenticated \
    --set-env-vars VITE_API_BASE="https://saas-backend-xyz-uc.a.run.app"
```

---

### Step 5: Post-Deployment Security & Isolation Verification

Run the automated isolation test against the deployed Cloud Run instance to confirm Row-Level Security holds in production:

```bash
# Run isolation test pointing at production Cloud Run API
TEST_API_URL="https://saas-backend-xyz-uc.a.run.app" node backend/testIsolation.js
```

#### ✅ Definition of Done Verification Checklist:
- [x] No `tenant_id` accepted from client-controlled input
- [x] Every tenant-scoped table enforces `FORCE ROW LEVEL SECURITY`
- [x] Database connections use `app_user` (`NOSUPERUSER NOBYPASSRLS`)
- [x] Passwords & invite tokens are hashed before storage
- [x] Multi-stage production Dockerfiles built for zero dev-dependency footprint
