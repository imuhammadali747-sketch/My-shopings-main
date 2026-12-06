const path = require('path');
const fs = require('fs/promises');
const { promisify } = require('util');
const { randomBytes, randomUUID, scrypt, timingSafeEqual } = require('crypto');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const express = require('express');
const nodemailer = require('nodemailer');
const TelegramBot = require('node-telegram-bot-api');
const axios = require('axios');
const generateProductBack = require('./netlify/functions/_shared/generate-product-back');

const app = express();
const PORT = process.env.PORT || 3000;
const DATABASE_PATH = path.join(__dirname, 'db.json');
const derivePasswordHash = promisify(scrypt);
let databaseWriteQueue = Promise.resolve();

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
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    }

    if (req.method === 'OPTIONS') {
        return res.sendStatus(204);
    }

    next();
});

async function readDatabase() {
    const database = JSON.parse(await fs.readFile(DATABASE_PATH, 'utf8'));
    if (!database || !Array.isArray(database.products)) {
        throw new Error('db.json faylida products ro‘yxati topilmadi.');
    }
    for (const collection of ['users', 'orders']) {
        if (database[collection] === undefined) database[collection] = [];
        if (!Array.isArray(database[collection])) {
            throw new Error(`db.json faylida ${collection} ro‘yxati noto‘g‘ri formatda.`);
        }
    }
    return database;
}

function updateDatabase(update) {
    const writeOperation = databaseWriteQueue.then(async () => {
        const database = await readDatabase();
        const result = update(database);
        const temporaryPath = `${DATABASE_PATH}.tmp`;
        await fs.writeFile(temporaryPath, `${JSON.stringify(database, null, 2)}\n`, 'utf8');
        await fs.rename(temporaryPath, DATABASE_PATH);
        return result;
    });
    databaseWriteQueue = writeOperation.catch(() => {});
    return writeOperation;
}

function isLocalRequest(req) {
    const address = req.socket.remoteAddress || '';
    return address === '127.0.0.1' || address === '::1' || address.startsWith('::ffff:127.');
}

function requireLocalDemo(req, res, next) {
    if (!isLocalRequest(req)) {
        return res.status(403).json({ success: false, message: 'Demo API faqat shu kompyuterda ishlaydi.' });
    }
    next();
}

function normalizeDemoPhone(value) {
    if (typeof value !== 'string') return '';
    let digits = value.replace(/\D/g, '');
    if (digits.startsWith('998')) digits = digits.slice(3);
    if (digits.startsWith('0')) digits = digits.slice(1);
    return /^\d{9}$/.test(digits) ? `+998${digits}` : '';
}

function toPublicDemoUser(user) {
    return {
        uid: user.id,
        name: user.name,
        phone: user.phone,
        address: user.address
    };
}

app.get('/api/products', async (req, res) => {
    try {
        const database = await readDatabase();
        res.json(database.products);
    } catch (error) {
        console.error('Mahsulotlar db.json faylidan o‘qilmadi:', error);
        res.status(500).json({ success: false, message: 'Mahsulotlar ro‘yxatini o‘qib bo‘lmadi.' });
    }
});

app.post('/api/products', async (req, res) => {
    const { name, category, price, unit, imageUrl = '' } = req.body || {};
    const productName = typeof name === 'string' ? name.trim() : '';
    const productCategory = typeof category === 'string' ? category.trim() : '';
    const productUnit = typeof unit === 'string' ? unit.trim() : '';
    const productPrice = Number(price);
    const productImageUrl = typeof imageUrl === 'string' ? imageUrl.trim() : '';

    if (!productName || productName.length > 120 ||
        !productCategory || productCategory.length > 80 ||
        !productUnit || productUnit.length > 24 ||
        !Number.isFinite(productPrice) || productPrice <= 0 ||
        (typeof imageUrl !== 'string') ||
        productImageUrl.length > 2048) {
        return res.status(400).json({ success: false, message: 'Mahsulot ma’lumotlarini to‘g‘ri kiriting.' });
    }

    if (productImageUrl) {
        try {
            const imageUrlObject = new URL(productImageUrl);
            if (!['http:', 'https:'].includes(imageUrlObject.protocol)) {
                throw new Error('Faqat HTTP yoki HTTPS rasm manzili mumkin.');
            }
        } catch {
            return res.status(400).json({ success: false, message: 'Rasm manzilini to‘g‘ri kiriting.' });
        }
    }

    const product = {
        id: randomUUID(),
        name: productName,
        category: productCategory,
        price: productPrice,
        unit: productUnit,
        imageUrl: productImageUrl,
        createdAt: new Date().toISOString()
    };

    try {
        await updateDatabase(database => database.products.push(product));
        res.status(201).json({ success: true, product });
    } catch (error) {
        console.error('Mahsulot db.json fayliga yozilmadi:', error);
        res.status(500).json({ success: false, message: 'Mahsulotni saqlab bo‘lmadi.' });
    }
});

app.post('/api/demo/register', requireLocalDemo, async (req, res) => {
    const data = req.body || {};
    const name = typeof data.name === 'string' ? data.name.trim() : '';
    const address = typeof data.address === 'string' ? data.address.trim() : '';
    const phone = normalizeDemoPhone(data.phone);
    const password = data.password;

    if (!name || name.length > 100 || !address || address.length > 200 ||
        !phone || typeof password !== 'string' || password.length < 8 || password.length > 128) {
        return res.status(400).json({
            success: false,
            message: 'Ism, manzil, telefon raqami yoki parolni to‘g‘ri kiriting.'
        });
    }

    try {
        const salt = randomBytes(16).toString('hex');
        const passwordHash = (await derivePasswordHash(password, salt, 64)).toString('hex');
        const user = {
            id: randomUUID(),
            name,
            phone,
            address,
            passwordSalt: salt,
            passwordHash,
            createdAt: new Date().toISOString()
        };
        const created = await updateDatabase(database => {
            if (database.users.some(existing => existing.phone === phone)) return false;
            database.users.push(user);
            return true;
        });

        if (!created) {
            return res.status(409).json({
                success: false,
                message: 'Bu telefon raqami bilan avval ro‘yxatdan o‘tilgan. Iltimos, tizimga kiring.'
            });
        }
        res.status(201).json({ success: true, user: toPublicDemoUser(user) });
    } catch (error) {
        console.error('Demo foydalanuvchisi db.json fayliga saqlanmadi:', error);
        res.status(500).json({ success: false, message: 'Ro‘yxatdan o‘tishda xatolik yuz berdi.' });
    }
});

app.post('/api/demo/login', requireLocalDemo, async (req, res) => {
    const data = req.body || {};
    const phone = normalizeDemoPhone(data.phone);
    const password = data.password;
    if (!phone || typeof password !== 'string' || password.length < 8 || password.length > 128) {
        return res.status(400).json({ success: false, message: 'Telefon raqami yoki parolni to‘g‘ri kiriting.' });
    }

    try {
        const database = await readDatabase();
        const user = database.users.find(existing => existing.phone === phone);
        if (!user || !/^[\da-f]{32}$/i.test(user.passwordSalt || '') ||
            !/^[\da-f]{128}$/i.test(user.passwordHash || '')) {
            return res.status(401).json({ success: false, message: 'Telefon raqam yoki parol noto‘g‘ri.' });
        }

        const candidateHash = Buffer.from(await derivePasswordHash(password, user.passwordSalt, 64));
        const expectedHash = Buffer.from(user.passwordHash, 'hex');
        if (!timingSafeEqual(candidateHash, expectedHash)) {
            return res.status(401).json({ success: false, message: 'Telefon raqam yoki parol noto‘g‘ri.' });
        }

        res.json({ success: true, user: toPublicDemoUser(user) });
    } catch (error) {
        console.error('Demo foydalanuvchisi db.json faylidan tekshirilmadi:', error);
        res.status(500).json({ success: false, message: 'Kirishda xatolik yuz berdi.' });
    }
});

app.post('/api/demo/orders', requireLocalDemo, async (req, res) => {
    const data = req.body || {};
    const name = typeof data.name === 'string' ? data.name.trim() : '';
    const phone = typeof data.phone === 'string' ? data.phone.trim() : '';
    const email = typeof data.email === 'string' ? data.email.trim() : '';
    const items = data.items;

    if (!name || name.length > 100 || !phone || phone.length > 40 ||
        (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) ||
        !Array.isArray(items) || items.length < 1 || items.length > 30) {
        return res.status(400).json({ success: false, message: 'Buyurtma ma’lumotlarini to‘g‘ri kiriting.' });
    }

    const normalizedItems = [];
    for (const item of items) {
        const quantity = Number(item?.quantity);
        const price = Number(item?.price);
        const productId = typeof item?.productId === 'string' ? item.productId.trim() : '';
        const productName = typeof item?.name === 'string' ? item.name.trim() : '';
        if (!productId || productId.length > 120 || !productName || productName.length > 120 ||
            !Number.isInteger(quantity) || quantity < 1 || quantity > 99 ||
            !Number.isFinite(price) || price <= 0) {
            return res.status(400).json({ success: false, message: 'Savatdagi mahsulot ma’lumotlari noto‘g‘ri.' });
        }
        normalizedItems.push({
            productId,
            name: productName,
            price,
            unit: typeof item.unit === 'string' ? item.unit.slice(0, 24) : '',
            quantity
        });
    }

    const order = {
        id: randomUUID(),
        name,
        phone,
        email,
        items: normalizedItems,
        totalEstimate: normalizedItems.reduce((sum, item) => sum + item.price * item.quantity, 0),
        status: 'new',
        createdAt: new Date().toISOString()
    };

    try {
        await updateDatabase(database => database.orders.push(order));
        res.status(201).json({ success: true, id: order.id });
    } catch (error) {
        console.error('Demo buyurtmasi db.json fayliga saqlanmadi:', error);
        res.status(500).json({ success: false, message: 'Buyurtmani saqlab bo‘lmadi.' });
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
app.post('/contact', async (req, res) => {
    const { name, email, phone, message } = req.body;

    try {
        if (![name, email, message].every(value => typeof value === 'string' && value.trim()) ||
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
            (phone !== undefined && phone !== null && typeof phone !== 'string')) {
            return res.status(400).json({ success: false, message: 'Ism, to‘g‘ri email va xabarni kiriting.' });
        }

        const contactName = name.trim();
        const contactEmail = email.trim();
        const contactPhone = typeof phone === 'string' ? phone.trim() : '';
        const fullMessage = `Yangi xabar:\nIsm: ${contactName}\nEmail: ${contactEmail}${contactPhone ? `\nTelefon: ${contactPhone}` : ''}\nXabar: ${message.trim()}`;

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
            { destination: 'channel', value: process.env.TELEGRAM_CHANNEL_ID },
            { destination: 'chat', value: process.env.TELEGRAM_CHAT_ID },
            { destination: 'group', value: process.env.TELEGRAM_GROUP_ID || '@yaxshi_niyat_stroy' }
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

app.listen(PORT, () => {
    console.log(`Server ${PORT} portda ishlamoqda`);
});