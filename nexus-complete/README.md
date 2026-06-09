# 🚀 Nexus Platform — Full Stack

**Investor & Entrepreneur Collaboration Platform**

Built with Node.js + Express + MongoDB (backend) and React + TypeScript + Vite (frontend).

---

## 📁 Project Structure

```
nexus-complete/
├── backend/          ← Node.js/Express/MongoDB API
│   ├── src/
│   │   ├── config/       (database.js, swagger.js)
│   │   ├── controllers/  (auth, user, meeting, document, payment, message, collaboration)
│   │   ├── middleware/   (auth.js, validation.js, upload.js, errorHandler.js)
│   │   ├── models/       (User, Meeting, Document, Payment, Message, Collaboration)
│   │   ├── routes/       (index.js — all API routes)
│   │   ├── services/     (emailService.js, socketService.js)
│   │   ├── utils/        (seed.js)
│   │   └── server.js     ← Entry point
│   └── package.json
│
└── frontend/         ← React + TypeScript + Vite
    ├── src/
    │   ├── context/      (AuthContext.tsx — wired to backend)
    │   ├── services/     (api.ts — all API calls)
    │   ├── hooks/        (useSocket.ts — Socket.IO)
    │   ├── pages/
    │   │   ├── auth/           (Login, Register, ForgotPassword, ResetPassword)
    │   │   ├── dashboard/      (Entrepreneur, Investor dashboards)
    │   │   ├── meetings/       (MeetingsPage.tsx ← NEW)
    │   │   ├── payments/       (PaymentsPage.tsx ← NEW)
    │   │   ├── video/          (VideoCallPage.tsx ← NEW, WebRTC)
    │   │   ├── documents/      (DocumentsPage.tsx)
    │   │   ├── chat/           (ChatPage.tsx)
    │   │   └── ...more pages
    │   ├── types/        (index.ts — full type definitions)
    │   └── App.tsx       (routing)
    └── package.json
```

---

## 🛠️ Setup Guide

### Prerequisites
- Node.js 18+
- MongoDB (local or Atlas)
- Stripe account (free sandbox)
- Gmail or SMTP credentials (optional, for email)

---

### Backend Setup

```bash
cd backend
npm install

# Copy env and fill in your values
cp .env.example .env
```

**Edit `.env`:**
```env
MONGODB_URI=mongodb://localhost:27017/nexus
JWT_ACCESS_SECRET=your_long_random_secret_here
JWT_REFRESH_SECRET=another_long_random_secret
FRONTEND_URL=http://localhost:5173
STRIPE_SECRET_KEY=sk_test_xxxx          # from stripe.com/docs/keys
STRIPE_WEBHOOK_SECRET=whsec_xxxx        # from stripe dashboard
EMAIL_USER=your@gmail.com               # optional
EMAIL_PASS=your_app_password            # optional (Gmail App Password)
```

**Start backend:**
```bash
# Development (with hot reload)
npm run dev

# Seed test data (creates 4 test users)
npm run seed

# Production
npm start
```

Backend runs at: `http://localhost:5000`
API Docs (Swagger): `http://localhost:5000/api/docs`

**Test accounts after seeding:**
| Role | Email | Password |
|------|-------|----------|
| Investor | investor1@nexus.dev | Password123! |
| Investor | investor2@nexus.dev | Password123! |
| Entrepreneur | entrepreneur1@nexus.dev | Password123! |
| Entrepreneur | entrepreneur2@nexus.dev | Password123! |

---

### Frontend Setup

```bash
cd frontend
npm install

# Copy env
cp .env.example .env
```

**Edit `.env`:**
```env
VITE_API_URL=http://localhost:5000/api
VITE_SOCKET_URL=http://localhost:5000
VITE_STRIPE_PUBLISHABLE_KEY=pk_test_xxxx
```

**Start frontend:**
```bash
npm run dev       # Development
npm run build     # Production build
npm run preview   # Preview production build
```

Frontend runs at: `http://localhost:5173`

---

## ✅ Feature Checklist

### Week 1 — Authentication & Profiles
- [x] JWT access + refresh token system
- [x] Role-based access (Investor / Entrepreneur)
- [x] User registration & login API
- [x] Profile stored in MongoDB (bio, startup info, investment preferences)
- [x] bcrypt password hashing
- [x] Rate limiting on auth endpoints
- [x] Helmet security headers

### Week 2 — Collaboration & Documents
- [x] Meeting scheduling with conflict detection
- [x] Accept / Reject / Cancel meetings
- [x] Calendar events API (FullCalendar compatible)
- [x] WebRTC video calls via Socket.IO signaling
- [x] Screen sharing, audio/video controls, in-call chat
- [x] Document upload (Multer, local storage, S3-ready)
- [x] Document sharing with per-user permissions
- [x] E-signatures (base64, IP, timestamp stored)
- [x] Document versioning

### Week 3 — Payments, Security & Deployment
- [x] Stripe sandbox PaymentIntents (deposit)
- [x] Wallet model with atomic balance operations
- [x] Deposit / Withdraw / Transfer endpoints
- [x] Transaction history with aggregated stats
- [x] Stripe webhook handler
- [x] 2FA with OTP via email (Nodemailer)
- [x] Password reset via email token
- [x] Input validation (express-validator)
- [x] XSS / injection protection via Helmet + validation
- [x] Swagger API documentation at `/api/docs`
- [x] Socket.IO real-time messaging

---

## 🚀 Deployment

### Backend (Render / Railway / Heroku)

1. Push backend to GitHub
2. Create a new Web Service on [render.com](https://render.com)
3. Build command: `npm install`
4. Start command: `npm start`
5. Add all environment variables from `.env`
6. Set `MONGODB_URI` to your MongoDB Atlas connection string

### Frontend (Vercel)

1. Push frontend to GitHub
2. Import to [vercel.com](https://vercel.com)
3. Framework: Vite
4. Add env variables:
   - `VITE_API_URL` = your Render backend URL + `/api`
   - `VITE_SOCKET_URL` = your Render backend URL
   - `VITE_STRIPE_PUBLISHABLE_KEY` = your Stripe publishable key

---

## 📖 API Documentation

All endpoints are documented via Swagger at:
```
http://localhost:5000/api/docs
```

### Key Endpoints

| Method | Path | Description |
|--------|------|-------------|
| POST | /api/auth/register | Register user |
| POST | /api/auth/login | Login |
| POST | /api/auth/verify-otp | Verify 2FA OTP |
| GET | /api/users/me | Get current user |
| GET | /api/users/investors | List investors |
| GET | /api/users/entrepreneurs | List entrepreneurs |
| POST | /api/meetings | Schedule meeting |
| GET | /api/meetings/calendar | FullCalendar events |
| PATCH | /api/meetings/:id/accept | Accept meeting |
| POST | /api/documents | Upload document |
| POST | /api/documents/:id/sign | E-sign document |
| GET | /api/payments/wallet | Get wallet |
| POST | /api/payments/deposit | Create Stripe deposit |
| POST | /api/payments/transfer | Transfer to user |
| GET | /api/payments/transactions | Transaction history |

---

## 🔌 Socket.IO Events

### Video Calls
- `video:join-room` — Join a video room
- `video:offer` / `video:answer` — WebRTC signaling
- `video:ice-candidate` — ICE candidates
- `video:toggle-audio` / `video:toggle-video` — Media controls
- `video:screen-share` — Screen sharing
- `video:in-call-message` — In-call chat

### Chat
- `chat:join` — Join conversation room
- `chat:message` — Send/receive messages
- `chat:typing` — Typing indicators

### Presence
- `user:online` / `user:offline` — Online status

---

## 📅 Deadline: June 9, 2026
