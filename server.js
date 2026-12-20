const path = require('path');
const fs = require('fs/promises');
const { randomUUID } = require('node:crypto');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const express = require('express');
const nodemailer = require('nodemailer');
const TelegramBot = require('node-telegram-bot-api');
const axios = require('axios');
const generateProductBack = require('./netlify/functions/_shared/generate-product-back');
const submitOrderFunction = require('./netlify/functions/submit-order');
const clickProStartFunction = require('./netlify/functions/click-pro-start');
const clickMerchantCallbackFunction = require('./netlify/functions/click-merchant-callback');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true }));
app.use((req, res, next) => {
    if (['/db.json', '/db.json.tmp'].includes(req.path.toLowerCase())) {
        return res.sendStatus(404);
    }
    next();
});
app.use(express.static(__dirname));
app.use((req, res, next) => {
    const origin = req.headers.origin;
    const allowedOrigins = new Set([
        'http://localhost:5500',
        'http://127.0.0.1:5500',
        'http://localhost:5501',
        'http://127.0.0.1:5501'
    ]);

    let isAllowedOrigin = Boolean(origin && allowedOrigins.has(origin));
    if (origin && !isAllowedOrigin) {
        try {
            const parsedOrigin = new URL(origin);
            isAllowedOrigin = ['localhost', '127.0.0.1', '[::1]'].includes(parsedOrigin.hostname) &&
                ['http:', 'https:'].includes(parsedOrigin.protocol);
        } catch {
            isAllowedOrigin = false;
        }
    }

    if (origin && isAllowedOrigin) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    }

    if (req.method === 'OPTIONS') {
        return res.sendStatus(204);
    }

    next();
});

app.get('/product/:productId', (req, res) => {
    if (!/^[a-z0-9][a-z0-9-]{0,99}$/i.test(req.params.productId)) {
        return res.sendStatus(404);
    }
    res.sendFile(path.join(__dirname, 'product.html'));
});

const databaseFile = path.join(__dirname, 'db.json');

async function readDatabase() {
    const contents = await fs.readFile(databaseFile, 'utf8');
    const database = JSON.parse(contents);
    if (!database || typeof database !== 'object' || Array.isArray(database)) {
        throw new Error('db.json noto‘g‘ri formatda.');
    }
    if (!Array.isArray(database.products)) database.products = [];
    return database;
}

async function writeDatabase(database) {
    const temporaryFile = `${databaseFile}.tmp`;
    await fs.writeFile(temporaryFile, `${JSON.stringify(database, null, 2)}\n`, 'utf8');
    await fs.rename(temporaryFile, databaseFile);
}

async function saveLocalOrder(data, orderId) {
    const database = await readDatabase();
    if (!Array.isArray(database.orders)) database.orders = [];

    const items = data.items.map(item => ({
        productId: item.productId,
        name: item.name,
        price: Number(item.price),
        unit: typeof item.unit === 'string' ? item.unit : '',
        quantity: Number(item.quantity)
    }));
    const id = typeof orderId === 'string' && orderId.trim()
        ? orderId.trim()
        : randomUUID();
    const existingOrder = database.orders.find(order => order && order.id === id);
    const savedOrder = {
        id,
        name: data.name,
        phone: data.phone,
        email: data.email || '',
        items,
        totalEstimate: items.reduce((sum, item) => sum + item.price * item.quantity, 0),
        deadlineRequired: data.deadlineRequired === true,
        deadlineDate: data.deadlineRequired === true ? data.deadlineDate || '' : '',
        status: existingOrder?.status || 'new',
        source: 'local',
        createdAt: existingOrder?.createdAt || new Date().toISOString()
    };

    const orderIndex = database.orders.findIndex(order => order && order.id === id);
    if (orderIndex === -1) {
        database.orders.push(savedOrder);
    } else {
        database.orders[orderIndex] = savedOrder;
    }
    await writeDatabase(database);
    return savedOrder;
}

function isLocalRequest(req) {
    return new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']).has(req.socket.remoteAddress);
}

function validateProduct(product, id) {
    if (!product || typeof product !== 'object' || Array.isArray(product)) return null;
    if (!/^[a-z0-9][a-z0-9-]{0,99}$/i.test(id)) return null;
    if (typeof product.name !== 'string' || !product.name.trim() || product.name.length > 150) return null;
    if (typeof product.category !== 'string' || !product.category.trim() || product.category.length > 100) return null;
    if (typeof product.price !== 'number' || !Number.isFinite(product.price) || product.price <= 0) return null;
    if (typeof product.unit !== 'string' || !product.unit.trim() || product.unit.length > 30) return null;
    if (typeof product.imageUrl !== 'string' || !product.imageUrl.trim() || product.imageUrl.length > 2048) return null;

    const optionalStringFields = ['badge', 'visualFrontUrl', 'visualBackUrl'];
    if (optionalStringFields.some(field =>
        product[field] !== undefined && (typeof product[field] !== 'string' || product[field].length > 2048)
    )) return null;
    if (product.order !== undefined && (!Number.isInteger(product.order) || product.order < 0)) return null;
    if (product.active !== undefined && typeof product.active !== 'boolean') return null;
    if (product.displayId !== undefined &&
        (!Number.isInteger(product.displayId) || product.displayId < 1)) return null;

    return {
        id,
        name: product.name.trim(),
        category: product.category.trim(),
        price: product.price,
        unit: product.unit.trim(),
        imageUrl: product.imageUrl.trim(),
        ...(product.displayId !== undefined ? { displayId: product.displayId } : {}),
        ...(product.badge ? { badge: product.badge.trim() } : {}),
        ...(product.visualFrontUrl ? { visualFrontUrl: product.visualFrontUrl } : {}),
        ...(product.visualBackUrl ? { visualBackUrl: product.visualBackUrl } : {}),
        ...(product.order !== undefined ? { order: product.order } : {}),
        ...(product.active !== undefined ? { active: product.active } : {})
    };
}

function getUniqueLikeUserIds(userIds) {
    if (!Array.isArray(userIds)) return [];
    return [...new Set(userIds.filter(userId =>
        typeof userId === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(userId)
    ))];
}

function toggleProductLikeUser(userIds, userId) {
    const uniqueUserIds = new Set(getUniqueLikeUserIds(userIds));
    const liked = !uniqueUserIds.has(userId);
    if (liked) {
        uniqueUserIds.add(userId);
    } else {
        uniqueUserIds.delete(userId);
    }

    return {
        userIds: [...uniqueUserIds],
        count: uniqueUserIds.size,
        liked
    };
}

function setProductLikeUser(userIds, userId, liked) {
    const uniqueUserIds = new Set(getUniqueLikeUserIds(userIds));
    if (liked) {
        uniqueUserIds.add(userId);
    } else {
        uniqueUserIds.delete(userId);
    }

    return {
        userIds: [...uniqueUserIds],
        count: uniqueUserIds.size,
        liked: uniqueUserIds.has(userId)
    };
}

app.get('/api/products', async (req, res) => {
    try {
        const database = await readDatabase();
        res.json({
            products: database.products.filter(product =>
                product && (req.query.includeInactive === 'true' || product.active !== false)
            )
        });
    } catch (error) {
        console.error('Mahsulotlar backenddan o‘qilmadi:', error);
        res.status(500).json({ success: false, message: 'Mahsulotlar backenddan o‘qilmadi.' });
    }
});

app.get('/api/products/:productId', async (req, res) => {
    if (!/^[a-z0-9][a-z0-9-]{0,99}$/i.test(req.params.productId)) {
        return res.status(400).json({ success: false, message: 'Mahsulot identifikatori noto‘g‘ri.' });
    }

    try {
        const database = await readDatabase();
        const product = database.products.find(item =>
            item && (
                item.id === req.params.productId ||
                String(item.displayId) === req.params.productId
            ) && item.active !== false
        );
        if (!product) {
            return res.status(404).json({ success: false, message: 'Mahsulot topilmadi.' });
        }
        res.json({ product });
    } catch (error) {
        console.error('Mahsulot ma’lumoti backenddan o‘qilmadi:', error);
        res.status(500).json({ success: false, message: 'Mahsulot ma’lumoti backenddan o‘qilmadi.' });
    }
});

app.put('/api/products/:productId', async (req, res) => {
    if (!isLocalRequest(req)) {
        return res.status(403).json({ success: false, message: 'Mahsulotlarni faqat lokal serverda saqlash mumkin.' });
    }

    const product = validateProduct(req.body, req.params.productId);
    if (!product) {
        return res.status(400).json({ success: false, message: 'Mahsulot ma’lumotlari noto‘g‘ri.' });
    }

    try {
        const database = await readDatabase();
        const productIndex = database.products.findIndex(item => item && item.id === product.id);
        const existingProduct = productIndex === -1 ? null : database.products[productIndex];
        const savedProduct = {
            ...existingProduct,
            ...product,
            createdAt: existingProduct?.createdAt || new Date().toISOString(),
            updatedAt: new Date().toISOString()
        };

        if (productIndex === -1) {
            database.products.push(savedProduct);
        } else {
            database.products[productIndex] = savedProduct;
        }

        await writeDatabase(database);
        res.json({ success: true, product: savedProduct });
    } catch (error) {
        console.error('Mahsulot backendga saqlanmadi:', error);
        res.status(500).json({ success: false, message: 'Mahsulot backendga saqlanmadi.' });
    }
});

app.delete('/api/products/:productId', async (req, res) => {
    if (!isLocalRequest(req)) {
        return res.status(403).json({ success: false, message: 'Mahsulotlarni faqat lokal serverda o‘chirish mumkin.' });
    }
    if (!/^[a-z0-9][a-z0-9-]{0,99}$/i.test(req.params.productId)) {
        return res.status(400).json({ success: false, message: 'Mahsulot identifikatori noto‘g‘ri.' });
    }

    try {
        const database = await readDatabase();
        const productIndex = database.products.findIndex(item => item && item.id === req.params.productId);
        if (productIndex === -1) {
            return res.status(404).json({ success: false, message: 'Mahsulot topilmadi.' });
        }
        database.products.splice(productIndex, 1);
        await writeDatabase(database);
        res.json({ success: true });
    } catch (error) {
        console.error('Mahsulot backenddan o‘chirilmadi:', error);
        res.status(500).json({ success: false, message: 'Mahsulot o‘chirilmadi.' });
    }
});

app.get('/api/products/:productId/likes', async (req, res) => {
    if (!/^[a-z0-9][a-z0-9-]{0,99}$/i.test(req.params.productId)) {
        return res.status(400).json({ success: false, message: 'Mahsulot identifikatori noto‘g‘ri.' });
    }

    try {
        const database = await readDatabase();
        const record = (database.productLikes || []).find(item => item.productId === req.params.productId);
        const userId = typeof req.query.userId === 'string' ? req.query.userId : '';
        const userIds = new Set(getUniqueLikeUserIds(record?.userIds));
        res.json({
            count: userIds.size,
            liked: Boolean(userId && userIds.has(userId))
        });
    } catch (error) {
        console.error('Mahsulot yoqtirishlari backenddan o‘qilmadi:', error);
        res.status(500).json({ success: false, message: 'Yoqtirishlar backenddan o‘qilmadi.' });
    }
});

app.post('/api/products/:productId/likes', async (req, res) => {
    if (!isLocalRequest(req)) {
        return res.status(403).json({ success: false, message: 'Yoqtirishlarni faqat lokal serverda saqlash mumkin.' });
    }
    if (!/^[a-z0-9][a-z0-9-]{0,99}$/i.test(req.params.productId) ||
        typeof req.body?.userId !== 'string' ||
        !/^[a-zA-Z0-9_-]{1,128}$/.test(req.body.userId)) {
        return res.status(400).json({ success: false, message: 'Mahsulot yoki foydalanuvchi identifikatori noto‘g‘ri.' });
    }

    try {
        const database = await readDatabase();
        if (!Array.isArray(database.productLikes)) database.productLikes = [];
        let record = database.productLikes.find(item => item.productId === req.params.productId);
        if (!record) {
            record = { productId: req.params.productId, userIds: [] };
            database.productLikes.push(record);
        }
        const likeState = toggleProductLikeUser(record.userIds, req.body.userId);
        record.userIds = likeState.userIds;

        await writeDatabase(database);
        res.json({ count: likeState.count, liked: likeState.liked });
    } catch (error) {
        console.error('Mahsulot yoqtirishi backendga saqlanmadi:', error);
        res.status(500).json({ success: false, message: 'Yoqtirish backendga saqlanmadi.' });
    }
});

app.put('/api/products/:productId/likes', async (req, res) => {
    if (!isLocalRequest(req)) {
        return res.status(403).json({ success: false, message: 'Yoqtirishlarni faqat lokal serverda saqlash mumkin.' });
    }
    if (!/^[a-z0-9][a-z0-9-]{0,99}$/i.test(req.params.productId) ||
        typeof req.body?.userId !== 'string' ||
        !/^[a-zA-Z0-9_-]{1,128}$/.test(req.body.userId) ||
        typeof req.body?.liked !== 'boolean') {
        return res.status(400).json({ success: false, message: 'Mahsulot yoki foydalanuvchi ma’lumoti noto‘g‘ri.' });
    }

    try {
        const database = await readDatabase();
        if (!Array.isArray(database.productLikes)) database.productLikes = [];
        let record = database.productLikes.find(item => item.productId === req.params.productId);
        if (!record) {
            record = { productId: req.params.productId, userIds: [] };
            database.productLikes.push(record);
        }
        const likeState = setProductLikeUser(record.userIds, req.body.userId, req.body.liked);
        record.userIds = likeState.userIds;

        await writeDatabase(database);
        res.json({ count: likeState.count, liked: likeState.liked });
    } catch (error) {
        console.error('Mahsulot yoqtirish holati backendga saqlanmadi:', error);
        res.status(500).json({ success: false, message: 'Yoqtirish backendga saqlanmadi.' });
    }
});

async function forwardNetlifyFunction(handler, req, res) {
    const result = await handler({
        httpMethod: req.method,
        headers: req.headers,
        body: JSON.stringify(req.body || {})
    });
    Object.entries(result.headers || {}).forEach(([name, value]) => {
        res.setHeader(name, value);
    });
    res.status(result.statusCode).send(result.body);
}

app.post('/api/click-pro-start', (req, res) => forwardNetlifyFunction(clickProStartFunction.handler, req, res));
app.post('/.netlify/functions/click-merchant-callback', (req, res) =>
    forwardNetlifyFunction(clickMerchantCallbackFunction.handler, req, res)
);

app.get('/api/orders', async (req, res) => {
    if (!isLocalRequest(req)) {
        return res.status(403).json({ success: false, message: 'Zakazlar faqat lokal admin uchun mavjud.' });
    }

    try {
        const database = await readDatabase();
        const orders = (database.orders || [])
            .filter(Boolean)
            .sort((left, right) => String(right.createdAt || '').localeCompare(String(left.createdAt || '')));
        res.json({ success: true, orders });
    } catch (error) {
        console.error('Lokal zakazlar yuklanmadi:', error);
        res.status(500).json({ success: false, message: 'Lokal zakazlar yuklanmadi.' });
    }
});

app.post('/api/set-order-schedule', async (req, res) => {
    if (!isLocalRequest(req)) {
        return res.status(403).json({ success: false, message: 'Zakazlarni faqat lokal admin o‘zgartirishi mumkin.' });
    }

    const orderId = typeof req.body?.orderId === 'string' ? req.body.orderId.trim() : '';
    const status = typeof req.body?.status === 'string' ? req.body.status : '';
    const scheduledAtValue = req.body?.scheduledAt;
    const scheduledAt = typeof scheduledAtValue === 'string' && scheduledAtValue
        ? new Date(scheduledAtValue)
        : null;
    const allowedStatuses = new Set(['new', 'contacted', 'scheduled', 'completed', 'cancelled']);
    if (!orderId || orderId.length > 120 || !allowedStatuses.has(status) ||
        (scheduledAtValue !== null && scheduledAtValue !== undefined &&
            (typeof scheduledAtValue !== 'string' || !scheduledAtValue || Number.isNaN(scheduledAt?.getTime())))) {
        return res.status(400).json({ success: false, message: 'Buyurtma raqami, holati yoki sanasi noto‘g‘ri.' });
    }

    try {
        const database = await readDatabase();
        const orderIndex = (database.orders || []).findIndex(order => order && order.id === orderId);
        if (orderIndex === -1) {
            return res.status(404).json({ success: false, message: 'Buyurtma topilmadi.' });
        }
        const existingOrder = database.orders[orderIndex];
        database.orders[orderIndex] = {
            ...existingOrder,
            status,
            ...(scheduledAt ? {
                scheduledAt: scheduledAt.toISOString(),
                scheduledAtUpdatedAt: new Date().toISOString()
            } : {})
        };
        await writeDatabase(database);
        res.json({ success: true });
    } catch (error) {
        console.error('Lokal zakaz muddati saqlanmadi:', error);
        res.status(500).json({ success: false, message: 'Zakaz muddati saqlanmadi.' });
    }
});

app.post('/api/generate-product-back', async (req, res) => {
    try {
        const { imageDataUrl, productName } = req.body || {};
        const image = await generateProductBack({ imageDataUrl, productName });
        res.json({ success: true, imageDataUrl: image });
    } catch (error) {
        console.error('AI mahsulot rasmi yaratilmadi:', error.message);
        const status = error.statusCode || 500;
        res.status(status).json({
            success: false,
            message: error.publicMessage || 'AI rasm yaratishda xatolik yuz berdi.'
        });
    }
});

async function handleSubmitOrder(req, res) {
    const result = await submitOrderFunction.handler({
        httpMethod: req.method,
        headers: req.headers,
        body: JSON.stringify(req.body || {})
    });

    let responseBody;
    try {
        responseBody = JSON.parse(result.body || '{}');
    } catch {
        responseBody = { success: false, message: 'Serverdan to‘g‘ri javob kelmadi.' };
    }

    let savedLocally = false;
    if (result.statusCode === 200) {
        try {
            await saveLocalOrder(req.body || {}, responseBody.id);
            savedLocally = true;
        } catch (error) {
            console.error('Zakaz lokal admin ro‘yxatiga saqlanmadi:', error);
        }
    }

    responseBody.savedLocally = savedLocally;
    responseBody.success = Boolean(responseBody.success || savedLocally);
    if (savedLocally && !responseBody.savedToFirebase && !responseBody.telegramSent) {
        responseBody.message = 'Buyurtma lokal admin ro‘yxatiga saqlandi.';
    }

    Object.entries(result.headers || {}).forEach(([name, value]) => {
        res.setHeader(name, value);
    });
    res.status(result.statusCode).send(JSON.stringify(responseBody));
}

app.options('/.netlify/functions/submit-order', (req, res) => {
    res.status(204).set({
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type'
    }).send();
});

app.post(['/.netlify/functions/submit-order', '/api/submit-order'], handleSubmitOrder);

// Nodemailer transporter
const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS
    }
});

// Telegram bot
const bot = process.env.TELEGRAM_BOT_TOKEN ? new TelegramBot(process.env.TELEGRAM_BOT_TOKEN) : null;

async function sendEskizSms(phone, message) {
    if (!process.env.ESKIZ_EMAIL || !process.env.ESKIZ_PASSWORD) {
        return { success: false, message: 'Eskiz credentials missing' };
    }

    try {
        const loginResponse = await axios.post('https://notify.eskiz.uz/api/auth/login', {
            email: process.env.ESKIZ_EMAIL,
            password: process.env.ESKIZ_PASSWORD
        }, { timeout: 20000 });

        const token = loginResponse.data?.data?.token;
        if (!token) {
            throw new Error('Eskiz token not received');
        }

        await axios.post('https://notify.eskiz.uz/api/message/sms/send', {
            mobile_phone: String(phone).replace(/^\+/, ''),
            message,
            from: 4546
        }, {
            headers: { Authorization: `Bearer ${token}` },
            timeout: 20000
        });

        return { success: true };
    } catch (error) {
        console.error('Eskiz SMS error:', error.response?.data || error.message);
        return { success: false, message: error.response?.data?.message || error.message };
    }
}

// Contact form handler
app.post(['/contact', '/api/contact'], async (req, res) => {
    const { name, email, phone, message, source } = req.body;

    try {
        if (![name, email, message].every(value => typeof value === 'string' && value.trim()) ||
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
            (phone !== undefined && phone !== null && typeof phone !== 'string')) {
            return res.status(400).json({ success: false, message: 'Ism, to‘g‘ri email va xabarni kiriting.' });
        }

        const contactName = name.trim();
        const contactEmail = email.trim();
        const contactPhone = typeof phone === 'string' ? phone.trim() : '';
        const telegramDestination = source === 'homepage' ? 'homepage' : 'contact';
        const telegramGroupId = telegramDestination === 'homepage'
            ? process.env.TELEGRAM_GROUP_ID
            : process.env.TELEGRAM_GROUP_ID_TWO;
        const fullMessage = `Mijozingizdan yangi xabar:\nIsm: ${contactName}\nEmail: ${contactEmail}${contactPhone ? `\nTelefon: ${contactPhone}` : ''}\nXabar: ${message.trim()}`;

        console.log('Yangi xabar qabul qilindi:');
        console.log(fullMessage);

        let emailSent = false;
        if (process.env.EMAIL_USER && process.env.EMAIL_PASS) {
            try {
                const mailOptions = {
                    from: process.env.EMAIL_USER,
                    to: process.env.ADMIN_EMAIL || process.env.EMAIL_USER,
                    subject: 'Yangi kontakt xabari',
                    text: fullMessage,
                    replyTo: contactEmail
                };
                await transporter.sendMail(mailOptions);
                emailSent = true;
                console.log('Email sent');
            } catch (emailError) {
                console.log('Email yuborilmadi:', emailError.message);
            }
        }

        let telegramSent = false;
        const telegramTargets = [
            { destination: telegramDestination, value: telegramGroupId }
        ].map(({ destination, value }) => {
            if (typeof value !== 'string') {
                return null;
            }

            const normalizedTarget = value.trim();
            if (!normalizedTarget) {
                return null;
            }

            if (/^-?\d+$/.test(normalizedTarget)) {
                return { destination, target: normalizedTarget };
            }

            return { destination, target: normalizedTarget.startsWith('@') ? normalizedTarget : `@${normalizedTarget}` };
        }).filter(Boolean);

        const telegramResults = [];
        if (bot && telegramTargets.length > 0) {
            const uniqueTargets = new Map();
            for (const entry of telegramTargets) {
                const existing = uniqueTargets.get(entry.target);
                if (existing) {
                    existing.destinations.push(entry.destination);
                } else {
                    uniqueTargets.set(entry.target, { target: entry.target, destinations: [entry.destination] });
                }
            }

            for (const { target, destinations } of uniqueTargets.values()) {
                try {
                    await bot.sendMessage(target, fullMessage);
                    destinations.forEach(destination => telegramResults.push({ destination, sent: true }));
                    console.log(`Telegram sent to ${target}`);
                } catch (telegramError) {
                    destinations.forEach(destination => telegramResults.push({ destination, sent: false }));
                    console.error(`Telegram yuborilmadi (${target}):`, telegramError.message);
                }
            }
        }
        telegramSent = telegramResults.some(result => result.sent);

        let smsSent = false;
        const smsTarget = typeof process.env.PHONE_NUMBER === 'string' ? process.env.PHONE_NUMBER.trim() : '';
        if (smsTarget) {
            const smsResult = await sendEskizSms(smsTarget, fullMessage);
            smsSent = smsResult.success;
        } else {
            console.warn('SMS yuborilmadi: PHONE_NUMBER sozlanmagan.');
        }

        res.json({
            success: true,
            message: 'Xabar qabul qilindi!',
            emailSent,
            telegramSent,
            telegramAvailable: Boolean(bot),
            telegramResults,
            telegramConfigured: telegramTargets.map(({ destination }) => destination),
            smsConfigured: Boolean(smsTarget),
            smsSent
        });

    } catch (error) {
        console.error('Error:', error);
        res.status(500).json({ success: false, message: 'Xatolik yuz berdi.' });
    }
});

if (require.main === module) {
    app.listen(PORT, () => {
        console.log(`Server ${PORT} portda ishlamoqda`);
    });
}

module.exports = app;