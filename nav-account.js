const accountMenuItems = [
    { label: 'Mening profilim', icon: 'user', highlighted: true },
    { label: 'Buyurtmalarim', icon: 'box' },
    { label: 'Sevimlilar', icon: 'heart' },
    { label: 'Savatcham', icon: 'cart' },
    { label: 'Sozlamalar', icon: 'settings' }
];

const accountMenuIcons = {
    user: '<path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 9a7 7 0 0 1 14 0H5Z"/>',
    box: '<path d="m12 2 9 5-9 5-9-5 9-5Zm-9 7 8 5v8l-8-4V9Zm18 0-8 5v8l8-4V9Z"/>',
    heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z"/>',
    cart: '<path d="M3 4h2l2.2 11.2a2 2 0 0 0 2 1.6h8.5a2 2 0 0 0 1.9-1.4L22 8H6l-.5-2H3Zm6 14a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Zm9 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z"/>',
    settings: '<path d="m19.4 13 .1-1-.1-1 2-1.5-2-3.5-2.4 1a8 8 0 0 0-1.7-1L15 3h-4l-.4 2.5a8 8 0 0 0-1.7 1l-2.4-1-2 3.5 2 1.5-.1 1 .1 1-2 1.5 2 3.5 2.4-1a8 8 0 0 0 1.7 1L11 20h4l.4-2.5a8 8 0 0 0 1.7-1l2.4 1 2-3.5-2.1-1ZM13 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7Z"/>',
    logout: '<path d="M10 3H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h6v-2H4V5h6V3Zm7 4-1.4 1.4 2.6 2.6H9v2h9.2l-2.6 2.6L17 17l5-5-5-5Z"/>'
};

const firebaseConfig = {
    apiKey: 'AIzaSyAt80AQgdHW4vON4aF5lIpvOannrEvf_7o',
    authDomain: 'yaxshi-niyat-shop.firebaseapp.com',
    projectId: 'yaxshi-niyat-shop',
    storageBucket: 'yaxshi-niyat-shop.firebasestorage.app',
    messagingSenderId: '917343200596',
    appId: '1:917343200596:web:855ed74551fcf85525d4c1'
};

let firebaseAuthPromise;
let accountToast;
let accountToastTimer;

function showAccountToast(message) {
    if (!accountToast) {
        accountToast = document.createElement('div');
        accountToast.className = 'account-toast';
        accountToast.setAttribute('role', 'status');
        accountToast.setAttribute('aria-live', 'polite');
        document.body.appendChild(accountToast);
    }

    window.clearTimeout(accountToastTimer);
    accountToast.textContent = message;
    accountToast.classList.add('is-visible');
    accountToastTimer = window.setTimeout(function () {
        accountToast.classList.remove('is-visible');
    }, 3600);
}

function normalizePhone(phone) {
    let digits = phone.replace(/\D/g, '');
    if (digits.startsWith('998')) return `+${digits}`;
    if (digits.startsWith('0')) digits = digits.slice(1);
    return `+998${digits}`;
}

function getFirebaseAuth() {
    if (!firebaseAuthPromise) {
        firebaseAuthPromise = Promise.all([
            import('https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js'),
            import('https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js')
        ]).then(function ([firebaseApp, firebaseAuth]) {
            const app = firebaseApp.getApps().length
                ? firebaseApp.getApp()
                : firebaseApp.initializeApp(firebaseConfig);
            const auth = firebaseAuth.getAuth(app);
            return { auth, ...firebaseAuth };
        }).catch(function (error) {
            firebaseAuthPromise = undefined;
            throw error;
        });
    }
    return firebaseAuthPromise;
}

function getGoogleAuthErrorMessage(error) {
    switch (error.code) {
        case 'auth/unauthorized-domain':
            return 'Bu sayt domeniga Firebase’da ruxsat berilmagan. Authorized domains bo‘limiga domenni qo‘shing.';
        case 'auth/popup-blocked':
            return 'Google oynasi brauzer tomonidan bloklandi. Qalqib chiquvchi oynalarga ruxsat bering.';
        case 'auth/popup-closed-by-user':
            return 'Google orqali kirish bekor qilindi.';
        case 'auth/operation-not-allowed':
            return 'Firebase Authentication’da Google provayderi yoqilmagan.';
        case 'auth/network-request-failed':
            return 'Tarmoq xatosi. Internetni tekshirib, qayta urinib ko‘ring.';
        case 'auth/account-exists-with-different-credential':
            return 'Bu email boshqa kirish usuli bilan ro‘yxatdan o‘tgan. O‘sha usul bilan kiring.';
        default:
            return `Google orqali kirishda xatolik: ${error.message || error.code || 'noma’lum xato'}`;
    }
}

function getPhoneAuthErrorMessage(error) {
    switch (error.code) {
        case 'auth/invalid-phone-number':
        case 'auth/missing-phone-number':
            return 'To‘g‘ri telefon raqamini kiriting.';
        case 'auth/invalid-verification-code':
            return 'SMS tasdiqlash kodi noto‘g‘ri.';
        case 'auth/code-expired':
        case 'auth/session-expired':
            return 'Tasdiqlash kodi muddati tugadi. Yangi kod so‘rang.';
        case 'auth/captcha-check-failed':
        case 'auth/invalid-app-credential':
            return 'reCAPTCHA tekshiruvi bajarilmadi. Sahifani yangilab qayta urinib ko‘ring.';
        case 'auth/too-many-requests':
            return 'Juda ko‘p urinish bo‘ldi. Birozdan so‘ng qayta urinib ko‘ring.';
        case 'auth/quota-exceeded':
            return 'SMS yuborish limiti tugagan. Keyinroq qayta urinib ko‘ring.';
        case 'auth/operation-not-allowed':
            return 'Firebase Authentication sozlamalarida Phone provayderini yoqing.';
        case 'auth/unauthorized-domain':
            return 'Bu sayt domeniga Firebase’da ruxsat berilmagan. Authorized domains bo‘limiga domenni qo‘shing.';
        case 'auth/network-request-failed':
            return 'Tarmoq xatosi. Internetni tekshirib, qayta urinib ko‘ring.';
        default:
            return `Telefon orqali tasdiqlashda xatolik: ${error.message || error.code || 'noma’lum xato'}`;
    }
}

function createAccountMenuIcon(name, className) {
    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    icon.setAttribute('viewBox', '0 0 24 24');
    icon.setAttribute('aria-hidden', 'true');
    icon.setAttribute('class', className);
    icon.innerHTML = accountMenuIcons[name];
    return icon;
}

function createAccountMenuItem(label, iconName, highlighted = false, logout = false) {
    const item = document.createElement('div');
    item.className = 'account-menu-item';
    if (highlighted) item.classList.add('is-highlighted');
    if (logout) item.classList.add('is-logout');
    item.setAttribute('role', 'button');
    item.setAttribute('tabindex', '0');
    item.appendChild(createAccountMenuIcon(iconName, 'account-menu-item-icon'));

    const text = document.createElement('span');
    text.textContent = label;
    item.appendChild(text);

    const chevron = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    chevron.setAttribute('viewBox', '0 0 8 12');
    chevron.setAttribute('aria-hidden', 'true');
    chevron.setAttribute('class', 'account-menu-item-chevron');
    chevron.innerHTML = '<path d="m2 1 5 5-5 5"/>';
    item.appendChild(chevron);
    return item;
}

function createAccountMenu() {
    const menu = document.createElement('div');
    menu.className = 'account-menu';
    menu.id = 'account-menu';
    menu.setAttribute('role', 'dialog');
    menu.setAttribute('aria-label', 'Foydalanuvchi menyusi');
    menu.hidden = true;

    const header = document.createElement('div');
    header.className = 'account-menu-header';

    const avatar = document.createElement('div');
    avatar.className = 'account-menu-avatar';
    avatar.appendChild(createAccountMenuIcon('user', ''));

    const identity = document.createElement('div');
    identity.className = 'account-menu-identity';

    const name = document.createElement('span');
    name.className = 'account-menu-name';
    name.textContent = 'Mehmon';

    const status = document.createElement('span');
    status.className = 'account-menu-status';
    status.textContent = 'Profilga kirmagansiz';
    identity.append(name, status);
    const closeButton = document.createElement('button');
    closeButton.className = 'account-menu-close';
    closeButton.type = 'button';
    closeButton.setAttribute('aria-label', 'Menyuni yopish');
    closeButton.textContent = '×';
    header.append(avatar, identity, closeButton);
    menu.appendChild(header);

    const list = document.createElement('div');
    list.className = 'account-menu-list';
    accountMenuItems.forEach(function (item) {
        list.appendChild(createAccountMenuItem(item.label, item.icon, item.highlighted));
    });
    menu.appendChild(list);

    const footer = document.createElement('div');
    footer.className = 'account-menu-footer';
    footer.appendChild(createAccountMenuItem('Kirish', 'logout', false, true));
    menu.appendChild(footer);
    return menu;
}

function createAuthDialog() {
    const dialog = document.createElement('dialog');
    dialog.className = 'auth-dialog';
    dialog.setAttribute('aria-labelledby', 'auth-dialog-title');

    const panel = document.createElement('div');
    panel.className = 'auth-panel';

    const closeButton = document.createElement('button');
    closeButton.className = 'auth-close';
    closeButton.type = 'button';
    closeButton.setAttribute('aria-label', 'Oynani yopish');
    closeButton.textContent = '×';

    const brand = document.createElement('div');
    brand.className = 'auth-brand';
    brand.innerHTML = '<svg viewBox="0 0 100 60" role="img" aria-label="Yaxshi Niyat"><path d="M12 27 43 5l39 27" fill="none" stroke="#f5f7ff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><path d="m66 13 19 13" fill="none" stroke="#ff7900" stroke-width="6" stroke-linecap="round"/><path d="M20 30v23h61V30" fill="#102b55"/><text x="25" y="49" fill="#fff" font-family="Arial,sans-serif" font-size="27" font-weight="800">Y</text><text x="49" y="49" fill="#ff7900" font-family="Arial,sans-serif" font-size="27" font-weight="800">N</text></svg>';

    const title = document.createElement('h2');
    title.className = 'auth-title';
    title.id = 'auth-dialog-title';
    title.textContent = 'Xush kelibsiz!';

    const description = document.createElement('p');
    description.className = 'auth-description';
    description.textContent = 'Davom etish uchun telefon raqamingizni kiriting';

    const tabs = document.createElement('div');
    tabs.className = 'auth-tabs';
    tabs.setAttribute('role', 'tablist');

    const loginTab = document.createElement('button');
    loginTab.className = 'auth-tab is-active';
    loginTab.type = 'button';
    loginTab.textContent = 'Kirish';
    loginTab.setAttribute('role', 'tab');
    loginTab.setAttribute('aria-selected', 'true');

    const registerTab = document.createElement('button');
    registerTab.className = 'auth-tab';
    registerTab.type = 'button';
    registerTab.textContent = 'Ro‘yxatdan o‘tish';
    registerTab.setAttribute('role', 'tab');
    registerTab.setAttribute('aria-selected', 'false');
    tabs.append(loginTab, registerTab);

    const form = document.createElement('form');
    form.className = 'auth-form';

    const nameLabel = document.createElement('label');
    nameLabel.className = 'auth-field auth-name-field';
    nameLabel.hidden = true;
    nameLabel.textContent = 'Ismingiz';
    const nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.name = 'name';
    nameInput.autocomplete = 'name';
    nameInput.placeholder = 'Ism va familiya';
    nameLabel.appendChild(nameInput);

    const phoneLabel = document.createElement('label');
    phoneLabel.className = 'auth-field';
    phoneLabel.textContent = 'Telefon raqamingiz';
    const phoneInput = document.createElement('input');
    phoneInput.type = 'tel';
    phoneInput.name = 'phone';
    phoneInput.autocomplete = 'tel';
    phoneInput.inputMode = 'tel';
    phoneInput.placeholder = '+998 90 123 45 67';
    phoneInput.required = true;
    phoneLabel.appendChild(phoneInput);

    const recaptchaContainer = document.createElement('div');
    recaptchaContainer.className = 'auth-recaptcha';

    const codeLabel = document.createElement('label');
    codeLabel.className = 'auth-field auth-code-field';
    codeLabel.hidden = true;
    codeLabel.textContent = 'SMS tasdiqlash kodi';
    const codeInput = document.createElement('input');
    codeInput.type = 'text';
    codeInput.name = 'code';
    codeInput.autocomplete = 'one-time-code';
    codeInput.inputMode = 'numeric';
    codeInput.placeholder = 'SMS kod';
    codeLabel.appendChild(codeInput);

    const requestCode = document.createElement('button');
    requestCode.className = 'auth-code-request';
    requestCode.type = 'button';
    requestCode.textContent = 'SMS kod olish';

    const submit = document.createElement('button');
    submit.className = 'auth-submit';
    submit.type = 'submit';
    submit.textContent = 'Kirish';
    form.append(nameLabel, phoneLabel, recaptchaContainer, requestCode, codeLabel, submit);

    const status = document.createElement('p');
    status.className = 'auth-status';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');

    const divider = document.createElement('div');
    divider.className = 'auth-divider';
    divider.textContent = 'yoki';

    const providers = document.createElement('div');
    providers.className = 'auth-providers';

    const googleButton = document.createElement('button');
    googleButton.className = 'auth-provider';
    googleButton.type = 'button';
    googleButton.setAttribute('aria-label', 'Google orqali kirish');
    googleButton.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M21.6 12.2c0-.7-.1-1.4-.2-2.1H12v4h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.8 3-4.4 3-7.4Z"/><path fill="#34A853" d="M12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1-2.6 0-4.8-1.8-5.6-4.2H3.1v2.6A10 10 0 0 0 12 22Z"/><path fill="#FBBC05" d="M6.4 13.9a6 6 0 0 1 0-3.8V7.5H3.1a10 10 0 0 0 0 9l3.3-2.6Z"/><path fill="#EA4335" d="M12 5.9c1.5 0 2.8.5 3.8 1.5l2.9-2.9A9.6 9.6 0 0 0 12 2a10 10 0 0 0-8.9 5.5l3.3 2.6C7.2 7.7 9.4 5.9 12 5.9Z"/></svg>';
    googleButton.disabled = true;

    providers.append(googleButton);

    const guestButton = document.createElement('button');
    guestButton.className = 'auth-guest';
    guestButton.type = 'button';
    guestButton.textContent = 'Mehmon sifatida davom etish';

    const note = document.createElement('p');
    note.className = 'auth-setup-note';
    note.textContent = 'Telefon raqami SMS kodi orqali tasdiqlanadi. Yangi raqam birinchi tasdiqlashda Firebase hisobini yaratadi.';

    panel.append(closeButton, brand, title, description, tabs, form, status, divider, providers, guestButton, note);
    dialog.appendChild(panel);

    let firebaseAuthClient;
    let recaptchaVerifier;
    let confirmationResult;
    getFirebaseAuth().then(function (client) {
        firebaseAuthClient = client;
        googleButton.disabled = false;
    }).catch(function (error) {
        console.error('Google sign-in could not initialize:', error.code || error.message);
        status.textContent = 'Google orqali kirish yuklanmadi. Sahifani yangilab, qayta urinib ko‘ring.';
        status.classList.add('is-notice');
        googleButton.disabled = false;
    });

    function setMode(mode) {
        const isRegister = mode === 'register';
        loginTab.classList.toggle('is-active', !isRegister);
        registerTab.classList.toggle('is-active', isRegister);
        loginTab.setAttribute('aria-selected', String(!isRegister));
        registerTab.setAttribute('aria-selected', String(isRegister));
        nameLabel.hidden = !isRegister;
        nameInput.required = isRegister;
        codeLabel.hidden = !confirmationResult;
        codeInput.required = Boolean(confirmationResult);
        requestCode.hidden = false;
        requestCode.textContent = confirmationResult ? 'SMS kodni qayta olish' : 'SMS kod olish';
        phoneInput.disabled = Boolean(confirmationResult);
        if (!confirmationResult) codeInput.value = '';
        guestButton.hidden = isRegister;
        title.textContent = isRegister ? 'Ro‘yxatdan o‘tish' : 'Xush kelibsiz!';
        description.textContent = isRegister
            ? 'Ism va telefon raqamingizni SMS kodi orqali tasdiqlang'
            : 'Telefon raqamingizni SMS kodi orqali tasdiqlang';
        status.textContent = '';
        status.classList.remove('is-notice');
        submit.textContent = 'Kodni tasdiqlash';
        submit.disabled = !confirmationResult;
    }

    loginTab.addEventListener('click', function () { setMode('login'); });
    registerTab.addEventListener('click', function () { setMode('register'); });
    closeButton.addEventListener('click', function () { dialog.close(); });
    guestButton.addEventListener('click', function () { dialog.close(); });

    requestCode.addEventListener('click', async function () {
        const phone = normalizePhone(phoneInput.value);
        if (!/^\+998\d{9}$/.test(phone)) {
            status.textContent = 'O‘zbekiston telefon raqamini +998 bilan kiriting.';
            status.classList.add('is-notice');
            phoneInput.focus();
            return;
        }

        requestCode.disabled = true;
        status.textContent = 'SMS kodi yuborilmoqda...';
        status.classList.add('is-notice');
        try {
            if (!firebaseAuthClient) firebaseAuthClient = await getFirebaseAuth();
            if (!recaptchaVerifier) {
                recaptchaVerifier = new firebaseAuthClient.RecaptchaVerifier(
                    firebaseAuthClient.auth,
                    recaptchaContainer,
                    { size: 'invisible' }
                );
            }
            confirmationResult = await firebaseAuthClient.signInWithPhoneNumber(
                firebaseAuthClient.auth,
                phone,
                recaptchaVerifier
            );
            codeLabel.hidden = false;
            codeInput.required = true;
            requestCode.textContent = 'SMS kodni qayta olish';
            submit.textContent = 'Kodni tasdiqlash';
            submit.disabled = false;
            phoneInput.disabled = true;
            status.textContent = 'SMS kodi yuborildi. Telefoningizni tekshiring.';
            codeInput.focus();
        } catch (error) {
            console.error('Phone sign-in code request failed:', error.code || error.message);
            status.textContent = getPhoneAuthErrorMessage(error);
            if (recaptchaVerifier) {
                recaptchaVerifier.clear();
                recaptchaVerifier = undefined;
            }
        } finally {
            requestCode.disabled = false;
        }
    });

    form.addEventListener('submit', async function (event) {
        event.preventDefault();
        const isRegister = registerTab.classList.contains('is-active');

        if (!confirmationResult) {
            status.textContent = 'Avval telefon raqamingizga SMS kod yuboring.';
            status.classList.add('is-notice');
            requestCode.focus();
            return;
        }

        if (!codeInput.value.trim()) {
            status.textContent = 'SMS tasdiqlash kodini kiriting.';
            status.classList.add('is-notice');
            codeInput.focus();
            return;
        }

        submit.disabled = true;
        status.textContent = 'Tasdiqlanmoqda...';
        status.classList.add('is-notice');

        try {
            const credential = await confirmationResult.confirm(codeInput.value.trim());
            if (isRegister && nameInput.value.trim() && !credential.user.displayName) {
                try {
                    await firebaseAuthClient.updateProfile(credential.user, {
                        displayName: nameInput.value.trim()
                    });
                } catch (error) {
                    console.error('Phone profile update failed:', error.code || error.message);
                    status.textContent = `Kirish bajarildi, lekin ismni saqlashda xatolik: ${error.message || error.code}`;
                    status.classList.add('is-notice');
                    confirmationResult = undefined;
                    codeLabel.hidden = true;
                    codeInput.required = false;
                    phoneInput.disabled = false;
                    return;
                }
            }
            confirmationResult = undefined;
            dialog.close();
            showAccountToast('Telefon orqali hisobingizga muvaffaqiyatli ulandingiz.');
        } catch (error) {
            console.error('Phone sign-in failed:', error.code || error.message);
            status.textContent = getPhoneAuthErrorMessage(error);
            status.classList.add('is-notice');
        } finally {
            submit.disabled = !confirmationResult;
        }
    });

    googleButton.addEventListener('click', async function () {
        googleButton.disabled = true;
        status.textContent = 'Google hisobiga ulanmoqda...';
        status.classList.add('is-notice');
        try {
            if (!firebaseAuthClient) firebaseAuthClient = await getFirebaseAuth();
            await firebaseAuthClient.signInWithPopup(
                firebaseAuthClient.auth,
                new firebaseAuthClient.GoogleAuthProvider()
            );
            dialog.close();
            showAccountToast('Google hisobingizga muvaffaqiyatli ulandingiz.');
        } catch (error) {
            console.error('Google sign-in failed:', error.code || error.message);
            status.textContent = getGoogleAuthErrorMessage(error);
            status.classList.add('is-notice');
        } finally {
            googleButton.disabled = false;
        }
    });

    dialog.addEventListener('click', function (event) {
        if (event.target === dialog) dialog.close();
    });

    return dialog;
}

document.addEventListener('DOMContentLoaded', function () {
    document.querySelectorAll('.user-account').forEach(function (button, index) {
        const menu = createAccountMenu();
        const authDialog = createAuthDialog();
        menu.id = `account-menu-${index + 1}`;
        button.parentElement.appendChild(menu);
        document.body.appendChild(authDialog);
        button.setAttribute('aria-controls', menu.id);
        const menuName = menu.querySelector('.account-menu-name');
        const menuStatus = menu.querySelector('.account-menu-status');
        const logoutItem = menu.querySelector('.account-menu-footer .account-menu-item');
        const logoutIcon = logoutItem.querySelector('.account-menu-item-icon');
        const logoutText = logoutItem.querySelector('span');
        let currentUser = null;

        function updateAccountUI(user) {
            currentUser = user;
            menuName.textContent = user ? (user.displayName || user.email || user.phoneNumber || 'Foydalanuvchi') : 'Mehmon';
            menuStatus.textContent = user
                ? (user.email || (user.phoneNumber ? `${user.phoneNumber} — telefon orqali kirdingiz` : 'Google orqali kirdingiz'))
                : 'Profilga kirmagansiz';
            logoutText.textContent = user ? 'Chiqish' : 'Kirish';
            logoutItem.classList.toggle('is-logout', Boolean(user));
            logoutIcon.innerHTML = accountMenuIcons[user ? 'logout' : 'user'];
        }

        getFirebaseAuth().then(function ({ auth, onAuthStateChanged }) {
            onAuthStateChanged(auth, function (user) {
                updateAccountUI(user);
            }, function (error) {
                console.error('Firebase auth state listener failed:', error.code || error.message);
            });
        }).catch(function (error) {
            console.error('Firebase Authentication could not initialize:', error.code || error.message);
        });

        function closeMenu() {
            menu.hidden = true;
            button.setAttribute('aria-expanded', 'false');
        }

        function openAuthDialog(mode = 'login') {
            closeMenu();
            authDialog.querySelector('.auth-tab' + (mode === 'register' ? ':last-child' : ':first-child')).click();
            authDialog.showModal();
        }

        menu.querySelector('.account-menu-close').addEventListener('click', closeMenu);
        authDialog.addEventListener('close', function () {
            button.focus();
        });

        button.addEventListener('click', function () {
            const isOpening = menu.hidden;
            menu.hidden = !isOpening;
            button.setAttribute('aria-expanded', String(isOpening));
        });

        menu.querySelectorAll('.account-menu-item').forEach(function (item) {
            function activateItem() {
                if (item.classList.contains('is-logout')) {
                    if (!currentUser) {
                        openAuthDialog('login');
                        return;
                    }

                    getFirebaseAuth().then(function ({ auth, signOut }) {
                        return signOut(auth);
                    }).then(function () {
                        closeMenu();
                        showAccountToast('Hisobingizdan muvaffaqiyatli chiqdingiz.');
                    }).catch(function (error) {
                        console.error('Sign-out failed:', error.code || error.message);
                        menuStatus.textContent = 'Hisobdan chiqishda xatolik. Qayta urinib ko‘ring.';
                    });
                    return;
                }

                if (currentUser) {
                    menuStatus.textContent = 'Bu bo‘lim hali tayyorlanmagan.';
                    return;
                }
                openAuthDialog('login');
            }

            item.addEventListener('click', activateItem);
            item.addEventListener('keydown', function (event) {
                if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    activateItem();
                }
            });
        });

        document.addEventListener('click', function (event) {
            if (!button.contains(event.target) && !menu.contains(event.target)) closeMenu();
        });

        document.addEventListener('keydown', function (event) {
            if (event.key === 'Escape' && !menu.hidden) {
                closeMenu();
                button.focus();
            }
        });
    });
});
