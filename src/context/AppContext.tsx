import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, setMemoryToken } from '../services/api';
import type {
  Business,
  LanguageCode,
  NotificationItem,
  OfflineQueuedTransaction,
  User,
} from '../types/index';

interface AppContextValue {
  user: User | null;
  authLoading: boolean;
  businesses: Business[];
  activeBusiness: Business | null;
  language: LanguageCode;
  isOffline: boolean;
  simulatedOffline: boolean;
  offlineQueue: OfflineQueuedTransaction[];
  notifications: NotificationItem[];
  dataVersion: number;
  voiceDrawerOpen: boolean;
  setVoiceDrawerOpen: (open: boolean) => void;
  setLanguage: (lang: LanguageCode) => void;
  setActiveBusinessId: (id: string) => void;
  setSimulatedOffline: (val: boolean) => void;
  loginDemo: () => Promise<void>;
  loginWithCredentials: (email: string, password: string) => Promise<void>;
  registerAccount: (payload: {
    name: string;
    email: string;
    password: string;
    phone?: string;
    role?: 'owner' | 'manager' | 'staff';
    businessName?: string;
    businessType?: string;
    language?: LanguageCode;
  }) => Promise<void>;
  logout: () => Promise<void>;
  refreshBusinesses: () => Promise<void>;
  refreshNotifications: () => Promise<void>;
  bumpDataVersion: () => void;
  enqueueOfflineTransaction: (tx: Omit<OfflineQueuedTransaction, 'clientTxId' | 'createdAt' | 'status'>) => void;
  syncOfflineQueueNow: () => Promise<{ syncedCount: number; skippedCount: number; errorCount: number }>;
  resetDemoWorkspace: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

const QUEUE_STORAGE_KEY = 'vv_offline_queue_v1';
const ACTIVE_BIZ_KEY = 'vv_active_business_id';

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [activeBusinessId, setActiveBusinessIdState] = useState<string>(
    () => localStorage.getItem(ACTIVE_BIZ_KEY) || '',
  );
  const [language, setLanguageState] = useState<LanguageCode>('hinglish');
  const [networkOnline, setNetworkOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [simulatedOffline, setSimulatedOffline] = useState(false);
  const [offlineQueue, setOfflineQueue] = useState<OfflineQueuedTransaction[]>(() => {
    try {
      const raw = localStorage.getItem(QUEUE_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as OfflineQueuedTransaction[]) : [];
    } catch {
      return [];
    }
  });
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [dataVersion, setDataVersion] = useState(0);
  const [voiceDrawerOpen, setVoiceDrawerOpen] = useState(false);

  const isOffline = !networkOnline || simulatedOffline;

  useEffect(() => {
    const onOnline = () => setNetworkOnline(true);
    const onOffline = () => setNetworkOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(offlineQueue));
    } catch {
      // ignore storage quota errors
    }
  }, [offlineQueue]);

  const activeBusiness =
    businesses.find((b) => b.id === activeBusinessId) || businesses[0] || null;

  const setActiveBusinessId = useCallback(
    (id: string) => {
      setActiveBusinessIdState(id);
      localStorage.setItem(ACTIVE_BIZ_KEY, id);
      const found = businesses.find((b) => b.id === id);
      if (found?.language) {
        setLanguageState(found.language);
      }
    },
    [businesses],
  );

  const refreshBusinesses = useCallback(async () => {
    const res = await api.getBusinesses();
    setBusinesses(res.businesses);
    if (res.businesses.length > 0) {
      setActiveBusinessIdState((prev) => {
        const exists = res.businesses.some((b) => b.id === prev);
        const nextId = exists ? prev : res.businesses[0].id;
        localStorage.setItem(ACTIVE_BIZ_KEY, nextId);
        return nextId;
      });
    }
  }, []);

  const refreshNotifications = useCallback(async () => {
    if (!activeBusiness?.id) return;
    try {
      const res = await api.getNotifications(activeBusiness.id);
      setNotifications(res.notifications);
    } catch {
      // ignore offline
    }
  }, [activeBusiness?.id]);

  // Hydrate existing session cookie or ?autostart=1
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const params = new URLSearchParams(window.location.search);
        const autostart = params.get('autostart') === '1';
        const session = await api.getSession();
        if (!mounted) return;
        if (session.authenticated && session.user) {
          setUser(session.user);
          await refreshBusinesses();
        } else if (autostart) {
          const demo = await api.demoLogin();
          if (!mounted) return;
          setMemoryToken(demo.token);
          setUser(demo.user);
          await refreshBusinesses();
        }
      } finally {
        if (mounted) setAuthLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [refreshBusinesses]);

  useEffect(() => {
    if (activeBusiness) {
      refreshNotifications();
      setDataVersion((v) => v + 1);
    }
  }, [activeBusiness?.id, refreshNotifications]);

  const loginDemo = useCallback(async () => {
    const res = await api.demoLogin();
    setMemoryToken(res.token);
    setUser(res.user);
    await refreshBusinesses();
  }, [refreshBusinesses]);

  const loginWithCredentials = useCallback(
    async (email: string, password: string) => {
      const res = await api.login(email, password);
      setMemoryToken(res.token);
      setUser(res.user);
      await refreshBusinesses();
    },
    [refreshBusinesses],
  );

  const registerAccount = useCallback(
    async (payload: {
      name: string;
      email: string;
      password: string;
      phone?: string;
      role?: 'owner' | 'manager' | 'staff';
      businessName?: string;
      businessType?: string;
      language?: LanguageCode;
    }) => {
      const res = await api.register(payload);
      setMemoryToken(res.token);
      setUser(res.user);
      await refreshBusinesses();
      if (res.defaultBusinessId) {
        setActiveBusinessIdState(res.defaultBusinessId);
        localStorage.setItem(ACTIVE_BIZ_KEY, res.defaultBusinessId);
      }
    },
    [refreshBusinesses],
  );

  const logout = useCallback(async () => {
    await api.logout().catch(() => {});
    setMemoryToken(null);
    setUser(null);
    setBusinesses([]);
  }, []);

  const bumpDataVersion = useCallback(() => {
    setDataVersion((v) => v + 1);
    refreshNotifications();
  }, [refreshNotifications]);

  const enqueueOfflineTransaction = useCallback(
    (tx: Omit<OfflineQueuedTransaction, 'clientTxId' | 'createdAt' | 'status'>) => {
      const item: OfflineQueuedTransaction = {
        ...tx,
        clientTxId: `off-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        createdAt: new Date().toISOString(),
        status: 'queued',
      };
      setOfflineQueue((prev) => [...prev, item]);
    },
    [],
  );

  const syncOfflineQueueNow = useCallback(async () => {
    if (!activeBusiness || isOffline) {
      return { syncedCount: 0, skippedCount: 0, errorCount: 0 };
    }
    const pendingForBiz = offlineQueue.filter((q) => q.businessId === activeBusiness.id);
    if (pendingForBiz.length === 0) {
      return { syncedCount: 0, skippedCount: 0, errorCount: 0 };
    }

    const res = await api.syncOfflineQueue(activeBusiness.id, pendingForBiz);
    const doneIds = new Set([...res.synced, ...res.skippedDuplicates]);
    const errorMap = new Map(res.errors.map((e) => [e.clientTxId, e.error]));

    setOfflineQueue((prev) =>
      prev
        .filter((item) => !doneIds.has(item.clientTxId))
        .map((item) =>
          errorMap.has(item.clientTxId)
            ? { ...item, status: 'failed' as const, errorMessage: errorMap.get(item.clientTxId) }
            : item,
        ),
    );

    if (res.synced.length > 0) {
      bumpDataVersion();
    }
    return {
      syncedCount: res.synced.length,
      skippedCount: res.skippedDuplicates.length,
      errorCount: res.errors.length,
    };
  }, [activeBusiness, bumpDataVersion, isOffline, offlineQueue]);

  const resetDemoWorkspace = useCallback(async () => {
    await api.resetDemo();
    await refreshBusinesses();
    bumpDataVersion();
  }, [bumpDataVersion, refreshBusinesses]);

  return (
    <AppContext.Provider
      value={{
        user,
        authLoading,
        businesses,
        activeBusiness,
        language,
        isOffline,
        simulatedOffline,
        offlineQueue,
        notifications,
        dataVersion,
        voiceDrawerOpen,
        setVoiceDrawerOpen,
        setLanguage: setLanguageState,
        setActiveBusinessId,
        setSimulatedOffline,
        loginDemo,
        loginWithCredentials,
        registerAccount,
        logout,
        refreshBusinesses,
        refreshNotifications,
        bumpDataVersion,
        enqueueOfflineTransaction,
        syncOfflineQueueNow,
        resetDemoWorkspace,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
