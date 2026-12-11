const crypto = require('node:crypto');
const { getFirebaseAdmin } = require('./firebase-admin');

const PAYMENT_WINDOW_MS = 30 * 60 * 1000;
const PRO_DURATION_MS = 30 * 24 * 60 * 60 * 1000;
const DEFAULT_PLANS = [
    { id: 'bronze', name: 'BRONZE', price: 19000, discount: 1 },
    { id: 'silver', name: 'SILVER', price: 29000, discount: 2 },
    { id: 'vip', name: 'VIP', price: 49000, discount: 3 },
    { id: 'gold', name: 'GOLD', price: 59000, discount: 4 }
];

function jsonResponse(statusCode, body) {
    return {
        statusCode,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
    };
}

function getClickConfig(env = process.env) {
    const merchantId = String(env.CLICK_MERCHANT_ID || '').trim();
    const serviceId = String(env.CLICK_SERVICE_ID || '').trim();
    const secretKey = String(env.CLICK_SECRET_KEY || '').trim();

    return {
        merchantId,
        serviceId,
        secretKey,
        returnUrl: String(env.CLICK_RETURN_URL || '').trim(),
        ready: /^\d+$/.test(merchantId) && /^\d+$/.test(serviceId) && Boolean(secretKey)
    };
}

function getText(value) {
    if (typeof value === 'string') return value;
    if (typeof value === 'number' && Number.isFinite(value)) return String(value);
    return '';
}

function parseJsonBody(body) {
    try {
        return JSON.parse(body || '{}');
    } catch (error) {
        return null;
    }
}

function parseClickPayload(event) {
    let body = event.body || '';
    if (event.isBase64Encoded) {
        body = Buffer.from(body, 'base64').toString('utf8');
    }
    if (typeof body !== 'string') return null;

    const trimmed = body.trim();
    if (!trimmed) return {};
    if (trimmed.startsWith('{')) return parseJsonBody(trimmed);

    return Object.fromEntries(new URLSearchParams(body));
}

function buildClickSignature(data, secretKey, action) {
    const commonParts = [
        getText(data.click_trans_id),
        getText(data.service_id),
        secretKey,
        getText(data.merchant_trans_id)
    ];
    if (action === 1) commonParts.push(getText(data.merchant_prepare_id));
    commonParts.push(
        getText(data.amount),
        getText(data.action),
        getText(data.sign_time)
    );

    return crypto.createHash('md5').update(commonParts.join('')).digest('hex');
}

function hasValidClickSignature(data, secretKey, action) {
    const suppliedSignature = getText(data.sign_string).toLowerCase();
    if (!/^[a-f0-9]{32}$/.test(suppliedSignature)) return false;

    const expectedSignature = buildClickSignature(data, secretKey, action);
    return crypto.timingSafeEqual(
        Buffer.from(suppliedSignature, 'hex'),
        Buffer.from(expectedSignature, 'hex')
    );
}

function buildClickPaymentUrl(config, payment) {
    const url = new URL('https://my.click.uz/services/pay/');
    url.searchParams.set('service_id', config.serviceId);
    url.searchParams.set('merchant_id', config.merchantId);
    url.searchParams.set('amount', Number(payment.amount).toFixed(2));
    url.searchParams.set('transaction_param', payment.id);
    if (config.returnUrl) url.searchParams.set('return_url', config.returnUrl);
    return url.toString();
}

function getNextCounterValue(snapshot) {
    const currentValue = snapshot.exists ? Number(snapshot.get('value')) : 0;
    if (!Number.isSafeInteger(currentValue) || currentValue < 0 || currentValue >= 2147483647) {
        throw new Error('Click tranzaksiya raqamlari tugadi yoki noto‘g‘ri.');
    }
    return currentValue + 1;
}

function getPrepareDecision(status, sameClickTransaction) {
    if (status === 'paid') return { error: -4, note: 'Already paid' };
    if (status === 'cancelled') return { error: -9, note: 'Transaction cancelled' };
    if (status === 'prepared') {
        return sameClickTransaction
            ? { success: true, duplicate: true }
            : { error: -8, note: 'Another CLICK transaction is already prepared' };
    }
    if (status !== 'pending') return { error: -8, note: 'Invalid payment state' };
    return { success: true, duplicate: false };
}

function getCompleteDecision(status, clickError) {
    if (status === 'paid') return { error: -4, note: 'Already paid' };
    if (status === 'cancelled') return { error: -9, note: 'Transaction cancelled' };
    if (status !== 'prepared') return { error: -6, note: 'Transaction does not exist' };
    if (clickError !== 0) return { cancelled: true, error: -9, note: 'Transaction cancelled' };
    return { success: true };
}

function clickResult(data, action, error, errorNote, merchantId) {
    const result = {
        click_trans_id: getText(data.click_trans_id),
        merchant_trans_id: getText(data.merchant_trans_id),
        error,
        error_note: errorNote
    };

    if (action === 0) {
        result.merchant_prepare_id = merchantId || Number(data.merchant_prepare_id) || 0;
    } else {
        result.merchant_confirm_id = merchantId || Number(data.merchant_confirm_id) || 0;
    }
    return jsonResponse(200, result);
}

function isValidAmount(value) {
    const amount = Number(value);
    return Number.isFinite(amount) && amount > 0;
}

async function getPlan(db, planId) {
    const fallback = DEFAULT_PLANS.find(plan => plan.id === planId);
    if (!fallback) return null;

    const snapshot = await db.collection('siteSettings').doc('proPlans').get();
    const savedPlans = snapshot.exists ? snapshot.get('plans') : null;
    const savedPlan = Array.isArray(savedPlans) && savedPlans.length >= 5
        ? savedPlans.find(plan => plan.id === planId)
        : null;
    const plan = { ...fallback, ...(savedPlan || {}) };
    const price = Number(plan.price);

    if (!Number.isSafeInteger(price) || price <= 0) return null;
    return {
        id: fallback.id,
        name: typeof plan.name === 'string' && plan.name.trim()
            ? plan.name.trim().slice(0, 80)
            : fallback.name,
        price,
        discount: Number.isFinite(Number(plan.discount)) ? Number(plan.discount) : fallback.discount
    };
}

async function startProPayment(event, dependencies = {}) {
    if (event.httpMethod === 'OPTIONS') return jsonResponse(204, {});
    if (event.httpMethod !== 'POST') {
        return jsonResponse(405, { success: false, message: 'Faqat POST so‘rovi qabul qilinadi.' });
    }

    const config = getClickConfig(dependencies.env || process.env);
    if (!config.ready) {
        return jsonResponse(503, {
            success: false,
            message: 'Click Merchant ma’lumotlari serverga sozlanmaguncha PRO to‘lovi yoqilmaydi.'
        });
    }

    const body = parseJsonBody(event.body);
    const planId = typeof body?.planId === 'string' ? body.planId.trim() : '';
    if (!planId) {
        return jsonResponse(400, { success: false, message: 'PRO tarifini tanlang.' });
    }

    const headers = event.headers || {};
    const authorization = headers.authorization || headers.Authorization || '';
    const tokenMatch = /^Bearer\s+(.+)$/i.exec(authorization);
    if (!tokenMatch) {
        return jsonResponse(401, { success: false, message: 'Tarif sotib olish uchun hisobingizga kiring.' });
    }

    let firebase;
    let user;
    try {
        firebase = (dependencies.getFirebaseAdmin || getFirebaseAdmin)();
        user = await firebase.auth().verifyIdToken(tokenMatch[1]);
    } catch (error) {
        console.error('PRO xaridi uchun Firebase login tekshiruvi bajarilmadi:', error.message);
        return jsonResponse(401, {
            success: false,
            message: 'Hisobingizni tekshirib bo‘lmadi. Qayta kirib urinib ko‘ring.'
        });
    }

    try {
        const db = firebase.firestore();
        const plan = await getPlan(db, planId);
        if (!plan) {
            return jsonResponse(400, {
                success: false,
                message: 'Bu tarif hozir sotib olinmaydi. Tarif narxini administrator tekshirsin.'
            });
        }

        const now = Date.now();
        const paymentId = crypto.randomUUID().replace(/-/g, '');
        const paymentRef = db.collection('proPayments').doc(paymentId);
        const lockRef = db.collection('proPaymentLocks').doc(user.uid);
        const counterRef = db.collection('proPaymentCounters').doc('merchantPrepareId');
        const timestamp = firebase.firestore.Timestamp;

        const payment = await db.runTransaction(async transaction => {
            const lockSnapshot = await transaction.get(lockRef);
            let existingPaymentSnapshot = null;
            let existingPaymentRef = null;
            if (lockSnapshot.exists && typeof lockSnapshot.get('paymentId') === 'string') {
                existingPaymentRef = db.collection('proPayments').doc(lockSnapshot.get('paymentId'));
                existingPaymentSnapshot = await transaction.get(existingPaymentRef);
            }

            if (existingPaymentSnapshot?.exists) {
                const existing = existingPaymentSnapshot.data();
                const expiresAt = existing.expiresAt?.toMillis?.() || 0;
                if (existing.status === 'prepared' || (existing.status === 'pending' && expiresAt > now)) {
                    return {
                        id: existingPaymentSnapshot.id,
                        amount: existing.amount,
                        reused: true
                    };
                }
            }

            const counterSnapshot = await transaction.get(counterRef);
            const merchantPrepareId = getNextCounterValue(counterSnapshot);
            const expiresAt = now + PAYMENT_WINDOW_MS;
            transaction.create(paymentRef, {
                uid: user.uid,
                planId: plan.id,
                planName: plan.name,
                discount: plan.discount,
                amount: plan.price,
                currency: 'UZS',
                durationDays: 30,
                status: 'pending',
                merchantPrepareId,
                source: 'click',
                createdAt: timestamp.fromMillis(now),
                expiresAt: timestamp.fromMillis(expiresAt)
            });
            transaction.set(counterRef, { value: merchantPrepareId });
            transaction.set(lockRef, {
                paymentId,
                expiresAt: timestamp.fromMillis(expiresAt)
            });

            return { id: paymentId, amount: plan.price, reused: false };
        });

        return jsonResponse(200, {
            success: true,
            paymentId: payment.id,
            paymentUrl: buildClickPaymentUrl(config, payment)
        });
    } catch (error) {
        console.error('PRO to‘lov sessiyasi yaratilmadi:', error.message);
        return jsonResponse(503, {
            success: false,
            message: 'To‘lov so‘rovini tayyorlab bo‘lmadi. Server sozlamalarini tekshiring.'
        });
    }
}

async function handlePrepare(data, db, firebase, now) {
    const merchantTransId = getText(data.merchant_trans_id);
    if (!/^[a-f0-9]{32}$/i.test(merchantTransId)) {
        return clickResult(data, 0, -5, 'User does not exist');
    }
    if (!/^\d+$/.test(getText(data.click_trans_id)) ||
        !/^\d+$/.test(getText(data.click_paydoc_id)) ||
        !Number.isInteger(Number(data.error))) {
        return clickResult(data, 0, -8, 'Invalid request');
    }

    const paymentRef = db.collection('proPayments').doc(merchantTransId);
    const clickTransactionRef = db.collection('clickTransactions').doc(getText(data.click_trans_id));
    return db.runTransaction(async transaction => {
        const [paymentSnapshot, clickSnapshot] = await Promise.all([
            transaction.get(paymentRef),
            transaction.get(clickTransactionRef)
        ]);
        if (!paymentSnapshot.exists) return clickResult(data, 0, -5, 'User does not exist');

        const payment = paymentSnapshot.data();
        if (!isValidAmount(data.amount) || Number(data.amount) !== payment.amount) {
            return clickResult(data, 0, -2, 'Incorrect parameter amount');
        }
        if (clickSnapshot.exists && clickSnapshot.get('merchantTransId') !== merchantTransId) {
            return clickResult(data, 0, -8, 'CLICK transaction is already assigned');
        }
        if (Number(data.error) !== 0) return clickResult(data, 0, -8, 'CLICK payment request failed');

        const sameClickTransaction = payment.clickTransId === getText(data.click_trans_id) &&
            payment.clickPaydocId === getText(data.click_paydoc_id);
        const decision = getPrepareDecision(payment.status, sameClickTransaction);
        if (decision.error) return clickResult(data, 0, decision.error, decision.note, payment.merchantPrepareId);
        if (decision.duplicate) {
            return clickResult(data, 0, 0, 'Success', payment.merchantPrepareId);
        }

        const expiresAt = payment.expiresAt?.toMillis?.() || 0;
        if (expiresAt <= now) return clickResult(data, 0, -5, 'Payment request expired');

        transaction.update(paymentRef, {
            status: 'prepared',
            clickTransId: getText(data.click_trans_id),
            clickPaydocId: getText(data.click_paydoc_id),
            preparedAt: firebase.firestore.Timestamp.fromMillis(now)
        });
        transaction.set(clickTransactionRef, {
            merchantTransId,
            status: 'prepared',
            createdAt: firebase.firestore.Timestamp.fromMillis(now)
        });
        return clickResult(data, 0, 0, 'Success', payment.merchantPrepareId);
    });
}

async function handleComplete(data, db, firebase, now) {
    const merchantTransId = getText(data.merchant_trans_id);
    if (!/^[a-f0-9]{32}$/i.test(merchantTransId)) {
        return clickResult(data, 1, -5, 'User does not exist');
    }
    if (!/^\d+$/.test(getText(data.click_trans_id)) ||
        !/^\d+$/.test(getText(data.click_paydoc_id)) ||
        !/^\d+$/.test(getText(data.merchant_prepare_id)) ||
        !Number.isInteger(Number(data.error))) {
        return clickResult(data, 1, -8, 'Invalid request');
    }

    const paymentRef = db.collection('proPayments').doc(merchantTransId);
    const clickTransactionRef = db.collection('clickTransactions').doc(getText(data.click_trans_id));
    const counterRef = db.collection('proPaymentCounters').doc('merchantConfirmId');

    return db.runTransaction(async transaction => {
        const [paymentSnapshot, clickSnapshot] = await Promise.all([
            transaction.get(paymentRef),
            transaction.get(clickTransactionRef)
        ]);
        if (!paymentSnapshot.exists) return clickResult(data, 1, -5, 'User does not exist');

        const payment = paymentSnapshot.data();
        if (!isValidAmount(data.amount) || Number(data.amount) !== payment.amount) {
            return clickResult(data, 1, -2, 'Incorrect parameter amount');
        }
        if (payment.clickTransId !== getText(data.click_trans_id) ||
            Number(data.merchant_prepare_id) !== payment.merchantPrepareId ||
            !clickSnapshot.exists ||
            clickSnapshot.get('merchantTransId') !== merchantTransId) {
            return clickResult(data, 1, -6, 'Transaction does not exist', payment.merchantConfirmId);
        }

        const decision = getCompleteDecision(payment.status, Number(data.error));
        if (decision.error) {
            if (decision.cancelled) {
                const lockRef = db.collection('proPaymentLocks').doc(payment.uid);
                const lockSnapshot = await transaction.get(lockRef);
                transaction.update(paymentRef, {
                    status: 'cancelled',
                    cancelledAt: firebase.firestore.Timestamp.fromMillis(now),
                    clickError: Number(data.error)
                });
                transaction.set(clickTransactionRef, { status: 'cancelled' }, { merge: true });
                if (lockSnapshot.exists && lockSnapshot.get('paymentId') === merchantTransId) {
                    transaction.delete(lockRef);
                }
            }
            return clickResult(data, 1, decision.error, decision.note, payment.merchantConfirmId);
        }

        const [userSnapshot, counterSnapshot, lockSnapshot] = await Promise.all([
            transaction.get(db.collection('users').doc(payment.uid)),
            transaction.get(counterRef),
            transaction.get(db.collection('proPaymentLocks').doc(payment.uid))
        ]);
        const userDocRef = db.collection('users').doc(payment.uid);
        const confirmId = getNextCounterValue(counterSnapshot);
        const currentPro = userSnapshot.exists ? userSnapshot.get('pro') || {} : {};
        const existingExpiry = currentPro.expiresAt?.toMillis?.() || 0;
        const startsAt = Math.max(now, existingExpiry);
        const expiresAt = startsAt + PRO_DURATION_MS;
        const timestamp = firebase.firestore.Timestamp;

        transaction.update(paymentRef, {
            status: 'paid',
            merchantConfirmId: confirmId,
            clickPaydocId: getText(data.click_paydoc_id),
            paidAt: timestamp.fromMillis(now),
            proStartsAt: timestamp.fromMillis(startsAt),
            proExpiresAt: timestamp.fromMillis(expiresAt)
        });
        transaction.set(userDocRef, {
            pro: {
                active: true,
                planId: payment.planId,
                planName: payment.planName,
                discount: payment.discount,
                startsAt: timestamp.fromMillis(startsAt),
                expiresAt: timestamp.fromMillis(expiresAt),
                lastPaymentId: merchantTransId,
                updatedAt: timestamp.fromMillis(now)
            }
        }, { merge: true });
        transaction.set(clickTransactionRef, {
            status: 'paid',
            merchantConfirmId: confirmId,
            completedAt: timestamp.fromMillis(now)
        }, { merge: true });
        transaction.set(counterRef, { value: confirmId });
        if (lockSnapshot.exists && lockSnapshot.get('paymentId') === merchantTransId) {
            transaction.delete(db.collection('proPaymentLocks').doc(payment.uid));
        }

        return clickResult(data, 1, 0, 'Success', confirmId);
    });
}

async function clickMerchantCallback(event, dependencies = {}) {
    if (event.httpMethod !== 'POST') {
        return jsonResponse(405, { error: -8, error_note: 'Only POST is supported' });
    }

    const config = getClickConfig(dependencies.env || process.env);
    const data = parseClickPayload(event);
    if (!config.ready) {
        return clickResult(data || {}, Number(data?.action), -8, 'CLICK Merchant is not configured');
    }
    if (!data || typeof data !== 'object') {
        return clickResult({}, 0, -8, 'Invalid request');
    }

    const action = Number(data.action);
    if (action !== 0 && action !== 1) {
        return clickResult(data, 0, -3, 'Action not found');
    }
    if (!getText(data.click_trans_id) || !getText(data.merchant_trans_id) ||
        !getText(data.service_id) || !getText(data.click_paydoc_id) ||
        !getText(data.amount) || !getText(data.sign_time)) {
        return clickResult(data, action, -8, 'Required parameter is missing');
    }
    if (!hasValidClickSignature(data, config.secretKey, action)) {
        return clickResult(data, action, -1, 'SIGN CHECK FAILED!');
    }
    if (getText(data.service_id) !== config.serviceId) {
        return clickResult(data, action, -8, 'Incorrect service_id');
    }

    try {
        const firebase = (dependencies.getFirebaseAdmin || getFirebaseAdmin)();
        const db = firebase.firestore();
        const now = Date.now();
        return action === 0
            ? await handlePrepare(data, db, firebase, now)
            : await handleComplete(data, db, firebase, now);
    } catch (error) {
        console.error('CLICK callback bajarilmadi:', error.message);
        return clickResult(data, action, -7, 'Failed to update user');
    }
}

module.exports = {
    buildClickPaymentUrl,
    buildClickSignature,
    clickMerchantCallback,
    getClickConfig,
    getCompleteDecision,
    getPlan,
    getPrepareDecision,
    hasValidClickSignature,
    startProPayment
};
