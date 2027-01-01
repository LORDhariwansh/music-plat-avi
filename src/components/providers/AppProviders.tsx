"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { getDictionary, type SupportedLocale, type TranslationDictionary } from "@/lib/i18n";
import { convertCents, formatMoney, type CurrencyRate } from "@/lib/utils";
import { BRAND_CONFIG } from "@/lib/config/brand";
import { MobileBottomNav } from "@/components/layout/MobileBottomNav";

export interface ClientUser {
  id: string;
  email: string;
  full_name: string;
  role: "student" | "teacher_applicant" | "teacher" | "admin";
  country_code: string;
  timezone: string;
  preferred_locale: string;
  preferred_currency: string;
  onboarding_completed: number;
}

export interface DemoEligibilityClient {
  eligibleForFreeDemo: boolean;
  reason: string;
  freeDemosUsed: number;
  freeDemosAllowed: number;
  trialExpiresAt: string;
  isWithinTrialWindow: boolean;
  isDuplicateIdentityFlagged: boolean;
}

export interface PublicConfig {
  brand: typeof BRAND_CONFIG;
  demoPolicy: {
    trial_window_days: number;
    free_demo_limit: number;
    platform_commission_pct: number;
  };
  currencies: CurrencyRate[];
  integrations: {
    videoProvider: string;
    paymentProvider: string;
    aiProvider: string;
    googleOAuthConfigured: boolean;
    emailProvider: string;
    devDemoAccountsEnabled: boolean;
  };
}

interface AppContextValue {
  user: ClientUser | null;
  demoEligibility: DemoEligibilityClient | null;
  unreadNotifications: number;
  loadingAuth: boolean;
  config: PublicConfig | null;
  locale: SupportedLocale;
  dict: TranslationDictionary;
  currency: string;
  timezone: string;
  setLocale: (l: SupportedLocale) => void;
  setCurrency: (c: string) => void;
  setTimezone: (tz: string) => void;
  refreshAuth: () => Promise<void>;
  logout: () => Promise<void>;
  displayPrice: (cents: number, sourceCurrency: string) => string;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProviders({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<ClientUser | null>(null);
  const [demoEligibility, setDemoEligibility] = useState<DemoEligibilityClient | null>(null);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [config, setConfig] = useState<PublicConfig | null>(null);
  const [locale, setLocaleState] = useState<SupportedLocale>("en");
  const [currency, setCurrencyState] = useState("USD");
  const [timezone, setTimezoneState] = useState("UTC");

  useEffect(() => {
    try {
      const detectedTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (detectedTz) setTimezoneState(detectedTz);
      const savedLocale = localStorage.getItem("tb_locale") as SupportedLocale | null;
      if (savedLocale) setLocaleState(savedLocale);
      const savedCurr = localStorage.getItem("tb_currency");
      if (savedCurr) setCurrencyState(savedCurr);
    } catch {
      // ignore
    }
  }, []);

  const refreshAuth = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setUser(data.user || null);
        setDemoEligibility(data.demoEligibility || null);
        setUnreadNotifications(data.unreadNotifications || 0);
        if (data.user?.preferred_currency && !localStorage.getItem("tb_currency")) {
          setCurrencyState(data.user.preferred_currency);
        }
        if (data.user?.timezone) {
          setTimezoneState(data.user.timezone);
        }
      }
    } finally {
      setLoadingAuth(false);
    }
  }, []);

  useEffect(() => {
    refreshAuth();
    fetch("/api/config/public")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) setConfig(d);
      })
      .catch(() => {});
  }, [refreshAuth]);

  const setLocale = useCallback((l: SupportedLocale) => {
    setLocaleState(l);
    try {
      localStorage.setItem("tb_locale", l);
    } catch {
      // ignore
    }
  }, []);

  const setCurrency = useCallback((c: string) => {
    setCurrencyState(c);
    try {
      localStorage.setItem("tb_currency", c);
    } catch {
      // ignore
    }
  }, []);

  const setTimezone = useCallback((tz: string) => {
    setTimezoneState(tz);
  }, []);

  const logout = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setDemoEligibility(null);
    setUnreadNotifications(0);
    window.location.href = "/";
  }, []);

  const displayPrice = useCallback(
    (cents: number, sourceCurrency: string) => {
      const rates = config?.currencies || [
        { code: "USD", symbol: "$", fx_rate_to_usd: 1 },
      ];
      const converted = convertCents(cents, sourceCurrency, currency, rates);
      return formatMoney(converted, currency, locale);
    },
    [config?.currencies, currency, locale]
  );

  return (
    <AppContext.Provider
      value={{
        user,
        demoEligibility,
        unreadNotifications,
        loadingAuth,
        config,
        locale,
        dict: getDictionary(locale),
        currency,
        timezone,
        setLocale,
        setCurrency,
        setTimezone,
        refreshAuth,
        logout,
        displayPrice,
      }}
    >
      {children}
      <MobileBottomNav />
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProviders");
  return ctx;
}
