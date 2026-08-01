import { X } from "lucide-react";
import { type ReactNode, useEffect, useId, useRef } from "react";

export default function Modal({
  open, onClose, title, children, size = "md", hideTitle = false,
}: { open: boolean; onClose: () => void; title: string; children: ReactNode; size?: "sm" | "md" | "lg" | "xl"; hideTitle?: boolean }) {
  const widths = { sm: "max-w-md", md: "max-w-xl", lg: "max-w-3xl", xl: "max-w-5xl" };
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const previouslyFocused = useRef<HTMLElement | null>(null);

  // Move focus into the dialog on open, restore it to whatever triggered
  // the modal on close — screen reader and keyboard users otherwise lose
  // their place entirely.
  useEffect(() => {
    if (!open) return;
    previouslyFocused.current = document.activeElement as HTMLElement;
    closeButtonRef.current?.focus();
    return () => {
      previouslyFocused.current?.focus?.();
    };
  }, [open]);

  // Escape closes; Tab/Shift+Tab stay trapped inside the dialog while open.
  useEffect(() => {
    if (!open) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        onClose();
        return;
      }
      if (e.key !== "Tab" || !dialogRef.current) return;
      const focusable = dialogRef.current.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])'
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[90] flex min-h-screen items-center justify-center px-3 py-4">
      <div className="absolute inset-0 bg-black/65" onClick={onClose} aria-hidden="true" />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`relative ${hideTitle ? "bg-transparent" : "bg-white"} rounded-[24px] shadow-[0_30px_80px_rgba(15,23,42,0.45)] w-full ${widths[size]} max-w-[700px] max-h-[85vh] flex flex-col animate-fade-up overflow-hidden`}
      >
        {!hideTitle && (
          <div className="flex items-center justify-between px-5 py-4 border-b border-neutral-200">
            <h3 id={titleId} className="font-semibold text-neutral-900">{title}</h3>
            <button ref={closeButtonRef} onClick={onClose} aria-label="Close" className="p-1 rounded-full hover:bg-neutral-100 text-neutral-500">
              <X size={18} />
            </button>
          </div>
        )}
        {hideTitle && (
          <button
            ref={closeButtonRef}
            onClick={onClose}
            aria-label="Close"
            className="absolute right-3 top-3 z-10 rounded-full border border-white/20 bg-white/10 p-2 text-white transition hover:border-[#3E87FE] hover:bg-[#3E87FE]/15"
          >
            <X size={18} />
          </button>
        )}
        <div className={`${hideTitle ? "overflow-hidden" : "overflow-y-auto"} ${hideTitle ? "px-0 py-0" : "px-5 py-4"}`}>{children}</div>
      </div>
    </div>
  );
}
