import React from 'react';
import { AppShell } from '../components/AppShell';
import { VoiceCommandWidget } from '../components/VoiceCommandWidget';

const SUPPORTED_VOICE_EXAMPLES = [
  { cmd: 'Ramesh ko 500 rupaye udhaar do.', agents: 'Vani + Udhar Credit Agent (Confirmation Required)' },
  { cmd: 'Priya ne 200 rupaye cash diye.', agents: 'Vani + Udhar Credit Agent (Repayment)' },
  { cmd: 'Aaj ki total sales batao.', agents: 'Vani + Finance Intelligence Agent (Spoken Answer)' },
  { cmd: 'Milk ka stock kitna bacha hai?', agents: 'Vani + Stock Intelligence Agent' },
  { cmd: 'Stock kam hai aur supplier ko order bhejne ke liye message bana do.', agents: '5-Agent Collaboration (Vani + Stock + Finance + CRM + Strategy)' },
  { cmd: 'Kal ki sales report dikhao.', agents: 'Vani + Finance Intelligence Agent' },
  { cmd: 'Restaurant ka table number 4 order add karo.', agents: 'Vani + Vyapar Sales Agent' },
  { cmd: 'Blue kurti size M ki inventory check karo.', agents: 'Vani + Stock Intelligence Agent' },
  { cmd: 'Is hafte sabse zyada kya bika?', agents: 'Vani + Vyapar Sales Agent' },
  { cmd: 'Ramesh ka total balance kitna hai?', agents: 'Vani + Udhar Credit Agent' },
  { cmd: '450 rupaye ka UPI QR scanner dikhao.', agents: 'Vani + Vyapar Sales Agent (Dynamic UPI QR)' },
  { cmd: 'Ramesh ne 5 star positive feedback diya: fresh milk.', agents: 'Vani + Customer Relationship Agent' },
  { cmd: 'Customer feedback summary batao.', agents: 'Vani + Customer Relationship Agent' },
];

export function VoiceCenterPage() {
  return (
    <AppShell title="Universal Voice Command Center">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7">
          <VoiceCommandWidget />
        </div>

        <div className="lg:col-span-5 space-y-5">
          <div className="overflow-hidden rounded-xl border border-[#242847] bg-[#12152B]">
            <img
              src={`${import.meta.env.BASE_URL}src/assets/images/vyaparvani_voice_wave_1796019057096.jpg`}
              alt="VyaparVani voice studio acoustic microphone"
              referrerPolicy="no-referrer"
              className="h-44 w-full object-cover"
            />
            <div className="p-4">
              <h2 className="text-sm font-semibold text-white">Voice Is Your Operating System</h2>
              <p className="mt-1 text-xs text-[#9296AD] leading-relaxed">
                Speak naturally in Hindi, Hinglish, or English. Financial mutations always pause for explicit confirmation before touching your database.
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-[#242847] bg-[#12152B] p-4 space-y-3">
            <h3 className="text-sm font-semibold text-white">Supported Natural Commands</h3>
            <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
              {SUPPORTED_VOICE_EXAMPLES.map((ex) => (
                <div key={ex.cmd} className="rounded-lg border border-[#202442] bg-[#171A30] p-3">
                  <p className="text-xs font-medium text-[#F5F5FA]">&ldquo;{ex.cmd}&rdquo;</p>
                  <p className="text-[11px] text-[#A78BFA] mt-1">{ex.agents}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
