document.addEventListener('DOMContentLoaded', function () {
    const form = document.getElementById('contact-form');
    const status = document.getElementById('form-status');
    const submitButton = form.querySelector('button[type="submit"]');

    function getContactEndpoint() {
        const { hostname, port } = window.location;

        if (port === '5500' || port === '5501') {
            return `${window.location.protocol}//${hostname}:3000/contact`;
        }

        if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]') {
            return port === '8888' ? '/api/contact' : '/contact';
        }

        return '/api/contact';
    }

    form.addEventListener('submit', async function (event) {
        event.preventDefault();

        const formData = new FormData(form);
        const payload = {
            name: formData.get('name'),
            phone: formData.get('phone'),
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
        } catch (error) {
            console.error('Kontakt xabari yuborilmadi:', error);
            status.textContent = error.message || 'Xatolik yuz berdi. Keyinroq qayta urinib ko‘ring.';
            status.className = 'form-status-error';
        } finally {
            submitButton.disabled = false;
        }
    });
});
