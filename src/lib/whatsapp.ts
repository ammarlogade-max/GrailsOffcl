export function normalizeWhatsAppNumber(rawNumber: string): string | null {
  if (!rawNumber) return null;
  let digits = rawNumber.replace(/\D/g, "");
  if (digits.length === 0) return null;

  if (digits.length === 11 && digits.startsWith("0")) {
    digits = digits.slice(1);
  }

  if (digits.length === 10) {
    // Assume an Indian local number if the admin entered a 10-digit mobile number.
    digits = `91${digits}`;
  }

  if (digits.length < 11) return null;

  return digits;
}

export function createWhatsAppUrl(rawNumber: string, text?: string): string | null {
  const number = normalizeWhatsAppNumber(rawNumber);
  if (!number) return null;

  const query = text ? `?text=${encodeURIComponent(text)}` : "";
  return `https://api.whatsapp.com/send?phone=${number}${query}`;
}
