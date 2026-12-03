/**
 * Native share + WhatsApp / tel helpers.
 * All handle missing browser support gracefully.
 */

import { toast } from "sonner";
import type { Farmer } from "@/lib/db/types";
import type { FarmerSummary } from "@/lib/ledger";
import { formatINR, formatDate } from "@/lib/format";

/** Strip anything that isn't a digit; keep last 10 for Indian mobiles. */
export function sanitizePhone(raw?: string): string {
  if (!raw) return "";
  const digits = raw.replace(/\D+/g, "");
  return digits.length > 10 ? digits.slice(-10) : digits;
}

/** Open the native dialer with a validated number. */
export function dialNumber(raw?: string) {
  const num = sanitizePhone(raw);
  if (!num || num.length < 10) {
    toast.error("Phone number missing or invalid");
    return;
  }
  window.location.href = `tel:+91${num}`;
}

/** Build the default dues reminder message in Hindi transliteration. */
export function buildDuesMessage(farmerName: string, dueAmount: number): string {
  if (dueAmount > 0) {
    return (
      `Namaste ${farmerName} ji,\n\n` +
      `Aapke irrigation account me ${formatINR(dueAmount)} baki hain.\n` +
      `Kripya suvidha anusar payment kar dein.\n\n` +
      `— Aadi FarmOS`
    );
  }
  if (dueAmount < 0) {
    return (
      `Namaste ${farmerName} ji,\n\n` +
      `Aapke account me ${formatINR(Math.abs(dueAmount))} advance jama hai.\n\n` +
      `— Aadi FarmOS`
    );
  }
  return `Namaste ${farmerName} ji,\n\nAapka khaata clear hai. Dhanyavaad.\n\n— Aadi FarmOS`;
}

/**
 * Open WhatsApp (personal or Business — user picks in system dialog on Android)
 * with the message pre-filled. Falls back to wa.me web on desktop.
 */
export function openWhatsApp(rawPhone: string | undefined, message: string) {
  const num = sanitizePhone(rawPhone);
  if (!num || num.length < 10) {
    toast.error("Phone number missing or invalid");
    return;
  }
  const text = encodeURIComponent(message);
  // wa.me handles both WhatsApp and WhatsApp Business installations on Android
  // (Android's chooser lets the user pick).
  const url = `https://wa.me/91${num}?text=${text}`;
  try {
    const opened = window.open(url, "_blank", "noopener,noreferrer");
    if (!opened) window.location.href = url;
  } catch {
    toast.error("WhatsApp could not be opened");
  }
}

/** Build a human-readable share payload for a farmer summary. */
export function buildFarmerShareText(
  farmer: Farmer,
  summary: FarmerSummary,
  villageName?: string,
): string {
  const lines: string[] = [];
  lines.push(`👤 ${farmer.name}`);
  if (villageName) lines.push(`🏡 ${villageName}`);
  if (farmer.phone) lines.push(`📞 ${farmer.phone}`);
  lines.push("");
  if (summary.currentDue > 0) {
    lines.push(`💰 Outstanding: ${formatINR(summary.currentDue)}`);
  } else if (summary.currentDue < 0) {
    lines.push(`💰 Advance: ${formatINR(Math.abs(summary.currentDue))}`);
  } else {
    lines.push(`💰 Balance: ₹0 (clear)`);
  }
  lines.push(`💧 Irrigations: ${summary.totalIrrigations}`);
  if (summary.lastIrrigationAt) {
    lines.push(`🗓️ Last irrigation: ${formatDate(summary.lastIrrigationAt)}`);
  }
  lines.push("");
  lines.push("— Shared from Aadi FarmOS");
  return lines.join("\n");
}

/** Native Web Share with clipboard fallback. */
export async function shareText(title: string, text: string) {
  const nav = navigator as Navigator & {
    share?: (data: { title?: string; text?: string }) => Promise<void>;
  };
  if (nav.share) {
    try {
      await nav.share({ title, text });
      return;
    } catch (err) {
      // User cancelled — no toast.
      if ((err as { name?: string })?.name === "AbortError") return;
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    toast.success("Copied to clipboard");
  } catch {
    toast.error("Sharing not supported on this device");
  }
}

export function buildMilkSummaryShareText(opts: {
  title: string;
  totalLitresIn: number;
  totalAmountIn: number;
  totalLitresOut: number;
  totalAmountOut: number;
  totalPaidToParty: number;
  totalReceivedFromParty: number;
  balance: number;
}): string {
  const clean = Math.round(opts.balance * 100) / 100;
  const statusLine =
    clean > 0
      ? `💰 Party se lena hai: ${formatINR(clean)}`
      : clean < 0
        ? `💰 Party ko dena hai: ${formatINR(Math.abs(clean))}`
        : `💰 Hisab clear hai: ₹0`;

  return [
    `🥛 Doodh Hisab — ${opts.title}`,
    "",
    `📥 Milk IN (liya): ${Number(opts.totalLitresIn.toFixed(2))} L · ${formatINR(opts.totalAmountIn)}`,
    `📤 Milk OUT (diya): ${Number(opts.totalLitresOut.toFixed(2))} L · ${formatINR(opts.totalAmountOut)}`,
    `💸 Paid to party: ${formatINR(opts.totalPaidToParty)}`,
    `💵 Received from party: ${formatINR(opts.totalReceivedFromParty)}`,
    statusLine,
    "",
    "— Aadi FarmOS",
  ].join("\n");
}

export function shareOnWhatsAppText(message: string): void {
  const url = `https://wa.me/?text=${encodeURIComponent(message)}`;
  try {
    const opened = window.open(url, "_blank", "noopener,noreferrer");
    if (!opened) window.location.href = url;
  } catch {
    toast.error("WhatsApp could not be opened");
  }
}

export function buildBaakiMazdooriShareText(opts: {
  rows: {
    name: string;
    totalEarned: number;
    totalAdvances: number;
    totalPayments: number;
    balance: number;
  }[];
  totalOwed: number;
}): string {
  if (opts.rows.length === 0) {
    return [
      "👷 Baaki Mazdoori Hisab",
      "",
      "Sabhi majdooron ka hisab clear hai (₹0).",
      "",
      "— Aadi FarmOS",
    ].join("\n");
  }
  const lines = [
    "👷 Baaki Mazdoori List",
    "",
    ...opts.rows.map((r, i) => {
      const paid = Math.round((r.totalAdvances + r.totalPayments) * 100) / 100;
      return `${i + 1}. ${r.name}: ${formatINR(r.balance)} dena hai (Kamai ${formatINR(r.totalEarned)} · Peshgi/Pay ${formatINR(paid)})`;
    }),
    "",
    `💰 Kul Baaki Mazdoori: ${formatINR(opts.totalOwed)}`,
    "",
    "— Aadi FarmOS",
  ];
  return lines.join("\n");
}
