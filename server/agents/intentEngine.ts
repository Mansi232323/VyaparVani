import type { Customer, LanguageCode, Product } from '../../src/types/index';

import {
  deriveFeedbackSentiment,
  extractUpiIdFromText,
  parseUpiUri,
} from '../../src/utils/upiUtils';

export type ParsedIntentType =
  | 'ADD_CREDIT'
  | 'RECORD_PAYMENT'
  | 'CREATE_SALE'
  | 'QUERY_SALES_TODAY'
  | 'QUERY_REPORT_YESTERDAY'
  | 'QUERY_STOCK'
  | 'QUERY_LOW_STOCK'
  | 'MULTI_AGENT_REORDER_DRAFT'
  | 'QUERY_CUSTOMER_BALANCE'
  | 'QUERY_TOP_PRODUCTS'
  | 'RESTAURANT_ORDER'
  | 'BOUTIQUE_INVENTORY'
  | 'BOUTIQUE_ADD_VARIANT'
  | 'ADD_EXPENSE'
  | 'QUERY_EXPENSES'
  | 'ADD_CUSTOMER'
  | 'ADJUST_STOCK'
  | 'ADD_PRODUCT'
  | 'ADD_SUPPLIER'
  | 'DRAFT_WHATSAPP'
  | 'QUERY_INVOICES'
  | 'ADD_FEEDBACK'
  | 'QUERY_FEEDBACK'
  | 'GENERATE_UPI_QR'
  | 'SET_UPI_ID'
  | 'PARSE_UPI_SCAN'
  | 'COPILOT_SUMMARY';

export interface ParsedVoiceIntent {
  intent: ParsedIntentType;
  confidence: number;
  entities: {
    customerName?: string;
    supplierName?: string;
    phone?: string;
    segment?: 'vip' | 'regular' | 'new' | 'at_risk';
    creditLimit?: number;
    amount?: number;
    hasExplicitCurrency?: boolean;
    paymentMethod?: 'cash' | 'upi' | 'card' | 'credit';
    productQuery?: string;
    invoiceNo?: string;
    quantity?: number;
    deltaQty?: number;
    tableNumber?: number;
    size?: string;
    color?: string;
    price?: number;
    dateOffsetDays?: number;
    expenseCategory?: string;
    description?: string;
    rating?: number;
    sentiment?: 'positive' | 'neutral' | 'negative';
    feedbackCategory?: 'store' | 'delivery' | 'quality' | 'pricing' | 'service';
    upiId?: string;
    upiUri?: string;
  };
  detectedLanguage: LanguageCode;
}

const STOPWORDS = new Set([
  'ne', 'ko', 'ka', 'ki', 'ke', 'se', 'mein', 'me', 'par', 'rupaye', 'rupees', 'rs', 'inr',
  'kal', 'aaj', 'today', 'yesterday', 'samaan', 'udhaar', 'udhar', 'credit', 'diye', 'diya',
  'liya', 'liye', 'cash', 'upi', 'card', 'hai', 'the', 'tha', 'do', 'dena', 'lena', 'karo',
  'batao', 'dikhao', 'check', 'kitna', 'kitni', 'baki', 'baaki', 'total', 'balance', 'add',
  'record', 'payment', 'paid', 'for', 'from', 'to', 'of', 'in', 'the', 'and', 'aur', 'stock',
  'table', 'number', 'order', 'restaurant', 'blue', 'kurti', 'size', 'inventory',
  'supplier', 'packet', 'draft', 'message', 'bana', 'bhejne', 'kam', 'sabse', 'zyada', 'kya',
  'bika', 'hafte', 'sales', 'report', 'electricity', 'bill', 'expense', 'taka', 'rupaiya',
  'dya', 'gya', 'niyeche', 'ditte', 'customer', 'naya', 'new', 'vip', 'limit', 'restock',
  'invoice', 'product', 'reminder', 'whatsapp', 'feedback', 'review', 'rating', 'star',
  'stars', 'positive', 'negative', 'neutral', 'qr', 'scanner', 'scan', 'vpa', 'id',
]);

export function extractAmount(text: string): number | undefined {
  const currencyMatch = text.match(/(\d+(?:\.\d{1,2})?)\s*(?:rupaye|rupees|rs|inr|₹|taka|rupaiya)/i)
    || text.match(/(?:₹|rs\.?)\s*(\d+(?:\.\d{1,2})?)/i)
    || text.match(/\b(?:price|rate|cost|amount|rs)\s*[:=]?\s*(\d+(?:\.\d{1,2})?)\b/i);
  if (currencyMatch) {
    return Number(currencyMatch[1]);
  }
  const cleaned = text.replace(/\b(?:\+?91[\s-]?)?[6-9]\d{9}\b/g, ' ').replace(/₹|rs\.?|inr/gi, ' ');
  const matches = cleaned.match(/\b\d+(?:\.\d{1,2})?\b/g);
  if (!matches || matches.length === 0) return undefined;
  return Number(matches[0]);
}

export function extractCustomerName(
  text: string,
  knownCustomers: Pick<Customer, 'id' | 'name'>[] = [],
): string | undefined {
  const lower = text.toLowerCase();
  for (const c of knownCustomers) {
    const first = c.name.split(' ')[0].toLowerCase();
    if (lower.includes(c.name.toLowerCase()) || (first.length >= 3 && new RegExp(`\\b${escapeRegex(first)}\\b`, 'i').test(text))) {
      return c.name;
    }
  }

  // Pattern: "<Name> ne/ko/la" or "for/from <Name>"
  const hindiPattern = text.match(/(?:^|\s)(?:kal\s+|aaj\s+)?([A-Z\u0900-\u097F][a-zA-Z\u0900-\u097F]{2,})\s+(?:ne|ko|ka|la|ki)\b/i);
  if (hindiPattern && !STOPWORDS.has(hindiPattern[1].toLowerCase())) {
    return capitalize(hindiPattern[1]);
  }

  const engPattern = text.match(/\b(?:for|from|to|customer)\s+([A-Z][a-z]{2,}(?:\s+[A-Z][a-z]{2,})?)/i);
  if (engPattern && !STOPWORDS.has(engPattern[1].toLowerCase())) {
    return capitalize(engPattern[1]);
  }

  return undefined;
}

export function extractProductQuery(
  text: string,
  knownProducts: Pick<Product, 'id' | 'name'>[] = [],
): string | undefined {
  const lower = text.toLowerCase();
  for (const p of knownProducts) {
    const pLower = p.name.toLowerCase();
    if (lower.includes(pLower)) return p.name;
    const words = pLower.split(/\s+/).filter((w) => w.length >= 3);
    for (const w of words) {
      if (new RegExp(`\\b${escapeRegex(w)}\\b`, 'i').test(lower)) {
        return p.name;
      }
    }
  }
  const stockMatch = text.match(/([a-zA-Z]+)\s+(?:ka|ki|stock|packet)/i);
  if (stockMatch && !STOPWORDS.has(stockMatch[1].toLowerCase())) {
    return capitalize(stockMatch[1]);
  }
  return undefined;
}

export function parseVoiceCommandDeterministic(
  transcript: string,
  language: LanguageCode = 'hinglish',
  context: {
    customers?: Pick<Customer, 'id' | 'name'>[];
    products?: Pick<Product, 'id' | 'name'>[];
  } = {},
): ParsedVoiceIntent {
  const text = transcript.trim();
  const lower = text.toLowerCase();
  const customers = context.customers || [];
  const products = context.products || [];

  const dateOffsetDays = /\b(?:kal|yesterday|कल)\b/i.test(lower) ? -1 : 0;
  const hasExplicitCurrency = Boolean(
    text.match(/(\d+(?:\.\d{1,2})?)\s*(?:rupaye|rupees|rs|inr|₹|taka|rupaiya)/i)
    || text.match(/(?:₹|rs\.?)\s*(\d+(?:\.\d{1,2})?)/i)
    || text.match(/\b(?:price|rate|cost|amount)\s*[:=]?\s*(\d+(?:\.\d{1,2})?)\b/i),
  );
  const amount = extractAmount(text);
  const customerName = extractCustomerName(text, customers);
  const productQuery = extractProductQuery(text, products);

  const paymentMethod: 'cash' | 'upi' | 'card' | 'credit' =
    /\bupi|gpay|phonepe|paytm\b/i.test(lower)
      ? 'upi'
      : /\bcard|swipe\b/i.test(lower)
      ? 'card'
      : /\budhaar|udhar|credit\b/i.test(lower)
      ? 'credit'
      : 'cash';

  // -2. UPI QR Scan URI parser ("upi://pay?...")
  if (/upi:\/\/pay/i.test(text)) {
    const parsedUpi = parseUpiUri(text);
    return {
      intent: 'PARSE_UPI_SCAN',
      confidence: 0.97,
      detectedLanguage: language,
      entities: {
        upiUri: text,
        upiId: parsedUpi.upiId,
        amount: parsedUpi.amount,
        customerName: parsedUpi.payeeName,
        description: parsedUpi.note || text,
      },
    };
  }

  // -1. Set / Update Merchant UPI ID ("Set UPI ID sharmamart@okicici")
  const foundVpa = extractUpiIdFromText(text);
  if (foundVpa && /\b(set|update|change|save|configure|mera|merchant|apna|store)\b/i.test(lower) && /\b(upi|vpa|id)\b/i.test(lower)) {
    return {
      intent: 'SET_UPI_ID',
      confidence: 0.94,
      detectedLanguage: language,
      entities: {
        upiId: foundVpa,
        description: text,
      },
    };
  }

  // 0. Generate UPI QR / Scanner ("Generate 450 rupaye UPI QR for Ramesh", "500 rupaye ka UPI scanner dikhao")
  if (
    (/\b(qr|scanner|qr\s*code|upi\s*link|upi\s*collect|scan\s*(?:and\s*)?pay)\b/i.test(lower) ||
      (/\bupi\b/i.test(lower) && /\b(banao|generate|dikhao|show|create|collect)\b/i.test(lower) && !/\b(sale\s*bill|invoice|bill\s*banao)\b/i.test(lower))) &&
    !/\b(feedback|review|rating)\b/i.test(lower)
  ) {
    return {
      intent: 'GENERATE_UPI_QR',
      confidence: 0.94,
      detectedLanguage: language,
      entities: {
        amount: amount || undefined,
        hasExplicitCurrency,
        customerName,
        upiId: foundVpa,
        paymentMethod: 'upi',
        description: text,
      },
    };
  }

  // 0z. Customer Feedback (Add or Query)
  if (/\b(feedback|review|rating|star|stars|शिकायत|फीडबैक|complaint)\b/i.test(lower)) {
    const explicitRatingMatch = text.match(/\b([1-5])\s*(?:\/\s*5|star|stars|स्टार)\b/i)
      || text.match(/\brating\s*(?:is|of|:)?\s*([1-5])\b/i);
    const isQueryOnly =
      /\b(show|summary|read|batao|dikhao|kitna|average|avg|list|check|kya\s+hai|open|negative\s+feedback|positive\s+feedback)\b/i.test(lower) &&
      !explicitRatingMatch &&
      !/\b(diya|dia|diye|add|log|record|submit|give|gave|mila|mili|likho|save)\b/i.test(lower);

    if (isQueryOnly) {
      const filterSentiment = /\bnegative\b/i.test(lower)
        ? 'negative'
        : /\bpositive\b/i.test(lower)
        ? 'positive'
        : /\bneutral\b/i.test(lower)
        ? 'neutral'
        : undefined;
      return {
        intent: 'QUERY_FEEDBACK',
        confidence: 0.93,
        detectedLanguage: language,
        entities: {
          sentiment: filterSentiment,
          customerName,
          description: text,
        },
      };
    }

    const negativeCue = /\b(negative|bad|poor|slow|late|kharab|worst|broken|complaint|issue|problem|loose|stale)\b/i.test(lower);
    const positiveCue = /\b(positive|good|great|fresh|fast|quick|best|awesome|accha|badiya|happy|excellent|love)\b/i.test(lower);
    const rating = explicitRatingMatch
      ? Number(explicitRatingMatch[1])
      : negativeCue
      ? 2
      : positiveCue
      ? 5
      : 4;
    const sentiment = negativeCue && !explicitRatingMatch
      ? 'negative'
      : positiveCue && !explicitRatingMatch
      ? 'positive'
      : deriveFeedbackSentiment(rating);

    const feedbackCategory: 'store' | 'delivery' | 'quality' | 'pricing' | 'service' =
      /\b(delivery|home\s*delivery|late|dispatch)\b/i.test(lower)
        ? 'delivery'
        : /\b(quality|fresh|stale|taste|fabric|packing|packet)\b/i.test(lower)
        ? 'quality'
        : /\b(price|pricing|rate|expensive|cheap|sasta|mehenga)\b/i.test(lower)
        ? 'pricing'
        : /\b(service|billing|fast|quick|staff|behavior|counter)\b/i.test(lower)
        ? 'service'
        : 'store';

    const colonSplit = text.split(':');
    const commentBody =
      colonSplit.length > 1 && colonSplit.slice(1).join(':').trim().length >= 3
        ? colonSplit.slice(1).join(':').trim()
        : text;

    return {
      intent: 'ADD_FEEDBACK',
      confidence: 0.93,
      detectedLanguage: language,
      entities: {
        customerName: customerName || 'Walk-in Customer',
        rating,
        sentiment,
        feedbackCategory,
        description: commentBody,
      },
    };
  }

  // 0a. Add customer by voice/text
  if (/\b(naya|new|add|create)\s+(?:vip\s+|regular\s+)?customer\b/i.test(lower)) {
    const phoneMatch = text.match(/(?:\+?91[\s-]?)?([6-9]\d{9})/);
    const limitMatch = text.match(/\blimit\s*(\d+)/i);
    const cleanedName = text
      .replace(/\b(naya|new|add|create|vip|regular|customer|phone|number|mobile|limit|karo|banao|please)\b/gi, ' ')
      .replace(/(?:\+?91[\s-]?)?[6-9]\d{9}/g, ' ')
      .replace(/\b\d+\b/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const segment: 'vip' | 'regular' = /\bvip\b/i.test(lower) ? 'vip' : 'regular';
    return {
      intent: 'ADD_CUSTOMER',
      confidence: 0.91,
      detectedLanguage: language,
      entities: {
        customerName: cleanedName ? capitalize(cleanedName) : 'New Customer',
        phone: phoneMatch ? `+91 ${phoneMatch[1]}` : '',
        segment,
        creditLimit: limitMatch ? Number(limitMatch[1]) : 5000,
        description: text,
      },
    };
  }

  // 0b. Add supplier by voice/text
  if (/\b(naya|new|add|create)\s+supplier\b/i.test(lower)) {
    const phoneMatch = text.match(/(?:\+?91[\s-]?)?([6-9]\d{9})/);
    const cleanedName = text
      .replace(/\b(naya|new|add|create|supplier|distributor|phone|number|mobile|karo|banao|please)\b/gi, ' ')
      .replace(/(?:\+?91[\s-]?)?[6-9]\d{9}/g, ' ')
      .replace(/\b\d+\b/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return {
      intent: 'ADD_SUPPLIER',
      confidence: 0.9,
      detectedLanguage: language,
      entities: {
        supplierName: cleanedName ? capitalize(cleanedName) : 'New Supplier',
        phone: phoneMatch ? `+91 ${phoneMatch[1]}` : '',
        description: text,
      },
    };
  }

  // 0c. Add new product SKU by voice/text
  if (/\b(naya|new|add|create)\s+product\b/i.test(lower)) {
    const priceMatch = text.match(/\b(?:price|rate|selling|rs|₹)\s*(\d+(?:\.\d{1,2})?)/i);
    const stockMatch = text.match(/\b(?:stock|qty|quantity)\s*(\d+)/i);
    const cleanedName = text
      .replace(/\b(naya|new|add|create|product|sku|item|price|rate|selling|cost|stock|qty|quantity|rs|rupaye|karo|banao|please)\b/gi, ' ')
      .replace(/\b\d+(?:\.\d{1,2})?\b/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return {
      intent: 'ADD_PRODUCT',
      confidence: 0.89,
      detectedLanguage: language,
      entities: {
        productQuery: cleanedName ? capitalize(cleanedName) : 'New Product',
        price: priceMatch ? Number(priceMatch[1]) : amount || 100,
        quantity: stockMatch ? Number(stockMatch[1]) : 10,
        description: text,
      },
    };
  }

  // 0d. Adjust / restock inventory by voice/text
  if (
    (/\b(restock|badhao|add\s+stock|stock\s+add|stock\s+badhao|stock\s+kam|reduce\s+stock|adjust\s+stock)\b/i.test(lower) ||
      (/\b(packet|packets|kg|pcs|units|box|bag|bags)\b/i.test(lower) && /\b(add|restock|badhao|kam)\b/i.test(lower))) &&
    !/\bsupplier\b/i.test(lower)
  ) {
    const qtyMatch = text.match(/\b(\d+)\b/);
    const rawQty = qtyMatch ? Number(qtyMatch[1]) : 10;
    const isDecrease = /\b(kam|reduce|minus|shrinkage|damage|ghatao)\b/i.test(lower);
    return {
      intent: 'ADJUST_STOCK',
      confidence: 0.91,
      detectedLanguage: language,
      entities: {
        productQuery: productQuery || (products[0]?.name ?? 'Amul Taaza Milk 1L'),
        quantity: rawQty,
        deltaQty: isDecrease ? -Math.abs(rawQty) : Math.abs(rawQty),
        description: text,
      },
    };
  }

  // 1. Multi-agent supplier reorder / message draft
  if (
    (/\bsupplier\b/i.test(lower) && /\b(order|message|draft|bhejne|bana)\b/i.test(lower)) ||
    (/\bstock\s+kam\b/i.test(lower) && /\border\b/i.test(lower))
  ) {
    const qtyMatch = text.match(/(\d+)\s*(?:packet|packets|kg|pcs|units|box)/i);
    return {
      intent: 'MULTI_AGENT_REORDER_DRAFT',
      confidence: 0.94,
      detectedLanguage: language,
      entities: {
        quantity: qtyMatch ? Number(qtyMatch[1]) : 20,
        productQuery,
        description: text,
      },
    };
  }

  // 1b. Customer WhatsApp payment reminder / thank-you draft
  if (/\b(reminder|whatsapp|message)\b/i.test(lower) && (customerName || /\b(payment|udhaar|udhar|vip|thank)\b/i.test(lower))) {
    return {
      intent: 'DRAFT_WHATSAPP',
      confidence: 0.91,
      detectedLanguage: language,
      entities: {
        customerName,
        description: text,
      },
    };
  }

  // 2. Restaurant table order
  if (/\btable\b/i.test(lower) && (/\border\b/i.test(lower) || /\brestaurant\b/i.test(lower))) {
    const tableMatch = text.match(/table\s*(?:number|no\.?|#)?\s*(\d+)/i);
    const qtyMatch = text.match(/\b(\d+)\s+(?:plate|plates|thali|masala|roti|naan|biryani|chai|coffee|[a-zA-Z]+)/i);
    return {
      intent: 'RESTAURANT_ORDER',
      confidence: 0.92,
      detectedLanguage: language,
      entities: {
        tableNumber: tableMatch ? Number(tableMatch[1]) : 4,
        productQuery,
        quantity: qtyMatch ? Number(qtyMatch[1]) : 1,
        description: text,
      },
    };
  }

  // 3. Boutique variant / size check or add garment
  if (/\b(kurti|saree|lehenga|size|boutique|palazzo|alteration|garment)\b/i.test(lower)) {
    const sizeMatch = text.match(/\bsize\s*(xs|s|m|l|xl|xxl|free)\b/i);
    const colorMatch = text.match(/\b(blue|red|green|pink|gold|black|white|maroon|yellow|emerald|royal)\b/i);
    if (/\b(add|naya|new|create)\b/i.test(lower)) {
      const priceMatch = text.match(/\b(?:price|rs|₹)\s*(\d+)/i);
      const stockMatch = text.match(/\b(?:stock|qty)\s*(\d+)/i);
      const cleanedGarment = text
        .replace(/\b(add|naya|new|create|size|color|colour|price|stock|qty|karo|banao)\b/gi, ' ')
        .replace(/\b(xs|s|m|l|xl|xxl|free)\b/gi, ' ')
        .replace(/\b\d+\b/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      return {
        intent: 'BOUTIQUE_ADD_VARIANT',
        confidence: 0.9,
        detectedLanguage: language,
        entities: {
          productQuery: cleanedGarment ? capitalize(cleanedGarment) : 'Designer Kurti',
          size: sizeMatch ? sizeMatch[1].toUpperCase() : 'M',
          color: colorMatch ? capitalize(colorMatch[1]) : 'Royal Blue',
          price: priceMatch ? Number(priceMatch[1]) : amount || 1490,
          quantity: stockMatch ? Number(stockMatch[1]) : 3,
          description: text,
        },
      };
    }

    return {
      intent: 'BOUTIQUE_INVENTORY',
      confidence: 0.91,
      detectedLanguage: language,
      entities: {
        productQuery: productQuery || (colorMatch ? `${capitalize(colorMatch[1])} Kurti` : 'Blue Kurti'),
        size: sizeMatch ? sizeMatch[1].toUpperCase() : 'M',
        color: colorMatch ? capitalize(colorMatch[1]) : undefined,
      },
    };
  }

  // 4. Customer balance query
  if (/\b(balance|kitna\s+baaki|baaki\s+hai|outstanding|owes)\b/i.test(lower) && customerName) {
    return {
      intent: 'QUERY_CUSTOMER_BALANCE',
      confidence: 0.93,
      detectedLanguage: language,
      entities: { customerName },
    };
  }

  // 5. Add credit / udhaar
  if (/\b(udhaar|udhar|उधार|credit)\b/i.test(lower) && !/\b(diye|paid|payment|jama|वापस)\b/i.test(lower)) {
    return {
      intent: 'ADD_CREDIT',
      confidence: 0.94,
      detectedLanguage: language,
      entities: {
        customerName: customerName || 'Ramesh Kumar',
        amount: amount || 500,
        hasExplicitCurrency,
        paymentMethod: 'credit',
        dateOffsetDays,
        description: text,
      },
    };
  }

  // 6. Record payment / repayment
  if (
    (/\b(diye|diya|paid|payment|jama|received|वापस|दिए|ditte)\b/i.test(lower) && amount !== undefined) ||
    (/\b(cash|upi)\b/i.test(lower) && customerName && amount !== undefined)
  ) {
    return {
      intent: 'RECORD_PAYMENT',
      confidence: 0.92,
      detectedLanguage: language,
      entities: {
        customerName: customerName || 'Sita Devi',
        amount: amount || 200,
        hasExplicitCurrency,
        paymentMethod: paymentMethod === 'credit' ? 'cash' : paymentMethod,
        dateOffsetDays,
        description: text,
      },
    };
  }

  // 7. Expense entry or query
  if (/\b(expense|expenses|kharcha|bill|rent|salary|electricity|transport|खर्च)\b/i.test(lower)) {
    if (amount === undefined && /\b(kitna|total|summary|show|dikhao|batao|check)\b/i.test(lower)) {
      return {
        intent: 'QUERY_EXPENSES',
        confidence: 0.9,
        detectedLanguage: language,
        entities: { description: text },
      };
    }
    if (amount !== undefined && !/\b(sale|banao|invoice)\b/i.test(lower)) {
      const category = /electricity|bijli/i.test(lower)
        ? 'Utilities'
        : /rent|kiraya/i.test(lower)
        ? 'Rent'
        : /salary|staff/i.test(lower)
        ? 'Staff Salary'
        : /transport|auto|delivery/i.test(lower)
        ? 'Transport'
        : 'Operations';
      return {
        intent: 'ADD_EXPENSE',
        confidence: 0.9,
        detectedLanguage: language,
        entities: {
          amount,
          hasExplicitCurrency,
          expenseCategory: category,
          paymentMethod: paymentMethod === 'credit' ? 'cash' : paymentMethod,
          description: text,
        },
      };
    }
  }

  // 7b. Invoice lookup
  if (/\b(invoice|receipt|rasid)\b/i.test(lower) && !/\b(create|banao|naya|new)\b/i.test(lower)) {
    const invMatch = text.match(/\b(VV-\d+)\b/i);
    return {
      intent: 'QUERY_INVOICES',
      confidence: 0.9,
      detectedLanguage: language,
      entities: {
        invoiceNo: invMatch ? invMatch[1].toUpperCase() : undefined,
        customerName,
        description: text,
      },
    };
  }

  // 8. Create sale via voice
  if (/\b(sale|bill|becha|banao|sell|invoice)\b/i.test(lower) && (productQuery || amount)) {
    const qtyMatch = text.match(/\b(\d+)\s+(?:[a-zA-Z]+)/);
    return {
      intent: 'CREATE_SALE',
      confidence: 0.88,
      detectedLanguage: language,
      entities: {
        customerName,
        productQuery,
        quantity: qtyMatch ? Number(qtyMatch[1]) : 1,
        amount: hasExplicitCurrency || !productQuery ? amount : undefined,
        hasExplicitCurrency,
        paymentMethod,
        description: text,
      },
    };
  }

  // 9. Top selling products
  if (/\b(sabse\s+zyada|top|best\s*selling|bika|hafta|hafte|week)\b/i.test(lower)) {
    return {
      intent: 'QUERY_TOP_PRODUCTS',
      confidence: 0.91,
      detectedLanguage: language,
      entities: {},
    };
  }

  // 10. Yesterday sales report
  if (/\b(kal|yesterday|कल)\b/i.test(lower) && /\b(sales|report|bikri|बिक्री)\b/i.test(lower)) {
    return {
      intent: 'QUERY_REPORT_YESTERDAY',
      confidence: 0.91,
      detectedLanguage: language,
      entities: { dateOffsetDays: -1 },
    };
  }

  // 11. Today sales query
  if (/\b(aaj|today|आज|inraiya|eeroju|innathe)\b/i.test(lower) && /\b(sale|sales|bikri|बिक्री|revenue|kamai)\b/i.test(lower)) {
    return {
      intent: 'QUERY_SALES_TODAY',
      confidence: 0.94,
      detectedLanguage: language,
      entities: { dateOffsetDays: 0 },
    };
  }

  // 12. Low stock / inventory query
  if (/\b(low\s*stock|kam\s*stock|khatam|reorder)\b/i.test(lower)) {
    return {
      intent: 'QUERY_LOW_STOCK',
      confidence: 0.92,
      detectedLanguage: language,
      entities: { productQuery },
    };
  }

  if (/\b(stock|inventory|bacha|kitna\s+hai|kitna\s+bacha)\b/i.test(lower)) {
    return {
      intent: 'QUERY_STOCK',
      confidence: 0.9,
      detectedLanguage: language,
      entities: { productQuery },
    };
  }

  return {
    intent: 'COPILOT_SUMMARY',
    confidence: 0.78,
    detectedLanguage: language,
    entities: { description: text },
  };
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function capitalize(str: string): string {
  return str
    .trim()
    .split(/\s+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
}
