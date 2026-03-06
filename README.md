# 🏛️ Wada Treasures Marketplace
### वाडा खजिना मार्केटप्लेस

A full-stack classifieds-style marketplace for a Maharashtra Wada (historic fort/museum), allowing the owner to sell museum artifacts and the public to offer antiques for the owner's consideration.

---

## ✨ Features

| Feature | Status |
|---|---|
| Rustic Marathi-themed UI (maroon/gold/beige) | ✅ |
| Hero section with fort silhouette | ✅ |
| Browse listings (grid, filters, search) | ✅ |
| Item detail modal with photo slider | ✅ |
| WhatsApp enquiry integration | ✅ |
| Contact enquiry form (per item + general) | ✅ |
| "Sell to Owner" public offer form | ✅ |
| Owner dashboard (post/edit/delete listings) | ✅ |
| Pending offers (approve → public / reject) | ✅ |
| Image upload (up to 5, max 5MB each) | ✅ |
| Email notifications (Nodemailer) | ✅ |
| JWT admin authentication | ✅ |
| SQLite database (zero-config) | ✅ |
| Rate limiting (anti-spam) | ✅ |
| Mobile-first responsive design | ✅ |
| Marathi/English bilingual labels | ✅ |
| Real-time search & filters | ✅ |
| Category browsing | ✅ |

---

## 🚀 Quick Start

### Prerequisites
- Node.js 18+
- npm

### 1. Install Dependencies
```bash
cd wada-treasures
npm install
```

### 2. Configure Environment
```bash
cp .env.example .env
# Edit .env with your settings (SMTP, admin credentials, etc.)
```

### 3. Run Development Server
```bash
npm run dev
# or: npm start
```

### 4. Open Browser
```
http://localhost:3000
```

### 5. Login as Admin
- Email: `owner@wada.com`
- Password: `wada1234`
- Change these in `.env` before deploying!

---

## 📁 Folder Structure

```
wada-treasures/
├── server.js          # Express backend (API + file serving)
├── package.json
├── vercel.json        # Vercel deployment config
├── .env.example       # Environment variable template
├── wada.db            # SQLite database (auto-created)
├── uploads/           # Uploaded images (auto-created)
└── public/
    └── index.html     # Complete frontend (SPA)
```

---

## 🌐 API Endpoints

### Public
| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/listings` | Browse listings (with filters: `?category=Coins&minPrice=100&q=lamp`) |
| GET | `/api/listings/:id` | Single listing |
| POST | `/api/offers` | Submit offer to owner (multipart form) |
| POST | `/api/contact` | Send enquiry message |

### Admin (JWT required: `Authorization: Bearer <token>`)
| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/auth/login` | Admin login → returns JWT |
| POST | `/api/listings` | Post new item (multipart form) |
| PUT | `/api/listings/:id` | Edit listing |
| DELETE | `/api/listings/:id` | Delete listing |
| GET | `/api/admin/offers` | View all offers |
| PATCH | `/api/admin/offers/:id/approve` | Approve offer → publishes it |
| PATCH | `/api/admin/offers/:id/reject` | Reject offer |
| GET | `/api/admin/contacts` | View all contact messages |

---

## 📧 Email Setup

The app uses Nodemailer. For testing, use **Ethereal Email** (free):
1. Go to https://ethereal.email/create
2. Copy the host/user/pass into `.env`

For production, use **Gmail** with an App Password:
```
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=youraddress@gmail.com
SMTP_PASS=your-16-char-app-password
```

---

## 🚀 Deployment

### Vercel (Recommended)
```bash
npm install -g vercel
vercel
# Follow prompts — set env vars in Vercel dashboard
```
**Note:** Vercel is serverless; SQLite and file uploads need external services:
- **Database:** Use [Turso](https://turso.tech/) (SQLite-compatible) or PlanetScale
- **Images:** Use [Cloudinary](https://cloudinary.com/) (free tier)

### Self-hosted (DigitalOcean / VPS)
```bash
# On server:
git clone <your-repo>
cd wada-treasures
npm install
cp .env.example .env && nano .env
npm start
# Use PM2 for production: pm2 start server.js
```

### Netlify (Static only)
For Netlify, deploy only the `public/` folder — the frontend works standalone with mock data. The backend needs a separate host.

---

## 🛡️ Security Notes

- Change `ADMIN_PASS` and `JWT_SECRET` before deploying
- Images are validated (type + size) server-side
- Rate limiting: 100 API req/15min general, 10 submissions/hour
- SQL injection protected via parameterized queries (better-sqlite3)
- No payment processing — contact only marketplace

---

## 🎨 Customization

### Change WhatsApp Number
In `public/index.html`, find `OWNER_PHONE` and update:
```js
const OWNER_PHONE = '919876543210'; // Format: country code + number
```

### Add More Categories
In `index.html`, search for `<option>Antiques</option>` and add/remove options consistently across all dropdowns.

### Theme Colors
All colors are CSS variables at the top of `index.html`:
```css
:root {
  --maroon: #6B1A1A;
  --gold: #C9922A;
  --beige: #F4ECD8;
  /* ... */
}
```

---

## 📞 Support

For setup help or customization: contact@example.com

Built with ❤️ for Maharashtra's cultural heritage | महाराष्ट्राच्या सांस्कृतिक वारशासाठी
