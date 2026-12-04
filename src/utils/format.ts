const MONTH_ABBR = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

const DAY_NAMES = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

/**
 * Formats YYYY-MM-DD or ISO timestamp into strict DD-MMM-YYYY (e.g. 13-Nov-2026)
 */
export function formatDateDDMMMYYYY(input: string | Date | null | undefined): string {
  if (!input) return '-';
  if (typeof input === 'string') {
    const dateOnlyMatch = input.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (dateOnlyMatch) {
      const year = dateOnlyMatch[1];
      const monthIdx = parseInt(dateOnlyMatch[2], 10) - 1;
      const day = dateOnlyMatch[3];
      const monthName = MONTH_ABBR[monthIdx] ?? 'Jan';
      return `${day}-${monthName}-${year}`;
    }
  }
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return '-';
  const day = String(d.getDate()).padStart(2, '0');
  const month = MONTH_ABBR[d.getMonth()] ?? 'Jan';
  const year = d.getFullYear();
  return `${day}-${month}-${year}`;
}

export function formatMonthLabel(monthKey: string): string {
  const match = monthKey.match(/^(\d{4})-(\d{2})$/);
  if (!match) return monthKey;
  const year = match[1];
  const monthIdx = parseInt(match[2], 10) - 1;
  return `${MONTH_ABBR[monthIdx] ?? 'Jan'} ${year}`;
}

export function formatTimeHHMM(isoString: string | null | undefined): string {
  if (!isoString) return '--:--';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '--:--';
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function formatFullDateWithDay(dateKey: string): string {
  const match = dateKey.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return formatDateDDMMMYYYY(dateKey);
  const d = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  const dayName = DAY_NAMES[d.getDay()] ?? '';
  return `${dayName}, ${formatDateDDMMMYYYY(dateKey)}`;
}

export function formatRupiah(amount: number | null | undefined): string {
  const safe = typeof amount === 'number' && Number.isFinite(amount) ? Math.round(amount) : 0;
  return `Rp ${safe.toLocaleString('id-ID')}`;
}

export function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCurrentMonthKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function countDaysInclusive(startDate: string, endDate: string): number {
  const s = new Date(`${startDate}T00:00:00`);
  const e = new Date(`${endDate}T00:00:00`);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime()) || e < s) return 0;
  const diff = Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24));
  return diff + 1;
}

export function getDayLabelFromNumber(dayNum: number): string {
  const labels: Record<number, string> = {
    1: 'Senin',
    2: 'Selasa',
    3: 'Rabu',
    4: 'Kamis',
    5: 'Jumat',
    6: 'Sabtu',
    7: 'Minggu',
  };
  return labels[dayNum] ?? '';
}
