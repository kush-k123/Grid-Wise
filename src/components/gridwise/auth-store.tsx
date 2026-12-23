import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import {
  getMyProfile,
  updateMyDisplayName,
  type AccountProfile,
} from "@/lib/account.functions";

export type LocalProfile = { id: "local"; displayName: string };

type AuthContextValue = {
  user: User | null;
  profile: AccountProfile | LocalProfile | null;
  loading: boolean;
  saveDisplayName: (displayName: string) => Promise<void>;
  signInWithPassword: (email: string, password: string) => Promise<void>;
  signInWithGoogle: (redirectPath?: string) => Promise<void>;
  signUp: (
    email: string,
    password: string,
    displayName?: string,
  ) => Promise<{ needsEmailConfirmation: boolean }>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);
const DISPLAY_NAME_KEY = "gridwise:display-name:v1";

function readLocalDisplayName(): string {
  try {
    return window.localStorage.getItem(DISPLAY_NAME_KEY) ?? "";
  } catch {
    return "";
  }
}

function getSupabaseAuth() {
  try {
    return supabase.auth;
  } catch {
    return null;
  }
}

/** Supabase-backed account identity with local guest fallback when signed out. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [remoteProfile, setRemoteProfile] = useState<AccountProfile | null>(null);
  const [localDisplayName, setLocalDisplayName] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLocalDisplayName(readLocalDisplayName());
  }, []);

  useEffect(() => {
    const auth = getSupabaseAuth();
    if (!auth) {
      setUser(null);
      setRemoteProfile(null);
      setLoading(false);
      return;
    }

    let active = true;

    void auth
      .getSession()
      .then(({ data }) => {
        if (!active) return;
        setUser(data.session?.user ?? null);
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setUser(null);
        setRemoteProfile(null);
        setLoading(false);
      });

    const {
      data: { subscription },
    } = auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      const nextUser = session?.user ?? null;
      setUser(nextUser);
      if (!nextUser) {
        setRemoteProfile(null);
      }
      setLoading(false);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const userId = user?.id ?? null;

  useEffect(() => {
    if (!userId) {
      setRemoteProfile(null);
      return;
    }

    let active = true;
    setRemoteProfile(null);

    void getMyProfile()
      .then((loaded) => {
        if (active) setRemoteProfile(loaded);
      })
      .catch(() => {
        // Keep the session usable even if profile fetching temporarily fails.
        if (active) setRemoteProfile(null);
      });

    return () => {
      active = false;
    };
  }, [userId]);

  const saveDisplayName = useCallback(
    async (value: string) => {
      const cleanName = value.trim().slice(0, 80);
      if (userId) {
        const updated = await updateMyDisplayName({ data: { displayName: cleanName } });
        setRemoteProfile(updated);
        return;
      }
      window.localStorage.setItem(DISPLAY_NAME_KEY, cleanName);
      setLocalDisplayName(cleanName);
    },
    [userId],
  );

  const signInWithPassword = useCallback(async (email: string, password: string) => {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) throw error;
    setUser(data.user);
  }, []);

  const signInWithGoogle = useCallback(async (redirectPath?: string) => {
    const redirectTo = `${window.location.origin}/auth${redirectPath ? `?redirect=${encodeURIComponent(redirectPath)}` : ""}`;
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo },
    });
    if (error) throw error;
  }, []);

  const signUp = useCallback(async (email: string, password: string, displayName?: string) => {
    const cleanName = displayName?.trim().slice(0, 80) ?? "";
    const credentials = cleanName
      ? { email: email.trim(), password, options: { data: { display_name: cleanName } } }
      : { email: email.trim(), password };
    const { data, error } = await supabase.auth.signUp(credentials);
    if (error) throw error;
    if (data.session?.user) {
      setUser(data.session.user);
      return { needsEmailConfirmation: false };
    }
    return { needsEmailConfirmation: true };
  }, []);

  const signOut = useCallback(async () => {
    try {
      await supabase.auth.signOut();
    } finally {
      setUser(null);
      setRemoteProfile(null);
    }
  }, []);

  const profile: AccountProfile | LocalProfile | null = userId
    ? remoteProfile
    : localDisplayName
      ? { id: "local", displayName: localDisplayName }
      : null;

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        loading,
        saveDisplayName,
        signInWithPassword,
        signInWithGoogle,
        signUp,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useOptionalAuth() {
  return useContext(AuthContext);
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("AuthProvider is required");
  return context;
}
