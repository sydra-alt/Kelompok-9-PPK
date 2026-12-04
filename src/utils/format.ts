/**
 * Helper format tanggal/waktu. Parsing dilakukan manual dari string
 * (YYYY-MM-DD / YYYY-MM-DDTHH:mm:ss) agar konsisten di semua platform.
 */

const DAYS = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const MONTHS = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];
const SHORT_MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
];

const pad = (value: number) => String(value).padStart(2, '0');

/** Mengganti nama hari untuk tanggal sekitar hari ini dan memakai nama bulan lengkap/singkat. */
export function formatDate(date: string, options?: { shortMonth?: boolean }): string {
  const [year, month, day] = date.split('-').map(Number);
  const parsed = new Date(year, month - 1, day);
  const today = new Date();
  const dateOrdinal = Date.UTC(year, month - 1, day);
  const todayOrdinal = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const dayDifference = Math.round((dateOrdinal - todayOrdinal) / 86_400_000);
  const dayLabel = dayDifference === -1
    ? 'Kemarin'
    : dayDifference === 0
      ? 'Hari ini'
      : dayDifference === 1
        ? 'Besok'
        : DAYS[parsed.getDay()];
  const monthNames = options?.shortMonth ? SHORT_MONTHS : MONTHS;

  return `${dayLabel}, ${day} ${monthNames[month - 1]} ${year}`;
}

/** "08:00", "10:00" -> "08:00 – 10:00 WIB" */
export function formatTimeRange(startTime: string, endTime: string): string {
  return `${startTime} – ${endTime} WIB`;
}

/** "2026-10-21T08:07:12" -> "08:07" */
export function formatClock(dateTime: string): string {
  return dateTime.split('T')[1]?.slice(0, 5) ?? '-';
}

/** "2026-10-21T08:07:12" -> "Rabu, 21 Okt 2026 • 08:07 WIB" */
export function formatDateTime(dateTime: string, options?: { shortMonth?: boolean }): string {
  const [datePart] = dateTime.split('T');
  return `${formatDate(datePart, options)} • ${formatClock(dateTime)} WIB`;
}

export function formatActivityDateTime(
  dateTime: string | null | undefined,
  options?: { shortMonth?: boolean },
): string {
  if (!dateTime) return 'Waktu tidak tersedia';
  return formatDateTime(dateTime, options);
}

/** Format tanggal dan jam absolut pada zona WIB dengan label hari relatif. */
export function formatJakartaDateTime(dateTime: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(dateTime);
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? '00';
  const date = `${value('year')}-${value('month')}-${value('day')}`;

  return `${formatDate(date)} • ${value('hour')}:${value('minute')} WIB`;
}

/** Waktu lokal saat ini dalam format YYYY-MM-DDTHH:mm:ss */
export function nowLocalDateTime(date: Date = new Date()): string {
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
  );
}

/** "Ahmad Fauzan" -> "AF" */
export function getInitials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
}
