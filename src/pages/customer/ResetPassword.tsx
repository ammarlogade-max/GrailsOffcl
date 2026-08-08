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
      const all = { ...params, ...hashParams } as Record<string, string>;

      // If no token or access_token present, show helpful UI
      if (!all.access_token && !(all.token && all.email)) {
        setNoToken(true);
        return;
      }

      // If the link contains access_token + refresh_token, set session directly
      if (all.access_token) {
        try {
          await supabase.auth.setSession({ access_token: all.access_token, refresh_token: all.refresh_token });
          setReady(true);
          return;
        } catch (err) {
          console.error(err);
          showToast("Could not set session from link. Request a new reset email.", "error");
          setNoToken(true);
          return;
        }
      }

      // If token param present, try to verify recovery token (requires email)
      if (all.token && all.email) {
        try {
          const { data, error } = await supabase.auth.verifyOtp({ email: all.email, token: all.token, type: "recovery" });
          if (error) throw error;
          if (data?.session) {
            await supabase.auth.setSession(data.session);
            setReady(true);
            return;
          }
        } catch (err) {
          console.error(err);
          showToast("Could not validate reset token. Request a new reset email.", "error");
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
          <p className="text-neutral-500 text-sm text-center mt-4">No valid reset token found in the URL.</p>
          <div className="mt-6 text-center">
            <a href="/forgot-password" className="btn btn-link">Request a new reset email</a>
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
