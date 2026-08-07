import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuthStore } from "../../store/authStore";
import { useToastStore } from "../../store/toastStore";
import { useSEO } from "../../lib/useSEO";
import { Mail } from "lucide-react";

export default function Register() {
  useSEO({ title: "Create Your Account", index: false });

  const register = useAuthStore((s) => s.register);
  const verifyEmailOtp = useAuthStore((s) => s.verifyEmailOtp);
  const pendingEmail = useAuthStore((s) => s.pendingEmail);
  const navigate = useNavigate();
  const showToast = useToastStore((s) => s.show);
  const [step, setStep] = useState<"form" | "verify">(pendingEmail ? "verify" : "form");
  const [form, setForm] = useState({ fullName: "", email: pendingEmail || "", phone: "", password: "" });
  const [otp, setOtp] = useState("");
  const [submitting, setSubmitting] = useState(false);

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
      navigate("/");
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
        Already have an account? <Link to="/login" className="text-(--color-primary) font-medium">Login</Link>
      </p>
    </div>
  );
}
