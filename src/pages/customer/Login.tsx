import { useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { Mail, Lock } from "lucide-react";
import { useAuthStore } from "../../store/authStore";
import { useToastStore } from "../../store/toastStore";
import { useSEO } from "../../lib/useSEO";

export default function Login() {
  useSEO({ title: "Login", index: false });

  const login = useAuthStore((s) => s.login);
  const signInWithGoogle = useAuthStore((s) => s.signInWithGoogle);
  const navigate = useNavigate();
  const location = useLocation();
  const showToast = useToastStore((s) => s.show);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  function GoogleAuthButton({ label }: { label: string }) {
    return (
      <button
        type="button"
        disabled={googleLoading}
        onClick={continueWithGoogle}
        className="mx-auto w-full max-w-[520px] rounded-[9999px] border border-neutral-300 bg-[#f5f5f5] px-4 py-2.5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md disabled:opacity-60"
      >
        <span className="flex items-center justify-center gap-3 text-[15px] font-medium text-neutral-900">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white shadow-sm ring-1 ring-neutral-200">
            <svg viewBox="0 0 48 48" aria-hidden="true" className="h-6 w-6">
              <path fill="#EA4335" d="M24 9.5c3.54 0 6.73 1.22 9.24 3.62l6.85-6.85C35.95 2.93 30.44 0 24 0 14.62 0 6.52 5.38 2.56 13.22l7.98 6.19C12.4 14.59 17.69 9.5 24 9.5Z"/>
              <path fill="#4285F4" d="M46.5 24.55c0-1.7-.15-3.33-.43-4.9H24v9.26h12.7c-.55 2.97-2.22 5.49-4.74 7.18l7.69 5.97C43.75 37.34 46.5 31.55 46.5 24.55Z"/>
              <path fill="#FBBC05" d="M32.96 36.98c-2.08 1.4-4.72 2.22-8.96 2.22-6.31 0-11.6-4.09-13.5-9.58l-7.97 6.18C5.14 42.63 13.95 48 24 48c7.1 0 13.06-2.34 17.4-6.35l-8.44-4.67Z"/>
              <path fill="#34A853" d="M11.5 29.62A14.48 14.48 0 0 1 10.6 24c0-1.65.29-3.25.82-4.76L2.56 13.22A23.97 23.97 0 0 0 0 24c0 3.86.93 7.49 2.56 10.78l7.94-6.16Z"/>
            </svg>
          </span>
          {googleLoading ? "Redirecting..." : label}
        </span>
      </button>
    );
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await login(email, password);
      showToast("Welcome back!", "success");
      const from = (location.state as { from?: string } | null)?.from;
      navigate(from || "/account");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Login failed", "error");
    } finally {
      setSubmitting(false);
    }
  }

  async function continueWithGoogle() {
    setGoogleLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Google sign in failed", "error");
    } finally {
      setGoogleLoading(false);
    }
  }

  return (
    <div className="max-w-md mx-auto px-4 py-16">
      <h1 className="text-display text-3xl text-center">Welcome Back</h1>
      <p className="text-neutral-500 text-sm text-center mt-1">Login to track orders and manage your wishlist</p>

      <div className="mt-6">
        <div className="relative mb-5">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-neutral-200" />
          </div>
          <div className="relative flex justify-center">
            <span className="bg-white px-4 text-xs font-medium uppercase tracking-[0.28em] text-neutral-500">or</span>
          </div>
        </div>
        <p className="mb-3 text-center text-[2rem] font-medium tracking-tight text-neutral-900">Continue with Google</p>
        <GoogleAuthButton label="Sign in with Google" />
      </div>

      <form onSubmit={submit} className="card p-6 mt-6 space-y-4">
        <div>
          <label className="field-label">Email</label>
          <div className="relative">
            <Mail size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
            <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="input input-icon-left" />
          </div>
        </div>
        <div>
          <label className="field-label">Password</label>
          <div className="relative">
            <Lock size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
            <input required type="password" value={password} onChange={(e) => setPassword(e.target.value)} className="input input-icon-left" placeholder="Your password" />
          </div>
          <div className="text-right mt-2">
            <a href="/forgot-password" className="text-sm text-[var(--color-primary)]">Forgot password?</a>
          </div>
        </div>
        <button disabled={submitting} className="btn btn-primary w-full">{submitting ? "Signing in..." : "Login"}</button>
      </form>

      <p className="text-center text-sm mt-5 text-neutral-500">
        New here? <Link to="/register" className="text-[var(--color-primary)] font-medium">Create an account</Link>
      </p>
    </div>
  );
}
