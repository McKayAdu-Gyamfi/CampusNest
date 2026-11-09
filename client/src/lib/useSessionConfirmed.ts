import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";

/**
 * True once a user held in memory has been confirmed with the server. Sign-in pages use it
 * so they never bounce someone into the app on a session the server has already dropped.
 */
export function useSessionConfirmed(): boolean {
  const { user, refetch } = useAuth();
  const [confirmed, setConfirmed] = useState(!user?.id);
  useEffect(() => {
    if (confirmed) return;
    let live = true;
    refetch().finally(() => { if (live) setConfirmed(true); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return confirmed;
}
