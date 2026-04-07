# BizHealth OS v6 — Vercel-Ready Monorepo

## Cấu trúc
```
/
├── pages/
│   ├── index.js              ← Frontend dashboard
│   ├── _app.js / _document.js
│   └── api/                  ← Serverless API (thay thế Express server)
│       ├── auth/             register | login | refresh | logout | me
│       ├── dashboard.js
│       ├── health-score.js / health-history.js
│       ├── metrics/[type].js (finance|hr|operations|strategy)
│       ├── alerts/           index | [id]/resolve | [id]/action
│       ├── actions/          index | [id].js
│       ├── kpi/              index | [id].js
│       ├── ai/               insights | root-cause | chat
│       ├── anomalies/        index | [id]/dismiss
│       ├── team/             index | [userId]/permissions
│       ├── notifications/    index | read
│       ├── forecast.js / root-cause.js / insights.js
│       ├── analytics.js / benchmark.js / simulate.js
│       ├── audit-log.js / export.js / import.js
│       ├── company.js / company-integration.js
│       └── health.js
├── lib/
│   ├── db.js           ← MongoDB connection caching (serverless-safe)
│   ├── handler.js      ← withDB / withAuth / withCompany wrappers
│   ├── audit.js        ← Audit log helper
│   └── multerMiddleware.js
├── models/index.js     ← Mongoose models
├── engines/            ← Business logic engines (AI, BHI, alerts, ...)
├── contexts/           ← AuthContext + SocketContext (polling stub)
├── services/api.js     ← Frontend API service layer
└── utils/seed.js       ← Data seeder (chạy local)
```

## Deploy lên Vercel

### 1. Chuẩn bị MongoDB Atlas
- Tạo cluster tại https://cloud.mongodb.com (free tier M0 đủ dùng)
- Whitelist IP: `0.0.0.0/0` (Allow from anywhere)
- Lấy connection string dạng: `mongodb+srv://user:pass@cluster.mongodb.net/bizhealth_os_v6`

### 2. Push lên GitHub
```bash
git init
git add .
git commit -m "feat: BizHealth OS v6 — Vercel monorepo"
git remote add origin https://github.com/<username>/bizhealth-os-v6.git
git push -u origin main
```

### 3. Deploy trên Vercel
1. Vào https://vercel.com → **Add New Project** → Import repo từ GitHub
2. **Framework**: Next.js (tự detect)
3. **Root Directory**: `/` (mặc định)
4. Vào **Settings → Environment Variables** → thêm các biến sau:

| Variable | Giá trị |
|---|---|
| `MONGODB_URI` | `mongodb+srv://...` (Atlas) |
| `JWT_SECRET` | 64-char hex random |
| `REFRESH_TOKEN_SECRET` | 64-char hex random khác |
| `AI_PROVIDER` | `gemini` |
| `GEMINI_API_KEY` | Key từ https://aistudio.google.com |
| `GEMINI_MODEL` | `gemini-2.0-flash` |
| `BCRYPT_SALT_ROUNDS` | `12` |

```bash
# Tạo JWT secret:
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

5. Click **Deploy**

### 4. Seed dữ liệu (optional)
```bash
MONGODB_URI="mongodb+srv://..." node utils/seed.js
```

## Những lỗi đã được fix

| Lỗi | Fix |
|---|---|
| `server.listen()` không chạy trên Vercel | Chuyển toàn bộ sang `pages/api/` serverless functions |
| `socket.io` không có persistent connection | `SocketContext.js` dùng polling 30s thay thế |
| `node-cron` không tồn tại trong serverless | Đã xoá — dùng Vercel Cron Jobs nếu cần |
| `mongodb://localhost:27017` | `lib/db.js` dùng connection caching với Atlas URI |
| `next.config.js` rewrite sang localhost:5000 | Rewrite nội bộ `/api/v1/*` → `/api/*` |
| API key hardcoded trong `.env` | Xoá khỏi source, chỉ giữ `.env.example` |
| Hai project tách đôi | Merge thành một Next.js monorepo |
