import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useToastStore } from "../../store/toastStore";
import { supabase } from "../../lib/supabase";
import { useSEO } from "../../lib/useSEO";

export default function ForgotPassword() {
  useSEO({ title: "Reset Password", index: false });
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const showToast = useToastStore((s) => s.show);
  const navigate = useNavigate();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!email) return showToast("Enter your email", "error");
    setLoading(true);
    try {
      const site = (import.meta as any).env?.VITE_SITE_URL || window.location.origin;
      const redirectTo = `${site.replace(/\/$/, "")}/reset-password`;

      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
      if (error) throw error;
      showToast("Password reset email sent. Check your inbox.", "success");
      navigate("/login");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not send reset email", "error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-md mx-auto px-4 py-16">
      <h1 className="text-display text-3xl text-center">Reset Password</h1>
      <p className="text-neutral-500 text-sm text-center mt-1">Enter the email for your account and we'll send a link to reset your password.</p>
      <form onSubmit={submit} className="card p-6 mt-6 space-y-4">
        <div>
          <label className="field-label">Email</label>
          <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="input" />
        </div>
        <button disabled={loading} className="btn btn-primary w-full">{loading ? "Sending..." : "Send reset email"}</button>
      </form>
    </div>
  );
}
