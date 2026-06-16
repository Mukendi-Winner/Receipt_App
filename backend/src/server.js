import 'dotenv/config';

import bcrypt from 'bcryptjs';
import cors from 'cors';
import express from 'express';

import { createToken, requireAuth } from './auth.js';
import { readData, writeData } from './store.js';

const app = express();
const port = process.env.PORT || 4000;

app.use(cors());
app.use(express.json({ limit: '2mb' }));

function createId(prefix) {
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
}

function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    createdAt: user.createdAt,
  };
}

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.post('/auth/register', async (req, res) => {
  const name = String(req.body.name || '').trim();
  const email = normalizeEmail(req.body.email);
  const password = String(req.body.password || '');

  if (!name || !email || password.length < 6) {
    return res.status(400).json({
      message: 'Nom, email et mot de passe de 6 caracteres minimum requis.',
    });
  }

  const data = await readData();
  const exists = data.users.some((user) => user.email === email);

  if (exists) {
    return res.status(409).json({ message: 'Cet email est deja utilise.' });
  }

  const user = {
    id: createId('user'),
    name,
    email,
    passwordHash: await bcrypt.hash(password, 10),
    createdAt: new Date().toISOString(),
  };

  data.users.push(user);
  await writeData(data);

  res.status(201).json({
    token: createToken(user),
    user: publicUser(user),
  });
});

app.post('/auth/login', async (req, res) => {
  const email = normalizeEmail(req.body.email);
  const password = String(req.body.password || '');
  const data = await readData();
  const user = data.users.find((item) => item.email === email);

  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    return res.status(401).json({ message: 'Email ou mot de passe incorrect.' });
  }

  res.json({
    token: createToken(user),
    user: publicUser(user),
  });
});

app.get('/auth/me', requireAuth, async (req, res) => {
  const data = await readData();
  const user = data.users.find((item) => item.id === req.auth.sub);

  if (!user) {
    return res.status(404).json({ message: 'Utilisateur introuvable.' });
  }

  const company = data.companies.find((item) => item.userId === user.id) ?? null;
  res.json({ user: publicUser(user), company });
});

app.put('/companies/me', requireAuth, async (req, res) => {
  const name = String(req.body.name || '').trim();
  const phone = String(req.body.phone || '').trim();
  const sector = String(req.body.sector || '').trim();
  const email = normalizeEmail(req.body.email);

  if (!name || !phone || !sector || !email) {
    return res.status(400).json({
      message: 'Nom, numero, secteur et email entreprise sont requis.',
    });
  }

  const data = await readData();
  const user = data.users.find((item) => item.id === req.auth.sub);

  if (!user) {
    return res.status(404).json({ message: 'Utilisateur introuvable.' });
  }

  const currentIndex = data.companies.findIndex((item) => item.userId === user.id);
  const existing = currentIndex >= 0 ? data.companies[currentIndex] : null;
  const company = {
    id: existing?.id ?? req.body.id ?? createId('company'),
    userId: user.id,
    ownerName: String(req.body.ownerName || user.name || '').trim(),
    name,
    address: String(req.body.address || '').trim(),
    rccm: String(req.body.rccm || '').trim(),
    taxNumber: String(req.body.taxNumber || '').trim(),
    phone,
    sector,
    email,
    exchangeRate: Number(req.body.exchangeRate) || 1,
    invoicePrefix: String(req.body.invoicePrefix || 'FAC').trim(),
    logoDataUri: req.body.logoDataUri || undefined,
    stampDataUri: req.body.stampDataUri || undefined,
    updatedAt: new Date().toISOString(),
    createdAt: existing?.createdAt ?? new Date().toISOString(),
  };

  if (currentIndex >= 0) {
    data.companies[currentIndex] = company;
  } else {
    data.companies.push(company);
  }

  await writeData(data);
  res.json({ company });
});

app.use((req, res) => {
  res.status(404).json({ message: 'Route introuvable.' });
});

app.listen(port, () => {
  console.log(`Backend facture-app running on http://localhost:${port}`);
});
