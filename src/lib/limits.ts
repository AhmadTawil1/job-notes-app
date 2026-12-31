/**
 * First line of protection against abuse. It counts in memory, so every running server counts
 * alone. The hard stop is the spending limit on the Gemini key and the firewall rule on Vercel.
 */
const HOUR = 3_600_000;
const visits = new Map<string, number[]>();
let day = "";
let total = 0;

const setting = (value: string | undefined, fallback: number) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

export function allow(ip: string, now = Date.now()): boolean {
  const perIp = setting(process.env.NOTES_PER_IP_PER_HOUR, 12);
  const perDay = setting(process.env.NOTES_PER_DAY, 300);
  const today = new Date(now).toISOString().slice(0, 10);
  if (today !== day) {
    day = today;
    total = 0;
    visits.clear();
  }
  const recent = (visits.get(ip) ?? []).filter((t) => now - t < HOUR);
  if (total >= perDay || recent.length >= perIp) return false;
  recent.push(now);
  visits.set(ip, recent);
  total += 1;
  return true;
}
