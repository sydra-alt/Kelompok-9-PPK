const EARTH_RADIUS_METERS = 6_371_000;

function isValidCoordinates(latitude, longitude) {
  return (
    typeof latitude === 'number' &&
    Number.isFinite(latitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    typeof longitude === 'number' &&
    Number.isFinite(longitude) &&
    longitude >= -180 &&
    longitude <= 180
  );
}

/** Menghitung jarak permukaan bumi dalam meter menggunakan rumus Haversine. */
function distanceInMeters(from, to) {
  if (!isValidCoordinates(from?.latitude, from?.longitude)) {
    throw new RangeError('Koordinat asal tidak valid.');
  }
  if (!isValidCoordinates(to?.latitude, to?.longitude)) {
    throw new RangeError('Koordinat tujuan tidak valid.');
  }

  const toRadians = (degrees) => (degrees * Math.PI) / 180;
  const deltaLat = toRadians(to.latitude - from.latitude);
  const deltaLng = toRadians(to.longitude - from.longitude);
  const fromLat = toRadians(from.latitude);
  const toLat = toRadians(to.latitude);

  const haversine =
    Math.sin(deltaLat / 2) ** 2 +
    Math.cos(fromLat) * Math.cos(toLat) * Math.sin(deltaLng / 2) ** 2;

  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.sqrt(Math.min(1, haversine)));
}

module.exports = {
  distanceInMeters,
  isValidCoordinates,
};
