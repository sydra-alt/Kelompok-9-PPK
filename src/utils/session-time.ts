import type { PracticeSession, SessionStatus } from '@/types';

const TIME_ZONE = 'Asia/Jakarta';

export function getJakartaNowParts(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const value = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? '00';
  return {
    date: `${value('year')}-${value('month')}-${value('day')}`,
    time: `${value('hour')}:${value('minute')}`,
  };
}

export function getTimeBasedGreeting(date = new Date()): string {
  const hour = Number(getJakartaNowParts(date).time.slice(0, 2));
  if (hour < 11) return 'Selamat Pagi!';
  if (hour < 15) return 'Selamat Siang!';
  if (hour < 18) return 'Selamat Sore!';
  return 'Selamat Malam!';
}

export function getSessionMeetingNumbers(sessions: PracticeSession[]): Map<string, number> {
  const byClass = new Map<string, PracticeSession[]>();
  for (const session of sessions) {
    const key = session.classId ?? session.className;
    const classSessions = byClass.get(key) ?? [];
    classSessions.push(session);
    byClass.set(key, classSessions);
  }

  const meetingNumbers = new Map<string, number>();
  for (const classSessions of byClass.values()) {
    classSessions
      .slice()
      .sort((a, b) =>
        `${a.date}T${a.startTime}`.localeCompare(`${b.date}T${b.startTime}`) ||
        a.id.localeCompare(b.id),
      )
      .forEach((session, index) => meetingNumbers.set(session.id, index + 1));
  }
  return meetingNumbers;
}

export function sortSessionsByLatestMeeting(sessions: PracticeSession[]): PracticeSession[] {
  return sessions.slice().sort((a, b) =>
    `${b.date}T${b.startTime}`.localeCompare(`${a.date}T${a.startTime}`) ||
    a.id.localeCompare(b.id),
  );
}

function jakartaDateTime(date: string, time: string): Date | null {
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const timeMatch = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
  if (!dateMatch || !timeMatch) return null;
  const [, year, month, day] = dateMatch;
  const [, hour, minute] = timeMatch;
  // Jakarta is UTC+7. Store/compare absolute instants regardless of device timezone.
  return new Date(Date.UTC(Number(year), Number(month) - 1, Number(day), Number(hour) - 7, Number(minute)));
}

export function isSessionDateAllowed(date: string, now = new Date()): boolean {
  const current = getJakartaNowParts(now);
  return date >= current.date;
}

/** Batas tepat waktu dihitung dari waktu server ketika asisten membuka sesi. */
export function getAttendanceDeadline(session: PracticeSession): Date | null {
  if (!session.openedAt) return null;
  const openedAt = Date.parse(session.openedAt);
  if (!Number.isFinite(openedAt)) return null;
  const gracePeriodMinutes = session.gracePeriodMinutes ?? 15;
  if (!Number.isFinite(gracePeriodMinutes) || gracePeriodMinutes < 0) return null;
  return new Date(openedAt + gracePeriodMinutes * 60_000);
}

export function isWithinSessionWindow(session: PracticeSession, now = new Date()): boolean {
  const start = jakartaDateTime(session.date, session.startTime);
  const end = jakartaDateTime(session.date, session.endTime);
  return Boolean(start && end && now >= start && now < end);
}

export function hasSessionEnded(session: PracticeSession, now = new Date()): boolean {
  const end = jakartaDateTime(session.date, session.endTime);
  return Boolean(end && now >= end);
}

/** Mengembalikan status efektif sesi; sesi yang jamnya sudah berakhir otomatis dianggap ditutup. */
export function getEffectiveSessionStatus(
  session: PracticeSession,
  now = new Date(),
): SessionStatus {
  if (session.status !== 'closed' && hasSessionEnded(session, now)) {
    return 'closed';
  }
  return session.status;
}
