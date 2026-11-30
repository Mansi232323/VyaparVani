import { useCallback, useEffect, useRef, useState } from 'react';
import type { LanguageCode } from '../types/index';
import { detectBrowserSpeechSupport, getLanguageAdapter } from './languages';

interface SpeechRecEvent {
  results: {
    length: number;
    [idx: number]: {
      isFinal: boolean;
      0: { transcript: string };
    };
  };
}

interface SpeechRecInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: SpeechRecEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function useVoiceEngine(language: LanguageCode, onFinalTranscript?: (text: string) => void) {
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [micError, setMicError] = useState<string | null>(null);
  const [audioLevels, setAudioLevels] = useState<number[]>(() => Array(18).fill(0.15));

  const recognitionRef = useRef<SpeechRecInstance | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const onFinalRef = useRef(onFinalTranscript);
  onFinalRef.current = onFinalTranscript;

  const speechSupport = detectBrowserSpeechSupport(language);

  const stopAudioMeter = useCallback(() => {
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setAudioLevels(Array(18).fill(0.15));
  }, []);

  const stopListening = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    recognitionRef.current = null;
    stopAudioMeter();
    setIsListening(false);
  }, [stopAudioMeter]);

  const startListening = useCallback(async () => {
    setMicError(null);
    const support = detectBrowserSpeechSupport(language);
    if (!support.recognitionAvailable || !support.localeSupported) {
      setMicError(support.reason || 'Voice recognition unavailable; use text input below.');
      return;
    }

    try {
      if (navigator.mediaDevices?.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        streamRef.current = stream;
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          audioCtxRef.current = ctx;
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 64;
          const source = ctx.createMediaStreamSource(stream);
          source.connect(analyser);
          const data = new Uint8Array(analyser.frequencyBinCount);

          const tick = () => {
            analyser.getByteFrequencyData(data);
            const bars: number[] = [];
            for (let i = 0; i < 18; i++) {
              const v = data[i % data.length] || 0;
              bars.push(Math.max(0.15, Math.min(1, v / 180)));
            }
            setAudioLevels(bars);
            animFrameRef.current = requestAnimationFrame(tick);
          };
          tick();
        }
      }
    } catch {
      setMicError('Microphone permission denied or unavailable. Use the text command input below.');
      stopAudioMeter();
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecInstance;
      webkitSpeechRecognition?: new () => SpeechRecInstance;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setMicError('Web Speech API is not supported in this browser. Type your command below.');
      stopAudioMeter();
      return;
    }

    const adapter = getLanguageAdapter(language);
    const rec = new SpeechRec();
    rec.lang = adapter.speechLocale || 'hi-IN';
    rec.continuous = false;
    rec.interimResults = true;

    let latestTranscript = '';
    rec.onresult = (event) => {
      let combined = '';
      let hasFinal = false;
      for (let i = 0; i < event.results.length; i++) {
        combined += event.results[i][0].transcript;
        if (event.results[i].isFinal) hasFinal = true;
      }
      latestTranscript = combined.trim();
      setTranscript(latestTranscript);
      if (hasFinal && latestTranscript && onFinalRef.current) {
        onFinalRef.current(latestTranscript);
      }
    };

    rec.onerror = (err) => {
      if (err.error === 'not-allowed') {
        setMicError('Microphone access blocked. Please allow microphone or type your command.');
      } else if (err.error !== 'no-speech') {
        setMicError(`Speech recognition paused (${err.error}). Type your command anytime.`);
      }
      stopListening();
    };

    rec.onend = () => {
      stopAudioMeter();
      setIsListening(false);
    };

    recognitionRef.current = rec;
    setIsListening(true);
    try {
      rec.start();
    } catch {
      setMicError('Could not start speech engine. Type your command below.');
      stopListening();
    }
  }, [language, stopAudioMeter, stopListening]);

  const speak = useCallback(
    (text: string, overrideLocale?: string) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window) || !text) return;
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        const adapter = getLanguageAdapter(language);
        utter.lang = overrideLocale || adapter.ttsLocale;
        utter.rate = 0.98;
        utter.onstart = () => setIsSpeaking(true);
        utter.onend = () => setIsSpeaking(false);
        utter.onerror = () => setIsSpeaking(false);
        window.speechSynthesis.speak(utter);
      } catch {
        setIsSpeaking(false);
      }
    },
    [language],
  );

  const stopSpeaking = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }, []);

  useEffect(() => {
    return () => {
      stopListening();
      stopSpeaking();
    };
  }, [stopListening, stopSpeaking]);

  return {
    isListening,
    isSpeaking,
    transcript,
    setTranscript,
    micError,
    audioLevels,
    speechSupport,
    startListening,
    stopListening,
    speak,
    stopSpeaking,
  };
}
