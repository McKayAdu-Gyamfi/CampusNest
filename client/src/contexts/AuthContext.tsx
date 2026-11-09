import { createContext, useContext, useEffect, useState, useCallback, useRef, type ReactNode } from "react";
import { getMe, signOutApi, type BackendUser } from "@/lib/auth";
import { ApiError, UNAUTHORIZED_EVENT } from "@/lib/apiClient";
import { useToast } from "@/components/ui/toaster";

export type FrontendRole = "student" | "manager" | "admin";

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: FrontendRole;
  profileComplete: boolean;
  studentId?: string;
  course?: string;
  emailVerified: boolean;
  /** Full backend record (absent on the optimistic cached user). */
  details?: BackendUser;
}

const ROLE_CACHE_KEY = "cached_user_type";

// Backend's user_type vocabulary (STUDENT/HOSTEL_MANAGER/ADMIN) is uppercase
// and backend-flavored; every existing consumer downstream (RoleProtectedRoute,
// every allow={[...]} in App.tsx) already uses the lowercase student/manager/
// admin convention. Normalize once, here, rather than touching every call site.
function toFrontendRole(userType: BackendUser["user_type"]): FrontendRole {
  if (userType === "HOSTEL_MANAGER") return "manager";
  if (userType === "ADMIN") return "admin";
  return "student";
}

function toAuthUser(backendUser: BackendUser): AuthUser {
  return {
    id: backendUser.id,
    email: backendUser.email,
    name: backendUser.name,
    role: toFrontendRole(backendUser.user_type),
    profileComplete: backendUser.profile_complete,
    studentId: backendUser.student_id,
    course: backendUser.course,
    emailVerified: !!backendUser.emailVerified,
    details: backendUser,
  };
}

interface AuthContextValue {
  user: AuthUser | null;
  isLoading: boolean;
  signOut: () => Promise<void>;
  refetch: () => Promise<AuthUser | null>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const cachedRole = localStorage.getItem(ROLE_CACHE_KEY) as FrontendRole | null;

  // Optimistic cache: if we have a cached role, show it immediately (no
  // spinner on repeat visits) and correct it in the background below. If
  // there's no cache at all (first-ever visit), there's nothing to show
  // optimistically, so isLoading starts true.
  const [user, setUser] = useState<AuthUser | null>(
    cachedRole ? { id: "", email: "", name: "", role: cachedRole, profileComplete: false, emailVerified: false } : null
  );
  const [isLoading, setIsLoading] = useState(!cachedRole);

  // Guards against a slow, superseded getMe() response overwriting state
  // set by a newer call (e.g. the initial mount fetch resolving after a
  // post-login refetch() already confirmed the session).
  const requestSeqRef = useRef(0);

  const refetch = useCallback(async (): Promise<AuthUser | null> => {
    const seq = ++requestSeqRef.current;
    try {
      const backendUser = await getMe();
      if (seq !== requestSeqRef.current) return null; // superseded — ignore this stale result
      const authUser = toAuthUser(backendUser);
      setUser(authUser);
      localStorage.setItem(ROLE_CACHE_KEY, authUser.role);
      return authUser;
    } catch (err) {
      if (seq !== requestSeqRef.current) return null; // superseded — ignore this stale result
      // 401 (no session / expired) or any other failure: there is no
      // confirmed session, so don't leave a stale cached role around —
      // every real backend endpoint would reject this session anyway.
      setUser(null);
      localStorage.removeItem(ROLE_CACHE_KEY);
      if (!(err instanceof ApiError)) {
        // Network-level failure (backend unreachable) — surface in the
        // console for debugging; the UI still degrades to "logged out"
        // rather than hanging or throwing.
        console.error("[AuthProvider] Could not reach the backend:", err);
      }
      return null;
    } finally {
      if (seq === requestSeqRef.current) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refetch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The server said our session is no longer valid (expired, signed out elsewhere,
  // account suspended, ...): forget the user so protected pages send them to sign in
  // instead of showing "Unauthorized" while the app still believes they're signed in.
  const { toast } = useToast();
  const toastRef = useRef(toast);
  toastRef.current = toast;
  const hadUserRef = useRef(false);
  hadUserRef.current = !!user?.id;
  useEffect(() => {
    const onUnauthorized = () => {
      if (!hadUserRef.current) return;
      hadUserRef.current = false;
      setUser(null);
      localStorage.removeItem(ROLE_CACHE_KEY);
      toastRef.current("Your session has ended. Please sign in again.", "info");
    };
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
  }, []);

  const signOut = useCallback(async () => {
    try {
      await signOutApi();
    } catch (err) {
      // Even if the network call fails, still clear local state below —
      // the user clicked "log out" and expects to be logged out locally
      // regardless of whether the server round-trip succeeded.
      console.error("[AuthProvider] signOutApi failed:", err);
    }
    setUser(null);
    localStorage.removeItem(ROLE_CACHE_KEY);
    // Clear legacy mock-profile keys too, so a shared browser doesn't show
    // the previous user's name/email/phone/avatar to whoever signs in next.
    localStorage.removeItem("userAvatar");
    localStorage.removeItem("userName");
    localStorage.removeItem("userEmail");
    localStorage.removeItem("userPhone");
    localStorage.removeItem("userUniversity");
    localStorage.removeItem("userLevel");
    localStorage.removeItem("userBio");
    localStorage.removeItem("userProgram");
  }, []);

  return (
    <AuthContext.Provider value={{ user, isLoading, signOut, refetch }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
