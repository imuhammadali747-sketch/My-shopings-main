const { createHash } = require('node:crypto');
const { getFirebaseAdmin } = require('./_shared/firebase-admin');

const RATE_LIMIT = 5;
const RATE_WINDOW_MS = 60 * 60 * 1000;

function jsonResponse(statusCode, body) {
    return {
        statusCode,
        headers: {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'POST, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type',
            'Content-Type': 'application/json'
        },
        body: JSON.stringify(body)
    };
}

function isValidDateOnly(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

async function applyRateLimit(firebase, db, senderKey) {
    const senderHash = createHash('sha256').update(senderKey).digest('hex');
    const ref = db.collection('rateLimits').doc(`netlify_order_${senderHash}`);
    const now = Date.now();

    await db.runTransaction(async transaction => {
        const snapshot = await transaction.get(ref);
        const windowStart = snapshot.get('windowStart')?.toMillis() || 0;
        const count = windowStart > now - RATE_WINDOW_MS ? snapshot.get('count') || 0 : 0;
        if (count >= RATE_LIMIT) {
            const error = new Error('Juda ko‘p buyurtma so‘rovi yuborildi. Keyinroq qayta urinib ko‘ring.');
            error.statusCode = 429;
            throw error;
        }

        transaction.set(ref, {
            windowStart: firebase.firestore.Timestamp.fromMillis(
                windowStart > now - RATE_WINDOW_MS ? windowStart : now
            ),
            count: count + 1
        });
    });
}

async function saveOrderWithNumericId(db, order) {
    const counterRef = db.collection('orderCounters').doc('main');

    return db.runTransaction(async transaction => {
        const counterSnapshot = await transaction.get(counterRef);
        let nextNumber = Number(counterSnapshot.get('lastNumber'));
        if (!Number.isSafeInteger(nextNumber) || nextNumber < 1) {
            nextNumber = Date.now();
        }

        let orderRef;
        let orderSnapshot;
        do {
            nextNumber += 1;
            orderRef = db.collection('orders').doc(String(nextNumber));
            orderSnapshot = await transaction.get(orderRef);
        } while (orderSnapshot.exists);

        transaction.set(counterRef, { lastNumber: nextNumber }, { merge: true });
        transaction.set(orderRef, order);
        return String(nextNumber);
    });
}

async function sendOrderTelegram(order, orderId) {
    const token = process.env.TELEGRAM_BOT_TOKEN;
    const chatId = process.env.TELEGRAM_ORDER_GROUP_ID ||
        process.env.TELEGRAM_CHAT_ID ||
        process.env.TELEGRAM_GROUP_ID;
    if (!token || !chatId) {
        return { sent: false, message: 'Telegram bot token yoki buyurtma guruhi Netlify’da sozlanmagan.' };
    }

    const itemLines = order.items.map(item => `• ${item.name} × ${item.quantity}`).join('\n');
    const deadline = order.deadlineRequired
        ? `\nKerakli sana: ${order.deadlineDate}`
        : '\nMuddat kerak emas';
    const text = [
        '🛒 Yangi buyurtma so‘rovi',
        `Buyurtma raqami: ${orderId}`,
        `Ism: ${order.name}`,
        `Telefon: ${order.phone}`,
        order.email ? `Email: ${order.email}` : '',
        `Mahsulotlar:\n${itemLines}`,
        `Taxminiy summa: ${new Intl.NumberFormat('uz-UZ').format(order.totalEstimate)} so‘m${deadline}`
    ].filter(Boolean).join('\n').slice(0, 4000);

    const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: chatId, text })
    });
    const result = await response.json();
    if (!response.ok || !result.ok) {
        throw new Error(result.description || `Telegram HTTP ${response.status}`);
    }

    return { sent: true };
}

exports.handler = async function (event) {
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

    try {
        const name = typeof data.name === 'string' ? data.name.trim() : '';
        const phone = typeof data.phone === 'string' ? data.phone.trim() : '';
        const email = typeof data.email === 'string' ? data.email.trim().toLowerCase() : '';
        const deadlineRequired = data.deadlineRequired === true;
        const deadlineDate = typeof data.deadlineDate === 'string' ? data.deadlineDate.trim() : '';

        if (!name || name.length > 100 || !phone || phone.length > 40 ||
            (email && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)))) {
            return jsonResponse(400, { success: false, message: 'Ism, telefon yoki email noto‘g‘ri.' });
        }
        if (deadlineRequired && !isValidDateOnly(deadlineDate)) {
            return jsonResponse(400, { success: false, message: 'Kerakli sanani to‘g‘ri tanlang.' });
        }
        if (!Array.isArray(data.items) || data.items.length < 1 || data.items.length > 30) {
            return jsonResponse(400, { success: false, message: 'Savatda 1–30 ta mahsulot bo‘lishi kerak.' });
        }

        const items = data.items.map(item => {
            const productId = typeof item?.productId === 'string' ? item.productId.trim() : '';
            const itemName = typeof item?.name === 'string' ? item.name.trim() : '';
            const price = Number(item?.price);
            const quantity = Number(item?.quantity);
            if (!productId || productId.length > 120 || !itemName || itemName.length > 120 ||
                !Number.isFinite(price) || price <= 0 ||
                !Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
                throw Object.assign(new Error('Savatdagi mahsulot ma’lumoti noto‘g‘ri.'), { statusCode: 400 });
            }
            return {
                productId,
                name: itemName,
                price,
                unit: typeof item.unit === 'string' ? item.unit.slice(0, 24) : '',
                quantity
            };
        });

        const headers = event.headers || {};
        const clientIp = headers['x-nf-client-connection-ip'] ||
            headers['x-forwarded-for']?.split(',')[0]?.trim() ||
            'unknown';

        const order = {
            name,
            email,
            phone,
            items,
            totalEstimate: items.reduce((sum, item) => sum + item.price * item.quantity, 0),
            deadlineRequired,
            deadlineDate: deadlineRequired ? deadlineDate : '',
            status: 'new',
            source: 'netlify',
            createdAt: null
        };
        let orderId = String(Date.now());
        let savedToFirebase = false;

        try {
            const firebase = getFirebaseAdmin();
            const db = firebase.firestore();
            await applyRateLimit(firebase, db, email ? `email:${email}` : `ip:${clientIp}`);
            order.createdAt = firebase.firestore.FieldValue.serverTimestamp();
            orderId = await saveOrderWithNumericId(db, order);
            savedToFirebase = true;
        } catch (firebaseError) {
            if (firebaseError.statusCode === 429) throw firebaseError;
            console.error('Zakaz Firestorega saqlanmadi; Telegramga yuboriladi:', firebaseError.message);
        }

        let telegramResult;
        try {
            telegramResult = await sendOrderTelegram(order, orderId);
        } catch (error) {
            console.error('Buyurtma Telegram xabari yuborilmadi:', error.message);
            telegramResult = { sent: false, message: 'Buyurtma saqlandi, ammo Telegram xabari yuborilmadi.' };
        }

        return jsonResponse(200, {
            success: telegramResult.sent || savedToFirebase,
            id: orderId,
            savedToFirebase,
            telegramSent: telegramResult.sent,
            message: telegramResult.sent
                ? (savedToFirebase
                    ? 'Buyurtma saqlandi va Telegram xabari yuborildi.'
                    : 'Buyurtma Telegramga yuborildi.')
                : (savedToFirebase
                    ? 'Buyurtma saqlandi, ammo Telegram xabari yuborilmadi.'
                    : 'Buyurtma Firebase bazasiga va Telegramga yuborilmadi.')
        });
    } catch (error) {
        console.error('Buyurtma saqlanmadi:', error);
        return jsonResponse(error.statusCode || 500, {
            success: false,
            message: error.statusCode
                ? error.message
                : 'Buyurtma saqlanmadi. Netlify Functions va Firestore service account sozlamalarini tekshiring.'
        });
    }
};
