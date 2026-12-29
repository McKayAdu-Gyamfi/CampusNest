import { useEffect, useState } from "react";
import { resendVerification } from "@/lib/auth";
import { ApiError } from "@/lib/apiClient";

const COOLDOWN_SECONDS = 60;

/**
 * "Send me the verification email again", with a short wait between sends (the server also limits
 * how many a person can ask for).
 */
export function useResendVerification() {
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const resend = async () => {
    if (sending || cooldown > 0) return;
    setSending(true);
    setError(null);
    try {
      await resendVerification();
      setSent(true);
      setCooldown(COOLDOWN_SECONDS);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't send the email. Please try again.");
    } finally {
      setSending(false);
    }
  };

  return { resend, sending, sent, cooldown, error };
}
