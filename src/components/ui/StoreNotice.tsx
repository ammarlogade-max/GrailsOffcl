import { useEffect, useState } from "react";
import { Lock, ShieldCheck } from "lucide-react";
import Modal from "./Modal";

export default function StoreNotice() {
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setOpen(true);
      setLoaded(true);
    }, 350);

    return () => window.clearTimeout(timer);
  }, []);

  const close = () => {
    setOpen(false);
  };

  if (!loaded) return null;

  return (
    <Modal open={open} onClose={close} title="STORE NOTICE" size="md" hideTitle>
      <div className="relative mx-auto w-full max-w-[700px] overflow-hidden rounded-[24px] border border-[#3E87FE]/30 bg-[#0B0B0B] shadow-[0_0_60px_rgba(62,135,254,0.23)] max-h-[85vh]">
        <div
          className="absolute inset-0 bg-cover bg-center opacity-20"
          style={{ backgroundImage: "url('/image.png')" }}
        />
        <div className="absolute inset-0 bg-black/94" />
        <div className="absolute inset-0 pointer-events-none bg-[radial-gradient(circle_at_center,rgba(255,255,255,0.02),transparent_35%),radial-gradient(circle_at_top,rgba(62,135,254,0.06),transparent_25%)]" />

        <div className="relative px-4 py-5 sm:px-6 sm:py-7">
          <div className="flex justify-center">
            <div className="flex h-20 w-20 items-center justify-center rounded-full border border-[#3E87FE]/40 bg-white/5 text-[#3E87FE] shadow-[0_0_25px_rgba(62,135,254,0.18)]">
              <ShieldCheck size={28} />
            </div>
          </div>

          <div className="mt-4 text-center">
            <p className="text-[11px] tracking-[0.38em] text-[#3E87FE] opacity-80">STORE NOTICE</p>
          </div>

          <div className="mt-4 text-center">
            <p className="mx-auto max-w-xl text-sm leading-7 text-white sm:text-base">
              To confirm your order, a small advance of <span className="font-semibold text-[#3E87FE]">₹200</span> is required. This ensures we reserve your pair exclusively for you.
            </p>
          </div>

          <div className="mt-6 rounded-[24px] border border-[#3E87FE]/20 bg-white/5 px-4 py-3 text-center shadow-[inset_0_0_0_1px_rgba(255,255,255,0.04)] sm:px-5">
            <div className="flex items-center justify-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#3E87FE]/10 text-[#3E87FE] shadow-[0_0_25px_rgba(62,135,254,0.12)]">
                <ShieldCheck size={16} />
              </div>
              <div>
                <p className="text-lg font-bold text-[#3E87FE] sm:text-xl">Premium Quality Sneakers</p>
                <p className="mt-1 text-sm leading-6 text-slate-300">Carefully selected for quality, comfort, and value.</p>
              </div>
            </div>
          </div>

          <div className="mt-5 flex items-center justify-center gap-3 text-white/50">
            <div className="h-px w-20 bg-[#3E87FE]/30" />
            <div className="rounded-full border border-[#3E87FE]/30 bg-[#3E87FE]/10 p-3 text-[#3E87FE]">
              <svg width="18" height="12" viewBox="0 0 18 12" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M1.5 6H16.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                <path d="M9 1.5L13.5 6L9 10.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
            <div className="h-px w-20 bg-[#3E87FE]/30" />
          </div>

          <div className="mt-5 text-center">
            <p className="text-sm leading-6 text-slate-300 sm:text-base">
              Once your payment is confirmed, our team will process your order immediately.
            </p>
          </div>

          <div className="mt-6 flex justify-center">
            <div className="inline-flex items-center gap-3 rounded-full border border-[#3E87FE]/30 bg-[#3E87FE]/10 px-5 py-2.5 text-[#3E87FE] shadow-[0_0_30px_rgba(62,135,254,0.08)]">
              <Lock size={16} />
              <span className="text-xs font-semibold tracking-[0.28em] uppercase">GRAILS OFFICIAL</span>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
}
