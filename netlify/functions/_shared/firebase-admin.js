const admin = require('firebase-admin');

function getFirebaseAdmin() {
    if (admin.apps.length) return admin;

    const serviceAccountJson =
        process.env.FIREBASE_SERVICE_ACCOUNT_JSON_ ||
        process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    if (!serviceAccountJson) {
        throw new Error('Firebase service account sozlanmagan.');
    }

    let serviceAccount;
    try {
        serviceAccount = JSON.parse(serviceAccountJson);
    } catch (error) {
        throw new Error('Firebase service account JSON formatida emas.');
    }

    admin.initializeApp({
        credential: admin.credential.cert(serviceAccount),
        projectId: serviceAccount.project_id
    });

    return admin;
}

module.exports = { getFirebaseAdmin };
