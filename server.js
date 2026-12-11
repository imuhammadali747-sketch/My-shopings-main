const path = require('path');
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
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    }

    if (req.method === 'OPTIONS') {
        return res.sendStatus(204);
    }

    next();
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

    Object.entries(result.headers || {}).forEach(([name, value]) => {
        res.setHeader(name, value);
    });
    res.status(result.statusCode).send(result.body);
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
app.post('/contact', async (req, res) => {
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

app.listen(PORT, () => {
    console.log(`Server ${PORT} portda ishlamoqda`);
});