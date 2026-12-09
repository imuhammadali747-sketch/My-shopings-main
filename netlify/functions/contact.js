const nodemailer = require('nodemailer');
const axios = require('axios');

const TelegramBot = require('node-telegram-bot-api');

// Environment variables
const emailUser = process.env.EMAIL_USER;
const emailPass = process.env.EMAIL_PASS;
const adminEmail = process.env.ADMIN_EMAIL || emailUser;
const telegramBotToken = process.env.TELEGRAM_BOT_TOKEN;
const telegramGroupId = process.env.TELEGRAM_GROUP_ID;
const eskizEmail = process.env.ESKIZ_EMAIL;
const eskizPassword = process.env.ESKIZ_PASSWORD;
const phoneNumber = typeof process.env.PHONE_NUMBER === 'string' ? process.env.PHONE_NUMBER.trim() : '';

// Nodemailer transporter
const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: emailUser,
        pass: emailPass
    }
});

// Telegram bot
const bot = telegramBotToken ? new TelegramBot(telegramBotToken) : null;

async function sendEskizSms(phone, message) {
    if (!eskizEmail || !eskizPassword) {
        return { success: false, message: 'Eskiz credentials missing' };
    }

    try {
        const loginResponse = await axios.post('https://notify.eskiz.uz/api/auth/login', {
            email: eskizEmail,
            password: eskizPassword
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

exports.handler = async (event, context) => {
    // Handle CORS preflight
    if (event.httpMethod === 'OPTIONS') {
        return {
            statusCode: 200,
            headers: {
                'Access-Control-Allow-Origin': '*',
                'Access-Control-Allow-Methods': 'POST, OPTIONS',
                'Access-Control-Allow-Headers': 'Content-Type'
            }
        };
    }

    if (event.httpMethod !== 'POST') {
        return {
            statusCode: 405,
            headers: { 'Access-Control-Allow-Origin': '*' },
            body: JSON.stringify({ success: false, message: 'Method not allowed' })
        };
    }

    try {
        const { name, email, phone, message, source } = JSON.parse(event.body || '{}');

        if (![name, email, message].every(value => typeof value === 'string' && value.trim()) ||
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
            (phone !== undefined && phone !== null && typeof phone !== 'string')) {
            return {
                statusCode: 400,
                headers: { 'Access-Control-Allow-Origin': '*' },
                body: JSON.stringify({ success: false, message: 'Ism, to‘g‘ri email va xabarni kiriting.' })
            };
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
        if (emailUser && emailPass) {
            try {
                const mailOptions = {
                    from: emailUser,
                    to: adminEmail,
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
        if (phoneNumber) {
            const smsResult = await sendEskizSms(phoneNumber, fullMessage);
            smsSent = smsResult.success;
        } else {
            console.warn('SMS yuborilmadi: PHONE_NUMBER sozlanmagan.');
        }

        return {
            statusCode: 200,
            headers: { 'Access-Control-Allow-Origin': '*' },
            body: JSON.stringify({
                success: true,
                message: 'Xabar qabul qilindi!',
                emailSent,
                telegramSent,
                telegramAvailable: Boolean(bot),
                telegramResults,
                telegramConfigured: telegramTargets.map(({ destination }) => destination),
                smsConfigured: Boolean(phoneNumber),
                smsSent
            })
        };

    } catch (error) {
        console.error('Error:', error);
        return {
            statusCode: 500,
            headers: { 'Access-Control-Allow-Origin': '*' },
            body: JSON.stringify({ success: false, message: 'Xatolik yuz berdi.' })
        };
    }
};
