import { useState } from "react";
import { Mail } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useResendVerification } from "@/lib/useResendVerification";

/**
 * Last step of student sign-up: "check your email". Skippable, because only paying needs a verified
 * address, but it keeps the journey in one flow.
 */
export default function VerifyEmailStep({ onDone }: { onDone: () => void }) {
  const { user, refetch } = useAuth();
  const { resend, sending, sent, cooldown, error } = useResendVerification();
  const [checking, setChecking] = useState(false);
  const [notYet, setNotYet] = useState(false);

  const check = async () => {
    setChecking(true);
    setNotYet(false);
    const fresh = await refetch();
    setChecking(false);
    if (fresh?.emailVerified) onDone();
    else setNotYet(true);
  };

  return (
    <div className="flex flex-col h-[100dvh] w-full overflow-hidden bg-[#F8F6F3] text-[#463C38] font-sans">
      <header className="px-6 py-6 flex items-center justify-end">
        <div className="flex items-center space-x-4">
          <div className="w-[200px] h-1.5 bg-[#E5E0D8] rounded-full overflow-hidden">
            <div className="h-full bg-[#C56A30] rounded-full w-full" />
          </div>
          <span className="text-xs font-bold text-[#8C8279] whitespace-nowrap">4 / 4</span>
        </div>
      </header>

      <div className="flex-1 px-6 pt-6 pb-10 overflow-y-auto hide-scrollbar max-w-md mx-auto w-full">
        <div className="w-16 h-16 rounded-full bg-[#C56A30]/10 text-[#C56A30] flex items-center justify-center mb-6">
          <Mail className="w-8 h-8" />
        </div>
        <h1 className="text-3xl font-extrabold text-[#3D261B] mb-2 tracking-tight">Check your email</h1>
        <p className="text-[#8C8279] mb-8 font-medium">
          We sent a verification link to <span className="font-bold text-[#463C38] break-all">{user?.email}</span>. Open it to confirm your address. You need this before you can pay for a room.
        </p>

        <div className="space-y-3">
          <button
            type="button"
            onClick={check}
            disabled={checking}
            className="w-full h-12 rounded-full bg-[#C56A30] text-white font-bold text-[15px] shadow-md hover:bg-[#B85822] disabled:opacity-60 cursor-pointer"
          >
            {checking ? "Checking…" : "I've verified my email"}
          </button>
          <button
            type="button"
            onClick={resend}
            disabled={sending || cooldown > 0}
            className="w-full h-12 rounded-full border border-[#E5E0D8] bg-white text-[#463C38] font-bold text-[14px] hover:bg-[#F8F6F3] disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
          >
            {sending ? "Sending…" : cooldown > 0 ? `Email sent. Send again in ${cooldown}s` : sent ? "Send it again" : "Resend the email"}
          </button>
        </div>

        {notYet && <p className="text-[13px] font-semibold text-[#8C8279] mt-4">Not verified yet. Open the link in the email, then tap the button again.</p>}
        {error && <p role="alert" className="text-[13px] font-semibold text-red-600 mt-4">{error}</p>}

        <button type="button" onClick={onDone} className="mt-8 w-full text-center text-[13px] font-semibold text-[#8C8279] hover:text-[#463C38] underline underline-offset-4 cursor-pointer">
          Skip for now
        </button>
      </div>
    </div>
  );
}
