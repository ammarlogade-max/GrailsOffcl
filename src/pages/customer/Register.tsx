import { useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { useAuthStore } from "../../store/authStore";
import { useToastStore } from "../../store/toastStore";
import { useSEO } from "../../lib/useSEO";
import { Mail } from "lucide-react";

export default function Register() {
  useSEO({ title: "Create Your Account", index: false });

  const register = useAuthStore((s) => s.register);
  const verifyEmailOtp = useAuthStore((s) => s.verifyEmailOtp);
  const navigate = useNavigate();
  const location = useLocation();
  const showToast = useToastStore((s) => s.show);
  const [step, setStep] = useState<"form" | "verify">("form");
  const [form, setForm] = useState({ fullName: "", email: "", phone: "", password: "" });
  const [otp, setOtp] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  async function continueWithGoogle() {
    setGoogleLoading(true);
    try {
      const from = (location.state as { from?: string } | null)?.from;
      await useAuthStore.getState().signInWithGoogle(from);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Google sign in failed", "error");
    } finally {
      setGoogleLoading(false);
    }
  }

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

  async function submitForm(e: React.FormEvent) {
    e.preventDefault();
    if (!form.fullName || !form.email || !form.phone || !form.password) {
      showToast("Please fill all fields", "error");
      return;
    }
    setSubmitting(true);
    try {
      await register(form.fullName, form.email, form.phone, form.password);
      setStep("verify");
      showToast("Verification code sent to your email", "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Verification failed", "error");
    } finally {
      setSubmitting(false);
    }
  }

  async function submitOtp(e: React.FormEvent) {
    e.preventDefault();
    if (!otp || otp.length < 6) {
      showToast("Please enter the verification code", "error");
      return;
    }
    setSubmitting(true);
    try {
      await verifyEmailOtp(form.email, otp);
      showToast("Account created successfully", "success");
      const from = (location.state as { from?: string } | null)?.from;
      navigate(from || "/");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Verification failed", "error");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-md mx-auto px-4 py-16">
      <h1 className="text-display text-3xl text-center">Create Account</h1>
      <p className="text-neutral-500 text-sm text-center mt-1">Join Grail's Official for faster checkout & order tracking</p>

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
        <GoogleAuthButton label="Sign up with Google" />
      </div>
      
      {step === "form" ? (
        <form onSubmit={submitForm} className="card p-6 mt-6 space-y-4">
          <div>
            <label className="field-label">Full Name</label>
            <input required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className="input" />
          </div>
          <div>
            <label className="field-label">Email</label>
            <input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="input" />
          </div>
          <div>
            <label className="field-label">Phone Number</label>
            <input required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="input" />
          </div>
          <div>
            <label className="field-label">Password</label>
            <input
              required
              type="password"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              className="input"
              placeholder="Create a password"
            />
          </div>
          <button disabled={submitting} className="btn btn-primary w-full">{submitting ? "Sending verification email..." : "Create Account"}</button>
        </form>
      ) : (
        <div className="card p-6 mt-6 space-y-4">
          <div className="flex justify-center mb-4">
            <div className="p-3 rounded-full bg-blue-100 text-blue-600">
              <Mail size={24} />
            </div>
          </div>
          <p className="text-sm text-center text-neutral-600">Check your email for a verification code. Enter it below to complete your registration.</p>
          <form onSubmit={submitOtp} className="space-y-4">
            <div>
              <label className="field-label">Verification Code</label>
              <input
                required
                type="text"
                placeholder="Enter 6-digit code"
                value={otp}
                onChange={(e) => setOtp(e.target.value.toUpperCase())}
                maxLength={6}
                className="input text-center font-mono text-lg tracking-widest"
              />
            </div>
            <button disabled={submitting || otp.length < 6} className="btn btn-primary w-full">
              {submitting ? "Verifying..." : "Verify & Create Account"}
            </button>
          </form>
          <button onClick={() => setStep("form")} className="btn btn-outline w-full text-sm">
            Edit Email
          </button>
        </div>
      )}
      
      <p className="text-center text-sm mt-5 text-neutral-500">
        Already have an account? <Link to="/login" state={{ from: (location.state as { from?: string } | null)?.from }} className="text-(--color-primary) font-medium">Login</Link>
      </p>
    </div>
  );
}
