import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildUpiPayUri,
  deriveFeedbackSentiment,
  extractUpiIdFromText,
  isValidUpiId,
  parseUpiUri,
} from '../src/utils/upiUtils';
import { parseVoiceCommandDeterministic } from '../server/agents/intentEngine';

const sampleCustomers = [
  { id: 'c1', name: 'Ramesh Kumar' },
  { id: 'c2', name: 'Sita Devi' },
];

test('UPI VPA validation and extraction handle valid and invalid inputs', () => {
  assert.equal(isValidUpiId('sharmakirna@okaxis'), true);
  assert.equal(isValidUpiId('merchant.123@okicici'), true);
  assert.equal(isValidUpiId('not-a-vpa'), false);
  assert.equal(isValidUpiId('@okaxis'), false);

  assert.equal(extractUpiIdFromText('Set UPI ID sharmamart@okicici please'), 'sharmamart@okicici');
  assert.equal(extractUpiIdFromText('No VPA here'), undefined);
});

test('buildUpiPayUri and parseUpiUri round-trip cleanly', () => {
  const uri = buildUpiPayUri({
    upiId: 'sharmakirna@okaxis',
    payeeName: 'Sharma Kirana & General Store',
    amount: 450,
    note: 'Payment from Ramesh Kumar',
    transactionRef: 'VV1044',
  });
  assert.ok(uri.startsWith('upi://pay?'));

  const parsed = parseUpiUri(uri);
  assert.equal(parsed.valid, true);
  assert.equal(parsed.upiId, 'sharmakirna@okaxis');
  assert.equal(parsed.payeeName, 'Sharma Kirana & General Store');
  assert.equal(parsed.amount, 450);
  assert.equal(parsed.note, 'Payment from Ramesh Kumar');
  assert.equal(parsed.transactionRef, 'VV1044');
});

test('parseUpiUri supports direct VPA text and rejects malformed strings', () => {
  const direct = parseUpiUri('guptatraders@okicici 750');
  assert.equal(direct.valid, true);
  assert.equal(direct.upiId, 'guptatraders@okicici');
  assert.equal(direct.amount, 750);

  const invalid = parseUpiUri('hello world');
  assert.equal(invalid.valid, false);
  assert.ok(invalid.error);
});

test('deriveFeedbackSentiment maps 1-5 ratings deterministically', () => {
  assert.equal(deriveFeedbackSentiment(5), 'positive');
  assert.equal(deriveFeedbackSentiment(4), 'positive');
  assert.equal(deriveFeedbackSentiment(3), 'neutral');
  assert.equal(deriveFeedbackSentiment(2), 'negative');
  assert.equal(deriveFeedbackSentiment(1), 'negative');
});

test('intent engine classifies UPI QR generation, SET_UPI_ID, PARSE_UPI_SCAN, ADD_FEEDBACK, and QUERY_FEEDBACK', () => {
  const qr = parseVoiceCommandDeterministic(
    'Generate 450 rupaye UPI QR for Ramesh',
    'hinglish',
    { customers: sampleCustomers },
  );
  assert.equal(qr.intent, 'GENERATE_UPI_QR');
  assert.equal(qr.entities.amount, 450);
  assert.equal(qr.entities.customerName, 'Ramesh Kumar');

  const setVpa = parseVoiceCommandDeterministic('Set UPI ID sharmamart@okicici', 'hinglish');
  assert.equal(setVpa.intent, 'SET_UPI_ID');
  assert.equal(setVpa.entities.upiId, 'sharmamart@okicici');

  const scan = parseVoiceCommandDeterministic(
    'upi://pay?pa=vendor@okhdfcbank&pn=Fresh%20Dairy&am=920&tn=Milk%20Crate',
    'hinglish',
  );
  assert.equal(scan.intent, 'PARSE_UPI_SCAN');
  assert.equal(scan.entities.upiId, 'vendor@okhdfcbank');
  assert.equal(scan.entities.amount, 920);

  const addFb = parseVoiceCommandDeterministic(
    'Ramesh ne 5 star positive feedback diya: super quick billing and fresh stock',
    'hinglish',
    { customers: sampleCustomers },
  );
  assert.equal(addFb.intent, 'ADD_FEEDBACK');
  assert.equal(addFb.entities.customerName, 'Ramesh Kumar');
  assert.equal(addFb.entities.rating, 5);
  assert.equal(addFb.entities.sentiment, 'positive');

  const queryFb = parseVoiceCommandDeterministic('Customer feedback summary batao', 'hinglish');
  assert.equal(queryFb.intent, 'QUERY_FEEDBACK');
});
