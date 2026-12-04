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

        const formData = new FormData(form);
        const payload = {
            name: formData.get('name'),
            phone: String(formData.get('phone') || '').trim(),
            message: formData.get('message')
        };

        submitButton.disabled = true;
        status.textContent = 'Xabar guruhga yuborilmoqda...';
        status.className = '';

        try {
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

            if (!result.telegramAvailable) {
                throw new Error('Telegram bot sozlanmagan. Serverdagi TELEGRAM_BOT_TOKEN sozlamasini tekshiring.');
            }

            if (!result.telegramConfigured?.includes('group')) {
                throw new Error('Telegram guruhi sozlanmagan. TELEGRAM_GROUP_ID qiymatini kiriting.');
            }

            const groupDelivery = result.telegramResults?.find(destination => destination.destination === 'group');
            if (!groupDelivery?.sent) {
                throw new Error('Xabar guruhga yuborilmadi. Bot guruhga qo‘shilganini va xabar yuborish huquqi borligini tekshiring.');
            }

            status.textContent = 'Xabar Telegram guruhiga yuborildi.';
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
