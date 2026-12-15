import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

export type LocalProfile = { id: "local"; displayName: string };

type AuthContextValue = {
  user: null;
  profile: LocalProfile | null;
  loading: false;
  saveDisplayName: (displayName: string) => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);
const DISPLAY_NAME_KEY = "gridwise:display-name:v1";

/** Local-only identity. The workspace does not require or create an account. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [displayName, setDisplayName] = useState("");

  useEffect(() => {
    try {
      setDisplayName(window.localStorage.getItem(DISPLAY_NAME_KEY) ?? "");
    } catch {
      setDisplayName("");
    }
  }, []);

  const saveDisplayName = useCallback(async (value: string) => {
    const cleanName = value.trim().slice(0, 80);
    window.localStorage.setItem(DISPLAY_NAME_KEY, cleanName);
    setDisplayName(cleanName);
  }, []);

  const profile = displayName ? { id: "local" as const, displayName } : null;

  return (
    <AuthContext.Provider value={{ user: null, profile, loading: false, saveDisplayName }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("AuthProvider is required");
  return context;
}
