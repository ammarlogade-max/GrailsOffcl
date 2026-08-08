import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "../../lib/supabase";
import { useToastStore } from "../../store/toastStore";
import { useSEO } from "../../lib/useSEO";

function parseHashParams() {
  if (!window.location.hash) return {} as Record<string, string>;
  const hash = window.location.hash.replace(/^#/, "?");
  return Object.fromEntries(new URLSearchParams(hash));
}

export default function ResetPassword() {
  useSEO({ title: "Choose New Password", index: false });
  const [newPassword, setNewPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [ready, setReady] = useState(false);
  const [noToken, setNoToken] = useState(false);
  const [hasHash, setHasHash] = useState(false);
  const [hasSearch, setHasSearch] = useState(false);
  const [locationHref, setLocationHref] = useState("");
  const [parsedParams, setParsedParams] = useState<Record<string, string> | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const showToast = useToastStore((s) => s.show);
  const navigate = useNavigate();

  useEffect(() => {
    async function init() {
      const { data: currentSession } = await supabase.auth.getSession();
      if (currentSession?.session) {
        setReady(true);
        return;
      }

      const params = Object.fromEntries(new URLSearchParams(window.location.search));
      const hashParams = parseHashParams();
      setLocationHref(window.location.href);
      setHasSearch(Boolean(window.location.search));
      setHasHash(Boolean(window.location.hash));
      setParsedParams({ ...params, ...hashParams });
      const all = { ...params, ...hashParams } as Record<string, string>;

      if (all.error || all.error_description) {
        setErrorMessage(all.error_description ? decodeURIComponent(all.error_description.replace(/\+/g, " ")) : "The reset link is invalid or expired.");
        setNoToken(true);
        return;
      }

      // If no token or access_token present, show helpful UI
      if (!all.access_token && !(all.token && all.email)) {
        setNoToken(true);
        return;
      }

      // If the link contains access_token + refresh_token, set session directly
      if (all.access_token) {
        try {
          const { data, error } = await supabase.auth.setSession({
            access_token: all.access_token,
            refresh_token: all.refresh_token || "",
          });
          if (error) throw error;
          if (!data?.session) {
            throw new Error("Session could not be established from access token.");
          }

          const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
          if (sessionError || !sessionData?.session) {
            throw new Error("Auth session missing after setting session.");
          }
          setReady(true);
          return;
        } catch (err) {
          console.error(err);
          showToast("Could not set session from link. Request a new reset email.", "error");
          setErrorMessage("Could not set session from link. Request a new reset email.");
          setNoToken(true);
          return;
        }
      }

      // If token param present, try to verify recovery token (requires email)
      if (all.token && all.email) {
        try {
          const { data, error } = await supabase.auth.verifyOtp({ email: all.email, token: all.token, type: "recovery" });
          if (error) throw error;

          const recoveredSession = data?.session;
          if (!recoveredSession) {
            throw new Error("Recovery token did not return a valid session.");
          }

          const { data: setData, error: setError } = await supabase.auth.setSession({
            access_token: recoveredSession.access_token,
            refresh_token: recoveredSession.refresh_token,
          });
          if (setError) throw setError;
          if (!setData?.session) {
            throw new Error("Session could not be established from recovery token.");
          }

          const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
          if (sessionError || !sessionData?.session) {
            throw new Error("Auth session missing after verifying reset token.");
          }

          setReady(true);
          return;
        } catch (err) {
          console.error(err);
          const message = err instanceof Error ? err.message : "Could not validate reset token. Request a new reset email.";
          showToast(message, "error");
          setErrorMessage(message);
          setNoToken(true);
          return;
        }
      }
    }
    void init();
  }, [showToast]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!newPassword || newPassword.length < 6) return showToast("Choose a stronger password", "error");
    setLoading(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      showToast("Password updated. You can now sign in.", "success");
      navigate("/login");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not update password", "error");
    } finally {
      setLoading(false);
    }
  }

  if (!ready) {
    if (noToken) {
      return (
        <div className="max-w-md mx-auto px-4 py-16">
          <h1 className="text-display text-3xl text-center">Reset Password</h1>
          <p className="text-neutral-500 text-sm text-center mt-4">{errorMessage ?? "No valid reset token found in the URL."}</p>
          <div className="mt-6 text-center">
            <a href="/forgot-password" className="btn btn-link">Request a new reset email</a>
          </div>
          <div className="mt-8 bg-neutral-100 p-4 rounded border border-neutral-200 text-xs text-neutral-600">
            <p><strong>Debug info</strong></p>
            <p>Location href: {locationHref || "(not set)"}</p>
            <p>Location search: {hasSearch ? "present" : "absent"}</p>
            <p>Location hash: {hasHash ? "present" : "absent"}</p>
            <p>Parsed URL params: {parsedParams ? JSON.stringify(parsedParams) : "none"}</p>
          </div>
        </div>
      );
    }

    return (
      <div className="max-w-md mx-auto px-4 py-16">
        <h1 className="text-display text-3xl text-center">Reset Password</h1>
        <p className="text-neutral-500 text-sm text-center mt-4">Validating link...</p>
      </div>
    );
  }

  return (
    <div className="max-w-md mx-auto px-4 py-16">
      <h1 className="text-display text-3xl text-center">Choose a new password</h1>
      <form onSubmit={submit} className="card p-6 mt-6 space-y-4">
        <div>
          <label className="field-label">New Password</label>
          <input required type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="input" />
        </div>
        <button disabled={loading} className="btn btn-primary w-full">{loading ? "Updating..." : "Set new password"}</button>
      </form>
    </div>
  );
}
