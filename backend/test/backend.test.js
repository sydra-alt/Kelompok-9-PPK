const assert = require('node:assert/strict');
const test = require('node:test');

const { distanceInMeters, isValidCoordinates } = require('../src/utils/geo');
const {
  computeMidtransSignature,
  mapMidtransStatus,
  verifyMidtransSignature,
} = require('../src/utils/midtrans');
const {
  evaluateAttendanceTimeliness,
  isBeforeScheduledEnd,
  parseJakartaSessionTimestampMs,
  resolveGracePeriodMinutes,
  resolveLateFineAmount,
} = require('../src/utils/policy');

test('geo: validates coordinates and computes Haversine distance accurately', () => {
  assert.equal(isValidCoordinates(-7.049, 110.438004), true);
  assert.equal(isValidCoordinates(-91, 110), false);
  assert.equal(isValidCoordinates(-7, Number.NaN), false);

  const samePoint = distanceInMeters(
    { latitude: -7.049, longitude: 110.438004 },
    { latitude: -7.049, longitude: 110.438004 },
  );
  assert.equal(samePoint, 0);

  // ~111m per 0.001 degree latitude
  const approx111m = distanceInMeters(
    { latitude: -7.049, longitude: 110.438 },
    { latitude: -7.05, longitude: 110.438 },
  );
  assert.ok(approx111m > 105 && approx111m < 118);
});

test('policy: resolves grace period and fine overrides in session -> class -> lab -> default order', () => {
  assert.equal(
    resolveGracePeriodMinutes({ gracePeriodMinutes: 5 }, { gracePeriodMinutes: 10 }, { gracePeriodMinutes: 20 }),
    5,
  );
  assert.equal(
    resolveGracePeriodMinutes({}, { gracePeriodMinutes: 10 }, { gracePeriodMinutes: 20 }),
    10,
  );
  assert.equal(resolveGracePeriodMinutes({}, {}, { gracePeriodMinutes: 20 }), 20);
  assert.equal(resolveGracePeriodMinutes({}, {}, {}), 15);

  assert.equal(
    resolveLateFineAmount({ lateFineAmount: 25000 }, { lateFineAmount: 15000 }, { lateFineAmount: 5000 }),
    25000,
  );
  assert.equal(resolveLateFineAmount({}, { lateFineAmount: 15000 }, { lateFineAmount: 5000 }), 15000);
  assert.equal(resolveLateFineAmount({}, {}, { lateFineAmount: 5000 }), 5000);
  assert.equal(resolveLateFineAmount({}, {}, {}), 10000);
});

test('policy: treats exact deadline (09:15:00) as on_time and 1s later (09:15:01) as late with ceil minutes', () => {
  const openedAtMs = Date.parse('2026-11-29T02:00:00.000Z'); // 09:00:00 WIB

  const exactDeadline = evaluateAttendanceTimeliness({
    receivedAtMs: Date.parse('2026-11-29T02:15:00.000Z'), // 09:15:00 WIB
    openedAtMs,
    gracePeriodMinutes: 15,
  });
  assert.equal(exactDeadline.attendanceStatus, 'on_time');
  assert.equal(exactDeadline.lateMinutes, 0);

  const oneSecondLate = evaluateAttendanceTimeliness({
    receivedAtMs: Date.parse('2026-11-29T02:15:01.000Z'), // 09:15:01 WIB
    openedAtMs,
    gracePeriodMinutes: 15,
  });
  assert.equal(oneSecondLate.attendanceStatus, 'late');
  assert.equal(oneSecondLate.lateMinutes, 1);

  const sixtyOneSecondsLate = evaluateAttendanceTimeliness({
    receivedAtMs: Date.parse('2026-11-29T02:16:01.000Z'), // 09:16:01 WIB
    openedAtMs,
    gracePeriodMinutes: 15,
  });
  assert.equal(sixtyOneSecondsLate.attendanceStatus, 'late');
  assert.equal(sixtyOneSecondsLate.lateMinutes, 2);

  assert.equal(
    parseJakartaSessionTimestampMs('2026-11-29', '09:00'),
    Date.parse('2026-11-29T02:00:00.000Z'),
  );
});

test('policy: rejects attendance at or after scheduled end and invalid session schedules', () => {
  const scheduledEnd = Date.parse('2026-11-29T03:00:00.000Z'); // 10:00 WIB

  assert.equal(isBeforeScheduledEnd('2026-11-29', '10:00', scheduledEnd - 1), true);
  assert.equal(isBeforeScheduledEnd('2026-11-29', '10:00', scheduledEnd), false);
  assert.equal(isBeforeScheduledEnd('2026-11-29', '10:00', scheduledEnd + 1), false);
  assert.equal(isBeforeScheduledEnd('2026-11-29', '25:00', scheduledEnd - 1), false);
  assert.equal(isBeforeScheduledEnd('2026-02-30', '10:00', scheduledEnd - 1), false);
});

test('midtrans: verifies SHA-512 signature and maps transaction statuses accurately', () => {
  const secretKey = 'SB-Mid-server-test-secret';
  const signatureKey = computeMidtransSignature({
    orderId: 'FINE-123',
    statusCode: '200',
    grossAmount: '10000.00',
    secretKey,
  });

  assert.equal(
    verifyMidtransSignature({
      orderId: 'FINE-123',
      statusCode: '200',
      grossAmount: '10000.00',
      signatureKey,
      secretKey,
    }),
    true,
  );
  assert.equal(
    verifyMidtransSignature({
      orderId: 'FINE-123',
      statusCode: '200',
      grossAmount: '10000.00',
      signatureKey: 'tampered',
      secretKey,
    }),
    false,
  );

  assert.equal(mapMidtransStatus('settlement', 'accept'), 'success');
  assert.equal(mapMidtransStatus('capture', 'accept'), 'success');
  assert.equal(mapMidtransStatus('capture', 'challenge'), 'pending');
  assert.equal(mapMidtransStatus('capture', 'deny'), 'failed');
  assert.equal(mapMidtransStatus('pending', ''), 'pending');
  assert.equal(mapMidtransStatus('expire', ''), 'failed');
  assert.equal(mapMidtransStatus('deny', ''), 'failed');
  assert.equal(mapMidtransStatus('cancel', ''), 'failed');
});
