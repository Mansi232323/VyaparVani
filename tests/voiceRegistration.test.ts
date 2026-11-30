import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeSpokenEmail,
  normalizeSpokenPhone,
  parseSingleVoiceField,
  parseVoiceRegistration,
} from '../src/utils/voiceRegistrationParser';

test('normalizeSpokenEmail converts spoken at/dot phrases cleanly', () => {
  assert.equal(normalizeSpokenEmail('email rajesh dot verma at gmail dot com'), 'rajesh.verma@gmail.com');
  assert.equal(normalizeSpokenEmail('contact me at priya@spicegarden.in'), 'priya@spicegarden.in');
});

test('normalizeSpokenPhone handles spaced digits and spoken digit words', () => {
  assert.equal(normalizeSpokenPhone('phone 98110 45678'), '9811045678');
  assert.equal(normalizeSpokenPhone('nine eight one one zero one two three four five'), '9811012345');
});

test('parseVoiceRegistration extracts Hinglish store owner intro accurately', () => {
  const parsed = parseVoiceRegistration(
    'Mera naam Rajesh Verma hai, meri dukaan Verma Kirana Store hai, main owner hoon, phone 9811045678, email rajesh at verma dot in',
    'hinglish',
  );
  assert.equal(parsed.name, 'Rajesh Verma');
  assert.equal(parsed.businessName, 'Verma Kirana Store');
  assert.equal(parsed.businessType, 'kirana');
  assert.equal(parsed.role, 'owner');
  assert.equal(parsed.phone, '9811045678');
  assert.equal(parsed.email, 'rajesh@verma.in');
});

test('parseVoiceRegistration extracts English manager intro and password when spoken', () => {
  const parsed = parseVoiceRegistration(
    'My name is Priya Nair, manager of Spice Garden Restaurant, phone 9820123456, email priya@spicegarden.in, password Priya123',
    'en-IN',
  );
  assert.equal(parsed.name, 'Priya Nair');
  assert.equal(parsed.businessName, 'Spice Garden Restaurant');
  assert.equal(parsed.businessType, 'restaurant');
  assert.equal(parsed.role, 'manager');
  assert.equal(parsed.phone, '9820123456');
  assert.equal(parsed.email, 'priya@spicegarden.in');
  assert.equal(parsed.password, 'Priya123');
});

test('parseSingleVoiceField parses guided individual registration steps', () => {
  const stepName = parseSingleVoiceField('name', 'Sunita Kapoor', 'en-IN');
  assert.equal(stepName.name, 'Sunita Kapoor');

  const stepBiz = parseSingleVoiceField('business', 'Kapoor Fashion Boutique, owner', 'en-IN');
  assert.equal(stepBiz.businessName, 'Kapoor Fashion Boutique');
  assert.equal(stepBiz.businessType, 'boutique');
  assert.equal(stepBiz.role, 'owner');
});
