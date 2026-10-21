const express = require('express');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const multer = require('multer');
const nodemailer = require('nodemailer');

const app = express();
const PORT = process.env.PORT || 3000;

const DATA_DIR = path.join(__dirname, 'data');
const UPLOADS_DIR = path.join(__dirname, 'uploads');
const INQUIRIES_FILE = path.join(DATA_DIR, 'inquiries.json');
const ANNOUNCEMENTS_FILE = path.join(DATA_DIR, 'announcements.json');
const MEDIA_FILE = path.join(DATA_DIR, 'media.json');
const SETTINGS_FILE = path.join(DATA_DIR, 'settings.json');
const SUBMISSIONS_FILE = path.join(DATA_DIR, 'submissions.json');
const SESSIONS_FILE = path.join(DATA_DIR, 'sessions.json');
const VISITS_FILE = path.join(DATA_DIR, 'visits.json');

const ADMIN_USERNAME = process.env.ADMIN_USERNAME || 'admin';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin123';

const SUBMISSION_TYPES = ['quote', 'complaint', 'review', 'appointment', 'general'];
const SUBMISSION_LABELS = {
  quote: 'Offerte aanvraag',
  complaint: 'Klacht',
  review: 'Beoordeling',
  appointment: 'Afspraak',
  general: 'Algemeen'
};

const sessions = new Map();

function ensureDirs() {
  [DATA_DIR, UPLOADS_DIR, path.join(UPLOADS_DIR, 'logo'), path.join(UPLOADS_DIR, 'media')].forEach((dir) => {
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  });
}

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

function writeJson(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf8');
}

function nextId(items) {
  return items.length ? Math.max(...items.map((i) => i.id)) + 1 : 1;
}

function defaultSettings() {
  return {
    logo: '/images/logo-lumira.png',
    companyName: 'LUMIRAschoon',
    tagline: 'Professionele schoonmaak met oog voor detail',
    address: 'Lassuslaan 69, 8031 XB Zwolle, Nederland',
    phone: '+31 6 27120268',
    email: 'lumiraschoon@gmail.com',
    whatsapp: '31640455751',
    facebook: '',
    instagram: '',
    linkedin: '',
    twitter: '',
    showVisitorCount: false
  };
}

function getSettings() {
  return { ...defaultSettings(), ...readJson(SETTINGS_FILE, defaultSettings()) };
}

function defaultVisits() {
  return { total: 0, pageViews: 0, lastVisitAt: null };
}

function getVisits() {
  return { ...defaultVisits(), ...readJson(VISITS_FILE, defaultVisits()) };
}

function createMailer() {
  const host = process.env.SMTP_HOST;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  if (!host || !user || !pass) return null;
  return nodemailer.createTransport({
    host,
    port: parseInt(process.env.SMTP_PORT || '587', 10),
    secure: process.env.SMTP_SECURE === 'true',
    auth: { user, pass }
  });
}

function satisfactionEmailContent(template, customerName, settings) {
  const name = customerName?.trim() || 'klant';
  const company = settings.companyName || 'LUMIRAschoon';
  const contactUrl = `${process.env.SITE_URL || 'http://localhost:3000'}/contact.html?type=review`;

  if (template === 'in_progress') {
    return {
      subject: `${company} — Hoe tevreden bent u over ons lopende werk?`,
      text: `Beste ${name},\n\nWij zijn momenteel bezig met de schoonmaak bij u. Wij horen graag hoe u onze service ervaart tot nu toe.\n\nBeantwoord kort deze e-mail of laat een beoordeling achter via: ${contactUrl}\n\nMet vriendelijke groet,\n${company}`,
      html: `<p>Beste ${name},</p><p>Wij zijn momenteel bezig met de schoonmaak bij u. Wij horen graag hoe u onze service ervaart tot nu toe.</p><p><a href="${contactUrl}">Laat een beoordeling achter</a> of beantwoord deze e-mail.</p><p>Met vriendelijke groet,<br><strong>${company}</strong></p>`
    };
  }

  return {
    subject: `${company} — Hoe tevreden bent u over het uitgevoerde werk?`,
    text: `Beste ${name},\n\nHet uitgevoerde werk is afgerond. Wij horen graag hoe tevreden u bent over het resultaat.\n\nBeantwoord kort deze e-mail of laat een beoordeling achter via: ${contactUrl}\n\nMet vriendelijke groet,\n${company}`,
    html: `<p>Beste ${name},</p><p>Het uitgevoerde werk is afgerond. Wij horen graag hoe tevreden u bent over het resultaat.</p><p><a href="${contactUrl}">Laat een beoordeling achter</a> of beantwoord deze e-mail.</p><p>Met vriendelijke groet,<br><strong>${company}</strong></p>`
  };
}

function addSubmission(entry) {
  const items = readJson(SUBMISSIONS_FILE, []);
  const item = {
    id: nextId(items),
    read: false,
    published: false,
    createdAt: new Date().toISOString(),
    ...entry
  };
  items.unshift(item);
  writeJson(SUBMISSIONS_FILE, items);
  return item;
}

function getAuthToken(req) {
  const header = req.headers.authorization || '';
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : '';
}

function loadSessions() {
  const data = readJson(SESSIONS_FILE, {});
  sessions.clear();
  Object.entries(data).forEach(([token, session]) => {
    sessions.set(token, session);
  });
}

function saveSessions() {
  writeJson(SESSIONS_FILE, Object.fromEntries(sessions));
}

function requireAuth(req, res, next) {
  const token = getAuthToken(req);
  if (!token) {
    return res.status(401).json({ success: false, error: 'Niet geautoriseerd. Log opnieuw in.' });
  }
  if (!sessions.has(token)) {
    loadSessions();
  }
  if (!sessions.has(token)) {
    return res.status(401).json({ success: false, error: 'Niet geautoriseerd. Log opnieuw in.' });
  }
  req.adminSession = sessions.get(token);
  req.authToken = token;
  next();
}

const storage = multer.diskStorage({
  destination(req, _file, cb) {
    const folder = req.uploadFolder || 'media';
    const dest = path.join(UPLOADS_DIR, folder);
    if (!fs.existsSync(dest)) fs.mkdirSync(dest, { recursive: true });
    cb(null, dest);
  },
  filename(_req, file, cb) {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`);
  }
});

function fileFilter(_req, file, cb) {
  const allowed = [
    'image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/svg+xml',
    'video/mp4', 'video/webm', 'video/ogg'
  ];
  if (allowed.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('Bestandstype niet toegestaan. Alleen afbeeldingen en video\'s.'));
  }
}

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 50 * 1024 * 1024 }
});

app.use(express.json());

ensureDirs();
loadSessions();

// ─── Public: Contact ───────────────────────────────────────────────

app.post('/api/contact', (req, res) => {
  const { name, email, phone, service, message } = req.body;

  if (!name || !email || !message) {
    return res.status(400).json({
      success: false,
      error: 'Naam, e-mailadres en bericht zijn verplicht.'
    });
  }

  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailPattern.test(email)) {
    return res.status(400).json({
      success: false,
      error: 'Voer een geldig e-mailadres in.'
    });
  }

  const inquiry = {
    id: Date.now(),
    name: name.trim(),
    email: email.trim(),
    phone: (phone || '').trim(),
    service: (service || 'Algemeen').trim(),
    message: message.trim(),
    createdAt: new Date().toISOString()
  };

  const inquiries = readJson(INQUIRIES_FILE, []);
  inquiries.unshift(inquiry);
  writeJson(INQUIRIES_FILE, inquiries);

  addSubmission({
    type: 'general',
    name: inquiry.name,
    email: inquiry.email,
    phone: inquiry.phone,
    service: inquiry.service,
    message: inquiry.message,
    rating: null,
    preferredDate: null
  });

  res.json({
    success: true,
    message: 'Bedankt! We nemen zo snel mogelijk contact met u op.'
  });
});

app.get('/api/inquiries', requireAuth, (_req, res) => {
  res.json(readJson(INQUIRIES_FILE, []));
});

app.post('/api/submissions', (req, res) => {
  const { type, name, email, phone, service, message, rating, preferredDate } = req.body;
  const submissionType = SUBMISSION_TYPES.includes(type) ? type : 'general';

  if (!name?.trim() || !email?.trim() || !message?.trim()) {
    return res.status(400).json({
      success: false,
      error: 'Naam, e-mailadres en bericht zijn verplicht.'
    });
  }

  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailPattern.test(email)) {
    return res.status(400).json({
      success: false,
      error: 'Voer een geldig e-mailadres in.'
    });
  }

  if (submissionType === 'review') {
    const stars = parseInt(rating, 10);
    if (!stars || stars < 1 || stars > 5) {
      return res.status(400).json({
        success: false,
        error: 'Selecteer een beoordeling van 1 tot 5 sterren.'
      });
    }
  }

  const item = addSubmission({
    type: submissionType,
    name: name.trim(),
    email: email.trim(),
    phone: (phone || '').trim(),
    service: (service || '').trim(),
    message: message.trim(),
    rating: submissionType === 'review' ? parseInt(rating, 10) : null,
    preferredDate: (preferredDate || '').trim() || null
  });

  const messages = {
    quote: 'Bedankt! Wij sturen u zo snel mogelijk een offerte.',
    complaint: 'Bedankt voor uw melding. Wij nemen contact met u op.',
    review: 'Bedankt voor uw beoordeling!',
    appointment: 'Bedankt! Wij bevestigen uw afspraak zo snel mogelijk.',
    general: 'Bedankt! We nemen zo snel mogelijk contact met u op.'
  };

  res.json({ success: true, message: messages[submissionType], id: item.id });
});

app.get('/api/reviews', (_req, res) => {
  const items = readJson(SUBMISSIONS_FILE, [])
    .filter((s) => s.type === 'review' && s.published === true)
    .map((s) => ({
      id: s.id,
      name: s.name,
      rating: s.rating,
      message: s.message,
      createdAt: s.createdAt
    }));
  res.json(items);
});

// ─── Public: Site content ──────────────────────────────────────────

app.get('/api/announcements', (_req, res) => {
  const items = readJson(ANNOUNCEMENTS_FILE, []).filter((a) => a.active);
  res.json(items);
});

app.get('/api/media', (req, res) => {
  let items = readJson(MEDIA_FILE, []).filter((m) => m.active);
  if (req.query.placement) {
    items = items.filter((m) => m.placement === req.query.placement);
  }
  items.sort((a, b) => (a.order || 0) - (b.order || 0));
  res.json(items);
});

app.get('/api/settings', (_req, res) => {
  const settings = getSettings();
  const visits = getVisits();
  const payload = {
    logo: settings.logo,
    companyName: settings.companyName,
    tagline: settings.tagline,
    address: settings.address,
    phone: settings.phone,
    email: settings.email,
    whatsapp: settings.whatsapp,
    facebook: settings.facebook,
    instagram: settings.instagram,
    linkedin: settings.linkedin,
    twitter: settings.twitter,
    showVisitorCount: Boolean(settings.showVisitorCount)
  };
  if (settings.showVisitorCount) {
    payload.visitorCount = Number(visits.total) || 0;
  }
  res.json(payload);
});

// Public: record a website visit (once per browser session from the client)
app.post('/api/visits', (req, res) => {
  const visits = getVisits();
  const now = new Date().toISOString();
  visits.pageViews = (Number(visits.pageViews) || 0) + 1;

  const isSession = req.body && req.body.session === true;
  if (isSession) {
    visits.total = (Number(visits.total) || 0) + 1;
    visits.lastVisitAt = now;
  }

  writeJson(VISITS_FILE, visits);

  const settings = getSettings();
  const response = { success: true };
  if (settings.showVisitorCount) {
    response.visitorCount = visits.total;
  }
  res.json(response);
});

app.get('/api/visits', (_req, res) => {
  const settings = getSettings();
  if (!settings.showVisitorCount) {
    return res.json({ showVisitorCount: false });
  }
  const visits = getVisits();
  res.json({
    showVisitorCount: true,
    visitorCount: Number(visits.total) || 0
  });
});

// ─── Admin: Auth ───────────────────────────────────────────────────

app.post('/api/admin/login', (req, res) => {
  const { username, password } = req.body;

  if (username !== ADMIN_USERNAME || password !== ADMIN_PASSWORD) {
    return res.status(401).json({ success: false, error: 'Ongeldige gebruikersnaam of wachtwoord.' });
  }

  const token = crypto.randomBytes(32).toString('hex');
  sessions.set(token, { username, createdAt: Date.now() });
  saveSessions();

  res.json({ success: true, token, username });
});

app.post('/api/admin/logout', requireAuth, (req, res) => {
  if (req.authToken) sessions.delete(req.authToken);
  saveSessions();
  res.json({ success: true });
});

app.get('/api/admin/me', requireAuth, (req, res) => {
  res.json({ success: true, username: req.adminSession.username });
});

// ─── Admin: Announcements ──────────────────────────────────────────

app.get('/api/admin/announcements', requireAuth, (_req, res) => {
  res.json(readJson(ANNOUNCEMENTS_FILE, []));
});

app.post('/api/admin/announcements', requireAuth, (req, res) => {
  const { title, text, type, link, active } = req.body;

  if (!title?.trim() || !text?.trim()) {
    return res.status(400).json({ success: false, error: 'Titel en tekst zijn verplicht.' });
  }

  const items = readJson(ANNOUNCEMENTS_FILE, []);
  const item = {
    id: nextId(items),
    title: title.trim(),
    text: text.trim(),
    type: type || 'news',
    link: (link || '').trim(),
    active: active !== false,
    createdAt: new Date().toISOString()
  };

  items.unshift(item);
  writeJson(ANNOUNCEMENTS_FILE, items);
  res.json({ success: true, item });
});

app.put('/api/admin/announcements/:id', requireAuth, (req, res) => {
  const id = parseInt(req.params.id, 10);
  const items = readJson(ANNOUNCEMENTS_FILE, []);
  const index = items.findIndex((a) => a.id === id);

  if (index === -1) {
    return res.status(404).json({ success: false, error: 'Bericht niet gevonden.' });
  }

  const { title, text, type, link, active } = req.body;
  if (title !== undefined) items[index].title = title.trim();
  if (text !== undefined) items[index].text = text.trim();
  if (type !== undefined) items[index].type = type;
  if (link !== undefined) items[index].link = link.trim();
  if (active !== undefined) items[index].active = active;

  writeJson(ANNOUNCEMENTS_FILE, items);
  res.json({ success: true, item: items[index] });
});

app.delete('/api/admin/announcements/:id', requireAuth, (req, res) => {
  const id = parseInt(req.params.id, 10);
  let items = readJson(ANNOUNCEMENTS_FILE, []);
  const before = items.length;
  items = items.filter((a) => a.id !== id);

  if (items.length === before) {
    return res.status(404).json({ success: false, error: 'Bericht niet gevonden.' });
  }

  writeJson(ANNOUNCEMENTS_FILE, items);
  res.json({ success: true });
});

// ─── Admin: Media ──────────────────────────────────────────────────

app.get('/api/admin/media', requireAuth, (_req, res) => {
  const items = readJson(MEDIA_FILE, []);
  items.sort((a, b) => (a.order || 0) - (b.order || 0));
  res.json(items);
});

app.post('/api/admin/media', requireAuth, (req, _res, next) => {
  req.uploadFolder = 'media';
  next();
}, upload.single('file'), (req, res) => {
  const { title, alt, type, placement, url, active, order } = req.body;

  if (!title?.trim()) {
    if (req.file) fs.unlinkSync(req.file.path);
    return res.status(400).json({ success: false, error: 'Titel is verplicht.' });
  }

  let mediaUrl = (url || '').trim();
  let mediaType = type || 'image';

  if (req.file) {
    mediaUrl = `/uploads/media/${req.file.filename}`;
    if (req.file.mimetype.startsWith('video/')) mediaType = 'video';
    else mediaType = 'image';
  }

  if (!mediaUrl) {
    return res.status(400).json({ success: false, error: 'Upload een bestand of voer een URL in.' });
  }

  const items = readJson(MEDIA_FILE, []);
  const item = {
    id: nextId(items),
    type: mediaType,
    title: title.trim(),
    alt: (alt || title).trim(),
    url: mediaUrl,
    placement: placement || 'gallery',
    active: active !== 'false' && active !== false,
    order: parseInt(order, 10) || items.length + 1,
    createdAt: new Date().toISOString()
  };

  items.push(item);
  writeJson(MEDIA_FILE, items);
  res.json({ success: true, item });
});

app.put('/api/admin/media/:id', requireAuth, (req, _res, next) => {
  req.uploadFolder = 'media';
  next();
}, upload.single('file'), (req, res) => {
  const id = parseInt(req.params.id, 10);
  const items = readJson(MEDIA_FILE, []);
  const index = items.findIndex((m) => m.id === id);

  if (index === -1) {
    if (req.file) fs.unlinkSync(req.file.path);
    return res.status(404).json({ success: false, error: 'Media niet gevonden.' });
  }

  const { title, alt, type, placement, url, active, order } = req.body;
  if (title !== undefined) items[index].title = title.trim();
  if (alt !== undefined) items[index].alt = alt.trim();
  if (type !== undefined) items[index].type = type;
  if (placement !== undefined) items[index].placement = placement;
  if (active !== undefined) items[index].active = active === 'true' || active === true;
  if (order !== undefined) items[index].order = parseInt(order, 10) || 0;

  if (req.file) {
    const oldUrl = items[index].url;
    if (oldUrl && oldUrl.startsWith('/uploads/')) {
      const oldPath = path.join(__dirname, oldUrl);
      if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
    }
    items[index].url = `/uploads/media/${req.file.filename}`;
    items[index].type = req.file.mimetype.startsWith('video/') ? 'video' : 'image';
  } else if (url !== undefined && url.trim()) {
    items[index].url = url.trim();
    if (type) items[index].type = type;
  }

  writeJson(MEDIA_FILE, items);
  res.json({ success: true, item: items[index] });
});

app.delete('/api/admin/media/:id', requireAuth, (req, res) => {
  const id = parseInt(req.params.id, 10);
  let items = readJson(MEDIA_FILE, []);
  const item = items.find((m) => m.id === id);

  if (!item) {
    return res.status(404).json({ success: false, error: 'Media niet gevonden.' });
  }

  if (item.url && item.url.startsWith('/uploads/')) {
    const filePath = path.join(__dirname, item.url);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  }

  items = items.filter((m) => m.id !== id);
  writeJson(MEDIA_FILE, items);
  res.json({ success: true });
});

// ─── Admin: Logo ───────────────────────────────────────────────────

app.put('/api/admin/logo', requireAuth, (req, _res, next) => {
  req.uploadFolder = 'logo';
  next();
}, upload.single('file'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ success: false, error: 'Selecteer een logo bestand.' });
  }

  const settings = readJson(SETTINGS_FILE, defaultSettings());

  if (settings.logo && settings.logo.startsWith('/uploads/')) {
    const oldPath = path.join(__dirname, settings.logo);
    if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
  }

  settings.logo = `/uploads/logo/${req.file.filename}`;
  writeJson(SETTINGS_FILE, settings);

  res.json({ success: true, logo: settings.logo });
});

app.delete('/api/admin/logo', requireAuth, (_req, res) => {
  const settings = readJson(SETTINGS_FILE, defaultSettings());

  if (settings.logo && settings.logo.startsWith('/uploads/')) {
    const filePath = path.join(__dirname, settings.logo);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  }

  settings.logo = null;
  writeJson(SETTINGS_FILE, settings);
  res.json({ success: true });
});

app.put('/api/admin/settings', requireAuth, (req, res) => {
  const settings = getSettings();
  const fields = ['companyName', 'tagline', 'address', 'phone', 'email', 'whatsapp', 'facebook', 'instagram', 'linkedin', 'twitter'];
  fields.forEach((field) => {
    if (req.body[field] !== undefined) settings[field] = String(req.body[field]).trim();
  });
  if (req.body.showVisitorCount !== undefined) {
    settings.showVisitorCount = parseBool(req.body.showVisitorCount);
  }
  writeJson(SETTINGS_FILE, settings);
  res.json({ success: true, settings });
});

app.get('/api/admin/visits', requireAuth, (_req, res) => {
  const visits = getVisits();
  const settings = getSettings();
  res.json({
    success: true,
    total: Number(visits.total) || 0,
    pageViews: Number(visits.pageViews) || 0,
    lastVisitAt: visits.lastVisitAt || null,
    showVisitorCount: Boolean(settings.showVisitorCount)
  });
});

app.put('/api/admin/visits', requireAuth, (req, res) => {
  const settings = getSettings();
  if (req.body.showVisitorCount !== undefined) {
    settings.showVisitorCount = parseBool(req.body.showVisitorCount);
    writeJson(SETTINGS_FILE, settings);
  }

  const visits = getVisits();
  if (req.body.reset === true) {
    writeJson(VISITS_FILE, defaultVisits());
  }

  const updated = getVisits();
  res.json({
    success: true,
    total: Number(updated.total) || 0,
    pageViews: Number(updated.pageViews) || 0,
    lastVisitAt: updated.lastVisitAt || null,
    showVisitorCount: Boolean(settings.showVisitorCount)
  });
});

// ─── Admin: Submissions & notifications ────────────────────────────

function parseBool(value) {
  if (typeof value === 'boolean') return value;
  if (value === 'true' || value === 1 || value === '1') return true;
  if (value === 'false' || value === 0 || value === '0') return false;
  return Boolean(value);
}

function updateSubmission(id, changes) {
  const items = readJson(SUBMISSIONS_FILE, []);
  const index = items.findIndex((s) => Number(s.id) === Number(id));
  if (index === -1) {
    return null;
  }

  if (changes.read !== undefined) items[index].read = parseBool(changes.read);
  if (changes.published !== undefined) items[index].published = parseBool(changes.published);

  writeJson(SUBMISSIONS_FILE, items);
  return items[index];
}

app.get('/api/admin/submissions', requireAuth, (_req, res) => {
  const submissions = readJson(SUBMISSIONS_FILE, []);
  const unread = submissions.filter((s) => !s.read).length;
  res.json({ items: submissions, unread, labels: SUBMISSION_LABELS });
});

app.post('/api/admin/submissions/mark-all-read', requireAuth, (_req, res) => {
  const items = readJson(SUBMISSIONS_FILE, []);
  items.forEach((s) => { s.read = true; });
  writeJson(SUBMISSIONS_FILE, items);
  res.json({ success: true, unread: 0 });
});

app.post('/api/admin/submissions/:id/update', requireAuth, (req, res) => {
  const id = parseInt(req.params.id, 10);
  const item = updateSubmission(id, req.body);
  if (!item) {
    return res.status(404).json({ success: false, error: 'Melding niet gevonden.' });
  }
  res.json({ success: true, item });
});

app.put('/api/admin/submissions/:id', requireAuth, (req, res) => {
  const id = parseInt(req.params.id, 10);
  const item = updateSubmission(id, req.body);
  if (!item) {
    return res.status(404).json({ success: false, error: 'Melding niet gevonden.' });
  }
  res.json({ success: true, item });
});

app.patch('/api/admin/submissions/:id', requireAuth, (req, res) => {
  const id = parseInt(req.params.id, 10);
  const item = updateSubmission(id, req.body);
  if (!item) {
    return res.status(404).json({ success: false, error: 'Melding niet gevonden.' });
  }
  res.json({ success: true, item });
});

app.delete('/api/admin/submissions/:id', requireAuth, (req, res) => {
  const id = parseInt(req.params.id, 10);
  let items = readJson(SUBMISSIONS_FILE, []);
  const before = items.length;
  items = items.filter((s) => s.id !== id);
  if (items.length === before) {
    return res.status(404).json({ success: false, error: 'Melding niet gevonden.' });
  }
  writeJson(SUBMISSIONS_FILE, items);
  res.json({ success: true });
});

app.post('/api/admin/send-satisfaction-email', requireAuth, async (req, res) => {
  const { email, customerName, template } = req.body;

  if (!email?.trim()) {
    return res.status(400).json({ success: false, error: 'E-mailadres is verplicht.' });
  }

  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailPattern.test(email)) {
    return res.status(400).json({ success: false, error: 'Voer een geldig e-mailadres in.' });
  }

  const mailTemplate = template === 'in_progress' ? 'in_progress' : 'completed';
  const settings = getSettings();
  const content = satisfactionEmailContent(mailTemplate, customerName, settings);
  const transporter = createMailer();

  if (!transporter) {
    return res.status(503).json({
      success: false,
      error: 'E-mail server niet geconfigureerd. Stel SMTP_HOST, SMTP_USER en SMTP_PASS in via .env.',
      preview: content
    });
  }

  try {
    await transporter.sendMail({
      from: process.env.SMTP_FROM || settings.email,
      to: email.trim(),
      subject: content.subject,
      text: content.text,
      html: content.html
    });
    res.json({ success: true, message: `E-mail verzonden naar ${email.trim()}` });
  } catch (err) {
    res.status(500).json({ success: false, error: `Verzenden mislukt: ${err.message}` });
  }
});

// ─── Error handler for multer ──────────────────────────────────────

app.use('/uploads', express.static(UPLOADS_DIR));
app.use(express.static(path.join(__dirname, 'public')));

app.use((err, _req, res, _next) => {
  if (err instanceof multer.MulterError) {
    return res.status(400).json({ success: false, error: err.code === 'LIMIT_FILE_SIZE' ? 'Bestand te groot (max 50MB).' : err.message });
  }
  if (err) {
    return res.status(400).json({ success: false, error: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`Lumira Schoonmaken website draait op http://localhost:${PORT}`);
  console.log(`Admin dashboard: http://localhost:${PORT}/admin/login.html`);
});
