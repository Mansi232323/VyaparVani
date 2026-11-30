import crypto from 'node:crypto';
import { GoogleGenAI, Type } from '@google/genai';
import { Router } from 'express';
import {
  assertBusinessOwnership,
  clearAuthCookie,
  extractRequestToken,
  requireAuth,
  setAuthCookie,
  signToken,
  verifyToken,
  writeAuditLog,
  type AuthenticatedRequest,
} from '../auth/auth';
import { isGeminiConfigured } from '../agents/orchestrator';
import { getDb, hashPassword, resetDemoData, verifyPassword, withTransaction } from '../db/database';
import { parseSingleVoiceField, type VoiceRegStep } from '../../src/utils/voiceRegistrationParser';
import type { BusinessType, LanguageCode } from '../../src/types/index';

export const authRouter = Router();

authRouter.post('/auth/register', (req, res) => {
  const { name, email, password, phone, role, businessName, businessType, language } = req.body || {};
  if (!name || !email || !password || String(password).length < 6) {
    res.status(400).json({ error: 'Name, valid email, and password (min 6 chars) are required.' });
    return;
  }

  const allowedRoles = new Set(['owner', 'manager', 'staff']);
  const userRole = allowedRoles.has(String(role)) ? (String(role) as 'owner' | 'manager' | 'staff') : 'owner';

  const db = getDb();
  const normalizedEmail = String(email).trim().toLowerCase();
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
  if (existing) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const userId = `usr-${crypto.randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();
  const passwordHash = hashPassword(String(password));

  let createdBizId: string | null = null;
  withTransaction(db, () => {
    db.prepare(`
      INSERT INTO users (id, name, email, phone, password_hash, role, is_demo, created_at)
      VALUES (?, ?, ?, ?, ?, ?, 0, ?)
    `).run(userId, String(name).trim(), normalizedEmail, String(phone || '').trim(), passwordHash, userRole, now);

    if (businessName && String(businessName).trim()) {
      createdBizId = `biz-${crypto.randomUUID().slice(0, 10)}`;
      const type = String(businessType || 'kirana');
      const lang = String(language || 'hinglish');
      db.prepare(`
        INSERT INTO businesses (id, owner_id, name, type, gstin, phone, address, language, currency, is_demo, created_at)
        VALUES (?, ?, ?, ?, '', ?, '', ?, 'INR', 0, ?)
      `).run(createdBizId, userId, String(businessName).trim(), type, String(phone || ''), lang, now);

      const defaultUpi = `${String(businessName).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 14) || 'vyapar'}@okaxis`;
      db.prepare(`
        INSERT INTO business_settings (business_id, daily_purchase_budget, tax_rate, low_stock_alert, whatsapp_enabled, voice_language, auto_speak, upi_id)
        VALUES (?, 15000, 0, 1, 1, ?, 1, ?)
      `).run(createdBizId, lang, defaultUpi);
    }
  });

  const token = signToken(userId);
  setAuthCookie(req, res, token);

  res.status(201).json({
    token,
    user: {
      id: userId,
      name: String(name).trim(),
      email: normalizedEmail,
      phone: String(phone || '').trim(),
      role: userRole,
      isDemo: false,
    },
    defaultBusinessId: createdBizId,
  });
});

authRouter.post('/auth/voice-register-parse', async (req, res) => {
  const { transcript, language, step } = req.body || {};
  if (typeof transcript !== 'string' || transcript.trim().length < 2 || transcript.length > 1000) {
    res.status(400).json({ error: 'Please speak or type your registration details (2 to 1000 characters).' });
    return;
  }

  const lang = (typeof language === 'string' && language ? language : 'hinglish') as LanguageCode;
  const validSteps = new Set<VoiceRegStep>(['full', 'name', 'business', 'contact', 'password']);
  const activeStep: VoiceRegStep = validSteps.has(step as VoiceRegStep) ? (step as VoiceRegStep) : 'full';

  const parsed = parseSingleVoiceField(activeStep, transcript, lang);
  const aiMode: 'gemini' | 'deterministic' = isGeminiConfigured() ? 'gemini' : 'deterministic';

  // If Gemini is configured and full-sentence parse still misses key fields, invoke timed Gemini extraction
  if (aiMode === 'gemini' && activeStep === 'full' && (!parsed.name || !parsed.businessName || !parsed.email)) {
    try {
      const ai = new GoogleGenAI({
        apiKey: process.env.GEMINI_API_KEY,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });
      const timer = { id: undefined as ReturnType<typeof setTimeout> | undefined };
      const geminiRes = await Promise.race([
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: `Registration transcript (${lang}): "${transcript.trim()}"`,
          config: {
            systemInstruction:
              'Extract Indian small-business merchant registration details from spoken Hindi, Hinglish, or English. Never invent emails or phone numbers not stated.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                businessName: { type: Type.STRING },
                businessType: { type: Type.STRING },
                role: { type: Type.STRING },
                phone: { type: Type.STRING },
                email: { type: Type.STRING },
              },
            },
          },
        }).finally(() => {
          if (timer.id) clearTimeout(timer.id);
        }),
        new Promise<null>((resolve) => {
          timer.id = setTimeout(() => resolve(null), 3500);
        }),
      ]);

      const rawJson = geminiRes?.text?.trim();
      if (rawJson) {
        const g = JSON.parse(rawJson) as Record<string, string | undefined>;
        if (!parsed.name && g.name) {
          parsed.name = g.name.trim();
          parsed.confidenceFields.push('name');
        }
        if (!parsed.businessName && g.businessName) {
          parsed.businessName = g.businessName.trim();
          parsed.confidenceFields.push('businessName');
        }
        if (!parsed.email && g.email && g.email.includes('@')) {
          parsed.email = g.email.trim().toLowerCase();
          parsed.confidenceFields.push('email');
        }
        if (!parsed.phone && g.phone) {
          const digits = g.phone.replace(/\D/g, '');
          if (digits.length >= 10) {
            parsed.phone = digits.slice(-10);
            parsed.confidenceFields.push('phone');
          }
        }
        if (!parsed.role && (g.role === 'owner' || g.role === 'manager' || g.role === 'staff')) {
          parsed.role = g.role;
          parsed.confidenceFields.push('role');
        }
        const allowedTypes = new Set<BusinessType>(['kirana', 'boutique', 'restaurant', 'wholesale', 'retail', 'service']);
        if (!parsed.businessType && g.businessType && allowedTypes.has(g.businessType as BusinessType)) {
          parsed.businessType = g.businessType as BusinessType;
          parsed.confidenceFields.push('businessType');
        }
        parsed.missingFields = ['name', 'businessName', 'email', 'password'].filter(
          (f) => !parsed[f as keyof typeof parsed],
        );
      }
    } catch {
      // Deterministic fallback already populated
    }
  }

  const capturedParts: string[] = [];
  if (parsed.name) capturedParts.push(`Name: ${parsed.name}`);
  if (parsed.businessName) capturedParts.push(`Business: ${parsed.businessName}`);
  if (parsed.role) capturedParts.push(`Role: ${parsed.role}`);
  if (parsed.phone) capturedParts.push(`Phone: ${parsed.phone}`);
  if (parsed.email) capturedParts.push(`Email: ${parsed.email}`);

  const isHindi = lang === 'hi-IN' || lang === 'hinglish';
  const spokenText =
    capturedParts.length > 0
      ? isHindi
        ? `Voice se details bhar di gayi hain (${capturedParts.join(', ')}).${parsed.missingFields.length > 0 ? ` Kripya baaki ${parsed.missingFields.join(', ')} check karein aur Create Account dabayein.` : ' Sab details ready hain, confirm karke account banayein.'}`
        : `Captured from voice (${capturedParts.join(', ')}).${parsed.missingFields.length > 0 ? ` Please complete ${parsed.missingFields.join(', ')} before creating your account.` : ' All fields look ready to review and create your workspace.'}`
      : isHindi
      ? 'Kripya apna naam, dukaan ka naam, email ya phone saaf bolkar ya likhkar try karein.'
      : 'Please speak or type your name, business name, phone, and email clearly.';

  res.json({ parsed, spokenText, aiMode });
});

authRouter.post('/auth/login', (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }

  const db = getDb();
  const row = db
    .prepare('SELECT id, name, email, phone, password_hash, role, is_demo FROM users WHERE email = ?')
    .get(String(email).trim().toLowerCase()) as
    | { id: string; name: string; email: string; phone: string; password_hash: string; role: 'owner' | 'manager' | 'staff'; is_demo: number }
    | undefined;

  if (!row || !verifyPassword(String(password), row.password_hash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  const token = signToken(row.id);
  setAuthCookie(req, res, token);

  res.json({
    token,
    user: {
      id: row.id,
      name: row.name,
      email: row.email,
      phone: row.phone,
      role: row.role,
      isDemo: row.is_demo === 1,
    },
  });
});

authRouter.post('/auth/demo', (req, res) => {
  const db = getDb();
  const row = db
    .prepare('SELECT id, name, email, phone, role, is_demo FROM users WHERE id = ?')
    .get('demo-user-1') as
    | { id: string; name: string; email: string; phone: string; role: 'owner'; is_demo: number }
    | undefined;

  if (!row) {
    res.status(404).json({ error: 'Demo account unavailable.' });
    return;
  }

  const token = signToken(row.id);
  setAuthCookie(req, res, token);

  res.json({
    token,
    user: {
      id: row.id,
      name: row.name,
      email: row.email,
      phone: row.phone,
      role: row.role,
      isDemo: true,
    },
  });
});

authRouter.post('/auth/logout', (req, res) => {
  clearAuthCookie(req, res);
  res.json({ ok: true });
});

authRouter.get('/auth/session', (req, res) => {
  const token = extractRequestToken(req);
  if (!token) {
    res.json({ authenticated: false, user: null });
    return;
  }
  const verified = verifyToken(token);
  if (!verified) {
    res.json({ authenticated: false, user: null });
    return;
  }
  const db = getDb();
  const row = db
    .prepare('SELECT id, name, email, phone, role, is_demo FROM users WHERE id = ?')
    .get(verified.sub) as
    | { id: string; name: string; email: string; phone: string; role: 'owner' | 'manager' | 'staff'; is_demo: number }
    | undefined;
  if (!row) {
    res.json({ authenticated: false, user: null });
    return;
  }
  res.json({
    authenticated: true,
    user: {
      id: row.id,
      name: row.name,
      email: row.email,
      phone: row.phone,
      role: row.role,
      isDemo: row.is_demo === 1,
    },
  });
});

authRouter.get('/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
  res.json({ user: req.user });
});

authRouter.get('/businesses', requireAuth, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT b.*, bs.daily_purchase_budget, bs.tax_rate, bs.upi_id
       FROM businesses b
       LEFT JOIN business_settings bs ON bs.business_id = b.id
       WHERE b.owner_id = ?
       ORDER BY b.created_at ASC`,
    )
    .all(req.user!.id) as Record<string, unknown>[];

  res.json({
    businesses: rows.map((b) => ({
      id: String(b.id),
      ownerId: String(b.owner_id),
      name: String(b.name),
      type: String(b.type),
      gstin: String(b.gstin || ''),
      phone: String(b.phone || ''),
      address: String(b.address || ''),
      language: String(b.language || 'hinglish'),
      currency: String(b.currency || 'INR'),
      isDemo: Number(b.is_demo) === 1,
      upiId: String(b.upi_id || ''),
      dailyPurchaseBudget: Number(b.daily_purchase_budget ?? 15000),
      taxRate: Number(b.tax_rate ?? 0),
      createdAt: String(b.created_at),
    })),
  });
});

authRouter.post('/businesses', requireAuth, (req: AuthenticatedRequest, res) => {
  const { name, type, gstin, phone, address, language, dailyPurchaseBudget, taxRate, upiId } = req.body || {};
  if (!name || !type) {
    res.status(400).json({ error: 'Business name and type are required.' });
    return;
  }

  const allowedTypes = new Set(['kirana', 'boutique', 'restaurant', 'wholesale', 'retail', 'service']);
  if (!allowedTypes.has(String(type))) {
    res.status(400).json({ error: 'Invalid business type.' });
    return;
  }

  const db = getDb();
  const id = `biz-${crypto.randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();
  const resolvedUpiId = upiId
    ? String(upiId).trim()
    : `${String(name).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 14) || 'vyapar'}@okaxis`;

  withTransaction(db, () => {
    db.prepare(`
      INSERT INTO businesses (id, owner_id, name, type, gstin, phone, address, language, currency, is_demo, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'INR', 0, ?)
    `).run(
      id,
      req.user!.id,
      String(name).trim(),
      String(type),
      String(gstin || '').trim(),
      String(phone || '').trim(),
      String(address || '').trim(),
      String(language || 'hinglish'),
      now,
    );

    db.prepare(`
      INSERT INTO business_settings (business_id, daily_purchase_budget, tax_rate, low_stock_alert, whatsapp_enabled, voice_language, auto_speak, upi_id)
      VALUES (?, ?, ?, 1, 1, ?, 1, ?)
    `).run(id, Number(dailyPurchaseBudget || 15000), Number(taxRate || 0), String(language || 'hinglish'), resolvedUpiId);

    if (type === 'restaurant') {
      const tblStmt = db.prepare('INSERT INTO restaurant_tables (id, business_id, table_number, seats, status) VALUES (?, ?, ?, ?, ?)');
      for (let t = 1; t <= 6; t++) {
        tblStmt.run(`tbl-${id}-${t}`, id, t, 4, 'available');
      }
    }

    writeAuditLog(id, req.user!, 'BUSINESS_CREATED', 'business', id, `Created ${type} business: ${name}`);
  });

  res.status(201).json({
    business: {
      id,
      ownerId: req.user!.id,
      name: String(name).trim(),
      type: String(type),
      gstin: String(gstin || '').trim(),
      phone: String(phone || '').trim(),
      address: String(address || '').trim(),
      language: String(language || 'hinglish'),
      currency: 'INR',
      isDemo: false,
      upiId: resolvedUpiId,
      dailyPurchaseBudget: Number(dailyPurchaseBudget || 15000),
      taxRate: Number(taxRate || 0),
      createdAt: now,
    },
  });
});

authRouter.put('/businesses/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const businessId = String(req.params.id);
  const check = assertBusinessOwnership(req.user!.id, businessId);
  if (!check.ok) {
    res.status(check.status).json({ error: check.error });
    return;
  }

  const { name, gstin, phone, address, language, dailyPurchaseBudget, taxRate, upiId } = req.body || {};
  const db = getDb();

  withTransaction(db, () => {
    db.prepare(`
      UPDATE businesses
      SET name = COALESCE(?, name),
          gstin = COALESCE(?, gstin),
          phone = COALESCE(?, phone),
          address = COALESCE(?, address),
          language = COALESCE(?, language)
      WHERE id = ?
    `).run(
      name ? String(name).trim() : null,
      gstin !== undefined ? String(gstin).trim() : null,
      phone !== undefined ? String(phone).trim() : null,
      address !== undefined ? String(address).trim() : null,
      language ? String(language) : null,
      businessId,
    );

    db.prepare(`
      UPDATE business_settings
      SET daily_purchase_budget = COALESCE(?, daily_purchase_budget),
          tax_rate = COALESCE(?, tax_rate),
          voice_language = COALESCE(?, voice_language),
          upi_id = COALESCE(?, upi_id)
      WHERE business_id = ?
    `).run(
      dailyPurchaseBudget !== undefined ? Number(dailyPurchaseBudget) : null,
      taxRate !== undefined ? Number(taxRate) : null,
      language ? String(language) : null,
      upiId !== undefined ? String(upiId).trim() : null,
      businessId,
    );

    writeAuditLog(businessId, req.user!, 'SETTINGS_UPDATED', 'business', businessId, 'Updated business profile & settings');
  });

  res.json({ ok: true });
});

authRouter.post('/demo/reset', requireAuth, (req: AuthenticatedRequest, res) => {
  if (!req.user!.isDemo) {
    res.status(403).json({ error: 'Only available in Demo Workspace.' });
    return;
  }
  const db = getDb();
  resetDemoData(db);
  res.json({ ok: true, message: 'Demo workspace reset to clean initial seed data.' });
});
