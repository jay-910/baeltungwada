// ═══════════════════════════════════════════════════════
// WADA TREASURES MARKETPLACE — Express Backend
// ═══════════════════════════════════════════════════════
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const multer = require('multer');
const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const nodemailer = require('nodemailer');
const rateLimit = require('express-rate-limit');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'wada-secret-key-2024';

// ═══ DB SETUP ═══
const db = new Database(path.join(__dirname, 'wada.db'));
db.pragma('journal_mode = WAL');

db.exec(`
  CREATE TABLE IF NOT EXISTS listings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    description TEXT,
    price REAL NOT NULL,
    category TEXT,
    age TEXT,
    images TEXT DEFAULT '[]',
    status TEXT DEFAULT 'public',
    posted_by TEXT DEFAULT 'owner',
    created_at INTEGER DEFAULT (strftime('%s','now') * 1000)
  );

  CREATE TABLE IF NOT EXISTS offers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    description TEXT,
    price REAL,
    category TEXT,
    age TEXT,
    images TEXT DEFAULT '[]',
    status TEXT DEFAULT 'pending',
    submitter_name TEXT,
    submitter_email TEXT,
    submitter_phone TEXT,
    submitter_msg TEXT,
    created_at INTEGER DEFAULT (strftime('%s','now') * 1000)
  );

  CREATE TABLE IF NOT EXISTS contacts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT, contact TEXT, message TEXT,
    item_id INTEGER,
    created_at INTEGER DEFAULT (strftime('%s','now') * 1000)
  );

  CREATE TABLE IF NOT EXISTS admin (
    id INTEGER PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL
  );
`);

// Seed admin if not exists
const adminEmail = process.env.ADMIN_EMAIL || 'owner@wada.com';
const adminPass = process.env.ADMIN_PASS || 'wada1234';
const existing = db.prepare('SELECT id FROM admin WHERE email = ?').get(adminEmail);
if (!existing) {
  const hash = bcrypt.hashSync(adminPass, 10);
  db.prepare('INSERT INTO admin (email, password_hash) VALUES (?, ?)').run(adminEmail, hash);
  console.log('✅ Admin seeded:', adminEmail);
}

// ═══ MIDDLEWARE ═══
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Rate limiting
const apiLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 100, message: { error: 'Too many requests' } });
const submitLimiter = rateLimit({ windowMs: 60 * 60 * 1000, max: 10, message: { error: 'Too many submissions' } });
app.use('/api/', apiLimiter);

// ═══ FILE UPLOAD ═══
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, path.join(__dirname, 'uploads')),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `${Date.now()}-${Math.random().toString(36).substr(2,6)}${ext}`);
  }
});
const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024, files: 5 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) cb(null, true);
    else cb(new Error('Only images allowed'));
  }
});

// ═══ AUTH MIDDLEWARE ═══
function authenticate(req, res, next) {
  const token = req.headers.authorization?.replace('Bearer ', '');
  if (!token) return res.status(401).json({ error: 'Unauthorized' });
  try {
    req.admin = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: 'Invalid token' });
  }
}

// ═══ EMAIL ═══
const mailer = nodemailer.createTransport({
  host: process.env.SMTP_HOST || 'smtp.ethereal.email',
  port: parseInt(process.env.SMTP_PORT) || 587,
  auth: {
    user: process.env.SMTP_USER || 'ethereal_user',
    pass: process.env.SMTP_PASS || 'ethereal_pass'
  }
});

async function sendEmail(to, subject, html) {
  try {
    await mailer.sendMail({ from: `"Wada Treasures" <${adminEmail}>`, to, subject, html });
    console.log('📧 Email sent to:', to);
  } catch (e) {
    console.warn('Email send failed (check SMTP config):', e.message);
  }
}

// ═══ API ROUTES ═══

// --- AUTH ---
app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body;
  const admin = db.prepare('SELECT * FROM admin WHERE email = ?').get(email);
  if (!admin || !bcrypt.compareSync(password, admin.password_hash)) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }
  const token = jwt.sign({ id: admin.id, email: admin.email }, JWT_SECRET, { expiresIn: '7d' });
  res.json({ token, email: admin.email });
});

// --- LISTINGS (PUBLIC) ---
app.get('/api/listings', (req, res) => {
  const { category, minPrice, maxPrice, q, sort } = req.query;
  let sql = 'SELECT * FROM listings WHERE status = "public"';
  const params = [];
  if (category) { sql += ' AND category = ?'; params.push(category); }
  if (minPrice) { sql += ' AND price >= ?'; params.push(parseFloat(minPrice)); }
  if (maxPrice) { sql += ' AND price <= ?'; params.push(parseFloat(maxPrice)); }
  if (q) { sql += ' AND (title LIKE ? OR description LIKE ?)'; params.push(`%${q}%`,`%${q}%`); }
  sql += sort === 'price-asc' ? ' ORDER BY price ASC' : sort === 'price-desc' ? ' ORDER BY price DESC' : ' ORDER BY created_at DESC';
  const rows = db.prepare(sql).all(...params);
  rows.forEach(r => r.images = JSON.parse(r.images || '[]'));
  res.json(rows);
});

app.get('/api/listings/:id', (req, res) => {
  const row = db.prepare('SELECT * FROM listings WHERE id = ? AND status = "public"').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Not found' });
  row.images = JSON.parse(row.images || '[]');
  res.json(row);
});

// --- POST LISTING (OWNER) ---
app.post('/api/listings', authenticate, upload.array('images', 5), (req, res) => {
  const { title, description, price, category, age } = req.body;
  if (!title || !price) return res.status(400).json({ error: 'Title and price required' });
  const images = (req.files || []).map(f => `/uploads/${f.filename}`);
  const result = db.prepare(
    'INSERT INTO listings (title, description, price, category, age, images, status, posted_by) VALUES (?,?,?,?,?,?,?,?)'
  ).run(title, description, parseFloat(price), category, age, JSON.stringify(images), 'public', 'owner');
  res.json({ id: result.lastInsertRowid, message: 'Listing published' });
});

app.put('/api/listings/:id', authenticate, upload.array('images', 5), (req, res) => {
  const { title, description, price, category, age } = req.body;
  const existing = db.prepare('SELECT * FROM listings WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Not found' });
  const newImages = (req.files || []).map(f => `/uploads/${f.filename}`);
  const images = newImages.length ? newImages : JSON.parse(existing.images || '[]');
  db.prepare('UPDATE listings SET title=?, description=?, price=?, category=?, age=?, images=? WHERE id=?')
    .run(title||existing.title, description||existing.description, price||existing.price, category||existing.category, age||existing.age, JSON.stringify(images), req.params.id);
  res.json({ message: 'Updated' });
});

app.delete('/api/listings/:id', authenticate, (req, res) => {
  db.prepare('DELETE FROM listings WHERE id = ?').run(req.params.id);
  res.json({ message: 'Deleted' });
});

// --- OFFERS (PUBLIC SUBMIT) ---
app.post('/api/offers', submitLimiter, upload.array('images', 5), async (req, res) => {
  const { title, description, price, category, age, name, email, phone, message } = req.body;
  if (!title || !name || !email || !phone) return res.status(400).json({ error: 'Required fields missing' });
  const images = (req.files || []).map(f => `/uploads/${f.filename}`);
  const result = db.prepare(
    'INSERT INTO offers (title, description, price, category, age, images, submitter_name, submitter_email, submitter_phone, submitter_msg) VALUES (?,?,?,?,?,?,?,?,?,?)'
  ).run(title, description, parseFloat(price)||0, category, age, JSON.stringify(images), name, email, phone, message);

  // Notify owner
  await sendEmail(adminEmail, `🏺 New Offer: ${title}`,
    `<h2 style="color:#6B1A1A">New Offer on Wada Treasures!</h2>
    <p><strong>Item:</strong> ${title}</p>
    <p><strong>Price:</strong> ₹ ${parseFloat(price||0).toLocaleString('en-IN')}</p>
    <p><strong>Category:</strong> ${category}</p>
    <p><strong>Submitter:</strong> ${name} | ${email} | ${phone}</p>
    <p><strong>Description:</strong> ${description}</p>
    <p>Login to your dashboard to review and approve.</p>`
  );
  res.json({ id: result.lastInsertRowid, message: 'Offer submitted successfully' });
});

// --- ADMIN: VIEW & MANAGE OFFERS ---
app.get('/api/admin/offers', authenticate, (req, res) => {
  const rows = db.prepare('SELECT * FROM offers ORDER BY created_at DESC').all();
  rows.forEach(r => r.images = JSON.parse(r.images || '[]'));
  res.json(rows);
});

app.patch('/api/admin/offers/:id/approve', authenticate, async (req, res) => {
  const offer = db.prepare('SELECT * FROM offers WHERE id = ?').get(req.params.id);
  if (!offer) return res.status(404).json({ error: 'Not found' });
  db.prepare('UPDATE offers SET status = ? WHERE id = ?').run('approved', offer.id);
  // Create public listing
  db.prepare('INSERT INTO listings (title, description, price, category, age, images, status, posted_by) VALUES (?,?,?,?,?,?,?,?)')
    .run(offer.title, offer.description, offer.price, offer.category, offer.age, offer.images, 'public', 'user');
  // Notify submitter
  await sendEmail(offer.submitter_email, '✅ Your offer was approved — Wada Treasures',
    `<h2 style="color:#276749">Great news, ${offer.submitter_name}!</h2>
    <p>Your item <strong>${offer.title}</strong> has been approved and is now listed publicly on Wada Treasures Marketplace.</p>
    <p>The Wada owner may contact you at ${offer.submitter_phone} to discuss further.</p>`
  );
  res.json({ message: 'Approved and published' });
});

app.patch('/api/admin/offers/:id/reject', authenticate, async (req, res) => {
  const offer = db.prepare('SELECT * FROM offers WHERE id = ?').get(req.params.id);
  if (!offer) return res.status(404).json({ error: 'Not found' });
  db.prepare('UPDATE offers SET status = ? WHERE id = ?').run('rejected', offer.id);
  await sendEmail(offer.submitter_email, 'Regarding your offer — Wada Treasures',
    `<p>Dear ${offer.submitter_name}, thank you for your offer of <strong>${offer.title}</strong>. After review, we are unable to proceed at this time. We appreciate your interest in Wada Treasures.</p>`
  );
  res.json({ message: 'Rejected' });
});

// --- CONTACT / ENQUIRY ---
app.post('/api/contact', submitLimiter, async (req, res) => {
  const { name, contact, message, itemId } = req.body;
  if (!name || !contact || !message) return res.status(400).json({ error: 'All fields required' });
  db.prepare('INSERT INTO contacts (name, contact, message, item_id) VALUES (?,?,?,?)').run(name, contact, message, itemId||null);
  const itemInfo = itemId ? db.prepare('SELECT title FROM listings WHERE id = ?').get(itemId) : null;
  await sendEmail(adminEmail, `📩 Enquiry from ${name}`,
    `<p><strong>From:</strong> ${name}<br/><strong>Contact:</strong> ${contact}<br/>${itemInfo?`<strong>Item:</strong> ${itemInfo.title}<br/>`:''}${message}</p>`
  );
  res.json({ message: 'Message sent' });
});

// Admin listing all contacts
app.get('/api/admin/contacts', authenticate, (req, res) => {
  res.json(db.prepare('SELECT * FROM contacts ORDER BY created_at DESC').all());
});

// Catch all → serve index.html (SPA)
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ═══ START ═══
app.listen(PORT, () => {
  console.log(`\n🏛️  Wada Treasures Marketplace`);
  console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
  console.log(`🚀 Server: http://localhost:${PORT}`);
  console.log(`🔐 Admin:  ${adminEmail} / ${adminPass}`);
  console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n`);
});
