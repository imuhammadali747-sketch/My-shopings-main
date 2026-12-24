const { getFirebaseAdmin } = require('../netlify/functions/_shared/firebase-admin');

const ADMIN_EMAIL = 'imuhammadali747@gmail.com';
const ADMIN_SECTIONS = new Set([
    'ratings',
    'orders',
    'products',
    'product-requests',
    'warehouse',
    'users',
    'pro',
    'promotions',
    'shorts',
    'content-manager'
]);

function json(response, statusCode, body) {
    response.statusCode = statusCode;
    response.setHeader('Content-Type', 'application/json');
    response.end(JSON.stringify(body));
}

function parseBody(request) {
    if (request.body && typeof request.body === 'object') return request.body;
    if (typeof request.body === 'string') {
        try {
            return JSON.parse(request.body);
        } catch {
            return null;
        }
    }
    return null;
}

module.exports = async function (request, response) {
    response.setHeader('Access-Control-Allow-Origin', '*');
    response.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    response.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

    if (request.method === 'OPTIONS') {
        response.status(204).end();
        return;
    }
    if (request.method !== 'POST') {
        json(response, 405, { success: false, message: 'Faqat POST so‘rovi qabul qilinadi.' });
        return;
    }

    const data = parseBody(request);
    if (!data) {
        json(response, 400, { success: false, message: 'So‘rov ma’lumoti noto‘g‘ri formatda.' });
        return;
    }

    const authorization = request.headers?.authorization || request.headers?.Authorization || '';
    const tokenMatch = authorization.match(/^Bearer\s+(.+)$/i);
    if (!tokenMatch) {
        json(response, 401, { success: false, message: 'Admin hisobiga kiring.' });
        return;
    }

    try {
        const firebase = getFirebaseAdmin();
        const decodedToken = await firebase.auth().verifyIdToken(tokenMatch[1], true);
        if (decodedToken.email?.toLowerCase() !== ADMIN_EMAIL) {
            json(response, 403, { success: false, message: 'Xodim ruxsatlarini faqat boshliq boshqarishi mumkin.' });
            return;
        }

        if (data.action === 'list') {
            const staff = [];
            let pageToken;
            do {
                const page = await firebase.auth().listUsers(1000, pageToken);
                page.users.forEach(function (user) {
                    const sections = user.customClaims?.adminSections;
                    if (!Array.isArray(sections) || sections.length === 0) return;
                    const allowedSections = sections.filter(section => ADMIN_SECTIONS.has(section));
                    if (allowedSections.length === 0) return;
                    staff.push({
                        uid: user.uid,
                        email: user.email || '',
                        displayName: user.displayName || '',
                        roleName: user.customClaims.adminRole || 'Xodim',
                        sections: allowedSections
                    });
                });
                pageToken = page.pageToken;
            } while (pageToken);

            json(response, 200, {
                success: true,
                staff: [{
                    uid: decodedToken.uid,
                    email: decodedToken.email,
                    displayName: decodedToken.name || 'Muhammadali',
                    roleName: 'Boshliq',
                    sections: [...ADMIN_SECTIONS],
                    isBoss: true
                }, ...staff]
            });
            return;
        }

        if (data.action === 'save') {
            const email = typeof data.email === 'string' ? data.email.trim().toLowerCase() : '';
            const roleName = typeof data.roleName === 'string' ? data.roleName.trim() : '';
            const sections = Array.isArray(data.sections) ? [...new Set(data.sections)] : [];
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
                email === ADMIN_EMAIL ||
                !roleName ||
                roleName.length > 30 ||
                sections.length === 0 ||
                sections.some(section => !ADMIN_SECTIONS.has(section))) {
                json(response, 400, { success: false, message: 'Email, rol nomi yoki bo‘lim ruxsatlari noto‘g‘ri.' });
                return;
            }

            let targetUser;
            try {
                targetUser = await firebase.auth().getUserByEmail(email);
            } catch (error) {
                if (error.code === 'auth/user-not-found') {
                    json(response, 404, { success: false, message: 'Bu email bilan ro‘yxatdan o‘tgan hisob topilmadi.' });
                    return;
                }
                throw error;
            }
            if (!targetUser.emailVerified) {
                json(response, 409, { success: false, message: 'Xodim hisobi email manzilini tasdiqlagan bo‘lishi kerak.' });
                return;
            }
            if (targetUser.disabled) {
                json(response, 409, { success: false, message: 'O‘chirilgan hisobga admin ruxsati berib bo‘lmaydi.' });
                return;
            }

            await firebase.auth().setCustomUserClaims(targetUser.uid, {
                ...(targetUser.customClaims || {}),
                adminRole: roleName,
                adminSections: sections
            });
            await firebase.auth().revokeRefreshTokens(targetUser.uid);
            json(response, 200, { success: true });
            return;
        }

        if (data.action === 'remove') {
            const uid = typeof data.uid === 'string' ? data.uid.trim() : '';
            if (!uid || uid === decodedToken.uid) {
                json(response, 400, { success: false, message: 'Boshliq hisobini bu ro‘yxatdan o‘chirib bo‘lmaydi.' });
                return;
            }

            let targetUser;
            try {
                targetUser = await firebase.auth().getUser(uid);
            } catch (error) {
                if (error.code === 'auth/user-not-found') {
                    json(response, 404, { success: false, message: 'Xodim hisobi topilmadi.' });
                    return;
                }
                throw error;
            }
            if (targetUser.email?.toLowerCase() === ADMIN_EMAIL) {
                json(response, 409, { success: false, message: 'Asosiy boshliq hisobini o‘zgartirib bo‘lmaydi.' });
                return;
            }

            const claims = { ...(targetUser.customClaims || {}) };
            delete claims.adminRole;
            delete claims.adminSections;
            await firebase.auth().setCustomUserClaims(uid, claims);
            await firebase.auth().revokeRefreshTokens(uid);
            json(response, 200, { success: true });
            return;
        }

        json(response, 400, { success: false, message: 'Xodimlar uchun amal noto‘g‘ri.' });
    } catch (error) {
        if ([
            'auth/id-token-expired',
            'auth/id-token-revoked',
            'auth/argument-error',
            'auth/invalid-id-token'
        ].includes(error.code)) {
            json(response, 401, { success: false, message: 'Firebase login sessiyasi eskirgan. Qayta kiring.' });
            return;
        }
        console.error('Vercel admin staff error:', error);
        json(response, 500, { success: false, message: 'Xodim ruxsatini saqlab bo‘lmadi. Backend sozlamalarini tekshiring.' });
    }
};
