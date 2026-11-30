import test from 'node:test';
import assert from 'node:assert/strict';
import { parseVoiceCommandDeterministic } from '../server/agents/intentEngine';

const sampleCustomers = [
  { id: 'c1', name: 'Ramesh Kumar' },
  { id: 'c2', name: 'Sita Devi' },
  { id: 'c3', name: 'Priya Sharma' },
];

const sampleProducts = [
  { id: 'p1', name: 'Amul Milk 500ml' },
  { id: 'p2', name: 'Blue Kurti' },
];

test('parses Hinglish credit command accurately', () => {
  const res = parseVoiceCommandDeterministic(
    'Ramesh ne 500 rupaye ka samaan udhaar liya',
    'hinglish',
    { customers: sampleCustomers, products: sampleProducts },
  );
  assert.equal(res.intent, 'ADD_CREDIT');
  assert.equal(res.entities.customerName, 'Ramesh Kumar');
  assert.equal(res.entities.amount, 500);
});

test('parses yesterday repayment command accurately', () => {
  const res = parseVoiceCommandDeterministic(
    'Kal Sita ne 300 rupaye diye the',
    'hinglish',
    { customers: sampleCustomers },
  );
  assert.equal(res.intent, 'RECORD_PAYMENT');
  assert.equal(res.entities.customerName, 'Sita Devi');
  assert.equal(res.entities.amount, 300);
  assert.equal(res.entities.dateOffsetDays, -1);
});

test('parses today sales and stock queries', () => {
  const salesRes = parseVoiceCommandDeterministic('Aaj ki total sales kitni hui?', 'hinglish');
  assert.equal(salesRes.intent, 'QUERY_SALES_TODAY');

  const stockRes = parseVoiceCommandDeterministic('Milk ka stock kitna bacha hai?', 'hinglish', {
    products: sampleProducts,
  });
  assert.equal(stockRes.intent, 'QUERY_STOCK');
  assert.equal(stockRes.entities.productQuery, 'Amul Milk 500ml');
});

test('parses multi-agent reorder draft, restaurant table order, and boutique check', () => {
  const reorder = parseVoiceCommandDeterministic(
    'Stock kam hai aur supplier ko order bhejne ke liye message bana do',
    'hinglish',
  );
  assert.equal(reorder.intent, 'MULTI_AGENT_REORDER_DRAFT');

  const restaurant = parseVoiceCommandDeterministic(
    'Restaurant ka table number 4 order add karo',
    'hinglish',
  );
  assert.equal(restaurant.intent, 'RESTAURANT_ORDER');
  assert.equal(restaurant.entities.tableNumber, 4);

  const boutique = parseVoiceCommandDeterministic(
    'Blue kurti size M ki inventory check karo',
    'hinglish',
    { products: sampleProducts },
  );
  assert.equal(boutique.intent, 'BOUTIQUE_INVENTORY');
  assert.equal(boutique.entities.size, 'M');
});

test('parses customer, supplier, product, and stock restock commands', () => {
  const addCust = parseVoiceCommandDeterministic(
    'Add VIP customer Meena Gupta phone 9811223344 limit 15000',
    'hinglish',
  );
  assert.equal(addCust.intent, 'ADD_CUSTOMER');
  assert.equal(addCust.entities.customerName, 'Meena Gupta');
  assert.equal(addCust.entities.segment, 'vip');
  assert.equal(addCust.entities.creditLimit, 15000);
  assert.equal(addCust.entities.phone, '+91 9811223344');

  const addSup = parseVoiceCommandDeterministic(
    'Add supplier Sharma Distributors phone 9811002233',
    'hinglish',
  );
  assert.equal(addSup.intent, 'ADD_SUPPLIER');
  assert.equal(addSup.entities.supplierName, 'Sharma Distributors');
  assert.equal(addSup.entities.phone, '+91 9811002233');

  const addProd = parseVoiceCommandDeterministic(
    'Add product Organic Honey price 250 stock 12',
    'hinglish',
  );
  assert.equal(addProd.intent, 'ADD_PRODUCT');
  assert.equal(addProd.entities.productQuery, 'Organic Honey');
  assert.equal(addProd.entities.price, 250);
  assert.equal(addProd.entities.quantity, 12);

  const restock = parseVoiceCommandDeterministic(
    'Restock 15 Amul Milk',
    'hinglish',
    { products: sampleProducts },
  );
  assert.equal(restock.intent, 'ADJUST_STOCK');
  assert.equal(restock.entities.productQuery, 'Amul Milk 500ml');
  assert.equal(restock.entities.deltaQty, 15);
});

test('parses WhatsApp draft, invoice lookup, expense query, and boutique variant add commands', () => {
  const wa = parseVoiceCommandDeterministic(
    'Draft WhatsApp reminder for Ramesh',
    'hinglish',
    { customers: sampleCustomers },
  );
  assert.equal(wa.intent, 'DRAFT_WHATSAPP');
  assert.equal(wa.entities.customerName, 'Ramesh Kumar');

  const inv = parseVoiceCommandDeterministic(
    'Ramesh ka invoice dikhao',
    'hinglish',
    { customers: sampleCustomers },
  );
  assert.equal(inv.intent, 'QUERY_INVOICES');
  assert.equal(inv.entities.customerName, 'Ramesh Kumar');

  const expQ = parseVoiceCommandDeterministic('Total kitna kharcha hua hai?', 'hinglish');
  assert.equal(expQ.intent, 'QUERY_EXPENSES');

  const btqAdd = parseVoiceCommandDeterministic(
    'Add Royal Silk Kurti size L price 1890 stock 4',
    'hinglish',
  );
  assert.equal(btqAdd.intent, 'BOUTIQUE_ADD_VARIANT');
  assert.equal(btqAdd.entities.size, 'L');
  assert.equal(btqAdd.entities.price, 1890);
  assert.equal(btqAdd.entities.quantity, 4);
});

