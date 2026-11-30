import React, { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  BookOpen,
  Bot,
  ChefHat,
  Compass,
  CreditCard,
  FileSpreadsheet,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Mic,
  Package,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  Settings,
  Shirt,
  ShoppingBag,
  Sparkles,
  Star,
  TrendingUp,
  Truck,
  Users,
  Wallet,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { LANGUAGE_ADAPTERS } from '../voice/languages';
import type { LanguageCode } from '../types/index';
import { VoiceCommandWidget } from './VoiceCommandWidget';
import { api } from '../services/api';

interface AppShellProps {
  title: string;
  children: React.ReactNode;
  onSearchChange?: (q: string) => void;
  searchValue?: string;
}

const NAV_GROUPS = [
  {
    label: 'Command',
    items: [
      { to: '/app', label: 'Dashboard', icon: LayoutDashboard, end: true },
      { to: '/app/voice', label: 'Voice Center', icon: Mic },
      { to: '/app/agents', label: 'AI Workforce Hub', icon: Bot },
      { to: '/app/copilot', label: 'AI Copilot', icon: Sparkles },
    ],
  },
  {
    label: 'AI Agents (Separate)',
    items: [
      { to: '/app/agent/vani', label: '01. Vani Voice', icon: Mic },
      { to: '/app/agent/sales', label: '02. Vyapar Sales', icon: ShoppingBag },
      { to: '/app/agent/udhar', label: '03. Udhar Credit', icon: BookOpen },
      { to: '/app/agent/stock', label: '04. Stock Intel', icon: Package },
      { to: '/app/agent/finance', label: '05. Finance Intel', icon: CreditCard },
      { to: '/app/agent/crm', label: '06. CRM Studio', icon: MessageSquare },
      { to: '/app/agent/strategy', label: '07. Strategy Room', icon: Compass },
    ],
  },
  {
    label: 'Commerce & Khata',
    items: [
      { to: '/app/sales', label: 'Sales & Billing', icon: ShoppingBag },
      { to: '/app/upi', label: 'UPI Scanner', icon: QrCode },
      { to: '/app/credit', label: 'Udhaar Ledger', icon: BookOpen },
      { to: '/app/customers', label: 'Customers', icon: Users },
      { to: '/app/feedback', label: 'Customer Feedback', icon: Star },
      { to: '/app/invoices', label: 'Invoices', icon: FileText },
      { to: '/app/expenses', label: 'Expenses', icon: Wallet },
      { to: '/app/finance', label: 'Finance Analytics', icon: CreditCard },
    ],
  },
  {
    label: 'Stock & Supply',
    items: [
      { to: '/app/inventory', label: 'Inventory', icon: Package },
      { to: '/app/reorder', label: 'Reorder Intel', icon: TrendingUp },
      { to: '/app/suppliers', label: 'Suppliers & POs', icon: Truck },
      { to: '/app/whatsapp', label: 'WhatsApp Assistant', icon: MessageSquare },
    ],
  },
  {
    label: 'Modes & Governance',
    items: [
      { to: '/app/restaurant', label: 'Restaurant Mode', icon: ChefHat },
      { to: '/app/boutique', label: 'Boutique Mode', icon: Shirt },
      { to: '/app/reports', label: 'Business Reports', icon: FileSpreadsheet },
      { to: '/app/settings', label: 'Settings & Audit', icon: Settings },
    ],
  },
];

export function AppShell({ title, children, onSearchChange, searchValue }: AppShellProps) {
  const {
    user,
    businesses,
    activeBusiness,
    setActiveBusinessId,
    language,
    setLanguage,
    isOffline,
    simulatedOffline,
    setSimulatedOffline,
    offlineQueue,
    syncOfflineQueueNow,
    notifications,
    refreshNotifications,
    logout,
    voiceDrawerOpen,
    setVoiceDrawerOpen,
  } = useApp();

  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [localSearch, setLocalSearch] = useState('');
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  const pendingForBiz = offlineQueue.filter((q) => q.businessId === activeBusiness?.id).length;
  const unreadNotifs = notifications.filter((n) => !n.isRead).length;

  const handleSync = async () => {
    const res = await syncOfflineQueueNow();
    setSyncMessage(`Synced ${res.syncedCount}, skipped ${res.skippedCount} duplicate(s)`);
    setTimeout(() => setSyncMessage(null), 4000);
  };

  const handleSearch = (val: string) => {
    setLocalSearch(val);
    if (onSearchChange) onSearchChange(val);
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#101329] border-r border-[#202442]">
      <div className="flex items-center justify-between px-4 py-4 border-b border-[#202442]">
        <button
          type="button"
          onClick={() => navigate('/app')}
          className="flex items-center gap-2.5 text-left"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#8157FF] text-white font-display font-bold text-sm">
            V
          </span>
          <span className="font-display text-base font-bold tracking-tight text-[#F5F5FA] whitespace-nowrap">
            VyaparVani
          </span>
        </button>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Close navigation menu"
          className="lg:hidden rounded-lg p-1.5 text-[#9296AD] hover:text-white"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Business Switcher */}
      <div className="px-3 py-3 border-b border-[#202442]">
        <label htmlFor="sidebar-business-select" className="block text-[11px] font-medium text-[#9296AD] mb-1.5">
          Active Business
        </label>
        <div className="flex items-center gap-1.5">
          <select
            id="sidebar-business-select"
            value={activeBusiness?.id || ''}
            onChange={(e) => setActiveBusinessId(e.target.value)}
            className="w-full rounded-lg border border-[#242847] bg-[#171A30] px-2.5 py-1.5 text-xs font-medium text-[#F5F5FA] focus:border-[#8157FF] focus:outline-none truncate"
          >
            {businesses.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} ({b.type})
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => navigate('/onboarding')}
            aria-label="Add new business"
            title="Create new business"
            className="rounded-lg border border-[#242847] bg-[#171A30] p-1.5 text-[#A78BFA] hover:border-[#8157FF] shrink-0"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-5" aria-label="Workspace navigation">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            <p className="px-2.5 pb-1.5 text-[11px] font-semibold text-[#9296AD]">
              {group.label}
            </p>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setMobileMenuOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                        isActive
                          ? 'bg-[#8157FF]/18 text-white border border-[#8157FF]/40'
                          : 'text-[#9296AD] hover:bg-[#171A30] hover:text-[#F5F5FA] border border-transparent'
                      }`
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </NavLink>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* User Footer */}
      <div className="border-t border-[#202442] p-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src={`${import.meta.env.BASE_URL}src/assets/images/merchant_avatar_sharma_1796019057793.jpg`}
            alt={user?.name || 'Merchant'}
            referrerPolicy="no-referrer"
            className="h-8 w-8 rounded-full object-cover border border-[#242847] shrink-0"
          />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#F5F5FA] truncate">{user?.name}</p>
            <p className="text-[11px] text-[#9296AD] truncate">
              {user?.isDemo ? 'Demo Owner' : user?.role}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={async () => {
            await logout();
            navigate('/');
          }}
          aria-label="Sign out"
          className="rounded-lg p-1.5 text-[#9296AD] hover:bg-[#171A30] hover:text-[#F06C7A]"
        >
          <LogOut className="h-4 w-4" />
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#090B18] text-[#F5F5FA] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-[252px] shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-[264px] h-full">{sidebarContent}</div>
          <button
            type="button"
            aria-label="Dismiss menu backdrop"
            onClick={() => setMobileMenuOpen(false)}
            className="flex-1 bg-black/60"
          />
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-[#202442] bg-[#090B18]/90 backdrop-blur-md px-4 lg:px-6 py-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden rounded-lg border border-[#242847] p-2 text-[#9296AD] hover:text-white"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <h1 className="font-display text-sm sm:text-base lg:text-lg font-bold text-[#F5F5FA] truncate">
                {title}
              </h1>
              <p className="hidden sm:block text-xs text-[#9296AD] truncate">
                {activeBusiness?.name} · {activeBusiness?.type} mode
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Search */}
            <div className="hidden md:flex items-center gap-2 rounded-lg border border-[#242847] bg-[#12152B] px-2.5 py-1.5">
              <Search className="h-3.5 w-3.5 text-[#9296AD]" />
              <input
                type="search"
                aria-label="Search current view"
                value={searchValue !== undefined ? searchValue : localSearch}
                onChange={(e) => handleSearch(e.target.value)}
                placeholder="Search..."
                className="w-36 bg-transparent text-xs text-[#F5F5FA] placeholder-[#9296AD] focus:outline-none"
              />
            </div>

            {/* Language Selector */}
            <label htmlFor="topbar-lang" className="sr-only">
              Select language
            </label>
            <select
              id="topbar-lang"
              value={language}
              onChange={(e) => setLanguage(e.target.value as LanguageCode)}
              className="hidden sm:block rounded-lg border border-[#242847] bg-[#12152B] px-2.5 py-1.5 text-xs text-[#F5F5FA] focus:border-[#8157FF] focus:outline-none"
            >
              {LANGUAGE_ADAPTERS.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.name}
                </option>
              ))}
            </select>

            {/* Offline / Sync Control */}
            <button
              type="button"
              onClick={() => {
                if (!isOffline && pendingForBiz > 0) {
                  handleSync();
                } else {
                  setSimulatedOffline(!simulatedOffline);
                }
              }}
              title={
                isOffline
                  ? 'Currently Offline (click to restore connection)'
                  : pendingForBiz > 0
                  ? 'Click to sync queued transactions'
                  : 'Online (click to test Offline Queue mode)'
              }
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                isOffline
                  ? 'border-[#F3B64A]/50 bg-[#F3B64A]/15 text-[#F3B64A]'
                  : pendingForBiz > 0
                  ? 'border-[#8157FF]/60 bg-[#8157FF]/20 text-[#A78BFA]'
                  : 'border-[#242847] bg-[#12152B] text-[#32C997] hover:border-[#32C997]/40'
              }`}
            >
              {isOffline ? (
                <WifiOff className="h-3.5 w-3.5" />
              ) : pendingForBiz > 0 ? (
                <RefreshCw className="h-3.5 w-3.5" />
              ) : (
                <Wifi className="h-3.5 w-3.5" />
              )}
              <span className="tabular-nums">
                {isOffline
                  ? `Offline${pendingForBiz > 0 ? ` (${pendingForBiz})` : ''}`
                  : pendingForBiz > 0
                  ? `Sync ${pendingForBiz}`
                  : 'Online'}
              </span>
            </button>

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                aria-label="Notifications"
                className="relative rounded-lg border border-[#242847] bg-[#12152B] p-2 text-[#9296AD] hover:text-white"
              >
                <Bell className="h-4 w-4" />
                {unreadNotifs > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#F06C7A] px-1 text-[10px] font-bold text-white tabular-nums">
                    {unreadNotifs}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-xl border border-[#242847] bg-[#14172C] p-3 shadow-2xl z-50">
                  <div className="flex items-center justify-between pb-2 border-b border-[#242847]">
                    <span className="text-xs font-semibold">Business Alerts</span>
                    <button
                      type="button"
                      onClick={async () => {
                        if (activeBusiness) {
                          await api.markNotificationsRead(activeBusiness.id);
                          await refreshNotifications();
                        }
                      }}
                      className="text-xs text-[#A78BFA] hover:text-white"
                    >
                      Mark all read
                    </button>
                  </div>
                  <div className="mt-2 max-h-64 overflow-y-auto space-y-2">
                    {notifications.length === 0 ? (
                      <p className="py-4 text-center text-xs text-[#9296AD]">No alerts right now.</p>
                    ) : (
                      notifications.map((n) => (
                        <div key={n.id} className="rounded-lg bg-[#101329] p-2.5 text-xs">
                          <p className="font-semibold text-[#F5F5FA]">{n.title}</p>
                          <p className="text-[#9296AD] mt-0.5">{n.message}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Vani Voice Assistant Drawer Toggle */}
            <button
              type="button"
              onClick={() => setVoiceDrawerOpen(!voiceDrawerOpen)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#8157FF] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#6E44F2] whitespace-nowrap shrink-0 transition-colors"
            >
              <Mic className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Vani Voice</span>
            </button>
          </div>
        </header>

        {syncMessage && (
          <div className="bg-[#32C997]/15 border-b border-[#32C997]/30 px-6 py-2 text-xs text-[#32C997]">
            {syncMessage}
          </div>
        )}

        <div className="flex-1 flex min-w-0">
          <main className="flex-1 min-w-0 p-4 lg:p-6">
            {children}
          </main>

          {/* Docked Right-Hand Vani Voice Panel */}
          {voiceDrawerOpen && (
            <aside
              aria-label="Vani Voice Assistant Panel"
              className="w-full sm:w-[360px] shrink-0 border-l border-[#202442] bg-[#0D1022] p-4 overflow-y-auto"
            >
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <BarChart3 className="h-4 w-4 text-[#8157FF]" />
                  <span className="text-xs font-semibold text-[#F5F5FA]">Live Voice Command Panel</span>
                </div>
                <button
                  type="button"
                  onClick={() => setVoiceDrawerOpen(false)}
                  aria-label="Close Vani Voice Panel"
                  className="rounded-lg p-1 text-[#9296AD] hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <VoiceCommandWidget compact />
            </aside>
          )}
        </div>
      </div>
    </div>
  );
}
