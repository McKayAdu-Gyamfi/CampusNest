import { useEffect } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CheckCircle2, XCircle } from "lucide-react";
import Logo from "@/components/Logo";
import VerifyEmailBanner from "@/components/VerifyEmailBanner";
import { useAuth } from "@/contexts/AuthContext";
import { landingFor, ROUTES } from "@/lib/routes";

/**
 * Where the emailed verification link lands. The server has already checked the link and
 * redirects here: with `?error=...` when it was invalid or expired, without when it worked.
 */
export default function VerifyEmail() {
  const [params] = useSearchParams();
  const failed = params.has("error");
  const { user, refetch } = useAuth();

  // Pick up the newly verified address if this browser is signed in.
  useEffect(() => {
    if (!failed) void refetch();
  }, [failed, refetch]);

  const home = user ? landingFor(user.role) : ROUTES.student.login;

  return (
    <main className="min-h-[100dvh] bg-[#F8F6F3] flex items-center justify-center p-6 font-sans text-[#463C38]">
      <div className="w-full max-w-[420px]">
        <div className="flex justify-center mb-8">
          <Logo iconClassName="h-12 w-auto" textClassName="text-2xl font-bold tracking-tight text-[#3D261B]" />
        </div>
        <div className="bg-white border border-[#E5E0D8] rounded-3xl p-8 shadow-sm text-center">
          {failed ? (
            <>
              <XCircle className="w-12 h-12 text-red-500 mx-auto mb-4" />
              <h1 className="text-2xl font-extrabold text-[#3D261B] mb-2">This link doesn't work</h1>
              <p className="text-[#8C8279] font-medium mb-6">It may have expired (links last 24 hours) or already been replaced by a newer one.</p>
              {user ? (
                <VerifyEmailBanner className="text-left" />
              ) : (
                <Link to={ROUTES.student.login} className="inline-flex h-11 items-center px-6 rounded-full bg-[#C56A30] text-white font-bold text-[14px] hover:bg-[#B85822]">
                  Sign in to get a new link
                </Link>
              )}
            </>
          ) : (
            <>
              <CheckCircle2 className="w-12 h-12 text-green-600 mx-auto mb-4" />
              <h1 className="text-2xl font-extrabold text-[#3D261B] mb-2">Email verified</h1>
              <p className="text-[#8C8279] font-medium mb-6">You're all set. You can book and pay for a room now.</p>
              <Link to={home} className="inline-flex h-11 items-center px-6 rounded-full bg-[#C56A30] text-white font-bold text-[14px] hover:bg-[#B85822]">
                {user ? "Continue" : "Sign in"}
              </Link>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
