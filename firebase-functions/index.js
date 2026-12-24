const {
    createHash,
    randomBytes,
    randomUUID,
    scrypt,
    timingSafeEqual
} = require('node:crypto');
const { promisify } = require('node:util');
const admin = require('firebase-admin');
const functionsV1 = require('firebase-functions/v1');
const { defineSecret } = require('firebase-functions/params');
const { onDocumentCreated, onDocumentUpdated } = require('firebase-functions/v2/firestore');
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { logger } = require('firebase-functions');

admin.initializeApp();

const db = admin.firestore();
const adminOwnerEmail = 'imuhammadali747@gmail.com';
const adminSections = [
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
];
const telegramBotToken = defineSecret('TELEGRAM_BOT_TOKEN');
const telegramGroupId = defineSecret('TELEGRAM_GROUP_ID');
const telegramOrderGroupId = defineSecret('TELEGRAM_ORDER_GROUP_ID');
const derivePasswordHash = promisify(scrypt);
const blockedWordStems = ['fuck', 'shit', 'bitch', 'asshole', 'бля', 'сука', 'хуй', 'пизд', 'ебл', 'ебат', 'siktir'];
const defaultNotificationSettings = {
    newOrder: true,
    newUser: true,
    outOfStock: true,
    newRating: true,
    newMessage: true,
    telegramEnabled: true
};

function isAdminBoss(request) {
    return request.auth?.token?.email?.toLowerCase() === adminOwnerEmail;
}

function hasAdminSection(request, section) {
    return isAdminBoss(request) ||
        (Array.isArray(request.auth?.token?.adminSections) &&
            request.auth.token.adminSections.includes(section));
}

function hashSender(value) {
    return createHash('sha256').update(value).digest('hex');
}

function getSenderId(request, email) {
    return request.auth?.uid || hashSender(email.trim().toLowerCase());
}

function containsBlockedLanguage(value) {
    const words = value
        .normalize('NFKC')
        .toLowerCase()
        .split(/[^\p{L}\p{N}]+/u)
        .filter(Boolean);

    return words.some(word => blockedWordStems.some(stem => word === stem || word.startsWith(stem)));
}

async function assertSenderNotBlocked(senderId) {
    const blockSnapshot = await db.collection('moderationBlocks').doc(senderId).get();
    const blockedUntil = blockSnapshot.get('blockedUntil');

    if (blockedUntil && blockedUntil.toMillis() > Date.now()) {
        const remainingDays = Math.ceil((blockedUntil.toMillis() - Date.now()) / 86400000);
        throw new HttpsError(
            'permission-denied',
            `Xabar yozish vaqtincha bloklangan. Qayta urinish uchun taxminan ${remainingDays} kun kuting.`
        );
    }
}

async function blockSender(senderId) {
    const blockUntil = admin.firestore.Timestamp.fromMillis(Date.now() + 7 * 86400000);
    await db.collection('moderationBlocks').doc(senderId).set({
        reason: 'profanity',
        blockedUntil: blockUntil,
        createdAt: admin.firestore.FieldValue.serverTimestamp()
    });
    throw new HttpsError(
        'permission-denied',
        'Haqoratli so‘zlar aniqlandi. Xabar yuborish 7 kunga bloklandi.'
    );
}

async function checkMessageLanguage(senderId, value) {
    await assertSenderNotBlocked(senderId);
    if (containsBlockedLanguage(value)) {
        await blockSender(senderId);
    }
}

async function consumeRateLimit(senderId, action, limit, intervalMs) {
    const ref = db.collection('rateLimits').doc(`${action}_${senderId}`);
    const now = Date.now();

    await db.runTransaction(async transaction => {
        const snapshot = await transaction.get(ref);
        const windowStart = snapshot.get('windowStart')?.toMillis() || 0;
        const count = windowStart > now - intervalMs ? snapshot.get('count') || 0 : 0;

        if (count >= limit) {
            throw new HttpsError('resource-exhausted', 'Juda ko‘p urinish bo‘ldi. Keyinroq qayta urinib ko‘ring.');
        }

        transaction.set(ref, {
            windowStart: admin.firestore.Timestamp.fromMillis(windowStart > now - intervalMs ? windowStart : now),
            count: count + 1
        });
    });
}

async function limitPhoneAuthRequests(request, phoneHash, action, limit, intervalMs) {
    const clientIp = request.rawRequest?.ip;
    if (typeof clientIp === 'string' && clientIp) {
        await consumeRateLimit(hashSender(clientIp), 'phone_auth_ip', 30, 60 * 60 * 1000);
    }
    await consumeRateLimit(phoneHash, action, limit, intervalMs);
}

async function getNotificationSettings() {
    const snapshot = await db.collection('notificationSettings').doc('admin').get();
    return { ...defaultNotificationSettings, ...(snapshot.exists ? snapshot.data() : {}) };
}

async function createNotification(type, title, body, sourceId) {
    const settings = await getNotificationSettings();
    if (settings[type] === false) return;

    const notificationId = `${type}_${sourceId || hashSender(`${title}:${body}`)}`;
    const notificationRef = db.collection('notifications').doc(notificationId);
    await db.runTransaction(async transaction => {
        const existing = await transaction.get(notificationRef);
        if (existing.exists) return;
        transaction.create(notificationRef, {
        type,
        title,
        body,
        sourceId: sourceId || '',
        read: false,
        createdAt: admin.firestore.FieldValue.serverTimestamp()
        });
    });
}

async function sendTelegramNotification(snapshot) {
    const settings = await getNotificationSettings();
    if (!settings.telegramEnabled) return;

    const notification = snapshot.data();
    const token = telegramBotToken.value();
    const chatId = notification.type === 'newOrder'
        ? telegramOrderGroupId.value()
        : telegramGroupId.value();
    if (!token || !chatId) {
        logger.warn('Telegram bildirishnomasi yuborilmadi: Functions secret sozlanmagan.');
        return;
    }

    const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            chat_id: chatId,
            text: `🔔 ${notification.title}\n${notification.body}`,
            disable_web_page_preview: true
        })
    });
    const result = await response.json();

    if (!response.ok || !result.ok) {
        throw new Error(result.description || `Telegram HTTP ${response.status}`);
    }
}

function requireText(value, label, maxLength) {
    if (typeof value !== 'string' || !value.trim() || value.trim().length > maxLength) {
        throw new HttpsError('invalid-argument', `${label} maydonini to‘g‘ri to‘ldiring.`);
    }
    return value.trim();
}

function getEmail(request, suppliedEmail) {
    const email = getOptionalEmail(request, suppliedEmail);
    if (!email) {
        throw new HttpsError('invalid-argument', 'To‘g‘ri email manzilini kiriting.');
    }
    return email;
}

function getOptionalEmail(request, suppliedEmail) {
    const email = request.auth?.token?.email || suppliedEmail;
    if (email == null || (typeof email === 'string' && !email.trim())) return '';
    if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        throw new HttpsError('invalid-argument', 'To‘g‘ri email manzilini kiriting.');
    }
    return email.trim().toLowerCase();
}

function normalizeUzbekPhone(value) {
    if (typeof value !== 'string') {
        throw new HttpsError('invalid-argument', 'Telefon raqamini kiriting.');
    }

    let digits = value.replace(/\D/g, '');
    if (digits.startsWith('998')) digits = digits.slice(3);
    if (digits.startsWith('0')) digits = digits.slice(1);
    if (!/^\d{9}$/.test(digits)) {
        throw new HttpsError('invalid-argument', 'Telefon raqamini +998 bilan to‘g‘ri kiriting.');
    }

    return `+998${digits}`;
}

function requirePassword(value) {
    if (typeof value !== 'string' || value.length < 8 || value.length > 128) {
        throw new HttpsError('invalid-argument', 'Parol 8–128 ta belgidan iborat bo‘lsin.');
    }
    return value;
}

async function hashPassword(password, salt) {
    const hash = await derivePasswordHash(password, salt, 64);
    return Buffer.from(hash).toString('hex');
}

exports.registerPhonePassword = onCall(async request => {
    const data = request.data || {};
    const name = requireText(data.name, 'Ism', 100);
    const phone = normalizeUzbekPhone(data.phone);
    const address = requireText(data.address, 'Manzil', 200);
    const password = requirePassword(data.password);
    const phoneHash = hashSender(phone);
    const credentialRef = db.collection('phoneCredentials').doc(phoneHash);
    const uid = randomUUID().replace(/-/g, '');
    const salt = randomBytes(16).toString('hex');
    await limitPhoneAuthRequests(request, phoneHash, 'phone_register', 3, 60 * 60 * 1000);
    const passwordHash = await hashPassword(password, salt);

    await db.runTransaction(async transaction => {
        const existingCredential = await transaction.get(credentialRef);
        if (existingCredential.exists) {
            throw new HttpsError('already-exists', 'Bu telefon raqami allaqachon ro‘yxatdan o‘tgan.');
        }

        transaction.create(credentialRef, {
            uid,
            salt,
            passwordHash,
            createdAt: admin.firestore.FieldValue.serverTimestamp()
        });
        transaction.create(db.collection('users').doc(uid), {
            name,
            email: '',
            phone,
            address,
            authProvider: 'phone-password',
            createdAt: admin.firestore.FieldValue.serverTimestamp()
        });
    });

    return { uid, name, phone, address };
});

exports.loginPhonePassword = onCall(async request => {
    const data = request.data || {};
    const phone = normalizeUzbekPhone(data.phone);
    const password = requirePassword(data.password);
    const phoneHash = hashSender(phone);
    const credentialRef = db.collection('phoneCredentials').doc(phoneHash);

    await limitPhoneAuthRequests(request, phoneHash, 'phone_login', 5, 15 * 60 * 1000);
    const credentialSnapshot = await credentialRef.get();
    const credential = credentialSnapshot.exists ? credentialSnapshot.data() : null;
    const salt = credential?.salt || '00000000000000000000000000000000';
    const candidateHash = await hashPassword(password, salt);
    const candidateBuffer = Buffer.from(candidateHash, 'hex');
    const expectedBuffer = Buffer.from(credential?.passwordHash || '0'.repeat(128), 'hex');
    const matches = candidateBuffer.length === expectedBuffer.length &&
        timingSafeEqual(candidateBuffer, expectedBuffer);

    if (!credential || !matches) {
        throw new HttpsError('unauthenticated', 'Telefon raqam yoki parol noto‘g‘ri.');
    }

    const profileRef = db.collection('users').doc(credential.uid);
    const profileSnapshot = await profileRef.get();
    if (!profileSnapshot.exists) {
        logger.error('Phone account profile is missing.', { uid: credential.uid });
        throw new HttpsError('failed-precondition', 'Hisob profili topilmadi. Administratorga murojaat qiling.');
    }

    const profile = profileSnapshot.data();
    const token = await admin.auth().createCustomToken(credential.uid);
    return {
        token,
        uid: credential.uid,
        name: profile.name || '',
        phone: profile.phone || phone,
        address: profile.address || ''
    };
});

exports.submitGlobalMessage = onCall(async request => {
    const data = request.data || {};
    const email = getEmail(request, data.email);
    const name = requireText(data.name, 'Ism', 100);
    const message = requireText(data.message, 'Xabar', 2000);
    const senderId = getSenderId(request, email);

    await checkMessageLanguage(senderId, `${name}\n${message}`);
    await consumeRateLimit(senderId, 'message', 3, 10 * 60 * 1000);

    const messageRef = await db.collection('globalMessages').add({
        name,
        email,
        message,
        senderId,
        status: 'new',
        createdAt: admin.firestore.FieldValue.serverTimestamp()
    });

    return { success: true, id: messageRef.id };
});

exports.submitRating = onCall(async request => {
    const data = request.data || {};
    const productId = requireText(data.productId, 'Mahsulot', 120);
    const productName = requireText(data.productName, 'Mahsulot nomi', 120);
    const score = Number(data.score);
    const comment = typeof data.comment === 'string' ? data.comment.trim() : '';

    if (!request.auth) {
        throw new HttpsError('unauthenticated', 'Reyting yuborish uchun avval hisobingizga kiring.');
    }
    if (!/^[a-zA-Z0-9_-]+$/.test(productId)) {
        throw new HttpsError('invalid-argument', 'Mahsulot identifikatori noto‘g‘ri.');
    }
    if (!Number.isInteger(score) || score < 1 || score > 5 || comment.length > 800) {
        throw new HttpsError('invalid-argument', 'Reytingni 1–5 oralig‘ida tanlang.');
    }

    const senderId = request.auth.uid;
    await checkMessageLanguage(senderId, comment);
    await consumeRateLimit(senderId, `rating_${productId}`, 5, 24 * 60 * 60 * 1000);

    const ratingRef = db.collection('ratings').doc(`${productId}_${senderId}`);
    const productStatsRef = db.collection('productRatingStats').doc(productId);
    const globalStatsRef = db.collection('ratingStats').doc('global');
    await db.runTransaction(async transaction => {
        const [ratingSnapshot, productStatsSnapshot, globalStatsSnapshot] = await Promise.all([
            transaction.get(ratingRef),
            transaction.get(productStatsRef),
            transaction.get(globalStatsRef)
        ]);
        if (ratingSnapshot.exists) {
            throw new HttpsError('already-exists', 'Bu mahsulotga avval baho bergansiz.');
        }

        const updateStats = function (snapshot) {
            const previous = snapshot.exists ? snapshot.data() : {};
            const scoreCounts = { ...(previous.scoreCounts || {}) };
            scoreCounts[String(score)] = (scoreCounts[String(score)] || 0) + 1;
            const count = (previous.count || 0) + 1;
            const scoreSum = (previous.scoreSum || 0) + score;
            return { count, scoreSum, average: scoreSum / count, scoreCounts };
        };

        transaction.set(ratingRef, {
            productId,
            productName,
            score,
            comment,
            authorName: request.auth.token.name || request.auth.token.phone_number || 'Mijoz',
            createdAt: admin.firestore.FieldValue.serverTimestamp()
        });
        transaction.set(productStatsRef, {
            productId,
            productName,
            ...updateStats(productStatsSnapshot),
            updatedAt: admin.firestore.FieldValue.serverTimestamp()
        });
        transaction.set(globalStatsRef, {
            ...updateStats(globalStatsSnapshot),
            updatedAt: admin.firestore.FieldValue.serverTimestamp()
        });
    });

    return { success: true };
});

exports.getProductLikeSummary = onCall(async request => {
    const data = request.data || {};
    const productId = requireText(data.productId, 'Mahsulot', 120);
    if (!/^[a-zA-Z0-9_-]+$/.test(productId)) {
        throw new HttpsError('invalid-argument', 'Mahsulot identifikatori noto‘g‘ri.');
    }

    const statsRef = db.collection('productLikeStats').doc(productId);
    const [statsSnapshot, likeSnapshot] = await Promise.all([
        statsRef.get(),
        request.auth
            ? db.collection('productLikes').doc(productId).collection('users').doc(request.auth.uid).get()
            : Promise.resolve(null)
    ]);
    const storedCount = statsSnapshot.exists ? statsSnapshot.get('count') : 0;
    const count = Number.isSafeInteger(storedCount) && storedCount >= 0 ? storedCount : 0;

    return { count, liked: Boolean(likeSnapshot?.exists) };
});

exports.toggleProductLike = onCall(async request => {
    if (!request.auth) {
        throw new HttpsError('unauthenticated', 'Yoqtirish uchun avval hisobingizga kiring.');
    }

    const data = request.data || {};
    const productId = requireText(data.productId, 'Mahsulot', 120);
    if (!/^[a-zA-Z0-9_-]+$/.test(productId)) {
        throw new HttpsError('invalid-argument', 'Mahsulot identifikatori noto‘g‘ri.');
    }

    const uid = request.auth.uid;
    await consumeRateLimit(uid, `product_like_${productId}`, 60, 60 * 60 * 1000);

    const likeRef = db.collection('productLikes').doc(productId).collection('users').doc(uid);
    const statsRef = db.collection('productLikeStats').doc(productId);
    return db.runTransaction(async transaction => {
        const [likeSnapshot, statsSnapshot] = await Promise.all([
            transaction.get(likeRef),
            transaction.get(statsRef)
        ]);
        const storedCount = statsSnapshot.exists ? statsSnapshot.get('count') : 0;
        const currentCount = Number.isSafeInteger(storedCount) && storedCount >= 0 ? storedCount : 0;

        if (likeSnapshot.exists) {
            const count = Math.max(0, currentCount - 1);
            transaction.delete(likeRef);
            transaction.set(statsRef, {
                productId,
                count,
                updatedAt: admin.firestore.FieldValue.serverTimestamp()
            }, { merge: true });
            return { count, liked: false };
        }

        const count = currentCount + 1;
        transaction.create(likeRef, {
            productId,
            userId: uid,
            createdAt: admin.firestore.FieldValue.serverTimestamp()
        });
        transaction.set(statsRef, {
            productId,
            count,
            updatedAt: admin.firestore.FieldValue.serverTimestamp()
        }, { merge: true });
        return { count, liked: true };
    });
});

exports.submitOrder = onCall(async request => {
    const data = request.data || {};
    const name = requireText(data.name, 'Ism', 100);
    const email = getOptionalEmail(request, data.email);
    const phone = requireText(data.phone, 'Telefon', 40);
    const items = data.items;
    const deadlineRequired = data.deadlineRequired === true;
    const deadlineDate = typeof data.deadlineDate === 'string' ? data.deadlineDate.trim() : '';
    if (deadlineRequired && !/^\d{4}-\d{2}-\d{2}$/.test(deadlineDate)) {
        throw new HttpsError('invalid-argument', 'Kerakli sanani tanlang.');
    }

    if (!Array.isArray(items) || items.length < 1 || items.length > 30) {
        throw new HttpsError('invalid-argument', 'Savatda 1–30 ta mahsulot bo‘lishi kerak.');
    }

    const normalizedItems = items.map(item => {
        const quantity = Number(item?.quantity);
        const price = Number(item?.price);
        if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99 ||
            !Number.isFinite(price) || price <= 0) {
            throw new HttpsError('invalid-argument', 'Savatdagi mahsulot miqdori yoki narxi noto‘g‘ri.');
        }
        return {
            productId: requireText(item.productId, 'Mahsulot', 120),
            name: requireText(item.name, 'Mahsulot nomi', 120),
            unit: typeof item.unit === 'string' ? item.unit.slice(0, 24) : '',
            price,
            quantity
        };
    });
    const senderId = getSenderId(request, email);
    await assertSenderNotBlocked(senderId);
    await consumeRateLimit(senderId, 'order', 5, 60 * 60 * 1000);

    const totalEstimate = normalizedItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
    const orderRef = await db.collection('orders').add({
        name,
        email,
        phone,
        items: normalizedItems,
        totalEstimate,
        deadlineRequired,
        deadlineDate: deadlineRequired ? deadlineDate : '',
        status: 'new',
        createdAt: admin.firestore.FieldValue.serverTimestamp()
    });

    return { success: true, id: orderRef.id };
});

exports.manageAdminStaff = onCall(async request => {
    if (!isAdminBoss(request)) {
        throw new HttpsError('permission-denied', 'Xodim ruxsatlarini faqat boshliq boshqarishi mumkin.');
    }

    const data = request.data || {};
    if (data.action === 'list') {
        const staff = [];
        let pageToken;
        do {
            const page = await admin.auth().listUsers(1000, pageToken);
            page.users.forEach(function (user) {
                const sections = user.customClaims?.adminSections;
                if (!Array.isArray(sections) || sections.length === 0) return;
                staff.push({
                    uid: user.uid,
                    email: user.email || '',
                    displayName: user.displayName || '',
                    roleName: user.customClaims.adminRole || 'Xodim',
                    sections: sections.filter(section => adminSections.includes(section))
                });
            });
            pageToken = page.pageToken;
        } while (pageToken);

        return {
            staff: [{
                uid: request.auth.uid,
                email: request.auth.token.email,
                displayName: request.auth.token.name || 'Muhammadali',
                roleName: 'Boshliq',
                sections: adminSections,
                isBoss: true
            }, ...staff]
        };
    }

    if (data.action === 'save') {
        const email = typeof data.email === 'string' ? data.email.trim().toLowerCase() : '';
        const roleName = typeof data.roleName === 'string' ? data.roleName.trim() : '';
        const sections = Array.isArray(data.sections) ? [...new Set(data.sections)] : [];
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
            email === adminOwnerEmail ||
            !roleName ||
            roleName.length > 30 ||
            sections.length === 0 ||
            sections.some(section => !adminSections.includes(section))) {
            throw new HttpsError('invalid-argument', 'Email, rol nomi yoki bo‘lim ruxsatlari noto‘g‘ri.');
        }

        let targetUser;
        try {
            targetUser = await admin.auth().getUserByEmail(email);
        } catch (error) {
            if (error.code === 'auth/user-not-found') {
                throw new HttpsError('failed-precondition', 'Bu email bilan ro‘yxatdan o‘tgan hisob topilmadi.');
            }
            throw error;
        }
        if (!targetUser.emailVerified) {
            throw new HttpsError('failed-precondition', 'Xodim hisobi email manzilini tasdiqlagan bo‘lishi kerak.');
        }

        await admin.auth().setCustomUserClaims(targetUser.uid, {
            ...targetUser.customClaims,
            adminRole: roleName,
            adminSections: sections
        });
        await admin.auth().revokeRefreshTokens(targetUser.uid);
        return { success: true };
    }

    if (data.action === 'remove') {
        const uid = typeof data.uid === 'string' ? data.uid.trim() : '';
        if (!uid || uid === request.auth.uid) {
            throw new HttpsError('invalid-argument', 'Boshliq hisobini bu ro‘yxatdan o‘chirib bo‘lmaydi.');
        }
        const targetUser = await admin.auth().getUser(uid);
        if (targetUser.email?.toLowerCase() === adminOwnerEmail) {
            throw new HttpsError('failed-precondition', 'Asosiy boshliq hisobini o‘zgartirib bo‘lmaydi.');
        }
        const claims = { ...targetUser.customClaims };
        delete claims.adminRole;
        delete claims.adminSections;
        await admin.auth().setCustomUserClaims(uid, claims);
        await admin.auth().revokeRefreshTokens(uid);
        return { success: true };
    }

    throw new HttpsError('invalid-argument', 'Xodimlar uchun amal noto‘g‘ri.');
});

exports.setOrderSchedule = onCall(async request => {
    if (!hasAdminSection(request, 'orders')) {
        throw new HttpsError('permission-denied', 'Buyurtma muddatini o‘zgartirish uchun ruxsat yo‘q.');
    }

    const data = request.data || {};
    const orderId = requireText(data.orderId, 'Zakaz raqami', 120);
    const status = typeof data.status === 'string' ? data.status : 'new';
    const allowedStatuses = ['new', 'contacted', 'scheduled', 'completed', 'cancelled'];
    if (!allowedStatuses.includes(status)) {
        throw new HttpsError('invalid-argument', 'Zakaz holati noto‘g‘ri.');
    }

    const scheduledAtValue = typeof data.scheduledAt === 'string' ? data.scheduledAt.trim() : '';
    if (!scheduledAtValue) {
        throw new HttpsError('invalid-argument', 'Aniq sana-vaqtni tanlang.');
    }
    const scheduledAt = new Date(scheduledAtValue);
    if (Number.isNaN(scheduledAt.getTime())) {
        throw new HttpsError('invalid-argument', 'Sana-vaqt noto‘g‘ri.');
    }

    await db.collection('orders').doc(orderId).set({
        status,
        scheduledAt: admin.firestore.Timestamp.fromDate(scheduledAt),
        scheduledAtUpdatedAt: admin.firestore.FieldValue.serverTimestamp()
    }, { merge: true });

    return { success: true };
});

exports.onNewUser = functionsV1.auth.user().onCreate(async user => {
    const userRef = db.collection('users').doc(user.uid);
    const existingSnapshot = await userRef.get();
    const existingProfile = existingSnapshot.exists ? existingSnapshot.data() : {};
    const name = existingProfile.name || user.displayName || user.email || user.phoneNumber || 'Yangi foydalanuvchi';
    await userRef.set({
        name,
        email: user.email || existingProfile.email || '',
        phone: user.phoneNumber || existingProfile.phone || '',
        createdAt: existingProfile.createdAt || admin.firestore.FieldValue.serverTimestamp()
    }, { merge: true });
    await createNotification('newUser', 'Yangi foydalanuvchi', `${name} ro‘yxatdan o‘tdi.`, user.uid);
});

exports.onPhoneAccountRegistered = onDocumentCreated({
    document: 'phoneCredentials/{phoneHash}',
    retry: true
}, async event => {
    const credential = event.data.data();
    const profileSnapshot = await db.collection('users').doc(credential.uid).get();
    if (!profileSnapshot.exists) {
        throw new Error(`Phone account profile is missing for ${credential.uid}.`);
    }

    const profile = profileSnapshot.data();
    await createNotification(
        'newUser',
        'Yangi foydalanuvchi',
        `${profile.name} (${profile.phone}) ro‘yxatdan o‘tdi.`,
        credential.uid
    );
});

exports.onNewOrder = onDocumentCreated({ document: 'orders/{orderId}', retry: true }, async event => {
    const order = event.data.data();
    const itemNames = order.items.map(item => `${item.name} × ${item.quantity}`).join(', ');
    const deadline = order.deadlineRequired
        ? ` · Kerakli sana: ${order.deadlineDate}`
        : ' · Muddat kerak emas';
    await createNotification(
        'newOrder',
        'Yangi zakaz so‘rovi',
        `${order.name} · ${order.phone} · ${itemNames}${deadline} · Taxminiy summa: ${new Intl.NumberFormat('uz-UZ').format(order.totalEstimate)} so‘m`,
        event.params.orderId
    );
});

exports.onNewRating = onDocumentCreated({ document: 'ratings/{ratingId}', retry: true }, async event => {
    const rating = event.data.data();
    await createNotification(
        'newRating',
        'Yangi reyting yoki izoh',
        `${rating.productName}: ${rating.score}/5${rating.comment ? ` · ${rating.comment}` : ''}`,
        event.params.ratingId
    );
});

exports.onNewGlobalMessage = onDocumentCreated({ document: 'globalMessages/{messageId}', retry: true }, async event => {
    const message = event.data.data();
    await createNotification(
        'newMessage',
        'Bosh sahifadan yangi xabar',
        `${message.name} (${message.email}): ${message.message}`,
        event.params.messageId
    );
});

exports.onProductStockChanged = onDocumentUpdated({ document: 'products/{productId}', retry: true }, async event => {
    const beforeStock = event.data.before.get('stock');
    const afterStock = event.data.after.get('stock');

    if (typeof beforeStock !== 'number' || typeof afterStock !== 'number' ||
        beforeStock <= 0 || afterStock !== 0) {
        return;
    }

    const product = event.data.after.data();
    await createNotification(
        'outOfStock',
        'Mahsulot tugadi',
        `${product.name || event.params.productId} omborda qolmadi.`,
        event.params.productId
    );
});

exports.onNotificationCreated = onDocumentCreated({
    document: 'notifications/{notificationId}',
    retry: true,
    secrets: [telegramBotToken, telegramGroupId, telegramOrderGroupId]
}, async event => {
    await sendTelegramNotification(event.data);
});

exports.publishScheduledPosts = functionsV1.pubsub.schedule('every 1 minutes').onRun(async () => {
    const now = admin.firestore.Timestamp.now();
    const scheduledSnapshot = await db.collection('posts')
        .where('status', '==', 'scheduled')
        .get();
    const expiredSnapshot = await db.collection('posts')
        .where('status', '==', 'published')
        .get();
    const batch = db.batch();
    let updatedCount = 0;

    scheduledSnapshot.docs.forEach(documentSnapshot => {
        const data = documentSnapshot.data();
        const scheduledAt = data.scheduled_at;
        if (!scheduledAt || scheduledAt.toMillis() > now.toMillis()) return;
        batch.update(documentSnapshot.ref, {
            status: 'published',
            published_at: admin.firestore.FieldValue.serverTimestamp(),
            updated_at: admin.firestore.FieldValue.serverTimestamp()
        });
        updatedCount += 1;
    });

    expiredSnapshot.docs.forEach(documentSnapshot => {
        const data = documentSnapshot.data();
        const expiresAt = data.expires_at;
        if (!expiresAt || expiresAt.toMillis() > now.toMillis()) return;
        batch.update(documentSnapshot.ref, {
            status: 'archived',
            updated_at: admin.firestore.FieldValue.serverTimestamp()
        });
        updatedCount += 1;
    });

    if (updatedCount > 0) await batch.commit();
    logger.info('Post schedule job completed', { updatedCount });
});
