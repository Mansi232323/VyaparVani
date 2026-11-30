import type { BusinessType, LanguageCode } from '../types/index';

export type VoiceRegStep = 'full' | 'name' | 'business' | 'contact' | 'password';

export interface ParsedVoiceRegistration {
  name?: string;
  email?: string;
  phone?: string;
  role?: 'owner' | 'manager' | 'staff';
  businessName?: string;
  businessType?: BusinessType;
  language?: LanguageCode;
  password?: string;
  confidenceFields: string[];
  missingFields: string[];
}

const DIGIT_WORDS: Record<string, string> = {
  zero: '0',
  oh: '0',
  shunya: '0',
  one: '1',
  ek: '1',
  two: '2',
  do: '2',
  three: '3',
  teen: '3',
  four: '4',
  char: '4',
  chaar: '4',
  five: '5',
  paanch: '5',
  panch: '5',
  six: '6',
  chhe: '6',
  che: '6',
  seven: '7',
  saat: '7',
  eight: '8',
  aath: '8',
  nine: '9',
  nau: '9',
};

function cleanPhrase(raw: string): string {
  return raw
    .replace(/^[\s,.:;-]+|[\s,.:;-]+$/g, '')
    .replace(/\b(hai|hain|h|ji|please|kripya)\s*$/i, '')
    .trim();
}

function titleCase(raw: string): string {
  return raw
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

export function normalizeSpokenPhone(text: string): string | undefined {
  const wordsReplaced = text
    .toLowerCase()
    .replace(/\b(zero|oh|shunya|one|ek|two|do|three|teen|four|char|chaar|five|paanch|panch|six|chhe|che|seven|saat|eight|aath|nine|nau)\b/g, (m) => DIGIT_WORDS[m] ?? m);

  // Look for sequences of digits (allowing spaces/hyphens inside number)
  const candidates = wordsReplaced.match(/(?:\+?91[\s-]?)?[6-9](?:[\s-]?\d){9}\b/g);
  if (candidates && candidates.length > 0) {
    const digits = candidates[0].replace(/\D/g, '');
    return digits.length > 10 ? digits.slice(-10) : digits;
  }

  // Fallback: any 10 consecutive digits when spaced
  const fallback = wordsReplaced.match(/\b(?:\d[\s-]?){10}\b/g);
  if (fallback && fallback.length > 0) {
    const digits = fallback[0].replace(/\D/g, '');
    if (digits.length === 10) return digits;
  }

  return undefined;
}

export function normalizeSpokenEmail(text: string): string | undefined {
  // Direct standard email match first
  const direct = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  if (direct) return direct[0].toLowerCase();

  // Spoken email patterns: "rajesh dot verma at the rate gmail dot com"
  const normalized = text
    .toLowerCase()
    .replace(/\b(at the rate|attherate|at rate|at)\b/g, '@')
    .replace(/\b(dot)\b/g, '.')
    .replace(/\b(underscore)\b/g, '_')
    .replace(/\b(dash|hyphen)\b/g, '-')
    .replace(/\s*@\s*/g, '@')
    .replace(/\s*\.\s*/g, '.');

  const spokenMatch = normalized.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/);
  if (spokenMatch) return spokenMatch[0];

  // Handle multi-word local part like "rajesh verma@gmail.com"
  const spacedLocal = normalized.match(/\b([a-z0-9]+(?:\.[a-z0-9]+)*)@([a-z0-9.-]+\.[a-z]{2,})\b/);
  if (spacedLocal) return `${spacedLocal[1]}@${spacedLocal[2]}`;

  return undefined;
}

export function detectBusinessTypeFromText(text: string): BusinessType | undefined {
  const l = text.toLowerCase();
  if (/(kirana|provision|general store|grocery|supermarket|ration)/i.test(l)) return 'kirana';
  if (/(boutique|clothing|garment|apparel|saree|kurti|fashion|tailor|kapde)/i.test(l)) return 'boutique';
  if (/(restaurant|cafe|dhaba|kitchen|bistro|bakery|sweet|mithai|hotel|tiffin|food)/i.test(l)) return 'restaurant';
  if (/(wholesale|distributor|agency|stockist|thok|mandi|traders)/i.test(l)) return 'wholesale';
  if (/(salon|parlour|parlor|spa|repair|service|clinic|studio|coaching)/i.test(l)) return 'service';
  if (/(retail|electronics|hardware|medical|pharmacy|stationery|mobile|footwear|store|shop|dukaan)/i.test(l)) return 'retail';
  return undefined;
}

export function detectRoleFromText(text: string): 'owner' | 'manager' | 'staff' | undefined {
  const l = text.toLowerCase();
  if (/\b(manager|prabandhak|supervisor)\b/i.test(l)) return 'manager';
  if (/\b(staff|cashier|karmachari|employee|clerk|operator)\b/i.test(l)) return 'staff';
  if (/\b(owner|malik|maaliq|proprietor|founder)\b/i.test(l)) return 'owner';
  return undefined;
}

export function detectLanguageFromText(text: string): LanguageCode | undefined {
  const l = text.toLowerCase();
  if (/[\u0900-\u097F]/.test(text) || /\b(hindi|हिन्दी)\b/i.test(l)) return 'hi-IN';
  if (/\bhinglish\b/i.test(l)) return 'hinglish';
  if (/\benglish\b/i.test(l)) return 'en-IN';
  if (/\b(bengali|bangla)\b/i.test(l)) return 'bn-IN';
  if (/\btamil\b/i.test(l)) return 'ta-IN';
  if (/\btelugu\b/i.test(l)) return 'te-IN';
  if (/\bmarathi\b/i.test(l)) return 'mr-IN';
  if (/\bgujarati\b/i.test(l)) return 'gu-IN';
  if (/\bpunjabi\b/i.test(l)) return 'pa-IN';
  if (/\bkannada\b/i.test(l)) return 'kn-IN';
  if (/\bmalayalam\b/i.test(l)) return 'ml-IN';
  if (/\b(odia|oriya)\b/i.test(l)) return 'or-IN';
  return undefined;
}

function extractNameFromFullText(text: string): string | undefined {
  const patterns = [
    /(?:mera\s+naam|my\s+name\s+is|naam)\s+([a-zA-Z\u0900-\u097F]+(?:\s+[a-zA-Z\u0900-\u097F]+){0,2}?)(?=\s+(?:hai|hain)\b|[,.]|\s+(?:aur|and|meri|mere|my|phone|mobile|email|role|main|i\s+am|business|store|dukaan)\b|$)/i,
    /(?:^|[,.]\s*)(?:i\s+am|i'm|this\s+is|main)\s+([A-Za-z][a-z]+(?:\s+[A-Za-z][a-z]+){0,2}?)(?=\s+(?:hoon|hu|from|owner|manager|staff)\b|[,.]|\s+(?:and|aur|my|meri|phone|email|store|business)\b|$)/i,
  ];
  for (const re of patterns) {
    const m = text.match(re);
    if (m && m[1]) {
      const cleaned = cleanPhrase(m[1]);
      if (cleaned.length >= 2 && !/^(owner|manager|staff|kirana|store|shop)$/i.test(cleaned)) {
        return titleCase(cleaned);
      }
    }
  }
  return undefined;
}

function extractBusinessNameFromFullText(text: string): string | undefined {
  const patterns = [
    /(?:meri\s+dukaan(?:\s+ka\s+naam)?|mere\s+business(?:\s+ka\s+naam)?|dukaan\s+ka\s+naam|store\s+name\s+is|shop\s+name\s+is|business\s+name\s+is|store\s+name|business\s+name|shop\s+name)\s+([a-zA-Z0-9\u0900-\u097F&'.-]+(?:\s+[a-zA-Z0-9\u0900-\u097F&'.-]+){0,4}?)(?=\s+(?:hai|hain)\b|[,.]|\s+(?:aur|and|phone|mobile|email|role|password|language|hindi|english|hinglish)\b|$)/i,
    /(?:owner\s+of|manager\s+of|handle\s+karta\s+hoon|chalata\s+hoon|meri\s+(?:kirana|boutique|restaurant|wholesale|retail|service)?\s*(?:dukaan|store|shop))\s+([a-zA-Z0-9\u0900-\u097F&'.-]+(?:\s+[a-zA-Z0-9\u0900-\u097F&'.-]+){0,4}?)(?=\s+(?:hai|hain)\b|[,.]|\s+(?:aur|and|phone|mobile|email|role|password)\b|$)/i,
  ];
  for (const re of patterns) {
    const m = text.match(re);
    if (m && m[1]) {
      const cleaned = cleanPhrase(m[1]);
      if (cleaned.length >= 2) {
        return titleCase(cleaned);
      }
    }
  }
  return undefined;
}

function extractPasswordFromText(text: string): string | undefined {
  const m = text.match(/(?:password|passcode|pin)\s*(?:is|hai|rakho|set)?\s*[:=]?\s*([^\s,;]{6,32})/i);
  if (m && m[1]) {
    return m[1].trim();
  }
  return undefined;
}

export function parseVoiceRegistration(
  transcript: string,
  fallbackLanguage: LanguageCode = 'hinglish',
): ParsedVoiceRegistration {
  const raw = transcript.trim();
  const name = extractNameFromFullText(raw);
  const email = normalizeSpokenEmail(raw);
  const phone = normalizeSpokenPhone(raw);
  const role = detectRoleFromText(raw);
  const businessName = extractBusinessNameFromFullText(raw);
  const businessType = detectBusinessTypeFromText(`${businessName || ''} ${raw}`);
  const language = detectLanguageFromText(raw) ?? fallbackLanguage;
  const password = extractPasswordFromText(raw);

  const confidenceFields: string[] = [];
  if (name) confidenceFields.push('name');
  if (email) confidenceFields.push('email');
  if (phone) confidenceFields.push('phone');
  if (role) confidenceFields.push('role');
  if (businessName) confidenceFields.push('businessName');
  if (businessType) confidenceFields.push('businessType');
  if (password) confidenceFields.push('password');

  const missingFields: string[] = [];
  if (!name) missingFields.push('name');
  if (!businessName) missingFields.push('businessName');
  if (!email) missingFields.push('email');
  if (!password) missingFields.push('password');

  return {
    name,
    email,
    phone,
    role,
    businessName,
    businessType,
    language,
    password,
    confidenceFields,
    missingFields,
  };
}

export function parseSingleVoiceField(
  step: VoiceRegStep,
  transcript: string,
  fallbackLanguage: LanguageCode = 'hinglish',
): ParsedVoiceRegistration {
  if (step === 'full') {
    return parseVoiceRegistration(transcript, fallbackLanguage);
  }

  const raw = transcript.trim();
  const base = parseVoiceRegistration(raw, fallbackLanguage);

  if (step === 'name' && !base.name) {
    const cleaned = cleanPhrase(raw.replace(/^(?:mera naam|my name is|i am|naam)\s+/i, ''));
    if (cleaned.length >= 2) {
      base.name = titleCase(cleaned.split(/[,.]/)[0].trim());
      base.confidenceFields.push('name');
    }
  }

  if (step === 'business') {
    if (!base.businessName) {
      const cleaned = cleanPhrase(
        raw
          .replace(/\b(i am|main)\s+(?:the\s+)?(owner|manager|staff|malik)\b/gi, '')
          .replace(/^(?:shop|store|business|dukaan)\s*(?:name\s*is)?\s+/i, ''),
      );
      if (cleaned.length >= 2) {
        base.businessName = titleCase(cleaned.split(/[,.]/)[0].trim());
        base.confidenceFields.push('businessName');
      }
    }
    if (!base.businessType && base.businessName) {
      base.businessType = detectBusinessTypeFromText(base.businessName) ?? 'kirana';
    }
  }

  if (step === 'password' && !base.password) {
    const compact = raw
      .replace(/^(?:password|passcode)\s*(?:is|hai)?\s*/i, '')
      .replace(/\s+/g, '');
    if (compact.length >= 6) {
      base.password = compact;
      base.confidenceFields.push('password');
    }
  }

  return base;
}
