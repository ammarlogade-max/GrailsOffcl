import { Lock } from "lucide-react";

export default function AdvancePaymentNotice() {
  return (
    <section className="mt-8 rounded-[20px] border border-white/15 bg-white/10 p-4 shadow-[0_20px_50px_rgba(15,23,42,0.12)] backdrop-blur-xl sm:p-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-3xl bg-[#3E87FE]/10 text-[#3E87FE] shadow-[0_12px_35px_rgba(62,135,254,0.15)]">
          <Lock size={20} />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold text-slate-900 sm:text-lg">
            🔒 Reserve Your Pair with a <span className="text-[#3E87FE]">₹200</span> Advance (COD)
          </h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            A <span className="font-semibold text-[#3E87FE]">₹200</span> advance confirms your order and reserves your pair. The remaining amount can be paid at the time of delivery.
          </p>
        </div>
      </div>
    </section>
  );
}
