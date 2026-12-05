const firebaseConfig = {
    apiKey: 'AIzaSyAt80AQgdHW4vON4aF5lIpvOannrEvf_7o',
    authDomain: 'yaxshi-niyat-shop.firebaseapp.com',
    projectId: 'yaxshi-niyat-shop',
    storageBucket: 'yaxshi-niyat-shop.firebasestorage.app',
    messagingSenderId: '917343200596',
    appId: '1:917343200596:web:855ed74551fcf85525d4c1'
};

async function getSignedInUser() {
    const [firebaseApp, firebaseAuth] = await Promise.all([
        import('https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js'),
        import('https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js')
    ]);
    const app = firebaseApp.getApps().length
        ? firebaseApp.getApp()
        : firebaseApp.initializeApp(firebaseConfig);
    const auth = firebaseAuth.getAuth(app);

    return new Promise(function (resolve, reject) {
        let unsubscribe = function () {};
        unsubscribe = firebaseAuth.onAuthStateChanged(auth, function (user) {
            unsubscribe();
            resolve(user);
        }, function (error) {
            unsubscribe();
            reject(error);
        });
    });
}

document.addEventListener('DOMContentLoaded', function () {
    const form = document.getElementById('contact-form');
    const status = document.getElementById('form-status');
    const submitButton = form.querySelector('button[type="submit"]');
    const draftKey = 'contact-form-draft';
    const draftFields = ['name', 'phone', 'message'];

    try {
        const savedDraft = JSON.parse(localStorage.getItem(draftKey) || '{}');
        draftFields.forEach(function (fieldName) {
            const field = form.elements[fieldName];
            if (field && typeof savedDraft[fieldName] === 'string') {
                field.value = savedDraft[fieldName];
            }
        });
    } catch (error) {
        console.warn('Xabar qoralamasini tiklab bo‘lmadi:', error);
    }

    function saveDraft() {
        const draft = {};
        draftFields.forEach(function (fieldName) {
            draft[fieldName] = form.elements[fieldName]?.value || '';
        });
        try {
            localStorage.setItem(draftKey, JSON.stringify(draft));
        } catch (error) {
            console.warn('Xabar qoralamasini saqlab bo‘lmadi:', error);
        }
    }

    draftFields.forEach(function (fieldName) {
        form.elements[fieldName]?.addEventListener('input', saveDraft);
    });

    function getContactEndpoint() {
        const { hostname, port } = window.location;
        const isLocalHost = hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]';

        if (isLocalHost) {
            if (port === '8888') return '/api/contact';
            if (port === '3000') return '/contact';
            return `${window.location.protocol}//${hostname}:3000/contact`;
        }

        return '/.netlify/functions/contact';
    }

    form.addEventListener('submit', async function (event) {
        event.preventDefault();

        submitButton.disabled = true;
        status.textContent = 'Xabar yuborilmoqda...';
        status.className = '';

        try {
            const user = await getSignedInUser();
            const email = user?.email?.trim();
            if (!email) {
                throw new Error('Email manzilingizni olish uchun email bilan hisobingizga kiring.');
            }

            const formData = new FormData(form);
            const payload = {
                name: formData.get('name'),
                email,
                phone: String(formData.get('phone') || '').trim(),
                message: formData.get('message')
            };
            const endpoint = getContactEndpoint();
            const response = await fetch(endpoint, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            const responseBody = await response.text();
            let result;

            try {
                if (!responseBody.trim()) {
                    throw new Error('Server javobi bo‘sh.');
                }
                result = JSON.parse(responseBody);
            } catch {
                throw new Error(`Serverdan to‘g‘ri javob kelmadi (HTTP ${response.status}). Backend ishlayotganini va ${endpoint} manzilini tekshiring.`);
            }

            if (!response.ok || !result.success) {
                throw new Error(result.message || 'Xabar yuborilmadi.');
            }

            const deliveredVia = [];
            if (result.telegramSent) deliveredVia.push('Telegram');
            if (result.smsSent) deliveredVia.push('SMS');
            if (result.emailSent) deliveredVia.push('Email');

            if (deliveredVia.length === 0) {
                if (!result.smsConfigured) {
                    throw new Error('Xabar yuborilmadi. Adminning PHONE_NUMBER raqami yoki boshqa bildirishnoma kanalini sozlang.');
                }
                throw new Error('Xabar qabul qilindi, ammo bildirishnoma yuborilmadi. SMS, Telegram yoki Email sozlamalarini tekshiring.');
            }

            status.textContent = `Xabar yuborildi: ${deliveredVia.join(', ')}.`;
            status.className = 'form-status-success';
            form.reset();
            localStorage.removeItem(draftKey);
        } catch (error) {
            console.error('Kontakt xabari yuborilmadi:', error);
            status.textContent = error.message || 'Xatolik yuz berdi. Keyinroq qayta urinib ko‘ring.';
            status.className = 'form-status-error';
        } finally {
            submitButton.disabled = false;
        }
    });
});
