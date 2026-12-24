const { getFirebaseAdmin } = require('./_shared/firebase-admin');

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

function fail(statusCode, message) {
    const error = new Error(message);
    error.statusCode = statusCode;
    throw error;
}

function createManageAdminStaffHandler(dependencies = {}) {
    const getAdmin = dependencies.getFirebaseAdmin || getFirebaseAdmin;

    return async function (event) {
        if (event.httpMethod === 'OPTIONS') return jsonResponse(204, {});
        if (event.httpMethod !== 'POST') {
            return jsonResponse(405, { success: false, message: 'Faqat POST so‘rovi qabul qilinadi.' });
        }

        let data;
        try {
            data = JSON.parse(event.body || '{}');
        } catch (error) {
            return jsonResponse(400, { success: false, message: 'So‘rov ma’lumoti noto‘g‘ri formatda.' });
        }

        const headers = event.headers || {};
        const authorization = headers.authorization || headers.Authorization || '';
        const tokenMatch = authorization.match(/^Bearer\s+(.+)$/i);
        if (!tokenMatch) {
            return jsonResponse(401, { success: false, message: 'Admin hisobiga kiring.' });
        }

        try {
            const firebase = getAdmin();
            const decodedToken = await firebase.auth().verifyIdToken(tokenMatch[1], true);
            if (decodedToken.email?.toLowerCase() !== ADMIN_EMAIL) {
                fail(403, 'Xodim ruxsatlarini faqat boshliq boshqarishi mumkin.');
            }

            if (data.action === 'list') {
                const staff = [];
                let pageToken;
                do {
                    const page = await firebase.auth().listUsers(1000, pageToken);
                    page.users.forEach(function (user) {
                        const sections = user.customClaims?.adminSections;
                        if (!Array.isArray(sections)) return;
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

                return jsonResponse(200, {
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
                    sections.some(section => typeof section !== 'string' || !ADMIN_SECTIONS.has(section))) {
                    fail(400, 'Email, rol nomi yoki bo‘lim ruxsatlari noto‘g‘ri.');
                }

                let targetUser;
                try {
                    targetUser = await firebase.auth().getUserByEmail(email);
                } catch (error) {
                    if (error.code === 'auth/user-not-found') {
                        fail(404, 'Bu email bilan ro‘yxatdan o‘tgan hisob topilmadi.');
                    }
                    throw error;
                }
                if (!targetUser.emailVerified) {
                    fail(409, 'Xodim hisobi email manzilini tasdiqlagan bo‘lishi kerak.');
                }
                if (targetUser.disabled) {
                    fail(409, 'O‘chirilgan hisobga admin ruxsati berib bo‘lmaydi.');
                }

                await firebase.auth().setCustomUserClaims(targetUser.uid, {
                    ...(targetUser.customClaims || {}),
                    adminRole: roleName,
                    adminSections: sections
                });
                await firebase.auth().revokeRefreshTokens(targetUser.uid);
                return jsonResponse(200, { success: true });
            }

            if (data.action === 'remove') {
                const uid = typeof data.uid === 'string' ? data.uid.trim() : '';
                if (!uid || uid === decodedToken.uid) {
                    fail(400, 'Boshliq hisobini bu ro‘yxatdan o‘chirib bo‘lmaydi.');
                }

                let targetUser;
                try {
                    targetUser = await firebase.auth().getUser(uid);
                } catch (error) {
                    if (error.code === 'auth/user-not-found') {
                        fail(404, 'Xodim hisobi topilmadi.');
                    }
                    throw error;
                }
                if (targetUser.email?.toLowerCase() === ADMIN_EMAIL) {
                    fail(409, 'Asosiy boshliq hisobini o‘zgartirib bo‘lmaydi.');
                }

                const claims = { ...(targetUser.customClaims || {}) };
                delete claims.adminRole;
                delete claims.adminSections;
                await firebase.auth().setCustomUserClaims(uid, claims);
                await firebase.auth().revokeRefreshTokens(uid);
                return jsonResponse(200, { success: true });
            }

            fail(400, 'Xodimlar uchun amal noto‘g‘ri.');
        } catch (error) {
            if (error.statusCode) {
                return jsonResponse(error.statusCode, { success: false, message: error.message });
            }
            if ([
                'auth/id-token-expired',
                'auth/id-token-revoked',
                'auth/argument-error',
                'auth/invalid-id-token'
            ].includes(error.code)) {
                return jsonResponse(401, { success: false, message: 'Firebase login sessiyasi eskirgan. Qayta kiring.' });
            }
            console.error('Admin xodim ruxsatlari backendda saqlanmadi:', error);
            return jsonResponse(500, {
                success: false,
                message: 'Xodim ruxsatini saqlab bo‘lmadi. Backend sozlamalarini tekshiring.'
            });
        }
    };
}

exports.handler = createManageAdminStaffHandler();
exports.createManageAdminStaffHandler = createManageAdminStaffHandler;
