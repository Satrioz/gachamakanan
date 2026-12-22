// Parser sederhana untuk tag `opening_hours` OpenStreetMap.
// Mendukung pola umum: "24/7", "Mo-Fr 08:00-17:00; Sa 09:00-13:00",
// "Mo-Su 10:00-14:00,17:00-22:00", "Su off", dan jam lewat tengah malam ("16:00-01:00").
// Pola lain (bulan, hari libur, "sunrise") mengembalikan null; UI lalu menampilkan teks aslinya.

import { raw, t } from "./i18n.js";

const DAY_INDEX = { Su: 0, Mo: 1, Tu: 2, We: 3, Th: 4, Fr: 5, Sa: 6 };
const MINUTES_PER_DAY = 1440;
const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];

const RULE_PATTERN = /^((?:[A-Z][a-z](?:-[A-Z][a-z])?)(?:\s*,\s*(?:[A-Z][a-z](?:-[A-Z][a-z])?))*)?\s*(.*)$/;
const RANGE_PATTERN = /^(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})\+?$/;

/**
 * @returns {{always: true} | {days: Array<Array<[number, number]> | null>} | null}
 *   `days[i]` berisi rentang menit [buka, tutup] untuk hari ke-i (0 = Minggu).
 */
export function parseOpeningHours(text) {
  if (!text) return null;
  const source = text.trim();
  if (source === "24/7") return { always: true };

  const days = new Array(7).fill(null);
  for (const rawRule of source.split(";")) {
    const rule = rawRule.trim();
    if (!rule) continue;

    const match = rule.match(RULE_PATTERN);
    if (!match) return null;

    const targets = match[1] ? parseDaySpec(match[1]) : ALL_DAYS;
    if (targets === null) return null;
    if (targets.length === 0) continue; // hanya "PH", abaikan

    const ranges = parseTimeSpec(match[2].trim());
    if (ranges === null) return null;

    // Sesuai semantik OSM: aturan yang lebih belakang menimpa yang lebih depan.
    for (const day of targets) days[day] = ranges;
  }
  return { days };
}

function parseDaySpec(spec) {
  const targets = [];
  for (const rawPart of spec.split(",")) {
    const part = rawPart.trim();
    if (part === "PH") continue;
    const [from, to = from] = part.split("-");
    if (!(from in DAY_INDEX) || !(to in DAY_INDEX)) return null;
    let day = DAY_INDEX[from];
    for (let guard = 0; guard < 7; guard++) {
      targets.push(day);
      if (day === DAY_INDEX[to]) break;
      day = (day + 1) % 7;
    }
  }
  return targets;
}

function parseTimeSpec(spec) {
  if (/^(off|closed)$/i.test(spec)) return [];
  if (spec === "24/7" || spec === "00:00-24:00") return [[0, MINUTES_PER_DAY]];

  const ranges = [];
  for (const segment of spec.split(",")) {
    const m = segment.trim().match(RANGE_PATTERN);
    if (!m) return null;
    const open = Number(m[1]) * 60 + Number(m[2]);
    let close = Number(m[3]) * 60 + Number(m[4]);
    if (close <= open) close += MINUTES_PER_DAY; // lewat tengah malam
    ranges.push([open, close]);
  }
  return ranges;
}

function formatClock(minutes) {
  const m = minutes % MINUTES_PER_DAY;
  const pad = (n) => String(n).padStart(2, "0");
  return `${pad(Math.floor(m / 60))}${raw("hours.clockSeparator")}${pad(m % 60)}`;
}

function formatRanges(ranges) {
  return ranges.map(([open, close]) => `${formatClock(open)}–${formatClock(close)}`).join(", ");
}

/**
 * Ringkasan untuk ditampilkan di kartu.
 * @returns {{label: string, detail: string, tone: "open" | "closed" | ""}}
 */
export function describeOpeningHours(text, now = new Date()) {
  if (!text) return { label: t("hours.notListed"), detail: t("hours.checkMaps"), tone: "" };

  const parsed = parseOpeningHours(text);
  if (!parsed) {
    const dayLabels = raw("hours.days");
    const translated = text.replace(/\b(Mo|Tu|We|Th|Fr|Sa|Su|PH)\b/g, (d) => dayLabels[d] || d);
    return { label: t("hours.seeSchedule"), detail: translated, tone: "" };
  }
  if (parsed.always) return { label: t("hours.open"), detail: t("hours.allDay"), tone: "open" };

  const weekday = now.getDay();
  const minuteOfDay = now.getHours() * 60 + now.getMinutes();
  const today = parsed.days[weekday] || [];
  const yesterday = parsed.days[(weekday + 6) % 7] || [];

  const current =
    today.find(([open, close]) => minuteOfDay >= open && minuteOfDay < close) ||
    yesterday.find(([, close]) => close > MINUTES_PER_DAY && minuteOfDay < close - MINUTES_PER_DAY);

  const todayText = today.length ? formatRanges(today) : "";

  if (current) {
    return { label: t("hours.open"), detail: t("hours.until", { time: formatClock(current[1]), today: todayText }), tone: "open" };
  }
  const next = today.find(([open]) => open > minuteOfDay);
  if (next) return { label: t("hours.closed"), detail: t("hours.reopens", { time: formatClock(next[0]) }), tone: "closed" };
  return {
    label: t("hours.closed"),
    detail: today.length ? t("hours.today", { today: todayText }) : t("hours.offToday"),
    tone: "closed",
  };
}
