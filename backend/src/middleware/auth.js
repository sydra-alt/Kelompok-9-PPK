const { getAdminAuth, getAdminDb } = require('../firebase');

/**
 * Verifikasi Firebase Auth ID Token dari header Authorization: Bearer <token>,
 * lalu memuat dokumen profil tepercaya `users/{uid}`.
 */
async function requireAuth(req, res, next) {
  const header = req.headers.authorization;
  if (typeof header !== 'string' || !header.startsWith('Bearer ')) {
    return res.status(401).json({
      code: 'UNAUTHENTICATED',
      message: 'Token autentikasi Firebase tidak ditemukan.',
    });
  }

  const idToken = header.slice('Bearer '.length).trim();
  if (!idToken) {
    return res.status(401).json({
      code: 'UNAUTHENTICATED',
      message: 'Token autentikasi Firebase kosong.',
    });
  }

  try {
    const decoded = await getAdminAuth().verifyIdToken(idToken);
    const userSnap = await getAdminDb().collection('users').doc(decoded.uid).get();
    if (!userSnap.exists) {
      return res.status(401).json({
        code: 'UNAUTHENTICATED',
        message: 'Profil pengguna belum terdaftar di Firestore.',
      });
    }
    req.auth = {
      uid: decoded.uid,
      email: decoded.email ?? null,
      profile: userSnap.data(),
    };
    return next();
  } catch (error) {
    console.warn('Token verification failed:', error?.code || error?.message);
    return res.status(401).json({
      code: 'UNAUTHENTICATED',
      message: 'Sesi login berakhir atau token tidak valid. Silakan masuk kembali.',
    });
  }
}

module.exports = { requireAuth };
