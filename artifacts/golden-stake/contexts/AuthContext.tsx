import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  ReactNode,
} from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { setAuthTokenGetter } from "@workspace/api-client-react";

const API_BASE = `https://${process.env.EXPO_PUBLIC_DOMAIN}`;

interface Profile {
  id: string;
  email: string;
  fullName: string;
  phone: string;
  balance: number;
  totalInvested: number;
  totalProfit: number;
  referralCode: string;
  referredBy?: string | null;
  profitBonus: number;
  isAdmin: boolean;
  createdAt: string;
}

interface AuthContextType {
  user: Profile | null;
  token: string | null;
  isLoading: boolean;
  login: (token: string, user: Profile, refreshToken?: string) => Promise<void>;
  logout: () => Promise<void>;
  updateUser: (user: Profile) => void;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  token: null,
  isLoading: true,
  login: async () => {},
  logout: async () => {},
  updateUser: () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Profile | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    restoreSession();
  }, []);

  async function restoreSession() {
    try {
      const storedToken = await AsyncStorage.getItem("auth_token");
      const storedUser = await AsyncStorage.getItem("auth_user");
      const storedRefresh = await AsyncStorage.getItem("auth_refresh_token");

      if (!storedToken || !storedUser) {
        return;
      }

      const parsedUser = JSON.parse(storedUser) as Profile;
      if (parsedUser.isAdmin === undefined) parsedUser.isAdmin = false;

      // Try to refresh the access token if we have a refresh token
      if (storedRefresh) {
        try {
          const resp = await fetch(`${API_BASE}/api/auth/refresh`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ refreshToken: storedRefresh }),
          });
          if (resp.ok) {
            const data = await resp.json() as { token: string; refreshToken: string };
            // Persist fresh tokens
            await AsyncStorage.setItem("auth_token", data.token);
            if (data.refreshToken) {
              await AsyncStorage.setItem("auth_refresh_token", data.refreshToken);
            }
            setToken(data.token);
            setUser(parsedUser);
            setAuthTokenGetter(() => data.token);
            return;
          }
          // Refresh failed (expired) → clear storage below
        } catch {
          // Network error — fall through and use stored token optimistically
          setToken(storedToken);
          setUser(parsedUser);
          setAuthTokenGetter(() => storedToken);
          return;
        }
      }

      // No refresh token OR refresh failed → use stored access token as-is
      // (will fail on first API call if expired, handled per-screen)
      if (storedRefresh) {
        // Refresh was attempted and failed → session expired, clear everything
        await AsyncStorage.multiRemove(["auth_token", "auth_user", "auth_refresh_token"]);
      } else {
        // No refresh token, still try stored access token
        setToken(storedToken);
        setUser(parsedUser);
        setAuthTokenGetter(() => storedToken);
      }
    } catch {
      // Ignore storage errors
    } finally {
      setIsLoading(false);
    }
  }

  async function login(newToken: string, newUser: Profile, refreshToken?: string) {
    await AsyncStorage.setItem("auth_token", newToken);
    await AsyncStorage.setItem("auth_user", JSON.stringify(newUser));
    if (refreshToken) {
      await AsyncStorage.setItem("auth_refresh_token", refreshToken);
    }
    setToken(newToken);
    setUser(newUser);
    setAuthTokenGetter(() => newToken);
  }

  async function logout() {
    await AsyncStorage.multiRemove(["auth_token", "auth_user", "auth_refresh_token"]);
    setToken(null);
    setUser(null);
    setAuthTokenGetter(() => null);
  }

  function updateUser(updatedUser: Profile) {
    setUser(updatedUser);
    AsyncStorage.setItem("auth_user", JSON.stringify(updatedUser));
  }

  return (
    <AuthContext.Provider value={{ user, token, isLoading, login, logout, updateUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
