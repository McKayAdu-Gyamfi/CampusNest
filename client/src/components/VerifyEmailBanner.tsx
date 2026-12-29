import { useState } from "react";
import { MailWarning } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useResendVerification } from "@/lib/useResendVerification";

/**
 * Asks a student to confirm their email address, which they need before they can pay or book.
 * Renders nothing for anyone else, or once the address is verified.
 */
export default function VerifyEmailBanner({ className = "" }: { className?: string }) {
  const { user, refetch } = useAuth();
  const { resend, sending, sent, cooldown, error } = useResendVerification();
  const [checking, setChecking] = useState(false);
  const [stillUnverified, setStillUnverified] = useState(false);

  if (!user || user.role !== "student" || user.emailVerified) return null;

  const check = async () => {
    setChecking(true);
    setStillUnverified(false);
    const fresh = await refetch();
    setChecking(false);
    if (fresh && !fresh.emailVerified) setStillUnverified(true);
  };

  return (
    <div role="status" className={`rounded-2xl border border-amber-300/60 bg-amber-50 text-amber-900 p-4 shadow-sm ${className}`}>
      <div className="flex items-start gap-3">
        <MailWarning className="w-5 h-5 mt-0.5 shrink-0 text-amber-600" />
        <div className="flex-1 min-w-0">
          <p className="text-[14px] font-extrabold">Verify your email to book a room</p>
          <p className="text-[12px] font-medium mt-0.5">
            We sent a link to <span className="font-bold break-all">{user.email}</span>. Open it, then come back here. You can browse and save hostels in the meantime.
          </p>
          <div className="flex flex-wrap items-center gap-2 mt-3">
            <button
              type="button"
              onClick={resend}
              disabled={sending || cooldown > 0}
              className="h-9 px-4 rounded-full bg-amber-600 text-white text-[12px] font-bold hover:bg-amber-700 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
            >
              {sending ? "Sending…" : cooldown > 0 ? `Sent. Send again in ${cooldown}s` : sent ? "Send again" : "Resend the email"}
            </button>
            <button
              type="button"
              onClick={check}
              disabled={checking}
              className="h-9 px-4 rounded-full border border-amber-400 text-amber-900 text-[12px] font-bold hover:bg-amber-100 disabled:opacity-60 cursor-pointer"
            >
              {checking ? "Checking…" : "I've verified it"}
            </button>
          </div>
          {stillUnverified && <p className="text-[12px] font-semibold mt-2">Not verified yet. Open the link in the email, then tap the button again.</p>}
          {error && <p role="alert" className="text-[12px] font-semibold text-red-700 mt-2">{error}</p>}
        </div>
      </div>
    </div>
  );
}
