# 📋 AttendX — Hierarchical Attendance Management System

A full-stack, enterprise-grade attendance management system with role-based access control, biometric log ingestion, anomaly detection, and comprehensive audit trails. Designed for organizations with multiple hierarchy levels requiring precise attendance tracking and management.

### Key Highlights
- **Real-time Processing**: Instantly process biometric logs and flag anomalies
- **Audit Trail**: Complete immutable history of all changes with user tracking
- **Role-based UI**: Each user sees only relevant data based on their position
- **Self-Service**: Employees can request changes; managers approve with audit trail
- **Zero Data Loss**: Original data never deleted—everything is versioned

## Tech Stack

| Layer      | Technology                              |
|------------|----------------------------------------|
| Frontend   | React 18 + TypeScript + Tailwind CSS + Recharts |
| Backend    | Node.js + Express + TypeScript         |
| Database   | PostgreSQL + Prisma ORM                |
| Auth       | JWT (JSON Web Tokens)                  |
| File Parse | SheetJS (xlsx)                         |

## Features

- **4-tier RBAC**: Director → Manager → Supervisor → Agent
- **Dashboard**: Daily summary, monthly calendar, key metrics, charts
- **Raw Logs View**: Every biometric/card punch with timestamp, location, direction
- **File Upload**: Ingest Excel/CSV access logs from machines
- **Attendance Processing**: Auto-compute first IN, last OUT, total hours, status
- **Anomaly Detection**: Flag missing OUT punches, consecutive INs, night shifts
- **Edit System**: Agents submit requests; managers approve with audit trail
- **Audit Logs**: Complete history of all modifications (raw data never overwritten)

## Project Structure

```
attendance-system/
├── backend/
│   ├── prisma/
│   │   └── schema.prisma        # Database schema
│   ├── src/
│   │   ├── index.ts             # Express server entry
│   │   ├── prisma/
│   │   │   ├── client.ts        # Prisma singleton
│   │   │   └── seed.ts          # Demo data seeder
│   │   ├── middleware/
│   │   │   └── auth.middleware.ts
│   │   ├── services/
│   │   │   ├── hierarchy.service.ts
│   │   │   └── attendance.service.ts
│   │   └── routes/
│   │       ├── auth.routes.ts
│   │       ├── attendance.routes.ts
│   │       ├── log.routes.ts
│   │       ├── upload.routes.ts
│   │       ├── edit.routes.ts
│   │       ├── user.routes.ts
│   │       └── audit.routes.ts
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── main.tsx
│   │   ├── App.tsx
│   │   ├── index.css
│   │   ├── contexts/AuthContext.tsx
│   │   ├── types/index.ts
│   │   ├── utils/
│   │   │   ├── api.ts
│   │   │   └── helpers.ts
│   │   ├── components/layout/Layout.tsx
│   │   └── pages/
│   │       ├── LoginPage.tsx
│   │       ├── DashboardPage.tsx
│   │       ├── RawLogsPage.tsx
│   │       ├── TeamPage.tsx
│   │       ├── EditRequestsPage.tsx
│   │       ├── UploadPage.tsx
│   │       └── AuditPage.tsx
│   └── package.json
└── package.json
```

---

## 🚀 Quick Start (Local Development)

### Prerequisites
- **Node.js** 18.x or higher ([Download](https://nodejs.org/))
- **PostgreSQL** 14+ (Local installation or cloud service)
  - **Local**: [PostgreSQL Downloads](https://www.postgresql.org/download/)
  - **Cloud**: [Supabase](https://supabase.com/), [Neon](https://neon.tech/), or [Railway](https://railway.app/)

### Step 1: Clone & Install Dependencies

```bash
cd attendance-system

# Install backend dependencies
cd backend
npm install

# Install frontend dependencies (from project root)
cd ../frontend
npm install

# Return to root
cd ..
```

### Step 2: Configure Environment Variables

**Backend (.env in `/backend`)**:
```bash
cd backend
cp .env.example .env
```

Edit `backend/.env`:
```env
# Database connection string
DATABASE_URL=postgresql://user:password@localhost:5432/attendx

# JWT configuration
JWT_SECRET=your-secret-key-change-this

# Server
NODE_ENV=development
PORT=4000

# Frontend URL
FRONTEND_URL=http://localhost:5173
```

**Common Postgres Connection Strings**:
- **Local**: `postgresql://postgres:password@localhost:5432/attendx`
- **Supabase**: `postgresql://postgres:[password]@[id].supabase.co:5432/postgres`
- **Neon**: `postgresql://[user]:[password]@[host]/[database]`
- **Railway**: Check project dashboard for connection string

### Step 3: Setup Database

```bash
cd backend

# Generate Prisma client
npx prisma generate

# Run migrations (creates tables)
npx prisma migrate dev --name init

# Seed database with demo data
npx tsx src/prisma/seed.ts
```

You should see output confirming demo users and logs were created.

### Step 4: Start Development Servers

**Terminal 1 — Backend** (http://localhost:4000):
```bash
cd backend
npm run dev
```

**Terminal 2 — Frontend** (http://localhost:5173):
```bash
cd frontend
npm run dev
```

Frontend will open automatically at http://localhost:5173

### Step 5: Login with Demo Accounts

Click on login fields or use these credentials:

| Role       | Email                    | Password    |
|------------|--------------------------|-------------|
| Director   | director@company.com     | password123 |
| Manager    | manager1@company.com     | password123 |
| Supervisor | supervisor1@company.com  | password123 |
| Agent      | agent1@company.com       | password123 |

**Demo credentials are stored in `.demo-credentials.json` (hidden file)**

## API Endpoints

| Method | Endpoint              | Auth | Description                       |
|--------|-----------------------|------|-----------------------------------|
| POST   | /api/auth/login       | No   | Login, returns JWT                |
| GET    | /api/auth/me          | Yes  | Current user info                 |
| GET    | /api/attendance       | Yes  | Get attendance (self/subordinate) |
| GET    | /api/attendance/team  | Yes  | Team attendance (managers+)       |
| GET    | /api/attendance/stats | Yes  | Monthly statistics                |
---

## 👥 Role-Based Access & Workflows

### 1. **Agent** (Entry-level)
**What they can see**:
- Personal attendance record (daily summary)
- Personal monthly calendar view
- Personal raw logs (punch history)
- Edit requests they submitted

**What they can do**:
- View their own attendance data
- Submit edit requests (e.g., "I punched out early, please add 30 mins")
- View status of submitted edit requests

**Typical workflow**:
1. Log in → View Dashboard (personal attendance)
2. Notice discrepancy on RawLogs page
3. Go to Edit Requests → Submit new request with reason
4. Wait for supervisor/manager approval

---

### 2. **Supervisor**
**What they can see** (in addition to agent features):
- Team members' attendance (all agents/supervisors under them)
- Team dashboard with charts and metrics
- Team raw logs
- Edit requests from subordinates

**What they can do**:
- View all subordinate attendance data
- Approve/reject edit requests from subordinates
- Upload attendance logs
- View audit history of their team

**Typical workflow**:
1. Log in → Team page to see all subordinates
2. Click on employee name to see detailed history
3. Edit Requests → Review pending requests → Approve/Reject with comment
4. Upload page → Upload Excel with raw punches from biometric machine
5. Audit page → Check history of past approvals

---

### 3. **Manager**
**What they can see** (in addition to supervisor features):
- Entire organizational tree (Director + all managers/supervisors/agents)
- Company-wide dashboard
- All edit requests across organization
- Complete audit trail

**What they can do**:
- Everything supervisors can do
- Approve/reject requests from anyone
- Create/edit users (via direct DB or API)
- Access comprehensive audit logs

**Typical workflow**:
1. Log in → Dashboard for company-wide metrics
2. Team page → View all teams hierarchically
3. Edit Requests → See pending requests from all teams → Mass approve/reject
4. Audit page → Review all changes company-wide
5. Upload → Upload logs for any team

---

### 4. **Director**
**What they can see**:
- Everything (full database access via UI)
- System-wide metrics and KPIs
- All users, all histories, all audit trails

**What they can do**:
- Everything in the system
- Access all reports and analytics
- Review complete system audit trail
- Administrative oversight

**Typical workflow**:
1. Log in → Dashboard for executive summary
2. Review monthly/quarterly metrics
3. Access audit page for compliance requirements
4. Drill down to specific employees/teams as needed

---

## 📊 Feature Guide

### Dashboard
- **Today's Summary**: Total employees, present, absent, early leave
- **Monthly Calendar**: Color-coded attendance status for each day
- **Key Metrics**: Charts for attendance trends, anomalies flagged
- **Time Distribution**: Peak hours of attendance

**How to use**:
1. Select date range using calendar
2. Hover over charts for detailed metrics
3. Click employee name to drill into individual history

### Raw Logs Page
Shows every single punch record (biometric input):
- Employee ID
- Timestamp (exact time of punch)
- Direction (IN or OUT)
- Location / Gate

**How to use**:
1. Select date from calendar picker
2. (Managers+) Filter by employee name
3. Verify all punches are recorded correctly
4. Flag suspicious entries (e.g., midnight punches)

### Upload Logs
Import biometric machine data in bulk:

**Supported formats**: Excel (.xlsx, .xls) or CSV

**Required columns** (any of these aliases):
- Employee ID: `EmployeeID`, `employee_id`, `EmpID`, `Emp_ID`
- Timestamp: `DateTime`, `timestamp`, `Date Time`, `Date_Time`
- Direction: `Type`, `direction`, `In/Out`, `In_Out`
- Location: `Gate`, `location`, `Floor`

**Process**:
1. Upload page → Select file
2. System parses and previews
3. Confirm upload → Records processed & anomalies flagged
4. View results in Dashboard/Raw Logs

**Common issues**:
- Column names don't match → Standardize or add aliases
- Wrong date format → Use YYYY-MM-DD HH:MM:SS
- Duplicate records → System safely handles them

### Edit Requests (Edit System)
Employee can request corrections; manager approves with audit trail.

**Scenarios**:
1. Missing punch: Employee submits request → Supervisor approves → System adds record
2. Wrong time: Employee request "Punch 9:05 AM, not 9:50 AM" → Manager changes in audit log
3. Early leave: Employee + manager agree → Recorded with timestamp of approval

**Workflow**:
1. **Submit** (Agent): Click "Request Edit" in Edit Requests page
2. **Review** (Supervisor+): See pending requests
3. **Approve/Reject** (Manager+): Change record in system with audit trail
4. **Verify** (Agent): See approved changes reflected in Dashboard

### Audit Page
Complete immutable history of all system changes:
- **What changed**: Column, old value, new value
- **Who changed it**: User name and role
- **When**: Exact timestamp
- **Why**: Comment/reason provided
- **Original data**: Never deleted, always recoverable

**How to use**:
1. Filter by date range
2. Filter by user (who made change)
3. Filter by record type (attendance, edit request, user)
4. Export for compliance/external audit

---

## 🔐 Database Schema Overview

### Core Tables

**users**
- id, email, password (hashed), name, role
- role: DIRECTOR | MANAGER | SUPERVISOR | AGENT
- Reports relationship (manager references role hierarchy)

**raw_logs**
- id, employee_id, timestamp, direction (IN/OUT), location
- Created at upload time; never deleted

**attendance**
- id, employee_id, date, in_time, out_time, total_hours
- Computed daily from raw_logs
- Updated as new logs arrive

**anomalies**
- id, log_id, type (CONSECUTIVE_IN, MISSING_OUT, NIGHT_SHIFT, etc.)
- Flagged automatically during processing

**edit_requests**
- id, requester_id, target_date, reason, status (PENDING/APPROVED/REJECTED)
- Links: who requested, who approved, what changed

**audit_logs**
- id, user_id, table_affected, record_id, old_value, new_value, timestamp
- Immutable history of all changes

You can view the full schema in `backend/prisma/schema.prisma`

---

## 🛠️ Development Guide

### Project Structure Explained

```
attendance-system/
├── backend/
│   ├── src/
│   │   ├── index.ts                 # Express server setup, routes registration
│   │   ├── middleware/
│   │   │   └── auth.middleware.ts   # JWT verification, role checks
│   │   ├── services/
│   │   │   ├── attendance.service.ts    # Compute hours, flag anomalies
│   │   │   └── hierarchy.service.ts     # Get subordinates, build org chart
│   │   ├── routes/
│   │   │   ├── auth.routes.ts           # Login, register, JWT
│   │   │   ├── attendance.routes.ts     # Daily/team attendance
│   │   │   ├── log.routes.ts            # Raw logs queries
│   │   │   ├── upload.routes.ts         # File import
│   │   │   ├── edit.routes.ts           # Edit requests CRUD
│   │   │   ├── user.routes.ts           # User data
│   │   │   └── audit.routes.ts          # Audit trails
│   │   └── prisma/
│   │       ├── client.ts                # Singleton Prisma instance
│   │       └── seed.ts                  # Demo data generator
│   ├── prisma/
│   │   └── schema.prisma            # Database schema (Prisma)
│   └── package.json
│
├── frontend/
│   ├── src/
│   │   ├── main.tsx                 # Entry point (DOM)
│   │   ├── App.tsx                  # Router setup
│   │   ├── contexts/
│   │   │   └── AuthContext.tsx      # Global auth state (user, login, logout)
│   │   ├── pages/
│   │   │   ├── LoginPage.tsx        # Authentication UI
│   │   │   ├── DashboardPage.tsx    # Main dashboard + calendar
│   │   │   ├── RawLogsPage.tsx      # Biometric log viewer
│   │   │   ├── TeamPage.tsx         # Team hierarchy browser
│   │   │   ├── EditRequestsPage.tsx # Edit request management
│   │   │   ├── UploadPage.tsx       # File uploader
│   │   │   └── AuditPage.tsx        # Change history viewer
│   │   ├── components/
│   │   │   └── layout/
│   │   │       └── Layout.tsx       # Sidebar + header
│   │   ├── utils/
│   │   │   ├── api.ts               # Axios setup + API calls
│   │   │   └── helpers.ts           # Date formatting, permissions
│   │   └── types/
│   │       └── index.ts             # TypeScript interfaces
│   └── package.json
│
└── package.json                     # Root package (optional, for scripts)
```

### Backend Setup (for developers)

**Required environment variables** (`backend/.env`):
```env
DATABASE_URL=postgresql://...
JWT_SECRET=your-dev-secret
NODE_ENV=development
PORT=4000
FRONTEND_URL=http://localhost:5173
```

**Key files to understand**:
- `src/middleware/auth.middleware.ts` - Validates JWT and role permissions
- `src/services/attendance.service.ts` - Business logic for computing hours, anomalies
- `prisma/schema.prisma` - Complete data model

**Common development tasks**:
```bash
# View database interactively
npx prisma studio

# Generate new migration after schema change
npx prisma migrate dev --name describe_your_change

# Reset database to clean state (dev only!)
npx prisma migrate reset

# Search for a string in codebase
grep -r "searchTerm" src/
```

### Frontend Setup (for developers)

**Environment variables** (`frontend/.env`):
```env
VITE_API_URL=http://localhost:4000/api
```

**Key files to understand**:
- `src/contexts/AuthContext.tsx` - Global auth state management
- `src/utils/api.ts` - API client with interceptors
- `src/pages/*.tsx` - Feature pages with role-based logic

**Common development tasks**:
```bash
# Type checking
npm run type-check

# Build for production
npm run build

# Preview production build locally
npm run preview
```

### Adding a New Feature

**Example: Add "Night Shift Detection"**

1. **Backend**:
   - Update `schema.prisma` → Add `isNightShift` boolean to `anomalies`
   - Update `prisma/seed.ts` → Add sample night shift data
   - Update `services/attendance.service.ts` → Add logic to detect night shifts (e.g., punch after 10 PM)
   - Update `routes/attendance.routes.ts` → Add endpoint to query night shifts
   - Update `utils/helpers.ts` → Add flag color/styling

2. **Frontend**:
   - Create new page `pages/NightShiftPage.tsx`
   - Add routing in `App.tsx`
   - Add sidebar menu item in `Layout.tsx`
   - Call API from `utils/api.ts`
   - Display results in page

3. **Test**:
   - Test with `npm run dev`
   - Check console for errors
   - Verify data appears in Dashboard or new page

---

## 🐛 Troubleshooting

### "Cannot find module 'prisma'" error
```bash
cd backend
npm install
npx prisma generate
```

### Database connection fails
- Check `DATABASE_URL` in `.env` is correct
- Verify PostgreSQL is running: `psql -U postgres` (local)
- Verify network access (if cloud DB): Check firewall/IP whitelist
- Test connection: `psql postgresql://user:pass@host:port/database`

### "Migration failed" error
```bash
# Check current status
npx prisma migrate status

# If stuck, reset (dev only!)
npx prisma migrate reset

# Or manually check for conflicts
npx prisma migrate diff --from-empty
```

### Frontend won't connect to backend
- Check backend is running: `http://localhost:4000/api/auth/me` (should return 401)
- Check `VITE_API_URL` in `frontend/.env`
- Check CORS headers in backend `index.ts`
- Check browser console for errors (F12)

### Login fails with "Invalid credentials"
- Ensure database was seeded: `npx tsx src/prisma/seed.ts`
- Verify user exists in database: `npx prisma studio` → Open `users` table
- Check password case-sensitivity

### Anomalies not detected
- Check `services/attendance.service.ts` detection logic
- Verify raw logs exist: Raw Logs page should show records
- Ensure logs have both IN and OUT punches for detection to work
- Check your log date range— query might be filtering out results

### Can't upload file
- Supported formats: Excel (.xlsx, .xls), CSV
- Expected columns: EmployeeID, DateTime, Direction, Location (any case)
- Check file for: empty rows, leading/trailing spaces, encoding (UTF-8)
- Check server logs for parsing errors

---

## 📦 Deployment

### Option 1: Self-Hosted (Simple)

**Backend** (Node.js + PostgreSQL):
```bash
# On your server/VPS
git clone <repo>
cd backend
npm install
npx prisma migrate deploy  # Assumes DB exists
npm run build
npm start
```

**Frontend**:
```bash
cd frontend
npm run build
# Serve `dist/` folder with Nginx or Apache
```

**Database** (PostgreSQL on server or managed service):
- Local: Host on same server
- Cloud: Use Supabase, Neon, or Railway

### Option 2: Vercel + Render (Recommended for small teams)

**Frontend → Vercel**:
1. Push to GitHub
2. Connect repo to [Vercel](https://vercel.com)
3. Set env var: `VITE_API_URL=https://your-backend.onrender.com/api`
4. Deploy (automatic on push)

**Backend → Render**:
1. Push to GitHub
2. Create new Web Service on [Render](https://render.com)
3. Set environment variables:
   - `DATABASE_URL=postgresql://...`
   - `JWT_SECRET=<random-string>`
   - `FRONTEND_URL=<your-vercel-domain>`
4. Build command: `cd backend && npm install && npx prisma generate && npm run build`
5. Start command: `cd backend && npm start`
6. Deploy

**Database → Neon / Supabase**:
1. Create free account
2. Create PostgreSQL database
3. Copy connection string → set in Render env vars
4. Run: `npx prisma migrate deploy` (one-time)

### Post-Deploy Checklist

- [ ] Update `FRONTEND_URL` in backend environment
- [ ] Run `npx prisma migrate deploy` on production database
- [ ] Test login from production URL
- [ ] Verify files upload correctly
- [ ] Check browser console for API errors
- [ ] Test with real user data (not demo accounts)

---

## 🔒 Security Best Practices

1. **Change JWT_SECRET**: Don't use default value
2. **Use HTTPS**: Production must use SSL/TLS
3. **Secure Cookies**: If moving from JWT to session-based auth
4. **Rate Limiting**: Add to production API (`express-rate-limit`)
5. **Input Validation**: All file uploads validated (already done in schema)
6. **Database Backups**: Regular backups of PostgreSQL
7. **Audit Logs**: Regularly review audit trail for suspicious activity
8. **User Roles**: Verify role-based access control in code before deploying

---

## 📝 Common Workflows

### Workflow 1: Employee Requests Time Correction
1. **Agent**: Logs in → Notices punch-out time is wrong
2. **Agent**: Edit Requests → "Submit New Request" → "Change 9:05 AM punch to 8:50 AM" → Submit
3. **Supervisor**: Edit Requests → Sees pending request → Clicks "Approve" → Comment: "Verified with clock-in sheet"
4. **Agent**: Dashboard → Time now shows corrected hours
5. **Manager**: Audit page → Sees change: "User: Supervisor1, Changed: out_time from 9:05 to 8:50 AM"

### Workflow 2: Manager Imports Weekly Logs
1. **Supervisor**: Gets Excel file from biometric machine (2000+ rows)
2. **Supervisor**: Upload page → Select file → Preview shows records
3. **Supervisor**: Confirms "100 new records, 0 duplicates" → "Upload"
4. **System**: Processes records, flags 3 anomalies (double IN, missing OUT)
5. **Supervisor**: Dashboard → New data visible in calendar + charts
6. **Manager**: Reviews anomalies in Raw Logs page → Approves most, creates edits for outliers

### Workflow 3: Director Reviews Monthly Compliance
1. **Director**: Log in → Dashboard shows company-wide metrics
2. **Director**: Audit page → Filter by date range (past month) → Export as CSV
3. **Director**: Sees all changes made: approvals, edits, uploads
4. **Director**: Team page → Clicks "Manager1" → Drill into team attendance
5. **Director**: Prepares compliance report for external auditors using audit trail + spreadsheet

---

## 📚 API Reference

Full endpoint documentation with request/response examples:

### Authentication
```
POST /api/auth/login
  Body: { email, password }
  Response: { token, user: { id, name, email, role } }

GET /api/auth/me
  Auth: Required (Bearer token)
  Response: { id, name, email, role, manager_id }
```

### Attendance Data
```
GET /api/attendance?date=2024-01-15
  Params: date (YYYY-MM-DD)
  Auth: Required
  Response: [{ employee_id, date, in_time, out_time, total_hours, status }]

GET /api/attendance/team?date=2024-01-15
  Auth: Required (Manager+)
  Response: Array of team attendance records
```

### File Upload
```
POST /api/upload
  Files: file (xlsx, csv)
  Auth: Required (Manager+)
  Response: { imported: number, errors: [], anomalies: [] }
```

### Edit Requests
```
POST /api/edit-request
  Body: { target_date, reason, changes: { field: new_value } }
  Auth: Required
  Response: { id, status: "PENDING", created_at }

PUT /api/edit-request/:id
  Body: { status: "APPROVED" | "REJECTED", comment: string }
  Auth: Required (Manager+)
  Response: { id, status, approved_at, approved_by }
```

### Audit Logs
```
GET /api/audit?startDate=2024-01-01&endDate=2024-01-31
  Params: startDate, endDate (YYYY-MM-DD)
  Auth: Required (Manager+)
  Response: [{ user_id, table_affected, old_value, new_value, timestamp }]
```

See `backend/src/routes/*.ts` for complete endpoint definitions.

---

## 🤝 Contributing

1. Fork the repository
2. Create feature branch: `git checkout -b feature/your-feature`
3. Commit changes: `git commit -m "Add your feature"`
4. Push to branch: `git push origin feature/your-feature`
5. Open Pull Request

**Code style**:
- Use TypeScript strict mode
- Follow existing file structure
- Add comments for complex logic
- Test locally before PR

---

## 📄 License

MIT

---

## ❓ FAQ

**Q: Can I modify the role hierarchy?**
A: Yes! Edit `prisma/schema.prisma` to add/remove roles, then run `npx prisma migrate dev`. Update role checks in middleware and frontend components.

**Q: How do I backup my data?**
A: For PostgreSQL, use `pg_dump` or cloud database backups (Neon/Supabase provide automated backups).

**Q: Can multiple people use the same login?**
A: Yes, but audit logs will show which device/session made changes. For better security, create individual accounts.

**Q: What's the maximum file size for uploads?**
A: Default is 50MB. Adjust in `backend/src/routes/upload.routes.ts` if needed.

**Q: How do I reset demo data?**
A: `npx prisma migrate reset` (clears everything) or manually delete records via Prisma Studio.

**Q: Can I use this without internet?**
A: No, frontend needs backend API connection. However, could be modified for offline-first with sync when reconnected.

---

## 🆘 Support & Issues

For bugs or questions:
1. Check this README's **Troubleshooting** section
2. Check `backend/` and `frontend/` logs
3. Review error in browser console (F12)
4. Check database state: `npx prisma studio`
5. Open an issue with: error message, steps to reproduce, screenshots

---

**Happy tracking! 🎉**OST   | /api/upload           | Yes  | Upload Excel/CSV (managers+)      |
| POST   | /api/edit-request     | Yes  | Submit edit request               |
| GET    | /api/edit-request     | Yes  | List edit requests                |
| PUT    | /api/edit-request/:id | Yes  | Approve/reject request            |
| GET    | /api/users/subordinates | Yes | List viewable users             |
| GET    | /api/audit            | Yes  | Audit log history (managers+)     |

## Deployment (No AWS)

### Frontend → Vercel
```bash
cd frontend
npm run build
# Deploy via Vercel CLI or connect GitHub repo
# Set env: VITE_API_URL=https://your-backend.onrender.com/api
```

### Backend → Render / Railway
```bash
# Set env vars in Render dashboard:
# DATABASE_URL, JWT_SECRET, FRONTEND_URL
# Build command: cd backend && npm install && npx prisma generate && npm run build
# Start command: cd backend && npm start
```

### Database → Supabase or Neon
- Create a free PostgreSQL database
- Copy the connection string to backend .env / Render env vars
- Run `npx prisma migrate deploy` once

## Upload File Format

The system accepts Excel (.xlsx, .xls) and CSV files with these columns:

| Column       | Aliases Accepted                    |
|--------------|-------------------------------------|
| Employee ID  | EmployeeID, employee_id, EmpID      |
| Timestamp    | DateTime, timestamp, Date Time       |
| Direction    | Type, direction, In/Out              |
| Location     | Gate, location, Floor                |

## License

MIT
# AstraGlobal_Attendace_Sytem
# AstraGlobal_Attendace_Sytem
