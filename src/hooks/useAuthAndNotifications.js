import { useState, useEffect, useCallback, useRef } from "react";
import { useAccount, useWalletClient } from "wagmi";
import { supabase } from "../lib/supabase.js";

const DEFAULT_NOTIFICATION_PREFERENCES = {
  community: true,
  bids: true,
  outbid: true,
  settled: true,
};

function uniqueNotifications(list) {
  const seen = new Set();
  return (list || []).filter((item) => {
    const key = item.id || `${item.type}:${item.auction_id}:${item.created_at}:${item.message}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function notificationCategory(notification) {
  if (notification.type === "OUTBID") return "outbid";
  if (notification.type === "SETTLED") return "settled";
  if (notification.message?.startsWith("New bid received")) return "bids";
  return "community";
}

export function useAuthAndNotifications() {
  const { address, isConnected } = useAccount();
  const { data: walletClient } = useWalletClient();
  const walletLower = address?.toLowerCase() || null;

  const [user, setUser] = useState(null);
  const [authenticated, setAuthenticated] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState(null);

  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [liveToast, setLiveToast] = useState(null);
  const [notificationPreferences, setNotificationPreferences] = useState(DEFAULT_NOTIFICATION_PREFERENCES);
  const notificationPreferencesRef = useRef(DEFAULT_NOTIFICATION_PREFERENCES);
  const previousWalletRef = useRef(walletLower);

  const refreshSession = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me");
      if (!res.ok) {
        setAuthenticated(false);
        setUser(null);
        notificationPreferencesRef.current = DEFAULT_NOTIFICATION_PREFERENCES;
        setNotificationPreferences(DEFAULT_NOTIFICATION_PREFERENCES);
        return;
      }
      const data = await res.json();
      const sessionWallet = data.user?.wallet_address?.toLowerCase();
      const matchesWallet = Boolean(walletLower && sessionWallet === walletLower);
      setAuthenticated(Boolean(data.authenticated && matchesWallet));
      const nextUser = matchesWallet ? data.user : null;
      setUser(nextUser);
      const nextPreferences = { ...DEFAULT_NOTIFICATION_PREFERENCES, ...(nextUser?.notification_preferences || {}) };
      notificationPreferencesRef.current = nextPreferences;
      setNotificationPreferences(nextPreferences);
    } catch {
      // ignore when running without /api server
    }
  }, [walletLower]);

  const loadNotifications = useCallback(async () => {
    try {
      const url = walletLower ? `/api/notifications?wallet=${walletLower}` : "/api/notifications";
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        const visible = uniqueNotifications(data.notifications).filter((n) => notificationPreferencesRef.current[notificationCategory(n)] !== false);
        setNotifications(visible);
        setUnreadCount(visible.filter((n) => n.is_unread).length);
        return;
      }
    } catch {
      // Fallback to direct Supabase read
    }

    if (supabase) {
      let query = supabase
        .from("notifications")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(25);
      if (walletLower) {
        query = query.or(`recipient_wallet.is.null,recipient_wallet.eq.${walletLower}`);
      } else {
        query = query.is("recipient_wallet", null);
      }
      const { data } = await query;
      if (data) {
        const visible = uniqueNotifications(data).filter((n) => notificationPreferencesRef.current[notificationCategory(n)] !== false);
        setNotifications(visible);
        setUnreadCount(visible.filter((n) => !n.is_read).length);
      }
    }
  }, [walletLower]);

  useEffect(() => {
    const previousWallet = previousWalletRef.current;
    previousWalletRef.current = walletLower;
    const walletChanged = previousWallet && previousWallet !== walletLower;

    const syncWalletSession = async () => {
      if (walletChanged) {
        await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
        setAuthenticated(false);
        setUser(null);
        notificationPreferencesRef.current = DEFAULT_NOTIFICATION_PREFERENCES;
        setNotificationPreferences(DEFAULT_NOTIFICATION_PREFERENCES);
        setAuthError(null);
        setNotifications([]);
        setUnreadCount(0);
        setLiveToast(null);
      }
      await refreshSession();
      await loadNotifications();
    };
    syncWalletSession();
  }, [walletLower, refreshSession, loadNotifications]);

  // Supabase Realtime subscription for live community alerts
  useEffect(() => {
    if (!supabase) return;
    const channel = supabase
      .channel("ugf-community-notifications")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "notifications" },
        (payload) => {
          const row = payload.new;
          if (!row) return;
          const target = row.recipient_wallet?.toLowerCase();
          if (target && target !== walletLower) return;

          if (notificationPreferencesRef.current[notificationCategory(row)] === false) return;
          setNotifications((prev) => uniqueNotifications([{ ...row, is_unread: true }, ...prev]).slice(0, 25));
          setUnreadCount((c) => c + 1);
          setLiveToast(row);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [walletLower]);

  const signIn = useCallback(
    async (displayName = "") => {
      if (!address || !walletClient) {
        setAuthError("Connect your wallet first.");
        return false;
      }
      setAuthBusy(true);
      setAuthError(null);
      try {
        const nonceRes = await fetch(`/api/auth/nonce?wallet=${address}`);
        const nonceData = await nonceRes.json();
        if (!nonceRes.ok) throw new Error(nonceData.error || "Failed to get login nonce");

        const signature = await walletClient.signMessage({
          account: address,
          message: nonceData.message,
        });

        const verifyRes = await fetch("/api/auth/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            wallet: address,
            signature,
            nonceToken: nonceData.nonceToken,
            displayName,
          }),
        });
        const verifyData = await verifyRes.json();
        if (!verifyRes.ok) throw new Error(verifyData.error || "Login verification failed");

        setAuthenticated(true);
        setUser(verifyData.user);
        loadNotifications();
        return true;
      } catch (err) {
        setAuthError(err?.shortMessage || err?.message || "Sign-in failed");
        return false;
      } finally {
        setAuthBusy(false);
      }
    },
    [address, walletClient, loadNotifications]
  );

  const updateDisplayName = useCallback(async (displayName) => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      const res = await fetch("/api/auth/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ displayName }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update name");
      setUser(data.user);
    } catch (err) {
      setAuthError(err.message);
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const updateNotificationPreferences = useCallback(async (nextPreferences) => {
    const next = { ...DEFAULT_NOTIFICATION_PREFERENCES, ...nextPreferences };
    notificationPreferencesRef.current = next;
    setNotificationPreferences(next);
    setUser((current) => (current ? { ...current, notification_preferences: next } : current));
    if (!walletLower) return;
    await fetch("/api/auth/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ preferences: next }),
    }).catch(() => {});
  }, [walletLower]);

  const signOut = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    setAuthenticated(false);
    setUser(null);
  }, []);

  const markAllRead = useCallback(async () => {
    setUnreadCount(0);
    setNotifications((prev) => prev.map((n) => ({ ...n, is_unread: false })));
    if (!walletLower) return;
    await fetch("/api/notifications", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ wallet: walletLower }),
    }).catch(() => {});
  }, [walletLower]);

  return {
    isConnected,
    walletLower,
    user,
    authenticated,
    authBusy,
    authError,
    signIn,
    updateDisplayName,
    notificationPreferences,
    updateNotificationPreferences,
    signOut,
    notifications,
    unreadCount,
    liveToast,
    dismissToast: () => setLiveToast(null),
    markAllRead,
    refreshNotifications: loadNotifications,
  };
}
