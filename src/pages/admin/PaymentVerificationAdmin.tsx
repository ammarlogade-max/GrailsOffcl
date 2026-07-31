import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, XCircle, Loader2, Inbox } from "lucide-react";
import { usePaymentProofsStore } from "../../store/paymentProofsStore";
import { useToastStore } from "../../store/toastStore";
import { formatINR, formatDateTime } from "../../lib/format";

function DifferenceBadge({ expected, claimed }: { expected: number; claimed: number | null }) {
  if (claimed === null) return <span className="text-neutral-400">—</span>;
  const diff = claimed - expected;
  if (diff === 0) return <span className="badge bg-green-100 text-green-700">₹0</span>;
  return <span className="badge bg-amber-100 text-amber-700">{diff > 0 ? "+" : ""}{formatINR(diff)}</span>;
}

export default function PaymentVerificationAdmin() {
  const { proofs, loading, loaded, fetchPending, getSignedUrl, review, subscribeRealtime } = usePaymentProofsStore();
  const showToast = useToastStore((s) => s.show);
  const [signedUrls, setSignedUrls] = useState<Record<string, string>>({});
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [rejectNote, setRejectNote] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => { fetchPending(); }, [fetchPending]);
  useEffect(() => subscribeRealtime(), [subscribeRealtime]);

  useEffect(() => {
    proofs.forEach((p) => {
      if (!signedUrls[p.id]) {
        getSignedUrl(p.storagePath).then((url) => {
          if (url) setSignedUrls((s) => ({ ...s, [p.id]: url }));
        });
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [proofs]);

  async function handleApprove(id: string) {
    setBusy(id);
    try {
      await review(id, true);
      showToast("Payment approved — order confirmed", "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Couldn't approve this payment", "error");
    } finally {
      setBusy(null);
    }
  }

  async function handleReject(id: string) {
    setBusy(id);
    try {
      await review(id, false, rejectNote.trim() || undefined);
      showToast("Payment rejected — customer can submit a new screenshot", "success");
      setRejecting(null);
      setRejectNote("");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Couldn't reject this payment", "error");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-5">
        <h1 className="font-display text-2xl">Payment Verification</h1>
        {proofs.length > 0 && <span className="badge bg-amber-100 text-amber-700">{proofs.length} awaiting review</span>}
      </div>

      {loading && !loaded && (
        <div className="flex items-center gap-2 text-sm text-neutral-400 py-10 justify-center">
          <Loader2 size={16} className="animate-spin" /> Loading...
        </div>
      )}

      {loaded && proofs.length === 0 && (
        <div className="card p-12 text-center text-neutral-500">
          <Inbox size={32} className="mx-auto text-neutral-300 mb-3" />
          <p className="font-medium">All caught up</p>
          <p className="text-sm mt-1">No payment screenshots waiting for review.</p>
        </div>
      )}

      <div className="grid md:grid-cols-2 gap-4">
        {proofs.map((p) => (
          <div key={p.id} className="card p-4">
            <div className="flex justify-between items-start mb-3">
              <div>
                <Link to={`/admin/orders/${p.orderId}`} className="font-semibold text-sm hover:text-[var(--color-primary)]">{p.orderNumber}</Link>
                <p className="text-xs text-neutral-500">{p.customerName}</p>
              </div>
              <span className="text-xs text-neutral-400">{formatDateTime(p.createdAt)}</span>
            </div>

            {signedUrls[p.id] ? (
              <a href={signedUrls[p.id]} target="_blank" rel="noreferrer">
                <img src={signedUrls[p.id]} alt="Payment screenshot" className="w-full max-h-64 object-contain rounded-lg border border-neutral-200 mb-3 bg-neutral-50" />
              </a>
            ) : (
              <div className="w-full h-40 rounded-lg border border-neutral-200 bg-neutral-50 animate-pulse mb-3" />
            )}

            <div className="grid grid-cols-3 gap-2 text-center text-sm mb-3">
              <div><p className="text-xs text-neutral-400">Expected</p><p className="font-medium">{formatINR(p.orderTotal)}</p></div>
              <div><p className="text-xs text-neutral-400">Claimed</p><p className="font-medium">{p.amountClaimed === null ? "—" : formatINR(p.amountClaimed)}</p></div>
              <div><p className="text-xs text-neutral-400">Difference</p><p><DifferenceBadge expected={p.orderTotal} claimed={p.amountClaimed} /></p></div>
            </div>
            {p.upiIdUsed && <p className="text-xs text-neutral-400 mb-3">Paid to: {p.upiIdUsed}</p>}

            {rejecting === p.id ? (
              <div className="space-y-2">
                <textarea
                  value={rejectNote}
                  onChange={(e) => setRejectNote(e.target.value)}
                  placeholder="Reason (shown to the customer)"
                  className="textarea text-sm"
                  rows={2}
                />
                <div className="flex gap-2">
                  <button onClick={() => handleReject(p.id)} disabled={busy === p.id} className="btn btn-sm bg-rose-600 text-white hover:bg-rose-700 flex-1">
                    {busy === p.id ? "Rejecting..." : "Confirm Reject"}
                  </button>
                  <button onClick={() => { setRejecting(null); setRejectNote(""); }} className="btn btn-outline btn-sm">Cancel</button>
                </div>
              </div>
            ) : (
              <div className="flex gap-2">
                <button onClick={() => handleApprove(p.id)} disabled={busy === p.id} className="btn btn-primary btn-sm flex-1">
                  <CheckCircle2 size={14} /> {busy === p.id ? "Approving..." : "Approve"}
                </button>
                <button onClick={() => setRejecting(p.id)} disabled={busy === p.id} className="btn btn-outline btn-sm text-rose-600 border-rose-200 hover:bg-rose-50 flex-1">
                  <XCircle size={14} /> Reject
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
