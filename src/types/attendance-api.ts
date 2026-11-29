/** Response from `POST /api/attendance/submit`. */
export interface AttendanceSubmissionResult {
  attendanceId: string;
  attendanceStatus: 'on_time' | 'late';
  attendedAt: string;
  lateMinutes: number;
  distanceMeters: number;
  fineId?: string;
  fineAmount?: number;
}

/** Response from `POST /api/sessions/{sessionId}/close`. */
export interface SessionCloseResult {
  sessionId: string;
  status: 'closed';
  closedAt: string;
  excusedCount: number;
  alreadyClosed?: boolean;
}
