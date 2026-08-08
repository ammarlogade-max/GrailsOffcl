import { useEffect, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { supabase } from "../../lib/supabase";
import { useToastStore } from "../../store/toastStore";

export default function AuthCallback() {
  const navigate = useNavigate();
  const location = useLocation();
  const showToast = useToastStore((s) => s.show);
  const [message, setMessage] = useState("Finishing sign in...");

  useEffect(() => {
    async function completeAuth() {
      try {
        const params = new URLSearchParams(location.search);
        const hash = new URLSearchParams(location.hash.replace(/^#/, ""));
        const code = params.get("code") || hash.get("code");
        const accessToken = params.get("access_token") || hash.get("access_token");
        const refreshToken = params.get("refresh_token") || hash.get("refresh_token");

        if (params.get("error") || hash.get("error")) {
          const rawError = params.get("error_description") || hash.get("error_description") || "Google sign in failed.";
          throw new Error(decodeURIComponent(rawError.replace(/\+/g, " ")));
        }

        if (code) {
          const { error } = await supabase.auth.exchangeCodeForSession(code);
          if (error) throw error;
        } else if (accessToken && refreshToken) {
          const { error } = await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });
          if (error) throw error;
        } else {
          const { data, error: sessionError } = await supabase.auth.getSession();
          if (sessionError) throw sessionError;
          if (!data.session) {
            throw new Error("Authentication session was not returned by Supabase.");
          }
        }

        const { data, error: sessionError } = await supabase.auth.getSession();
        if (sessionError) throw sessionError;

        if (data.session) {
          setMessage("Signed in successfully. Redirecting...");
          showToast("Welcome!", "success");
          const from = params.get("from") || hash.get("from");
          navigate(from || "/", { replace: true });
          return;
        }

        setMessage("Waiting for your session to finish syncing...");
        const timeout = window.setTimeout(() => {
          navigate("/login", { replace: true });
        }, 2000);
        return () => window.clearTimeout(timeout);
      } catch (err) {
        const messageText = err instanceof Error ? err.message : "Google sign in failed.";
        setMessage(messageText);
        showToast(messageText, "error");
        window.setTimeout(() => navigate("/login", { replace: true }), 2000);
      }
    }

    void completeAuth();
  }, [location.hash, location.search, navigate, showToast]);

  return (
    <div className="max-w-md mx-auto px-4 py-16 text-center">
      <div className="card p-8">
        <p className="text-xs uppercase tracking-[0.2em] text-neutral-400">Authentication</p>
        <h1 className="text-display text-3xl mt-3">One moment</h1>
        <p className="mt-4 text-neutral-600">{message}</p>
      </div>
    </div>
  );
}
