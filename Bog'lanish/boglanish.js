const contactFirebaseConfig = {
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
        : firebaseApp.initializeApp(contactFirebaseConfig);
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
    const nameField = form.elements.name;
    const emailField = form.elements.email;
    const emailFieldContainer = document.getElementById('contact-email-field');
    const profilePhoneDisplay = document.getElementById('contact-profile-phone');
    const profilePhoneToggle = document.getElementById('use-profile-phone');
    const manualPhoneField = document.getElementById('manual-phone-field');
    const phoneField = form.elements.phone;
    const phoneError = document.getElementById('contact-phone-error');
    const profilePhoneNotice = document.getElementById('profile-phone-notice');
    const draftFields = ['name', 'email', 'phone', 'message'];
    let accountEmail = '';
    let signedInUser = null;
    let appliedProfileName = '';
    let phoneInputInstance = null;
    let libPhonePromise;

    function normalizeContactPhone(value) {
        const digits = String(value || '').replace(/\D/g, '');
        if (!/^\d{9}$/.test(digits)) {
            throw new Error('Telefon raqamini 9 ta raqam bilan kiriting.');
        }
        return `+998${digits}`;
    }

    function getLibPhone() {
        if (!libPhonePromise) {
            libPhonePromise = import('https://cdn.jsdelivr.net/npm/libphonenumber-js@1.12.15/+esm')
                .catch(function (error) {
                    libPhonePromise = undefined;
                    console.error('Telefon tekshiruv kutubxonasi yuklanmadi:', error);
                    throw new Error('Telefon tekshiruv kutubxonasi yuklanmadi. Internetni tekshirib qayta urinib ko‘ring.');
                });
        }
        return libPhonePromise;
    }

    function setPhoneError(message) {
        phoneError.textContent = message;
        phoneField.setCustomValidity(message);
        phoneField.closest('.iti')?.classList.toggle('is-invalid', Boolean(message));
    }

    async function validateContactPhone(showError) {
        if (profilePhoneToggle.checked) {
            setPhoneError('');
            return true;
        }
        if (!phoneInputInstance) {
            const phone = normalizeContactPhone(phoneField.value);
            setPhoneError('');
            return phone;
        }

        await phoneInputInstance.promise;
        const number = phoneInputInstance.getNumber();
        if (!number) {
            if (showError) setPhoneError('Telefon raqamini kiriting.');
            return false;
        }

        try {
            const { parsePhoneNumberFromString } = await getLibPhone();
            const parsedNumber = parsePhoneNumberFromString(number);
            if (!parsedNumber || !parsedNumber.isValid()) {
                if (showError) {
                    setPhoneError('Telefon raqami ushbu davlat uchun noto‘g‘ri yoki kam.');
                }
                return false;
            }
            setPhoneError('');
            return parsedNumber.number;
        } catch (error) {
            if (showError) setPhoneError(error.message || 'Telefon raqami tekshirilmadi.');
            return false;
        }
    }

    if (window.intlTelInput) {
        phoneInputInstance = window.intlTelInput(phoneField, {
            initialCountry: 'uz',
            countryOrder: ['uz'],
            countrySearch: true,
            separateDialCode: true,
            placeholderNumberPolicy: 'OFF',
            formatAsYouType: true,
            numberDisplayFormat: 'INTERNATIONAL',
            strictMode: true,
            loadUtils: function () {
                return import('https://cdn.jsdelivr.net/npm/intl-tel-input@25.3.1/build/js/utils.js/+esm');
            }
        });
        phoneField.setAttribute('aria-describedby', 'contact-phone-error');
        phoneField.addEventListener('input', function () {
            setPhoneError('');
        });
        phoneField.addEventListener('blur', function () {
            validateContactPhone(true);
        });
        phoneField.addEventListener('countrychange', function () {
            setPhoneError('');
        });
    }

    function getContactProfileId(user) {
        return user ? user.uid || user.email : 'guest';
    }

    function getContactProfile(user) {
        try {
            return JSON.parse(localStorage.getItem(`site-profile-${getContactProfileId(user)}`) || 'null');
        } catch (error) {
            console.warn('Profil ma’lumotini o‘qib bo‘lmadi:', error);
            return null;
        }
    }

    function getContactProfileName(user) {
        const profileName = getContactProfile(user)?.name;
        if (typeof profileName === 'string' && profileName.trim()) return profileName.trim();
        return typeof user?.displayName === 'string' ? user.displayName.trim() : '';
    }

    function getContactProfilePhone(user) {
        const profilePhone = getContactProfile(user)?.phone;
        return typeof profilePhone === 'string' ? profilePhone.trim() : '';
    }

    function updateContactName() {
        const profileName = getContactProfileName(signedInUser);
        if (!nameField.value.trim() || nameField.value === appliedProfileName) {
            nameField.value = profileName;
        }
        appliedProfileName = profileName;
    }

    function updatePhoneControls() {
        const profilePhone = getContactProfilePhone(signedInUser);
        profilePhoneDisplay.textContent = profilePhone || 'Profilingizda raqam kiritilmagan.';

        if (profilePhoneToggle.checked && !profilePhone) {
            profilePhoneToggle.checked = false;
            profilePhoneNotice.textContent = 'Profilingizda raqam yo‘q, shuning uchun telefon raqamini qo‘lda kiriting.';
        } else {
            profilePhoneNotice.textContent = '';
        }

        manualPhoneField.hidden = profilePhoneToggle.checked;
        phoneField.required = !profilePhoneToggle.checked;
    }

    window.addEventListener('site-profile-updated', function (event) {
        if (event.detail?.profileId === getContactProfileId(signedInUser)) {
            updatePhoneControls();
            updateContactName();
            saveDraft();
        }
    });

    profilePhoneToggle.addEventListener('change', updatePhoneControls);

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

    getSignedInUser().then(function (user) {
        signedInUser = user;
        accountEmail = user?.email?.trim() || '';
        updateContactName();
        updatePhoneControls();
        saveDraft();
        if (emailField && accountEmail) {
            emailField.value = accountEmail;
            emailField.required = false;
            emailFieldContainer.hidden = true;
            saveDraft();
        } else if (emailField) {
            emailField.required = true;
            emailFieldContainer.hidden = false;
        }
    }).catch(function (error) {
        console.warn('Hisob emaili olinmadi; emailni qo‘lda kiritishingiz mumkin:', error);
        updateContactName();
        updatePhoneControls();
        saveDraft();
    });

    function getContactEndpoint() {
        const { hostname, port } = window.location;
        const isLocalHost = hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]';

        if (isLocalHost) {
            if (port === '8888') return '/api/contact';
            if (port === '3000') return '/contact';
            return `${window.location.protocol}//${hostname}:3000/contact`;
        }

        return '/api/contact';
    }

    form.addEventListener('submit', async function (event) {
        event.preventDefault();

        submitButton.disabled = true;
        const translate = window.yaxshiNiyatLanguage?.translateText || function (text) { return text; };
        status.textContent = translate('Xabar yuborilmoqda...');
        status.className = '';

        try {
            const formData = new FormData(form);
            const email = accountEmail || String(formData.get('email') || '').trim();
            if (!email) {
                throw new Error('Email manzilingizni kiriting.');
            }
            const profilePhone = getContactProfilePhone(signedInUser);
            let phone = profilePhone;
            if (!profilePhoneToggle.checked) {
                const validatedPhone = await validateContactPhone(true);
                if (!validatedPhone) {
                    phoneField.reportValidity();
                    throw new Error(phoneError.textContent || 'Telefon raqamini to‘g‘ri kiriting.');
                }
                phone = validatedPhone;
            }
            if (!phone) {
                if (profilePhoneToggle.checked) {
                    profilePhoneToggle.checked = false;
                    updatePhoneControls();
                    throw new Error('Profilingizda raqam yo‘q. Telefon raqamini qo‘lda kiriting.');
                }
                throw new Error('Telefon raqamingizni kiriting.');
            }

            const payload = {
                name: formData.get('name'),
                email,
                phone,
                message: formData.get('message'),
                source: 'contact'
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

            status.textContent = `${translate('Xabar yuborildi:')} ${deliveredVia.join(', ')}.`;
            status.className = 'form-status-success';
            form.reset();
            if (emailField && accountEmail) {
                emailField.value = accountEmail;
                emailField.required = false;
                emailFieldContainer.hidden = true;
            }
            updatePhoneControls();
            localStorage.removeItem(draftKey);
        } catch (error) {
            console.error('Kontakt xabari yuborilmadi:', error);
            const errorText = error instanceof TypeError
                ? 'Mahalliy serverga ulanib bo‘lmadi. Loyiha papkasida npm start buyrug‘ini ishga tushiring.'
                : error.message || 'Xatolik yuz berdi. Keyinroq qayta urinib ko‘ring.';
            status.textContent = translate(errorText);
            status.className = 'form-status-error';
        } finally {
            submitButton.disabled = false;
        }
    });
});
