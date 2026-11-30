import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  Copy,
  Mic,
  MicOff,
  QrCode,
  ScanLine,
  Volume2,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { PageVoiceTextBar, type LocalCommandResult } from '../components/PageVoiceTextBar';
import { useApp } from '../context/AppContext';
import { api } from '../services/api';
import { formatINR } from '../utils/businessRules';
import {
  buildUpiPayUri,
  isValidUpiId,
  parseUpiUri,
  type ParsedUpiPayload,
} from '../utils/upiUtils';
import { useVoiceEngine } from '../voice/useVoiceEngine';
import type { Customer, OrchestratorResponse } from '../types/index';

interface BarcodeDetectorLike {
  detect: (source: HTMLVideoElement) => Promise<{ rawValue?: string }[]>;
}

const SAMPLE_SCANNED_URIS = [
  {
    label: 'Supplier Crate ₹750',
    uri: 'upi://pay?pa=guptatraders@okicici&pn=Gupta%20Wholesale%20Traders&am=750&cu=INR&tn=Mustard%20Oil%20Crate',
  },
  {
    label: 'Customer Ramesh ₹500',
    uri: 'upi://pay?pa=rameshk@okaxis&pn=Ramesh%20Kumar&am=500&cu=INR&tn=Udhaar%20Settlement',
  },
];

export function UpiScannerPage() {
  const { activeBusiness, refreshBusinesses, dataVersion, bumpDataVersion, language, isOffline } =
    useApp();

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [merchantUpiId, setMerchantUpiId] = useState(activeBusiness?.upiId || 'sharmakirna@okaxis');
  const [amount, setAmount] = useState('450');
  const [customerId, setCustomerId] = useState('');
  const [note, setNote] = useState('Counter UPI Collection');
  const [collectMode, setCollectMode] = useState<'sale' | 'repayment'>('sale');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);

  // Scanner state
  const [rawScanInput, setRawScanInput] = useState('');
  const [decodedScan, setDecodedScan] = useState<ParsedUpiPayload | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraNotice, setCameraNotice] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanTimerRef = useRef<number | null>(null);

  const [busyAction, setBusyAction] = useState(false);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const {
    isListening: isDictatingNote,
    startListening: startNoteDictation,
    stopListening: stopNoteDictation,
    speak,
  } = useVoiceEngine(language, (text) => {
    setNote(text);
  });

  const load = useCallback(async () => {
    if (!activeBusiness?.id) return;
    if (activeBusiness.upiId) {
      setMerchantUpiId(activeBusiness.upiId);
    }
    try {
      const custRes = await api.getCustomers(activeBusiness.id);
      setCustomers(custRes.customers);
    } catch {
      // ignore offline
    }
  }, [activeBusiness?.id, activeBusiness?.upiId]);

  useEffect(() => {
    load();
  }, [load, dataVersion]);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === customerId) || null,
    [customers, customerId],
  );

  const activeUpiUri = useMemo(() => {
    const vpa = isValidUpiId(merchantUpiId) ? merchantUpiId.trim() : 'vyaparvani@okaxis';
    const amtNum = Number(amount);
    const fullNote =
      selectedCustomer && !note.toLowerCase().includes(selectedCustomer.name.toLowerCase())
        ? `${note} (${selectedCustomer.name})`
        : note;
    return buildUpiPayUri({
      upiId: vpa,
      payeeName: activeBusiness?.name || 'VyaparVani Merchant',
      amount: Number.isFinite(amtNum) && amtNum > 0 ? amtNum : undefined,
      note: fullNote,
    });
  }, [merchantUpiId, activeBusiness?.name, amount, note, selectedCustomer]);

  useEffect(() => {
    let mounted = true;
    QRCode.toDataURL(activeUpiUri, {
      width: 240,
      margin: 2,
      color: { dark: '#090B18', light: '#FFFFFF' },
    })
      .then((url) => {
        if (mounted) setQrDataUrl(url);
      })
      .catch(() => {
        if (mounted) setQrDataUrl('');
      });
    return () => {
      mounted = false;
    };
  }, [activeUpiUri]);

  const stopCamera = useCallback(() => {
    if (scanTimerRef.current !== null) {
      window.clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const startCamera = async () => {
    setCameraNotice(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraNotice('Camera API unavailable in this browser. Paste, speak, or test a sample UPI QR below.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setCameraActive(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }

      const DetectorCtor = (window as unknown as { BarcodeDetector?: new (opts: { formats: string[] }) => BarcodeDetectorLike }).BarcodeDetector;
      if (!DetectorCtor) {
        setCameraNotice(
          'Live camera preview is active, but automatic QR decoding requires Chromium BarcodeDetector. You can still decode via Voice or URI input.',
        );
        return;
      }

      const detector = new DetectorCtor({ formats: ['qr_code'] });
      scanTimerRef.current = window.setInterval(async () => {
        if (!videoRef.current || videoRef.current.readyState < 2) return;
        try {
          const codes = await detector.detect(videoRef.current);
          const raw = codes[0]?.rawValue;
          if (raw) {
            setRawScanInput(raw);
            const parsed = parseUpiUri(raw);
            setDecodedScan(parsed);
            if (parsed.valid) {
              speak(`Decoded UPI QR for ${parsed.payeeName} ${parsed.amount ? `${parsed.amount} rupees` : ''}`);
              stopCamera();
            }
          }
        } catch {
          // ignore frame detection miss
        }
      }, 650);
    } catch {
      setCameraNotice('Camera permission denied or no camera device detected. Use Voice or URI scanner below.');
      stopCamera();
    }
  };

  const handleSaveUpiId = async () => {
    if (!activeBusiness) return;
    if (!isValidUpiId(merchantUpiId)) {
      setBanner({ type: 'err', text: 'Enter a valid UPI ID such as sharmakirna@okaxis.' });
      return;
    }
    setBusyAction(true);
    setBanner(null);
    try {
      await api.updateBusiness(activeBusiness.id, { upiId: merchantUpiId.trim() });
      await refreshBusinesses();
      setBanner({ type: 'ok', text: `Merchant UPI ID updated to ${merchantUpiId.trim()}.` });
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Unable to save UPI ID.' });
    } finally {
      setBusyAction(false);
    }
  };

  const handleConfirmUpiReceived = async () => {
    if (!activeBusiness) return;
    const amt = Number(amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setBanner({ type: 'err', text: 'Enter a positive amount to confirm UPI collection.' });
      return;
    }
    if (collectMode === 'repayment' && !selectedCustomer) {
      setBanner({ type: 'err', text: 'Select a customer to credit their Udhaar repayment.' });
      return;
    }
    if (isOffline) {
      setBanner({ type: 'err', text: 'UPI confirmation requires online connection.' });
      return;
    }

    setBusyAction(true);
    setBanner(null);
    try {
      const res = await api.markUpiPaid(activeBusiness.id, {
        mode: collectMode,
        amount: amt,
        customerId: selectedCustomer?.id || null,
        customerName: selectedCustomer?.name,
        note: note.trim() || 'UPI QR Collection',
        upiRef: `QR-${Date.now().toString().slice(-6)}`,
      });
      setBanner({ type: 'ok', text: res.message });
      speak(res.message);
      bumpDataVersion();
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Could not confirm UPI payment.' });
    } finally {
      setBusyAction(false);
    }
  };

  const handleDecodeUri = (inputStr: string) => {
    const parsed = parseUpiUri(inputStr);
    setDecodedScan(parsed);
    if (parsed.valid) {
      speak(
        `Scanned UPI code for ${parsed.payeeName}${parsed.amount ? `, amount ${parsed.amount} rupees` : ''}.`,
      );
    }
  };

  const handleRecordScannedAsExpense = async () => {
    if (!activeBusiness || !decodedScan?.valid) return;
    const amt = decodedScan.amount || Number(amount) || 0;
    if (amt <= 0) {
      setBanner({ type: 'err', text: 'Scanned QR does not specify an amount. Enter amount in the left box first.' });
      return;
    }
    setBusyAction(true);
    try {
      await api.createExpense(activeBusiness.id, {
        category: 'Inventory Restock',
        description: `UPI Scan Paid to ${decodedScan.payeeName || decodedScan.upiId}${decodedScan.note ? ` · ${decodedScan.note}` : ''}`,
        amount: amt,
        paymentMethod: 'upi',
      });
      const msg = `Recorded UPI payment of ${formatINR(amt)} to ${decodedScan.payeeName || decodedScan.upiId} as Expense.`;
      setBanner({ type: 'ok', text: msg });
      speak(msg);
      bumpDataVersion();
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Unable to save expense.' });
    } finally {
      setBusyAction(false);
    }
  };

  const handleVoiceResponse = (res: OrchestratorResponse) => {
    if (res.intent === 'GENERATE_UPI_QR' && res.data) {
      const nextAmt = Number(res.data.amount || 0);
      if (nextAmt > 0) setAmount(String(nextAmt));
      if (typeof res.data.upiId === 'string' && res.data.upiId) setMerchantUpiId(res.data.upiId);
      if (typeof res.data.customerId === 'string' && res.data.customerId) {
        setCustomerId(res.data.customerId);
      }
      if (typeof res.data.note === 'string' && res.data.note) setNote(res.data.note);
    }
    if (res.intent === 'PARSE_UPI_SCAN' && res.data?.parsedUpi) {
      const p = res.data.parsedUpi as ParsedUpiPayload;
      setDecodedScan(p);
      setRawScanInput(p.raw);
    }
  };

  const handleLocalCommand = async (text: string): Promise<LocalCommandResult | null> => {
    const lower = text.toLowerCase();

    if (/\b(confirm|mark)\s+(?:upi\s+)?(?:payment\s+)?(received|paid)\b/i.test(lower)) {
      await handleConfirmUpiReceived();
      return {
        handled: true,
        message: `Processed UPI payment confirmation for ${formatINR(Number(amount || 0))}.`,
      };
    }

    if (/\b(read|check)\s+qr\b/i.test(lower)) {
      const msg = `Active UPI QR is for ${activeBusiness?.name} (${merchantUpiId})${Number(amount) > 0 ? `, amount ${formatINR(Number(amount))}` : ''}.`;
      return { handled: true, message: msg };
    }

    if (/\bclear\s+qr\b/i.test(lower)) {
      setAmount('');
      setNote('Counter UPI Collection');
      setCustomerId('');
      return { handled: true, message: 'Cleared UPI QR amount and customer selection.' };
    }

    return null;
  };

  const handleCopyUri = async () => {
    try {
      await navigator.clipboard.writeText(activeUpiUri);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setBanner({ type: 'err', text: 'Clipboard unavailable; copy the UPI link directly below.' });
    }
  };

  return (
    <AppShell title="UPI Scanner & Voice QR Pay">
      <div className="space-y-6">
        <PageVoiceTextBar
          title="UPI Scanner"
          placeholder="Speak or type e.g. 'Generate 450 rupaye UPI QR for Ramesh', 'Set UPI ID sharmamart@okicici', or paste upi://pay?..."
          quickPrompts={[
            'Generate 450 rupaye UPI QR for Ramesh',
            '500 rupaye ka UPI scanner dikhao',
            'Mark UPI payment received',
            'Set UPI ID sharmamart@okaxis',
          ]}
          extraActions={
            <button
              type="button"
              onClick={() =>
                speak(
                  `Merchant UPI ID is ${merchantUpiId}. Current QR amount is ${Number(amount) > 0 ? `${amount} rupees` : 'open amount'}.`,
                )
              }
              className="inline-flex items-center gap-1 rounded-lg border border-[#242847] bg-[#171A30] px-2.5 py-1 text-[11px] font-medium text-[#A78BFA] hover:text-white whitespace-nowrap shrink-0"
            >
              <Volume2 className="h-3.5 w-3.5" />
              Hear QR Info
            </button>
          }
          onLocalCommand={handleLocalCommand}
          onResponse={handleVoiceResponse}
          onConfirmed={(outcome) => {
            if (typeof outcome.result?.upiId === 'string') {
              setMerchantUpiId(outcome.result.upiId);
              void refreshBusinesses();
            }
            setBanner({ type: 'ok', text: outcome.message });
          }}
        />

        {banner && (
          <div
            className={`rounded-xl border px-4 py-3 text-xs ${
              banner.type === 'ok'
                ? 'border-[#32C997]/40 bg-[#32C997]/10 text-[#32C997]'
                : 'border-[#F06C7A]/40 bg-[#F06C7A]/10 text-[#F06C7A]'
            }`}
          >
            {banner.text}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Dynamic UPI QR Generator */}
          <section className="lg:col-span-6 rounded-xl border border-[#242847] bg-[#12152B] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <QrCode className="h-4 w-4 text-[#8157FF]" />
                <h2 className="text-sm font-semibold text-white">Collect Payment · Dynamic UPI QR</h2>
              </div>
              <span className="font-mono text-xs text-[#32C997]">{merchantUpiId}</span>
            </div>

            {/* Merchant UPI VPA Config */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-2">
              <div className="flex-1">
                <label htmlFor="upi-merchant-vpa" className="block text-xs text-[#9296AD] mb-1">
                  Merchant UPI ID (VPA)
                </label>
                <input
                  id="upi-merchant-vpa"
                  type="text"
                  value={merchantUpiId}
                  onChange={(e) => setMerchantUpiId(e.target.value)}
                  placeholder="yourstore@okaxis"
                  className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-3 py-2 text-xs font-mono text-white focus:border-[#8157FF] focus:outline-none"
                />
              </div>
              <button
                type="button"
                disabled={busyAction}
                onClick={handleSaveUpiId}
                className="rounded-lg border border-[#242847] bg-[#171A30] px-3 py-2 text-xs font-semibold text-[#A78BFA] hover:border-[#8157FF] hover:text-white whitespace-nowrap shrink-0"
              >
                Save UPI ID
              </button>
            </div>

            {/* Amount & Customer */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="upi-amount" className="block text-xs text-[#9296AD] mb-1">
                  Collection Amount (₹)
                </label>
                <input
                  id="upi-amount"
                  type="number"
                  min={0}
                  step="1"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0 for open amount"
                  className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-3 py-2 text-xs font-mono text-white focus:border-[#8157FF] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="upi-customer" className="block text-xs text-[#9296AD] mb-1">
                  Customer (Optional)
                </label>
                <select
                  id="upi-customer"
                  value={customerId}
                  onChange={(e) => setCustomerId(e.target.value)}
                  className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-3 py-2 text-xs text-white focus:border-[#8157FF] focus:outline-none"
                >
                  <option value="">Walk-in Customer</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} (Due: {formatINR(c.outstandingBalance)})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="upi-note" className="text-xs text-[#9296AD]">
                  Transaction Note
                </label>
                <button
                  type="button"
                  onClick={isDictatingNote ? stopNoteDictation : () => void startNoteDictation()}
                  aria-label={isDictatingNote ? 'Stop note dictation' : 'Dictate UPI transaction note'}
                  className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-medium ${
                    isDictatingNote
                      ? 'border-[#F06C7A] bg-[#F06C7A]/15 text-[#F06C7A]'
                      : 'border-[#8157FF]/40 bg-[#8157FF]/10 text-[#A78BFA] hover:text-white'
                  }`}
                >
                  {isDictatingNote ? <MicOff className="h-3 w-3" /> : <Mic className="h-3 w-3" />}
                  {isDictatingNote ? 'Listening...' : 'Dictate Note'}
                </button>
              </div>
              <input
                id="upi-note"
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="w-full rounded-lg border border-[#242847] bg-[#090B18] px-3 py-2 text-xs text-white focus:border-[#8157FF] focus:outline-none"
              />
            </div>

            {/* QR Display Card */}
            <div className="rounded-xl border border-[#242847] bg-[#090B18] p-5 flex flex-col items-center gap-3 text-center">
              {qrDataUrl ? (
                <div className="rounded-xl bg-white p-3 shadow-lg">
                  <img
                    src={qrDataUrl}
                    alt={`UPI QR Code for ${activeBusiness?.name || 'Merchant'}`}
                    data-testid="generated-upi-qr"
                    className="h-48 w-48"
                  />
                </div>
              ) : (
                <div className="h-48 w-48 flex items-center justify-center rounded-xl border border-[#242847] text-xs text-[#9296AD]">
                  Generating QR...
                </div>
              )}

              <div className="space-y-1">
                <p className="text-sm font-semibold text-white">
                  {activeBusiness?.name}
                  {Number(amount) > 0 ? ` · ${formatINR(Number(amount))}` : ' · Open Amount'}
                </p>
                <p className="font-mono text-[11px] text-[#9296AD] break-all max-w-md">{activeUpiUri}</p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleCopyUri}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#242847] bg-[#171A30] px-3 py-1.5 text-xs font-medium text-[#A78BFA] hover:text-white"
                >
                  <Copy className="h-3.5 w-3.5" />
                  {copied ? 'Copied Link' : 'Copy UPI Link'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    speak(
                      `Scan UPI QR to pay ${activeBusiness?.name}${Number(amount) > 0 ? ` ${amount} rupees` : ''}.`,
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#242847] bg-[#171A30] px-3 py-1.5 text-xs font-medium text-[#A78BFA] hover:text-white"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                  Announce Amount
                </button>
              </div>
            </div>

            {/* Confirm UPI Payment Received */}
            <div className="rounded-lg border border-[#202442] bg-[#171A30] p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-white">Save Received Payment As:</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCollectMode('sale')}
                    className={`rounded-md border px-2.5 py-1 text-[11px] font-medium ${
                      collectMode === 'sale'
                        ? 'border-[#8157FF] bg-[#8157FF]/20 text-white'
                        : 'border-[#242847] bg-[#090B18] text-[#9296AD]'
                    }`}
                  >
                    UPI Counter Sale
                  </button>
                  <button
                    type="button"
                    onClick={() => setCollectMode('repayment')}
                    className={`rounded-md border px-2.5 py-1 text-[11px] font-medium ${
                      collectMode === 'repayment'
                        ? 'border-[#8157FF] bg-[#8157FF]/20 text-white'
                        : 'border-[#242847] bg-[#090B18] text-[#9296AD]'
                    }`}
                  >
                    Udhaar Repayment
                  </button>
                </div>
              </div>

              <button
                type="button"
                disabled={busyAction || Number(amount) <= 0}
                onClick={handleConfirmUpiReceived}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#32C997] px-4 py-2.5 text-xs font-semibold text-[#090B18] hover:bg-[#28B284] disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" />
                {busyAction
                  ? 'Recording UPI Payment...'
                  : `Confirm UPI Payment Received (${formatINR(Number(amount || 0))})`}
              </button>
            </div>
          </section>

          {/* Live Camera + Voice/URI UPI Scanner */}
          <section className="lg:col-span-6 rounded-xl border border-[#242847] bg-[#12152B] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ScanLine className="h-4 w-4 text-[#32C997]" />
                <h2 className="text-sm font-semibold text-white">Scan Customer / Supplier UPI QR</h2>
              </div>
              <button
                type="button"
                onClick={cameraActive ? stopCamera : () => void startCamera()}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                  cameraActive
                    ? 'border-[#F06C7A]/60 bg-[#F06C7A]/15 text-[#F06C7A]'
                    : 'border-[#32C997]/40 bg-[#32C997]/15 text-[#32C997] hover:bg-[#32C997]/25'
                }`}
              >
                {cameraActive ? <CameraOff className="h-3.5 w-3.5" /> : <Camera className="h-3.5 w-3.5" />}
                {cameraActive ? 'Stop Camera' : 'Start Camera Scanner'}
              </button>
            </div>

            {cameraActive && (
              <div className="overflow-hidden rounded-xl border border-[#32C997]/40 bg-black">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full max-h-60 object-cover"
                />
              </div>
            )}

            {cameraNotice && (
              <div className="rounded-lg border border-[#F3B64A]/40 bg-[#F3B64A]/10 px-3 py-2 text-xs text-[#F3B64A]">
                {cameraNotice}
              </div>
            )}

            <div className="space-y-2.5">
              <label htmlFor="upi-scan-raw" className="block text-xs text-[#9296AD]">
                Paste, Type, or Speak Scanned UPI QR Link / VPA
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  id="upi-scan-raw"
                  type="text"
                  value={rawScanInput}
                  onChange={(e) => setRawScanInput(e.target.value)}
                  placeholder="upi://pay?pa=supplier@okicici&pn=Gupta%20Traders&am=750"
                  className="flex-1 rounded-lg border border-[#242847] bg-[#090B18] px-3 py-2 text-xs font-mono text-white focus:border-[#8157FF] focus:outline-none"
                />
                <button
                  type="button"
                  disabled={!rawScanInput.trim()}
                  onClick={() => handleDecodeUri(rawScanInput)}
                  className="rounded-lg bg-[#8157FF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#6E44F2] disabled:opacity-50 whitespace-nowrap"
                >
                  Decode QR
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-[#9296AD]">Sample Scans:</span>
                {SAMPLE_SCANNED_URIS.map((sample) => (
                  <button
                    key={sample.label}
                    type="button"
                    onClick={() => {
                      setRawScanInput(sample.uri);
                      handleDecodeUri(sample.uri);
                    }}
                    className="rounded-lg border border-[#242847] bg-[#171A30] px-2.5 py-1 text-[11px] text-[#C8CCE0] hover:border-[#8157FF] hover:text-white"
                  >
                    {sample.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Decoded QR Output */}
            <div className="rounded-xl border border-[#242847] bg-[#090B18] p-4 space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-[#9296AD]">
                Decoded UPI QR Details
              </h3>

              {!decodedScan ? (
                <p className="text-xs text-[#9296AD] py-4">
                  Scan a QR code with your camera, speak a UPI link in the voice bar above, or click a sample scan to extract payee details.
                </p>
              ) : !decodedScan.valid ? (
                <p className="text-xs text-[#F06C7A]">{decodedScan.error}</p>
              ) : (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <p className="text-[#9296AD]">Payee Name</p>
                      <p className="font-semibold text-white mt-0.5">{decodedScan.payeeName}</p>
                    </div>
                    <div>
                      <p className="text-[#9296AD]">Payee UPI ID</p>
                      <p className="font-mono text-[#32C997] mt-0.5">{decodedScan.upiId}</p>
                    </div>
                    <div>
                      <p className="text-[#9296AD]">Amount</p>
                      <p className="font-mono font-semibold text-white mt-0.5 tabular-nums">
                        {decodedScan.amount ? formatINR(decodedScan.amount) : 'Open Amount'}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#9296AD]">Note</p>
                      <p className="text-white mt-0.5">{decodedScan.note || '—'}</p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={handleRecordScannedAsExpense}
                      className="rounded-lg bg-[#8157FF] px-3 py-2 text-xs font-semibold text-white hover:bg-[#6E44F2] disabled:opacity-50"
                    >
                      Record Payout as UPI Expense
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (decodedScan.amount) setAmount(String(decodedScan.amount));
                        if (decodedScan.note) setNote(decodedScan.note);
                        setBanner({
                          type: 'ok',
                          text: 'Copied scanned amount & note into your collection QR.',
                        });
                      }}
                      className="rounded-lg border border-[#242847] bg-[#171A30] px-3 py-2 text-xs font-medium text-[#A78BFA] hover:text-white"
                    >
                      Use Amount in My QR
                    </button>
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </AppShell>
  );
}
