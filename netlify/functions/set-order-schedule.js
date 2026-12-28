const { getFirebaseAdmin } = require('./_shared/firebase-admin');

const ADMIN_EMAIL = 'imuhammadali747@gmail.com';
const ALLOWED_STATUSES = new Set(['new', 'contacted', 'scheduled', 'completed', 'cancelled']);

function canManageOrders(token) {
    return token.email?.toLowerCase() === ADMIN_EMAIL ||
        (Array.isArray(token.adminSections) && token.adminSections.includes('orders'));
}

function jsonResponse(statusCode, body) {
    return {
        statusCode,
        headers: {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'POST, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type, Authorization',
            'Content-Type': 'application/json'
        },
        body: JSON.stringify(body)
    };
}

exports.handler = async function (event) {
    if (event.httpMethod === 'OPTIONS') return jsonResponse(204, {});
    if (event.httpMethod !== 'POST') {
        return jsonResponse(405, { success: false, message: 'Faqat POST so‘rovi qabul qilinadi.' });
    }

    try {
        const headers = event.headers || {};
        const authorization = headers.authorization || headers.Authorization || '';
        const tokenMatch = authorization.match(/^Bearer\s+(.+)$/i);
        if (!tokenMatch) {
            return jsonResponse(401, { success: false, message: 'Admin hisobiga kiring.' });
        }

        const firebase = getFirebaseAdmin();
        const decodedToken = await firebase.auth().verifyIdToken(tokenMatch[1], true);
        if (!canManageOrders(decodedToken)) {
            return jsonResponse(403, { success: false, message: 'Buyurtma muddatini o‘zgartirish uchun ruxsat yo‘q.' });
        }

        const data = JSON.parse(event.body || '{}');
        const orderId = typeof data.orderId === 'string' ? data.orderId.trim() : '';
        const status = typeof data.status === 'string' ? data.status : '';
        const hasScheduledAt = Object.prototype.hasOwnProperty.call(data, 'scheduledAt');
        const scheduledAt = typeof data.scheduledAt === 'string' ? new Date(data.scheduledAt) : null;
        if (!orderId || orderId.length > 120 || !ALLOWED_STATUSES.has(status) ||
            (hasScheduledAt && data.scheduledAt !== null &&
                (typeof data.scheduledAt !== 'string' || !data.scheduledAt ||
                    Number.isNaN(scheduledAt?.getTime())))) {
            return jsonResponse(400, { success: false, message: 'Buyurtma raqami, holati yoki sanasi noto‘g‘ri.' });
        }

        const orderRef = firebase.firestore().collection('orders').doc(orderId);
        const orderSnapshot = await orderRef.get();
        if (!orderSnapshot.exists) {
            return jsonResponse(404, { success: false, message: 'Buyurtma topilmadi.' });
        }

        const update = { status };
        if (typeof data.scheduledAt === 'string' && scheduledAt) {
            update.scheduledAt = firebase.firestore.Timestamp.fromDate(scheduledAt);
            update.scheduledAtUpdatedAt = firebase.firestore.FieldValue.serverTimestamp();
        }
        await orderRef.update(update);

        return jsonResponse(200, { success: true });
    } catch (error) {
        console.error('Buyurtma vaqti saqlanmadi:', error);
        return jsonResponse(500, {
            success: false,
            message: 'Sana-vaqt saqlanmadi. Firebase service account sozlamasini tekshiring.'
        });
    }
};
