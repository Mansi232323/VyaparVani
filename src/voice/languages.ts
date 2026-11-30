import type { LanguageCode } from '../types/index';

export interface LanguageAdapter {
  code: LanguageCode;
  name: string;
  nativeName: string;
  speechLocale: string | null; // null if browser Web Speech API rarely supports natively -> honest fallback
  ttsLocale: string;
  sampleCommand: string;
  labels: {
    dashboard: string;
    voiceAssistant: string;
    todaySales: string;
    outstandingUdhaar: string;
    lowStock: string;
    confirmSave: string;
    cancel: string;
    speakPrompt: string;
  };
}

export const LANGUAGE_ADAPTERS: LanguageAdapter[] = [
  {
    code: 'hinglish',
    name: 'Hinglish',
    nativeName: 'Hinglish (Hindi + English)',
    speechLocale: 'hi-IN',
    ttsLocale: 'hi-IN',
    sampleCommand: 'Ramesh ne 500 rupaye ka samaan udhaar liya',
    labels: {
      dashboard: 'Dashboard',
      voiceAssistant: 'Vani Voice Assistant',
      todaySales: 'Aaj ki Sales',
      outstandingUdhaar: 'Baaki Udhaar',
      lowStock: 'Kam Stock Items',
      confirmSave: 'Confirm & Save',
      cancel: 'Cancel',
      speakPrompt: 'Boliye ya type kijiye...',
    },
  },
  {
    code: 'hi-IN',
    name: 'Hindi',
    nativeName: 'हिन्दी',
    speechLocale: 'hi-IN',
    ttsLocale: 'hi-IN',
    sampleCommand: 'आज की कुल बिक्री कितनी हुई?',
    labels: {
      dashboard: 'डैशबोर्ड',
      voiceAssistant: 'वाणी वॉयस असिस्टेंट',
      todaySales: 'आज की बिक्री',
      outstandingUdhaar: 'बकाया उधार',
      lowStock: 'कम स्टॉक',
      confirmSave: 'पुष्टि करें और सहेजें',
      cancel: 'रद्द करें',
      speakPrompt: 'बोलें या कमांड लिखें...',
    },
  },
  {
    code: 'en-IN',
    name: 'English (India)',
    nativeName: 'English',
    speechLocale: 'en-IN',
    ttsLocale: 'en-IN',
    sampleCommand: 'Add ₹500 udhaar credit for Ramesh',
    labels: {
      dashboard: 'Dashboard',
      voiceAssistant: 'Vani Voice Assistant',
      todaySales: "Today's Sales",
      outstandingUdhaar: 'Outstanding Credit',
      lowStock: 'Low Stock Items',
      confirmSave: 'Confirm & Save',
      cancel: 'Cancel',
      speakPrompt: 'Speak or type a business command...',
    },
  },
  {
    code: 'bn-IN',
    name: 'Bengali',
    nativeName: 'বাংলা',
    speechLocale: 'bn-IN',
    ttsLocale: 'bn-IN',
    sampleCommand: 'Ramesh 500 taka udhaar niyeche',
    labels: {
      dashboard: 'ড্যাশবোর্ড',
      voiceAssistant: 'বাণী ভয়েস',
      todaySales: 'আজকের বিক্রি',
      outstandingUdhaar: 'বাকি টাকা',
      lowStock: 'কম স্টক',
      confirmSave: 'নিশ্চিত করুন',
      cancel: 'বাতিল',
      speakPrompt: 'বলুন বা লিখুন...',
    },
  },
  {
    code: 'ta-IN',
    name: 'Tamil',
    nativeName: 'தமிழ்',
    speechLocale: 'ta-IN',
    ttsLocale: 'ta-IN',
    sampleCommand: 'Inraiya motham sales evvalavu?',
    labels: {
      dashboard: 'டாஷ்போர்டு',
      voiceAssistant: 'வாணி குரல் உதவியாளர்',
      todaySales: 'இன்றைய விற்பனை',
      outstandingUdhaar: 'நிலுவை கடன்',
      lowStock: 'குறைந்த இருப்பு',
      confirmSave: 'உறுதிப்படுத்தி சேமிக்கவும்',
      cancel: 'ரத்து செய்',
      speakPrompt: 'பேசவும் அல்லது தட்டச்சு செய்யவும்...',
    },
  },
  {
    code: 'te-IN',
    name: 'Telugu',
    nativeName: 'తెలుగు',
    speechLocale: 'te-IN',
    ttsLocale: 'te-IN',
    sampleCommand: 'Eeroju total sales entha?',
    labels: {
      dashboard: 'డాష్‌బోర్డ్',
      voiceAssistant: 'వాణి వాయిస్',
      todaySales: 'నేటి అమ్మకాలు',
      outstandingUdhaar: 'బాకీ మొత్తం',
      lowStock: 'తక్కువ స్టాక్',
      confirmSave: 'నిర్ధారించి సేవ్ చేయండి',
      cancel: 'రద్దు చేయండి',
      speakPrompt: 'మాట్లాడండి లేదా టైప్ చేయండి...',
    },
  },
  {
    code: 'mr-IN',
    name: 'Marathi',
    nativeName: 'मराठी',
    speechLocale: 'mr-IN',
    ttsLocale: 'mr-IN',
    sampleCommand: 'Ramesh la 500 rupaye udhaar dya',
    labels: {
      dashboard: 'डॅशबोर्ड',
      voiceAssistant: 'वाणी व्हॉइस',
      todaySales: 'आजची विक्री',
      outstandingUdhaar: 'बाकी उधार',
      lowStock: 'कमी स्टॉक',
      confirmSave: 'जतन करा',
      cancel: 'रद्द करा',
      speakPrompt: 'बोला किंवा टाइप करा...',
    },
  },
  {
    code: 'gu-IN',
    name: 'Gujarati',
    nativeName: 'ગુજરાતી',
    speechLocale: 'gu-IN',
    ttsLocale: 'gu-IN',
    sampleCommand: 'Aaj nu total sale ketlu chhe?',
    labels: {
      dashboard: 'ડેશબોર્ડ',
      voiceAssistant: 'વાણી વૉઇસ',
      todaySales: 'આજનું વેચાણ',
      outstandingUdhaar: 'બાકી ઉધાર',
      lowStock: 'ઓછો સ્ટોક',
      confirmSave: 'સેવ કરો',
      cancel: 'રદ કરો',
      speakPrompt: 'બોલો અથવા ટાઇપ કરો...',
    },
  },
  {
    code: 'pa-IN',
    name: 'Punjabi',
    nativeName: 'ਪੰਜਾਬੀ',
    speechLocale: 'pa-IN',
    ttsLocale: 'pa-IN',
    sampleCommand: 'Priya ne 200 rupaye cash ditte',
    labels: {
      dashboard: 'ਡੈਸ਼ਬੋਰਡ',
      voiceAssistant: 'ਵਾਣੀ ਵੌਇਸ',
      todaySales: 'ਅੱਜ ਦੀ ਵਿਕਰੀ',
      outstandingUdhaar: 'ਬਕਾਇਆ ਉਧਾਰ',
      lowStock: 'ਘੱਟ ਸਟਾਕ',
      confirmSave: 'ਪੁਸ਼ਟੀ ਕਰੋ',
      cancel: 'ਰੱਦ ਕਰੋ',
      speakPrompt: 'ਬੋਲੋ ਜਾਂ ਟਾਈਪ ਕਰੋ...',
    },
  },
  {
    code: 'kn-IN',
    name: 'Kannada',
    nativeName: 'ಕನ್ನಡ',
    speechLocale: 'kn-IN',
    ttsLocale: 'kn-IN',
    sampleCommand: 'Indina total sales eshtu?',
    labels: {
      dashboard: 'ಡ್ಯಾಶ್‌ಬೋರ್ಡ್',
      voiceAssistant: 'ವಾಣಿ ಧ್ವನಿ',
      todaySales: 'ಇಂದಿನ ಮಾರಾಟ',
      outstandingUdhaar: 'ಬಾಕಿ ಸಾಲ',
      lowStock: 'ಕಡಿಮೆ ಸ್ಟಾಕ್',
      confirmSave: 'ದೃಢೀಕರಿಸಿ ಉಳಿಸಿ',
      cancel: 'ರದ್ದುಮಾಡಿ',
      speakPrompt: 'ಮಾತನಾಡಿ ಅಥವಾ ಟೈಪ್ ಮಾಡಿ...',
    },
  },
  {
    code: 'ml-IN',
    name: 'Malayalam',
    nativeName: 'മലയാളം',
    speechLocale: 'ml-IN',
    ttsLocale: 'ml-IN',
    sampleCommand: 'Innathe total sales ethra?',
    labels: {
      dashboard: 'ഡാഷ്‌ബോർഡ്',
      voiceAssistant: 'വാണി വോയിസ്',
      todaySales: 'ഇന്നത്തെ വിൽപ്പന',
      outstandingUdhaar: 'ബാക്കി തുക',
      lowStock: 'കുറഞ്ഞ സ്റ്റോക്ക്',
      confirmSave: 'ഉറപ്പാക്കി സേവ് ചെയ്യുക',
      cancel: 'റദ്ദാക്കുക',
      speakPrompt: 'സംസാരിക്കുക അല്ലെങ്കിൽ ടൈപ്പ് ചെയ്യുക...',
    },
  },
  {
    code: 'or-IN',
    name: 'Odia',
    nativeName: 'ଓଡ଼ିଆ',
    speechLocale: null, // Browser Web Speech API typically lacks native Odia recognition; text fallback is explicit
    ttsLocale: 'hi-IN',
    sampleCommand: 'Aji total bikri kete hela?',
    labels: {
      dashboard: 'ଡ୍ୟାସବୋର୍ଡ',
      voiceAssistant: 'ବାଣୀ ଭଏସ୍',
      todaySales: 'ଆଜିର ବିକ୍ରି',
      outstandingUdhaar: 'ବାକି ଉଧାର',
      lowStock: 'କମ୍ ଷ୍ଟକ୍',
      confirmSave: 'ନିଶ୍ଚିତ କରନ୍ତୁ',
      cancel: 'Blueprint Cancel',
      speakPrompt: 'Text command fallback active for Odia...',
    },
  },
];

export function getLanguageAdapter(code: LanguageCode): LanguageAdapter {
  return LANGUAGE_ADAPTERS.find((l) => l.code === code) ?? LANGUAGE_ADAPTERS[0];
}

export function detectBrowserSpeechSupport(languageCode: LanguageCode): {
  recognitionAvailable: boolean;
  synthesisAvailable: boolean;
  localeSupported: boolean;
  reason?: string;
} {
  const adapter = getLanguageAdapter(languageCode);
  if (typeof window === 'undefined') {
    return {
      recognitionAvailable: false,
      synthesisAvailable: false,
      localeSupported: false,
      reason: 'Server environment',
    };
  }

  const win = window as unknown as {
    SpeechRecognition?: unknown;
    webkitSpeechRecognition?: unknown;
    speechSynthesis?: unknown;
  };
  const recognitionAvailable = Boolean(win.SpeechRecognition || win.webkitSpeechRecognition);
  const synthesisAvailable = Boolean(win.speechSynthesis);
  const localeSupported = adapter.speechLocale !== null;

  let reason: string | undefined;
  if (!recognitionAvailable) {
    reason = 'Browser Web Speech API is unavailable here; text command input is ready.';
  } else if (!localeSupported) {
    reason = `${adapter.name} uses text command input because browser speech recognition does not natively support ${adapter.name}.`;
  }

  return {
    recognitionAvailable,
    synthesisAvailable,
    localeSupported,
    reason,
  };
}
