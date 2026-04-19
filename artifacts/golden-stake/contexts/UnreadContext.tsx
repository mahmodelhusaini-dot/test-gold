import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useRef,
  ReactNode,
} from "react";
import { useAuth } from "@/contexts/AuthContext";

interface UnreadContextType {
  unreadCount: number;
  clearUnread: () => void;
  refreshUnread: () => void;
}

const UnreadContext = createContext<UnreadContextType>({
  unreadCount: 0,
  clearUnread: () => {},
  refreshUnread: () => {},
});

export function UnreadProvider({ children }: { children: ReactNode }) {
  const { user, token } = useAuth();
  const [unreadCount, setUnreadCount] = useState(0);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  async function fetchUnread() {
    if (!token) return;
    try {
      const base = `https://${process.env.EXPO_PUBLIC_DOMAIN}`;
      const r = await fetch(`${base}/api/notifications`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!r.ok) return;
      const data = (await r.json()) as { isRead: boolean }[];
      const count = data.filter((n) => !n.isRead).length;
      setUnreadCount(count);
    } catch {}
  }

  useEffect(() => {
    if (!user || !token) {
      setUnreadCount(0);
      return;
    }
    fetchUnread();
    intervalRef.current = setInterval(fetchUnread, 30_000);
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [user, token]);

  function clearUnread() {
    setUnreadCount(0);
  }

  function refreshUnread() {
    fetchUnread();
  }

  return (
    <UnreadContext.Provider value={{ unreadCount, clearUnread, refreshUnread }}>
      {children}
    </UnreadContext.Provider>
  );
}

export function useUnread() {
  return useContext(UnreadContext);
}
