const DEFAULT_GRACE_PERIOD_MINUTES = 15;
const DEFAULT_LATE_FINE_AMOUNT = 10000;

function pickNonNegativeInt(...values) {
  for (const value of values) {
    if (typeof value === 'number' && Number.isInteger(value) && value >= 0) {
      return value;
    }
  }
  return null;
}

/** Prioritas kebijakan toleransi: session -> class -> lab -> default (15 menit). */
function resolveGracePeriodMinutes(session, classData, labData, fallback = DEFAULT_GRACE_PERIOD_MINUTES) {
  return (
    pickNonNegativeInt(
      session?.gracePeriodMinutes,
      classData?.gracePeriodMinutes,
      labData?.gracePeriodMinutes,
      fallback,
    ) ?? DEFAULT_GRACE_PERIOD_MINUTES
  );
}

/** Prioritas nominal denda tetap: session -> class -> lab -> default (Rp 10.000). */
function resolveLateFineAmount(session, classData, labData, fallback = DEFAULT_LATE_FINE_AMOUNT) {
  return (
    pickNonNegativeInt(
      session?.lateFineAmount,
      classData?.lateFineAmount,
      labData?.lateFineAmount,
      fallback,
    ) ?? DEFAULT_LATE_FINE_AMOUNT
  );
}

/** Parsing YYYY-MM-DD dan HH:mm pada zona Asia/Jakarta (UTC+7) ke epoch milliseconds. */
function parseJakartaSessionTimestampMs(dateStr, timeStr) {
  if (typeof dateStr !== 'string' || typeof timeStr !== 'string') return null;
  const dateParts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  const timeParts = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(timeStr.trim());
  if (!dateParts || !timeParts) return null;
  const [, year, month, day] = dateParts;
  const [, hour, minute] = timeParts;
  const numericYear = Number(year);
  const numericMonth = Number(month);
  const numericDay = Number(day);
  const utcMs = Date.UTC(numericYear, numericMonth - 1, numericDay, Number(hour) - 7, Number(minute));
  const parsedDate = new Date(utcMs + 7 * 60 * 60 * 1000);
  if (
    parsedDate.getUTCFullYear() !== numericYear ||
    parsedDate.getUTCMonth() + 1 !== numericMonth ||
    parsedDate.getUTCDate() !== numericDay
  ) {
    return null;
  }
  return utcMs;
}

/** Attendance is accepted only before the scheduled end, using server time. */
function isBeforeScheduledEnd(dateStr, endTimeStr, receivedAtMs) {
  const scheduledEndMs = parseJakartaSessionTimestampMs(dateStr, endTimeStr);
  return scheduledEndMs !== null && receivedAtMs < scheduledEndMs;
}

/**
 * Evaluasi ketepatan waktu presensi:
 * - Tepat pada batas (`receivedAtMs <= openedAtMs + gracePeriodMinutes * 60_000`) -> `on_time`, `lateMinutes = 0`
 * - Setelah batas -> `late`, `lateMinutes = ceil((receivedAtMs - deadlineMs) / 60_000)`
 */
function evaluateAttendanceTimeliness({ receivedAtMs, openedAtMs, gracePeriodMinutes }) {
  const deadlineMs = openedAtMs + gracePeriodMinutes * 60_000;
  if (receivedAtMs <= deadlineMs) {
    return {
      attendanceStatus: 'on_time',
      lateMinutes: 0,
      deadlineMs,
    };
  }
  const lateMinutes = Math.ceil((receivedAtMs - deadlineMs) / 60_000);
  return {
    attendanceStatus: 'late',
    lateMinutes: Math.max(1, lateMinutes),
    deadlineMs,
  };
}

module.exports = {
  DEFAULT_GRACE_PERIOD_MINUTES,
  DEFAULT_LATE_FINE_AMOUNT,
  evaluateAttendanceTimeliness,
  isBeforeScheduledEnd,
  parseJakartaSessionTimestampMs,
  resolveGracePeriodMinutes,
  resolveLateFineAmount,
};
