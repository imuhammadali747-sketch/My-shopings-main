const accountAdminEmail = 'imuhammadali747@gmail.com';
const accountMenuItems = [
    { label: 'Mening profilim', icon: 'user', highlighted: true },
    { label: 'Buyurtmalarim', icon: 'box' },
    { label: 'Sevimlilar', icon: 'heart' },
    { label: 'Savatcham', icon: 'cart' },
    { label: 'Bildirishnomalar', icon: 'bell' },
    { label: 'Sozlamalar', icon: 'settings' }
];

const accountMenuIcons = {
    user: '<path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 9a7 7 0 0 1 14 0H5Z"/>',
    box: '<path d="m12 2 9 5-9 5-9-5 9-5Zm-9 7 8 5v8l-8-4V9Zm18 0-8 5v8l8-4V9Z"/>',
    heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z"/>',
    cart: '<path d="M3 4h2l2.2 11.2a2 2 0 0 0 2 1.6h8.5a2 2 0 0 0 1.9-1.4L22 8H6l-.5-2H3Zm6 14a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Zm9 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z"/>',
    settings: '<path d="m19.4 13 .1-1-.1-1 2-1.5-2-3.5-2.4 1a8 8 0 0 0-1.7-1L15 3h-4l-.4 2.5a8 8 0 0 0-1.7 1l-2.4-1-2 3.5 2 1.5-.1 1 .1 1-2 1.5 2 3.5 2.4-1a8 8 0 0 0 1.7 1L11 20h4l.4-2.5a8 8 0 0 0 1.7-1l2.4 1 2-3.5-2.1-1ZM13 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7Z"/>',
    bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9Zm-8 12h4a2 2 0 0 1-4 0Z"/>',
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
    if (digits.startsWith('998')) digits = digits.slice(3);
    if (digits.startsWith('0')) digits = digits.slice(1);
    if (!/^\d{9}$/.test(digits)) {
        throw new Error('Telefon raqamini +998 bilan to‘g‘ri kiriting.');
    }
    return `+998${digits}`;
}

function normalizeUsername(value) {
    const username = String(value || '')
        .trim()
        .toLowerCase()
        .split('@')[0]
        .replace(/[^a-z0-9._-]/g, '');
    if (username.length > 30) {
        throw new Error('Login 30 ta belgidan oshmasligi kerak.');
    }
    const letterCount = (username.match(/[a-z]/g) || []).length;
    const digitCount = (username.match(/\d/g) || []).length;
    if (letterCount < 4 || digitCount < 3) {
        throw new Error('Login kamida 4 ta lotin harf va 3 ta raqamdan iborat bo‘lishi kerak.');
    }
    return username;
}

function getUsernameEmail(username) {
    return `${username}@yaxshi-niyat.com`;
}

function getPhoneEmail(phone) {
    return `${phone}@yaxshi-niyat.com`;
}

function getFirebaseAuth() {
    if (!firebaseAuthPromise) {
        firebaseAuthPromise = Promise.all([
            import('https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js'),
            import('https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js'),
            import('https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js')
        ]).then(function ([firebaseApp, firebaseAuth, firebaseFirestore]) {
            const app = firebaseApp.getApps().length
                ? firebaseApp.getApp()
                : firebaseApp.initializeApp(firebaseConfig);
            const auth = firebaseAuth.getAuth(app);
            const db = firebaseFirestore.getFirestore(app);
            return { app, auth, db, ...firebaseAuth, ...firebaseFirestore };
        }).catch(function (error) {
            firebaseAuthPromise = undefined;
            throw error;
        });
    }
    return firebaseAuthPromise;
}

function getProviderAuthErrorMessage(error, providerName) {
    switch (error.code) {
        case 'auth/unauthorized-domain':
            return 'Bu sayt domeniga kirish ruxsati berilmagan. Sayt administratoriga murojaat qiling.';
        case 'auth/popup-blocked':
            return `${providerName} oynasi brauzer tomonidan bloklandi. Qalqib chiquvchi oynalarga ruxsat bering.`;
        case 'auth/popup-closed-by-user':
            return `${providerName} orqali kirish bekor qilindi.`;
        case 'auth/operation-not-allowed':
            return `${providerName} orqali kirish hozircha yoqilmagan.`;
        case 'auth/network-request-failed':
            return 'Tarmoq xatosi. Internetni tekshirib, qayta urinib ko‘ring.';
        case 'auth/account-exists-with-different-credential':
            return 'Bu email boshqa kirish usuli bilan ro‘yxatdan o‘tgan. O‘sha usul bilan kiring.';
        default:
            return `${providerName} orqali kirishda xatolik: ${error.message || error.code || 'noma’lum xato'}`;
    }

}

function getCredentialAuthErrorMessage(error) {
    switch (error.code) {
        case 'auth/email-already-in-use':
            return 'Bu login yoki email allaqachon ro‘yxatdan o‘tgan.';
        case 'auth/invalid-email':
            return 'Email manzilini to‘g‘ri kiriting.';
        case 'auth/weak-password':
            return 'Parol kamida 8 ta belgidan iborat bo‘lishi kerak.';
        case 'auth/user-not-found':
        case 'auth/wrong-password':
        case 'auth/invalid-credential':
            return 'Login yoki parol noto‘g‘ri.';
        case 'auth/too-many-requests':
            return 'Juda ko‘p urinish bo‘ldi. Keyinroq qayta urinib ko‘ring.';
        case 'auth/operation-not-allowed':
            return 'Email/parol orqali kirish hozircha yoqilmagan.';
        case 'auth/network-request-failed':
            return 'Tarmoq xatosi. Internetni tekshirib, qayta urinib ko‘ring.';
        default:
            return error.message || 'Kirishda xatolik yuz berdi.';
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

function getAccountProfileId(user) {
    return user ? user.uid || user.email : 'guest';
}

function getStoredProfile(user) {
    const profileId = getAccountProfileId(user);
    try {
        return JSON.parse(localStorage.getItem(`site-profile-${profileId}`) || 'null');
    } catch {
        return null;
    }
}

function saveStoredProfile(user, profile) {
    const profileId = getAccountProfileId(user);
    try {
        localStorage.setItem(`site-profile-${profileId}`, JSON.stringify(profile));
        return true;
    } catch (error) {
        console.warn('Profil ma’lumotlarini saqlab bo‘lmadi:', error);
        return false;
    }
}

function getProfileDocument(profile, serverTimestamp) {
    return {
        name: typeof profile.name === 'string' ? profile.name.slice(0, 100) : '',
        surname: typeof profile.surname === 'string' ? profile.surname.slice(0, 100) : '',
        username: typeof profile.username === 'string' ? profile.username.slice(0, 30) : '',
        email: typeof profile.email === 'string' ? profile.email.slice(0, 254) : '',
        phone: typeof profile.phone === 'string' ? profile.phone.slice(0, 24) : '',
        address: typeof profile.address === 'string' ? profile.address.slice(0, 200) : '',
        photo: typeof profile.photo === 'string' ? profile.photo.slice(0, 980000) : '',
        updatedAt: serverTimestamp()
    };
}

async function saveAdminUserRecord(user, profile, client) {
    const userRef = client.doc(client.db, 'users', user.uid);
    const existingSnapshot = await client.getDoc(userRef);
    const document = {
        name: profile.name || user.displayName || user.email || user.phoneNumber || 'Foydalanuvchi',
        email: profile.email || '',
        phone: profile.phone || user.phoneNumber || '',
        authProvider: profile.username
            ? 'username-password'
            : profile.phone && !profile.email
                ? 'phone-password'
                : user.providerData?.[0]?.providerId || 'password'
    };
    if (!existingSnapshot.exists()) {
        document.createdAt = client.serverTimestamp();
    }
    await client.setDoc(userRef, document, { merge: true });
}

async function syncAccountProfile(user, client, onProfileUpdated) {
    const profileRef = client.doc(client.db, 'userProfiles', user.uid);
    const localProfile = getStoredProfile(user);
    try {
        const snapshot = await client.getDoc(profileRef);
        if (snapshot.exists()) {
            const cloudProfile = snapshot.data();
            const profile = {
                ...localProfile,
                name: cloudProfile.name,
                surname: cloudProfile.surname,
                username: cloudProfile.username,
                email: cloudProfile.email,
                phone: cloudProfile.phone,
                address: cloudProfile.address,
                photo: cloudProfile.photo
            };
            if (!saveStoredProfile(user, profile)) {
                showAccountToast('Profil bulutdan olindi, ammo qurilmaga keshlab bo‘lmadi.');
                return;
            }
            onProfileUpdated(user);
            window.dispatchEvent(new CustomEvent('site-profile-updated', {
                detail: { profileId: user.uid, profile: profile, previousProfile: localProfile }
            }));
        } else {
            if (localProfile) {
                await client.setDoc(profileRef, getProfileDocument(localProfile, client.serverTimestamp));
            }
            onProfileUpdated(user);
        }
    } catch (error) {
        console.error('Profil Firebase bilan sinxronlanmadi:', error.code || error.message);
        showAccountToast('Profil sinxronlanmadi. Internet va ruxsatlarni tekshiring.');
    }
}

function createProfileDialog() {
    const dialog = document.createElement('dialog');
    dialog.className = 'profile-dialog';

    dialog.innerHTML = `
        <div class="profile-panel">
            <header class="profile-topbar">
                <div class="profile-brand"><span class="profile-brand-mark">YN</span> Yaxshi Niyat <span>/ Profil</span></div>
                <button class="profile-close" type="button" aria-label="Yopish">×</button>
            </header>
            <div class="profile-content">
                <aside class="profile-side">
                    <div class="profile-photo-wrap">
                        <img class="profile-preview" src="" alt="Profil rasmi" hidden>
                        <div class="profile-preview-default">
                            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 9a7 7 0 0 1 14 0H5Z"/></svg>
                        </div>
                    </div>
                    <h2 class="profile-display-name">Foydalanuvchi</h2>
                    <p>Profil rasmini qo‘shing</p>
                    <label class="profile-upload-label" for="profile-photo-input">📷 Rasm yuklash</label>
                    <input id="profile-photo-input" type="file" accept="image/*" hidden>
                    <button class="profile-remove-photo" type="button" hidden>Rasmni olib tashlash</button>
                </aside>
                <section class="profile-form-side">
                    <h1>Mening profilim</h1>
                    <p class="profile-intro">Shaxsiy ma’lumotlaringizni ko‘ring va yangilang.</p>
                    <div class="profile-fields">
                        <div class="profile-field">
                            <label for="profile-name-input">Ism va familiya</label>
                            <input id="profile-name-input" type="text" maxlength="100" placeholder="Ism va familiyangiz" autocomplete="name">
                        </div>
                        <div class="profile-field">
                            <label for="profile-phone-input">Telefon raqam</label>
                            <input id="profile-phone-input" type="tel" maxlength="24" placeholder="+998 90 123 45 67" autocomplete="tel">
                        </div>
                        <div class="profile-field">
                            <label for="profile-address-input">Manzil</label>
                            <input id="profile-address-input" type="text" maxlength="200" placeholder="Viloyat, shahar/tuman, ko‘cha" autocomplete="street-address">
                        </div>
                    </div>
                    <div class="profile-actions">
                        <button class="profile-cancel" type="button">Bekor qilish</button>
                        <button class="profile-save" type="button">Saqlash</button>
                    </div>
                </section>
            </div>
        </div>
    `;

    dialog.querySelector('.profile-close').addEventListener('click', function () {
        dialog.close();
    });
    dialog.querySelector('.profile-cancel').addEventListener('click', function () {
        dialog.close();
    });
    dialog.addEventListener('click', function (event) {
        if (event.target === dialog) dialog.close();
    });
    return dialog;
}

function createSettingsDialog() {
    const dialog = document.createElement('dialog');
    dialog.className = 'settings-dialog';
    dialog.innerHTML = `
        <div class="settings-panel">
            <button class="settings-close" type="button" aria-label="Yopish">×</button>
            <h2>Sozlamalar</h2>
            <label class="settings-row">
                <span>
                    <strong>Bildirishnomalar</strong>
                    <small>Yangi buyurtma va xizmat xabarlarini olish</small>
                </span>
                <input id="notification-toggle" type="checkbox">
            </label>
            <label class="settings-row">
                <span>
                    <strong>Dark rejim</strong>
                    <small>Sayt ko‘rinishini qorong‘i qilish</small>
                </span>
                <input id="dark-toggle" type="checkbox">
            </label>
        </div>
    `;
    dialog.querySelector('.settings-close').addEventListener('click', function () {
        dialog.close();
    });
    dialog.addEventListener('click', function (event) {
        if (event.target === dialog) dialog.close();
    });
    return dialog;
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

    const methodTabs = document.createElement('div');
    methodTabs.className = 'auth-tabs auth-method-tabs';
    methodTabs.setAttribute('role', 'tablist');
    methodTabs.setAttribute('aria-label', 'Kirish usuli');

    const phoneMethodTab = document.createElement('button');
    phoneMethodTab.className = 'auth-tab is-active';
    phoneMethodTab.type = 'button';
    phoneMethodTab.textContent = 'Telefon';
    phoneMethodTab.setAttribute('role', 'tab');
    phoneMethodTab.setAttribute('aria-selected', 'true');

    const usernameMethodTab = document.createElement('button');
    usernameMethodTab.className = 'auth-tab';
    usernameMethodTab.type = 'button';
    usernameMethodTab.textContent = 'Login';
    usernameMethodTab.setAttribute('role', 'tab');
    usernameMethodTab.setAttribute('aria-selected', 'false');

    const emailMethodTab = document.createElement('button');
    emailMethodTab.className = 'auth-tab';
    emailMethodTab.type = 'button';
    emailMethodTab.textContent = 'Email';
    emailMethodTab.setAttribute('role', 'tab');
    emailMethodTab.setAttribute('aria-selected', 'false');
    methodTabs.append(phoneMethodTab, usernameMethodTab, emailMethodTab);

    function createAuthField(labelText, name, type, placeholder, autocomplete) {
        const label = document.createElement('label');
        label.className = 'auth-field';
        label.textContent = labelText;
        const input = document.createElement('input');
        input.type = type;
        input.name = name;
        input.placeholder = placeholder;
        input.autocomplete = autocomplete;
        if (type !== 'password') {
            label.appendChild(input);
            return { label, input };
        }

        const control = document.createElement('div');
        control.className = 'auth-password-control';
        const toggle = document.createElement('button');
        toggle.className = 'auth-password-toggle';
        toggle.type = 'button';
        toggle.setAttribute('aria-label', 'Parolni ko‘rsatish');
        toggle.setAttribute('aria-pressed', 'false');
        toggle.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z"/><circle cx="12" cy="12" r="3"/></svg>';
        toggle.addEventListener('click', function () {
            const isVisible = input.type === 'text';
            input.type = isVisible ? 'password' : 'text';
            toggle.setAttribute('aria-pressed', String(!isVisible));
            toggle.setAttribute('aria-label', isVisible ? 'Parolni ko‘rsatish' : 'Parolni yashirish');
        });
        control.append(input, toggle);
        label.appendChild(control);
        return { label, input };
    }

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
    const phoneControl = document.createElement('div');
    phoneControl.className = 'auth-phone-control';
    const phonePrefix = document.createElement('span');
    phonePrefix.className = 'auth-phone-prefix';
    phonePrefix.textContent = '+998';
    const phoneInput = document.createElement('input');
    phoneInput.type = 'tel';
    phoneInput.name = 'phone';
    phoneInput.autocomplete = 'tel-national';
    phoneInput.inputMode = 'numeric';
    phoneInput.maxLength = 20;
    phoneInput.placeholder = '90 123 45 67';
    phoneInput.required = true;
    phoneInput.addEventListener('input', function () {
        let digits = phoneInput.value.replace(/\D/g, '');
        if (digits.length > 9 && digits.startsWith('998')) digits = digits.slice(3);
        if (digits.length > 9 && digits.startsWith('0')) digits = digits.slice(1);
        digits = digits.slice(0, 9);
        phoneInput.value = [
            digits.slice(0, 2),
            digits.slice(2, 5),
            digits.slice(5, 7),
            digits.slice(7, 9)
        ].filter(Boolean).join(' ');
    });
    phoneControl.append(phonePrefix, phoneInput);
    phoneLabel.appendChild(phoneControl);

    const phonePasswordField = createAuthField(
        'Parol',
        'phone-password',
        'password',
        'Kamida 8 ta belgi',
        'current-password'
    );
    phonePasswordField.input.required = true;
    phonePasswordField.input.minLength = 8;

    const phoneRepeatField = createAuthField(
        'Parolni takrorlang',
        'phone-password-repeat',
        'password',
        'Parolni qayta kiriting',
        'new-password'
    );
    phoneRepeatField.label.hidden = true;
    phoneRepeatField.input.minLength = 8;

    const addressLabel = document.createElement('label');
    addressLabel.className = 'auth-field auth-address-field';
    addressLabel.hidden = true;
    addressLabel.textContent = 'Manzilingiz';
    const addressInput = document.createElement('input');
    addressInput.type = 'text';
    addressInput.name = 'address';
    addressInput.autocomplete = 'street-address';
    addressInput.maxLength = 200;
    addressInput.placeholder = 'Viloyat, shahar/tuman, ko‘cha';
    addressLabel.appendChild(addressInput);

    const codeLabel = document.createElement('label');
    codeLabel.className = 'auth-field auth-code-field';
    codeLabel.textContent = 'SMS tasdiqlash kodi';
    codeLabel.hidden = true;
    const codeInput = document.createElement('input');
    codeInput.type = 'text';
    codeInput.name = 'sms-code';
    codeInput.inputMode = 'numeric';
    codeInput.autocomplete = 'one-time-code';
    codeInput.maxLength = 6;
    codeInput.pattern = '\\d{6}';
    codeInput.placeholder = '6 xonali kod';
    codeLabel.appendChild(codeInput);

    const submit = document.createElement('button');
    submit.className = 'auth-submit';
    submit.type = 'submit';
    submit.textContent = 'Kirish';
    form.append(nameLabel, phoneLabel, phonePasswordField.label, phoneRepeatField.label, addressLabel, codeLabel, submit);

    const usernameForm = document.createElement('form');
    usernameForm.className = 'auth-form';
    usernameForm.hidden = true;

    const usernameLabel = document.createElement('label');
    usernameLabel.className = 'auth-field';
    usernameLabel.textContent = 'Login';
    const usernameControl = document.createElement('div');
    usernameControl.className = 'auth-phone-control';
    const usernameInput = document.createElement('input');
    usernameInput.type = 'text';
    usernameInput.name = 'username';
    usernameInput.autocomplete = 'username';
    usernameInput.placeholder = 'yaxshi_niyat';
    usernameInput.maxLength = 30;
    usernameInput.required = true;
    usernameInput.addEventListener('input', function () {
        usernameInput.value = usernameInput.value
            .toLowerCase()
            .replace(/[^a-z0-9._-]/g, '')
            .slice(0, 30);
    });
    usernameControl.append(usernameInput);
    usernameLabel.appendChild(usernameControl);

    const usernamePasswordField = createAuthField(
        'Parol',
        'username-password',
        'password',
        'Kamida 8 ta belgi',
        'current-password'
    );
    usernamePasswordField.input.required = true;
    usernamePasswordField.input.minLength = 8;

    const usernameRepeatField = createAuthField(
        'Parolni takrorlang',
        'username-password-repeat',
        'password',
        'Parolni qayta kiriting',
        'new-password'
    );
    usernameRepeatField.label.hidden = true;
    usernameRepeatField.input.minLength = 8;

    const usernameNameField = createAuthField(
        'Ism',
        'username-name',
        'text',
        'Ismingiz',
        'given-name'
    );
    usernameNameField.label.hidden = true;
    usernameNameField.input.maxLength = 100;

    const usernameSurnameField = createAuthField(
        'Familiya',
        'username-surname',
        'text',
        'Familiyangiz',
        'family-name'
    );
    usernameSurnameField.label.hidden = true;
    usernameSurnameField.input.maxLength = 100;

    const usernameEmailField = createAuthField(
        'Email (ixtiyoriy)',
        'username-email',
        'email',
        'email@example.com',
        'email'
    );
    usernameEmailField.label.hidden = true;
    usernameEmailField.input.maxLength = 254;

    const usernameSubmit = document.createElement('button');
    usernameSubmit.className = 'auth-submit';
    usernameSubmit.type = 'submit';
    usernameSubmit.textContent = 'Kirish';
    usernameForm.append(
        usernameLabel,
        usernamePasswordField.label,
        usernameRepeatField.label,
        usernameNameField.label,
        usernameSurnameField.label,
        usernameEmailField.label,
        usernameSubmit
    );

    const emailForm = document.createElement('form');
    emailForm.className = 'auth-form';
    emailForm.hidden = true;

    const emailField = createAuthField(
        'Email',
        'email',
        'email',
        'email@example.com',
        'email'
    );
    emailField.input.required = true;
    emailField.input.maxLength = 254;

    const emailPhoneField = createAuthField(
        'Telefon raqami',
        'email-phone',
        'tel',
        '90 123 45 67',
        'tel-national'
    );
    emailPhoneField.label.hidden = true;
    emailPhoneField.input.inputMode = 'numeric';
    emailPhoneField.input.maxLength = 20;
    emailPhoneField.input.addEventListener('input', function () {
        let digits = emailPhoneField.input.value.replace(/\D/g, '');
        if (digits.length > 9 && digits.startsWith('998')) digits = digits.slice(3);
        if (digits.length > 9 && digits.startsWith('0')) digits = digits.slice(1);
        digits = digits.slice(0, 9);
        emailPhoneField.input.value = [
            digits.slice(0, 2),
            digits.slice(2, 5),
            digits.slice(5, 7),
            digits.slice(7, 9)
        ].filter(Boolean).join(' ');
    });

    const emailPasswordField = createAuthField(
        'Parol',
        'email-password',
        'password',
        'Kamida 8 ta belgi',
        'current-password'
    );
    emailPasswordField.input.required = true;
    emailPasswordField.input.minLength = 8;

    const emailRepeatField = createAuthField(
        'Parolni takrorlang',
        'email-password-repeat',
        'password',
        'Parolni qayta kiriting',
        'new-password'
    );
    emailRepeatField.label.hidden = true;
    emailRepeatField.input.minLength = 8;

    const emailNameField = createAuthField(
        'Ism',
        'email-name',
        'text',
        'Ismingiz',
        'given-name'
    );
    emailNameField.label.hidden = true;
    emailNameField.input.maxLength = 100;

    const emailSurnameField = createAuthField(
        'Familiya',
        'email-surname',
        'text',
        'Familiyangiz',
        'family-name'
    );
    emailSurnameField.label.hidden = true;
    emailSurnameField.input.maxLength = 100;

    const emailSubmit = document.createElement('button');
    emailSubmit.className = 'auth-submit';
    emailSubmit.type = 'submit';
    emailSubmit.textContent = 'Kirish';
    emailForm.append(
        emailField.label,
        emailPhoneField.label,
        emailPasswordField.label,
        emailRepeatField.label,
        emailNameField.label,
        emailSurnameField.label,
        emailSubmit
    );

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
    googleButton.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M21.6 12.2c0-.7-.1-1.4-.2-2.1H12v4h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.8 3-4.4 3-7.4Z"/><path fill="#34A853" d="M12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1-2.6 0-4.8-1.8-5.6-4.2H3.1v2.6A10 10 0 0 0 12 22Z"/><path fill="#FBBC05" d="M6.4 13.9a6 6 0 0 1 0-3.8V7.5H3.1a10 10 0 0 0 0 9l3.3-2.6Z"/><path fill="#EA4335" d="M12 5.9c1.5 0 2.8.5 3.8 1.5l2.9-2.9A9.6 9.6 0 0 0 12 2a10 10 0 0 0-8.9 5.5l3.3 2.6C7.2 7.7 9.4 5.9 12 5.9Z"/></svg><span class="auth-provider-label">Google</span>';
    googleButton.disabled = true;

    const appleButton = document.createElement('button');
    appleButton.className = 'auth-provider';
    appleButton.type = 'button';
    appleButton.setAttribute('aria-label', 'Apple orqali kirish');
    appleButton.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M16.4 12.5c0-2.1 1.7-3.1 1.8-3.2-1-1.4-2.5-1.6-3-1.6-1.3-.1-2.5.8-3.1.8-.7 0-1.7-.8-2.8-.8-1.4 0-2.7.8-3.4 2-1.5 2.6-.4 6.4 1.1 8.5.7 1 1.5 2.1 2.6 2.1 1 0 1.5-.7 2.8-.7 1.3 0 1.7.7 2.8.7 1.2 0 1.9-1 2.6-2.1.8-1.2 1.2-2.4 1.2-2.5-.1 0-2.6-1-2.6-4.2ZM14.4 6.3c.6-.7 1-1.7.9-2.7-.9 0-1.9.6-2.5 1.3-.5.6-1 1.6-.9 2.6 1 .1 2-.5 2.5-1.2Z"/></svg><span class="auth-provider-label">Apple</span>';
    appleButton.disabled = true;

    providers.append(googleButton, appleButton);

    const guestButton = document.createElement('button');
    guestButton.className = 'auth-guest';
    guestButton.type = 'button';
    guestButton.textContent = 'Mehmon sifatida davom etish';

    const note = document.createElement('p');
    note.className = 'auth-setup-note';
    note.textContent = 'Telefon raqami SMS kod orqali tasdiqlanadi.';

    panel.append(
        closeButton,
        brand,
        title,
        description,
        tabs,
        methodTabs,
        form,
        usernameForm,
        emailForm,
        status,
        divider,
        providers,
        guestButton,
        note
    );
    dialog.appendChild(panel);

    let firebaseAuthClient;
    let confirmationResult = null;
    let recaptchaVerifier = null;
    let activeAuthMethod = 'username';

    getFirebaseAuth().then(function (client) {
        firebaseAuthClient = client;
        googleButton.disabled = false;
        appleButton.disabled = false;
    }).catch(function (error) {
        console.error('Firebase Authentication could not initialize:', error.code || error.message);
        status.textContent = 'Google yoki telefon orqali kirish yuklanmadi. Sahifani yangilang va qayta urinib ko‘ring.';
        status.classList.add('is-notice');
        googleButton.disabled = false;
        appleButton.disabled = false;
    });

    function resetSmsFlow() {
        confirmationResult = null;
        codeInput.value = '';
        codeLabel.hidden = true;
        codeInput.required = false;
        phoneInput.disabled = false;
        submit.textContent = registerTab.classList.contains('is-active')
            ? 'Ro‘yxatdan o‘tish'
            : 'Kirish';
        if (recaptchaVerifier) {
            recaptchaVerifier.clear();
            recaptchaVerifier = null;
        }
    }

    function setAuthMethod(method) {
        if (method === 'email') method = 'username';
        activeAuthMethod = method;
        form.hidden = method !== 'phone';
        usernameForm.hidden = method !== 'username';
        emailForm.hidden = method !== 'email';

        const methodTabsByName = {
            phone: phoneMethodTab,
            username: usernameMethodTab,
            email: emailMethodTab
        };
        Object.entries(methodTabsByName).forEach(function ([name, tab]) {
            const isActive = name === method;
            tab.classList.toggle('is-active', isActive);
            tab.setAttribute('aria-selected', String(isActive));
        });

        const isRegister = registerTab.classList.contains('is-active');
        if (method === 'phone') {
            description.textContent = isRegister
                ? 'Telefon raqam, parol va ma’lumotlaringiz bilan hisob yarating'
                : 'Telefon raqam va parolingiz bilan kiring';
            note.textContent = 'Telefon raqam va parol xavfsiz tarzda himoyalanadi.';
        } else if (method === 'username') {
            description.textContent = isRegister
                ? 'Login, parol va ismingiz bilan hisob yarating'
                : 'Login va parolingiz bilan kiring';
            note.textContent = 'Login bo‘sh joysiz bo‘lib, kamida 4 ta harf va 3 ta raqamdan iborat bo‘lishi kerak. . - _ belgilari ishlatiladi.';
        } else {
            description.textContent = isRegister
                ? 'Email va parol bilan yangi hisob yarating'
                : 'Email va parolingiz bilan kiring';
            note.textContent = 'Email va parol xavfsiz tarzda himoyalanadi.';
        }
        status.textContent = '';
        status.classList.remove('is-notice');
    }

    function setMode(mode) {
        const isRegister = mode === 'register';
        resetSmsFlow();
        loginTab.classList.toggle('is-active', !isRegister);
        registerTab.classList.toggle('is-active', isRegister);
        loginTab.setAttribute('aria-selected', String(!isRegister));
        registerTab.setAttribute('aria-selected', String(isRegister));
        nameLabel.hidden = !isRegister;
        nameInput.required = isRegister;
        addressLabel.hidden = !isRegister;
        addressInput.required = isRegister;
        phoneRepeatField.label.hidden = !isRegister;
        phoneRepeatField.input.required = isRegister;
        phonePasswordField.input.autocomplete = isRegister ? 'new-password' : 'current-password';
        usernameRepeatField.label.hidden = !isRegister;
        usernameRepeatField.input.required = isRegister;
        usernameNameField.label.hidden = !isRegister;
        usernameNameField.input.required = isRegister;
        usernameSurnameField.label.hidden = !isRegister;
        usernameSurnameField.input.required = isRegister;
        usernameEmailField.label.hidden = !isRegister;
        usernamePasswordField.input.autocomplete = isRegister ? 'new-password' : 'current-password';
        emailRepeatField.label.hidden = !isRegister;
        emailRepeatField.input.required = isRegister;
        emailPhoneField.label.hidden = !isRegister;
        emailPhoneField.input.required = isRegister;
        emailNameField.label.hidden = !isRegister;
        emailNameField.input.required = isRegister;
        emailSurnameField.label.hidden = !isRegister;
        emailSurnameField.input.required = isRegister;
        emailPasswordField.input.autocomplete = isRegister ? 'new-password' : 'current-password';
        emailMethodTab.hidden = true;
        methodTabs.style.gridTemplateColumns = '1fr 1fr';
        guestButton.hidden = isRegister;
        title.textContent = isRegister ? 'Ro‘yxatdan o‘tish' : 'Xush kelibsiz!';
        submit.textContent = isRegister ? 'Ro‘yxatdan o‘tish' : 'Kirish';
        submit.disabled = false;
        usernameSubmit.textContent = isRegister ? 'Ro‘yxatdan o‘tish' : 'Kirish';
        usernameSubmit.disabled = false;
        emailSubmit.textContent = isRegister ? 'Ro‘yxatdan o‘tish' : 'Kirish';
        emailSubmit.disabled = false;
        setAuthMethod(activeAuthMethod);
    }

    loginTab.addEventListener('click', function () { setMode('login'); });
    registerTab.addEventListener('click', function () { setMode('register'); });
    phoneMethodTab.addEventListener('click', function () { setAuthMethod('phone'); });
    usernameMethodTab.addEventListener('click', function () { setAuthMethod('username'); });
    emailMethodTab.addEventListener('click', function () { setAuthMethod('email'); });
    closeButton.addEventListener('click', function () { dialog.close(); });
    guestButton.addEventListener('click', function () { dialog.close(); });

    form.addEventListener('submit', async function (event) {
        event.preventDefault();
        const isRegister = registerTab.classList.contains('is-active');
        let phone;
        try {
            phone = normalizePhone(phoneInput.value);
        } catch (error) {
            status.textContent = error.message;
            status.classList.add('is-notice');
            phoneInput.focus();
            return;
        }

        const password = phonePasswordField.input.value;
        const passwordRepeat = phoneRepeatField.input.value;
        if (password.length < 8) {
            status.textContent = 'Parol kamida 8 ta belgidan iborat bo‘lishi kerak.';
            status.classList.add('is-notice');
            phonePasswordField.input.focus();
            return;
        }
        if (isRegister && password !== passwordRepeat) {
            status.textContent = 'Parollar bir xil bo‘lishi kerak.';
            status.classList.add('is-notice');
            phoneRepeatField.input.focus();
            return;
        }

        submit.disabled = true;
        status.textContent = isRegister ? 'Hisob yaratilmoqda...' : 'Telefon raqami tekshirilmoqda...';
        status.classList.add('is-notice');

        try {
            if (!firebaseAuthClient) firebaseAuthClient = await getFirebaseAuth();
            const authEmail = getPhoneEmail(phone);
            const credential = isRegister
                ? await firebaseAuthClient.createUserWithEmailAndPassword(
                    firebaseAuthClient.auth,
                    authEmail,
                    password
                )
                : await firebaseAuthClient.signInWithEmailAndPassword(
                    firebaseAuthClient.auth,
                    authEmail,
                    password
                );
            const user = credential.user;
            const previousProfile = getStoredProfile(user) || {};
            const displayName = isRegister
                ? nameInput.value.trim()
                : previousProfile.name || user.displayName || phone;
            if (isRegister) {
                await firebaseAuthClient.updateProfile(user, { displayName });
            }
            const profile = {
                name: displayName,
                phone,
                address: isRegister
                    ? addressInput.value.trim()
                    : previousProfile.address || '',
                photo: previousProfile.photo || user.photoURL || ''
            };
            await completeCredentialAuth(
                user,
                profile,
                isRegister ? 'Telefon va parol bilan hisob yaratildi.' : 'Telefon va parol bilan kirdingiz.'
            );
        } catch (error) {
            console.error('Phone/password authentication failed:', error.code || error.message);
            const messages = {
                'auth/email-already-in-use': 'Bu telefon raqami allaqachon ro‘yxatdan o‘tgan.',
                'auth/user-not-found': 'Telefon raqam yoki parol noto‘g‘ri.',
                'auth/wrong-password': 'Telefon raqam yoki parol noto‘g‘ri.',
                'auth/invalid-credential': 'Telefon raqam yoki parol noto‘g‘ri.',
                'auth/too-many-requests': 'Juda ko‘p urinish bo‘ldi. Keyinroq qayta urinib ko‘ring.',
                'auth/network-request-failed': 'Tarmoq xatosi. Internetni tekshirib, qayta urinib ko‘ring.'
            };
            status.textContent = messages[error.code] ||
                error.message ||
                'Telefon orqali kirishda xatolik yuz berdi.';
            status.classList.add('is-notice');
        } finally {
            submit.disabled = false;
        }
    });

    async function completeCredentialAuth(user, profile, successMessage) {
        if (!saveStoredProfile(user, profile)) {
            console.warn('Credential account profile cache could not be saved to local storage.');
        }
        let profileSavedToCloud = true;
        let adminUserSavedToCloud = true;
        try {
            await firebaseAuthClient.setDoc(
                firebaseAuthClient.doc(firebaseAuthClient.db, 'userProfiles', user.uid),
                getProfileDocument(profile, firebaseAuthClient.serverTimestamp)
            );
        } catch (error) {
            console.error('Credential profili Firebase’ga saqlanmadi:', error.code || error.message);
            profileSavedToCloud = false;
        }
        try {
            await saveAdminUserRecord(user, profile, firebaseAuthClient);
        } catch (error) {
            console.error('Admin foydalanuvchilar ro‘yxati yangilanmadi:', error.code || error.message);
            adminUserSavedToCloud = false;
        }
        dialog.close();
        if (profileSavedToCloud && adminUserSavedToCloud) {
            showAccountToast(successMessage);
        } else if (!profileSavedToCloud) {
            showAccountToast(`${successMessage} Profil saqlanmadi.`);
        } else {
            showAccountToast(`${successMessage} Admin foydalanuvchilar ro‘yxati yangilanmadi.`);
        }
    }

    usernameForm.addEventListener('submit', async function (event) {
        event.preventDefault();
        const isRegister = registerTab.classList.contains('is-active');
        let username;
        try {
            username = normalizeUsername(usernameInput.value);
        } catch (error) {
            status.textContent = error.message;
            status.classList.add('is-notice');
            usernameInput.focus();
            return;
        }

        const password = usernamePasswordField.input.value;
        const passwordRepeat = usernameRepeatField.input.value;
        const firstName = usernameNameField.input.value.trim();
        const surname = usernameSurnameField.input.value.trim();
        const optionalEmail = usernameEmailField.input.value.trim().toLowerCase();
        if (password.length < 8) {
            status.textContent = 'Parol kamida 8 ta belgidan iborat bo‘lishi kerak.';
            status.classList.add('is-notice');
            usernamePasswordField.input.focus();
            return;
        }
        if (isRegister && password !== passwordRepeat) {
            status.textContent = 'Parollar bir xil bo‘lishi kerak.';
            status.classList.add('is-notice');
            usernameRepeatField.input.focus();
            return;
        }
        if (isRegister && (!firstName || !surname)) {
            status.textContent = 'Ism va familiyani kiriting.';
            status.classList.add('is-notice');
            (firstName ? usernameSurnameField.input : usernameNameField.input).focus();
            return;
        }
        if (optionalEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(optionalEmail)) {
            status.textContent = 'Email manzilini to‘g‘ri kiriting.';
            status.classList.add('is-notice');
            usernameEmailField.input.focus();
            return;
        }

        usernameSubmit.disabled = true;
        status.textContent = isRegister ? 'Hisob yaratilmoqda...' : 'Login tekshirilmoqda...';
        status.classList.add('is-notice');
        try {
            if (!firebaseAuthClient) firebaseAuthClient = await getFirebaseAuth();
            const authEmail = getUsernameEmail(username);
            const credential = isRegister
                ? await firebaseAuthClient.createUserWithEmailAndPassword(
                    firebaseAuthClient.auth,
                    authEmail,
                    password
                )
                : await firebaseAuthClient.signInWithEmailAndPassword(
                    firebaseAuthClient.auth,
                    authEmail,
                    password
                );
            const user = credential.user;
            const previousProfile = getStoredProfile(user) || {};
            const displayName = isRegister
                ? `${firstName} ${surname}`.trim()
                : previousProfile.name || user.displayName || username;
            if (isRegister) {
                await firebaseAuthClient.updateProfile(user, { displayName });
            }
            const profile = {
                name: displayName,
                surname: isRegister ? surname : previousProfile.surname || '',
                username,
                email: isRegister ? optionalEmail : previousProfile.email || user.email || '',
                phone: previousProfile.phone || user.phoneNumber || '',
                address: previousProfile.address || '',
                photo: previousProfile.photo || user.photoURL || ''
            };
            await completeCredentialAuth(
                user,
                profile,
                isRegister
                    ? 'Login va parolingiz bilan hisob yaratildi.'
                    : 'Login va parolingiz bilan kirdingiz.'
            );
        } catch (error) {
            console.error('Username authentication failed:', error.code || error.message);
            status.textContent = getCredentialAuthErrorMessage(error);
            status.classList.add('is-notice');
        } finally {
            usernameSubmit.disabled = false;
        }
    });

    emailForm.addEventListener('submit', async function (event) {
        event.preventDefault();
        const isRegister = registerTab.classList.contains('is-active');
        const email = emailField.input.value.trim().toLowerCase();
        let phone = '';
        try {
            if (isRegister) phone = normalizePhone(emailPhoneField.input.value);
        } catch (error) {
            status.textContent = error.message;
            status.classList.add('is-notice');
            emailPhoneField.input.focus();
            return;
        }
        const password = emailPasswordField.input.value;
        const passwordRepeat = emailRepeatField.input.value;
        const firstName = emailNameField.input.value.trim();
        const surname = emailSurnameField.input.value.trim();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            status.textContent = 'Email manzilini to‘g‘ri kiriting.';
            status.classList.add('is-notice');
            emailField.input.focus();
            return;
        }
        if (password.length < 8) {
            status.textContent = 'Parol kamida 8 ta belgidan iborat bo‘lishi kerak.';
            status.classList.add('is-notice');
            emailPasswordField.input.focus();
            return;
        }
        if (isRegister && password !== passwordRepeat) {
            status.textContent = 'Parollar bir xil bo‘lishi kerak.';
            status.classList.add('is-notice');
            emailRepeatField.input.focus();
            return;
        }
        if (isRegister && (!firstName || !surname)) {
            status.textContent = 'Ism va familiyani kiriting.';
            status.classList.add('is-notice');
            (firstName ? emailSurnameField.input : emailNameField.input).focus();
            return;
        }

        emailSubmit.disabled = true;
        status.textContent = isRegister ? 'Hisob yaratilmoqda...' : 'Email tekshirilmoqda...';
        status.classList.add('is-notice');
        try {
            if (!firebaseAuthClient) firebaseAuthClient = await getFirebaseAuth();
            const credential = isRegister
                ? await firebaseAuthClient.createUserWithEmailAndPassword(
                    firebaseAuthClient.auth,
                    email,
                    password
                )
                : await firebaseAuthClient.signInWithEmailAndPassword(
                    firebaseAuthClient.auth,
                    email,
                    password
                );
            const user = credential.user;
            const previousProfile = getStoredProfile(user) || {};
            const displayName = isRegister
                ? `${firstName} ${surname}`.trim()
                : previousProfile.name || user.displayName || email.split('@')[0];
            if (isRegister) {
                await firebaseAuthClient.updateProfile(user, { displayName });
            }
            const profile = {
                name: displayName,
                surname: isRegister ? surname : previousProfile.surname || '',
                username: previousProfile.username || '',
                email,
                phone: isRegister ? phone : previousProfile.phone || user.phoneNumber || '',
                address: previousProfile.address || '',
                photo: previousProfile.photo || user.photoURL || ''
            };
            await completeCredentialAuth(
                user,
                profile,
                isRegister
                    ? 'Email va parolingiz bilan hisob yaratildi.'
                    : 'Email va parolingiz bilan kirdingiz.'
            );
        } catch (error) {
            console.error('Email/password authentication failed:', error.code || error.message);
            status.textContent = getCredentialAuthErrorMessage(error);
            status.classList.add('is-notice');
        } finally {
            emailSubmit.disabled = false;
        }
    });

    async function signInWithProvider(button, providerName, createProvider) {
        button.disabled = true;
        status.textContent = `${providerName} hisobiga ulanmoqda...`;
        status.classList.add('is-notice');
        try {
            if (!firebaseAuthClient) firebaseAuthClient = await getFirebaseAuth();
            const credential = await firebaseAuthClient.signInWithPopup(
                firebaseAuthClient.auth,
                createProvider()
            );
            const user = credential.user;
            const previousProfile = getStoredProfile(user) || {};
            const profile = {
                name: user.displayName || user.email || `${providerName} foydalanuvchisi`,
                email: user.email || '',
                phone: user.phoneNumber || previousProfile.phone || '',
                address: previousProfile.address || '',
                photo: user.photoURL || previousProfile.photo || ''
            };
            if (!saveStoredProfile(user, profile)) {
                console.warn(`${providerName} account profile cache could not be saved to local storage.`);
            }
            let profileSavedToCloud = true;
            try {
                await firebaseAuthClient.setDoc(
                    firebaseAuthClient.doc(firebaseAuthClient.db, 'userProfiles', user.uid),
                    getProfileDocument(profile, firebaseAuthClient.serverTimestamp)
                );
            } catch (error) {
                console.error(`${providerName} profili Firebase’ga saqlanmadi:`, error.code || error.message);
                profileSavedToCloud = false;
            }
            try {
                await saveAdminUserRecord(user, profile, firebaseAuthClient);
            } catch (error) {
                console.error(`${providerName} admin ro‘yxati yangilanmadi:`, error.code || error.message);
                adminUserSavedToCloud = false;
            }
            dialog.close();
            if (profileSavedToCloud && adminUserSavedToCloud) {
                showAccountToast(`${providerName} hisobingizga muvaffaqiyatli ulandingiz.`);
            } else if (!profileSavedToCloud) {
                showAccountToast(`${providerName} hisobiga kirdingiz, ammo profil saqlanmadi.`);
            } else {
                showAccountToast(`${providerName} hisobiga kirdingiz, ammo admin ro‘yxati yangilanmadi.`);
            }
        } catch (error) {
            console.error(`${providerName} sign-in failed:`, error.code || error.message);
            status.textContent = getProviderAuthErrorMessage(error, providerName);
            status.classList.add('is-notice');
        } finally {
            button.disabled = false;
        }
    }

    googleButton.addEventListener('click', function () {
        signInWithProvider(googleButton, 'Google', function () {
            return new firebaseAuthClient.GoogleAuthProvider();
        });
    });

    appleButton.addEventListener('click', function () {
        signInWithProvider(appleButton, 'Apple', function () {
            const provider = new firebaseAuthClient.OAuthProvider('apple.com');
            provider.addScope('email');
            provider.addScope('name');
            return provider;
        });
    });

    dialog.addEventListener('click', function (event) {
        if (event.target === dialog) dialog.close();
    });

    return dialog;
}

document.addEventListener('DOMContentLoaded', function () {
    let cartBadgeUser = null;
    let cartBadgeAuthReady = false;
    let cartBadgeRequest = 0;
    let accountClient = null;
    const guestCartStorageKey = 'yaxshi-niyat-cart';

    function openAccountSection(section) {
        const dialogSelector = section === 'cart' ? '.cart-dialog' : '.favorites-dialog';
        const eventName = section === 'cart' ? 'site:open-cart' : 'site:open-favorites';
        closeMenu();
        if (document.querySelector(dialogSelector)) {
            window.dispatchEvent(new CustomEvent(eventName));
            return;
        }

        const pathParts = window.location.pathname.split('/').filter(Boolean);
        const isRootPage = pathParts.length === 0 ||
            pathParts[pathParts.length - 1].toLowerCase() === 'index.html';
        const productPage = new URL(
            isRootPage ? './Mahsulotlar/mahsulotlar.html' : '../Mahsulotlar/mahsulotlar.html',
            window.location.href
        );
        productPage.searchParams.set('accountView', section);
        const navigationEvent = new CustomEvent('site:spa-navigate', {
            detail: { to: productPage.href },
            cancelable: true
        });
        window.dispatchEvent(navigationEvent);
        if (!navigationEvent.defaultPrevented) window.location.assign(productPage.href);
    }

    function renderCartBadge(items) {
        const itemCount = Array.isArray(items) ? items.reduce(function (total, item) {
            return total + (Number(item?.quantity) > 0 ? Number(item.quantity) : 0);
        }, 0) : 0;
        document.querySelectorAll('.cart-count').forEach(function (badge) {
            badge.textContent = String(itemCount);
            badge.hidden = itemCount === 0;
        });
    }

    function readLocalCart(storageKey) {
        try {
            const cart = JSON.parse(localStorage.getItem(storageKey) || '[]');
            return Array.isArray(cart) ? cart : [];
        } catch (error) {
            console.error('Savat keshi o‘qilmadi:', error);
            return [];
        }
    }

    function updateCartBadge(user = cartBadgeUser, authReady = cartBadgeAuthReady) {
        cartBadgeUser = user;
        cartBadgeAuthReady = authReady;
        const requestId = ++cartBadgeRequest;
        if (!authReady) {
            renderCartBadge([]);
            return;
        }

        const storageKey = user ? `${guestCartStorageKey}:${user.uid}` : guestCartStorageKey;
        renderCartBadge(readLocalCart(storageKey));
        if (!user) return;

        getFirebaseAuth().then(function (client) {
            return client.getDoc(client.doc(client.db, 'userCarts', user.uid));
        }).then(function (snapshot) {
            if (requestId !== cartBadgeRequest || cartBadgeUser?.uid !== user.uid || !snapshot.exists()) return;
            const items = snapshot.data().items;
            renderCartBadge(items);
            try {
                localStorage.setItem(storageKey, JSON.stringify(items));
            } catch (error) {
                console.error('Savat keshini saqlab bo‘lmadi:', error);
            }
        }).catch(function (error) {
            if (requestId === cartBadgeRequest && cartBadgeUser?.uid === user.uid) {
                console.error('Akkaunt savati badge uchun yuklanmadi:', error.code || error.message);
            }
        });
    }

    updateCartBadge(null, false);
    window.addEventListener('storage', function (event) {
        const accountCartKey = cartBadgeUser ? `${guestCartStorageKey}:${cartBadgeUser.uid}` : null;
        if (event.key === guestCartStorageKey || event.key === accountCartKey) updateCartBadge();
    });

    function initializeAccountButtons() {
        document.querySelectorAll('.user-account:not([data-account-initialized])').forEach(function (button, index) {
            button.dataset.accountInitialized = 'true';
            const menu = createAccountMenu();
            const authDialog = createAuthDialog();
            const profileDialog = createProfileDialog();
            const settingsDialog = createSettingsDialog();
            const headerActions = button.closest('.header-actions');
            const adminButton = document.createElement('a');
            adminButton.className = 'header-admin';
            adminButton.href = '/admin.html';
            const adminButtonIcon = document.createElement('i');
            adminButtonIcon.className = 'fa-solid fa-user-shield';
            adminButtonIcon.setAttribute('aria-hidden', 'true');
            adminButton.appendChild(adminButtonIcon);
            const adminButtonLabel = document.createElement('span');
            adminButtonLabel.textContent = 'Admin panel';
            adminButtonLabel.dataset.i18n = 'admin-panel';
            adminButton.appendChild(adminButtonLabel);
            adminButton.hidden = true;
            const adminMenuItem = document.createElement('a');
            adminMenuItem.className = 'account-menu-item admin-menu-item';
            adminMenuItem.href = adminButton.href;
            adminMenuItem.hidden = true;
            adminMenuItem.appendChild(createAccountMenuIcon('settings', 'account-menu-item-icon'));
            const adminMenuLabel = document.createElement('span');
            adminMenuLabel.textContent = 'Admin panel';
            adminMenuLabel.dataset.i18n = 'admin-panel';
            adminMenuItem.appendChild(adminMenuLabel);
            const adminMenuChevron = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
            adminMenuChevron.setAttribute('viewBox', '0 0 8 12');
            adminMenuChevron.setAttribute('aria-hidden', 'true');
            adminMenuChevron.setAttribute('class', 'account-menu-item-chevron');
            adminMenuChevron.innerHTML = '<path d="m2 1 5 5-5 5"/>';
            adminMenuItem.appendChild(adminMenuChevron);
            menu.querySelector('.account-menu-list').prepend(adminMenuItem);
            if (headerActions) {
                headerActions.insertBefore(adminButton, button);
            }
            menu.id = `account-menu-${index + 1}`;
            button.parentElement.appendChild(menu);
            document.body.appendChild(authDialog);
            document.body.appendChild(profileDialog);
            document.body.appendChild(settingsDialog);
            button.setAttribute('aria-controls', menu.id);
            const menuName = menu.querySelector('.account-menu-name');
            const menuStatus = menu.querySelector('.account-menu-status');
            const menuAvatar = menu.querySelector('.account-menu-avatar');
            const logoutItem = menu.querySelector('.account-menu-footer .account-menu-item');
            const logoutIcon = logoutItem.querySelector('.account-menu-item-icon');
            const logoutText = logoutItem.querySelector('span');
            let currentUser = null;
            let accountRefreshRequest = 0;
            const headerAvatar = document.createElement('img');
            headerAvatar.className = 'user-account-photo';
            headerAvatar.alt = '';
            headerAvatar.hidden = true;
            button.prepend(headerAvatar);
            const accountStatus = document.createElement('span');
            accountStatus.className = 'user-account-status';
            accountStatus.textContent = 'Mehmon';
            accountStatus.dataset.i18n = 'account-guest';
            button.appendChild(accountStatus);

            function updateAccountStatus(user, token) {
                const isBoss = user?.email?.toLowerCase() === accountAdminEmail;
                accountStatus.dataset.i18n = user ? (isBoss ? 'account-boss' : 'account-standard') : 'account-guest';
                accountStatus.textContent = user ? (isBoss ? 'Boshliq' : 'Standart') : 'Mehmon';
                accountStatus.classList.remove('is-pro', 'is-staff');
                accountStatus.classList.toggle('is-boss', isBoss);
                const accountLabel = window.yaxshiNiyatLanguage?.translate('account-menu-label') ||
                    'Foydalanuvchi menyusini ochish';
                const roleLabel = window.yaxshiNiyatLanguage?.translate(
                    user ? (isBoss ? 'account-boss' : 'account-standard') : 'account-guest'
                ) || (user ? (isBoss ? 'Boshliq' : 'Standart') : 'Mehmon');
                button.setAttribute('aria-label', `${accountLabel} — ${roleLabel}`);
                if (!user || isBoss || !token) return;

                const sections = token.claims.adminSections;
                if (Array.isArray(sections) && sections.length > 0) {
                    const roleName = typeof token.claims.adminRole === 'string'
                        ? token.claims.adminRole
                        : 'Xodim';
                    accountStatus.textContent = roleName;
                    accountStatus.classList.add('is-staff');
                    button.setAttribute('aria-label', `Foydalanuvchi menyusini ochish — ${roleName}`);
                    return;
                }
                getFirebaseAuth().then(async function ({ db, doc, getDoc }) {
                    const snapshot = await getDoc(doc(db, 'users', user.uid));
                    if (currentUser !== user) return;
                    const pro = snapshot.data()?.pro;
                    const expiresAt = pro?.expiresAt?.toMillis?.();
                    const isPro = pro?.active === true &&
                        typeof expiresAt === 'number' &&
                        expiresAt > Date.now();
                    accountStatus.textContent = isPro ? 'PRO' : 'Standart';
                    accountStatus.classList.toggle('is-pro', isPro);
                    button.setAttribute('aria-label', `Foydalanuvchi menyusini ochish — ${isPro ? 'PRO' : 'Standart'}`);
                }).catch(function (error) {
                    console.error('Foydalanuvchi statusi yuklanmadi:', error.code || error.message);
                });
            }

            function updateAccountUI(user, refreshCart = true) {
                currentUser = user;
                if (refreshCart) updateCartBadge(user, true);
                const isBoss = Boolean(user && user.email?.toLowerCase() === accountAdminEmail);
                const nav = button.closest('nav');
                nav?.classList.toggle('has-admin-account', isBoss);
                adminButton.hidden = !isBoss;
                adminMenuItem.hidden = !isBoss;
                if (user && !isBoss) {
                    user.getIdTokenResult(true).then(function (token) {
                        if (currentUser !== user) return;
                        const sections = token.claims.adminSections;
                        const isStaff = Array.isArray(sections) && sections.length > 0;
                        nav?.classList.toggle('has-admin-account', isStaff);
                        adminButton.hidden = !isStaff;
                        adminMenuItem.hidden = !isStaff;
                        updateAccountStatus(user, token);
                    }).catch(function (error) {
                        console.error('Admin menyusi ruxsati yuklanmadi:', error.code || error.message);
                    });
                }
                const profile = getStoredProfile(user);
                const displayName = profile?.name || user?.displayName || user?.email || user?.phoneNumber || 'Foydalanuvchi';
                const photo = profile?.photo || user?.photoURL || '';
                menuName.textContent = user ? displayName : profile?.name || 'Mehmon';
                headerAvatar.src = photo;
                headerAvatar.hidden = !photo;
                button.classList.toggle('has-avatar', Boolean(photo));
                const existingMenuPhoto = menuAvatar.querySelector('.account-menu-photo');
                if (photo) {
                    let menuPhoto = existingMenuPhoto;
                    if (!menuPhoto) {
                        menuPhoto = document.createElement('img');
                        menuPhoto.className = 'account-menu-photo';
                        menuAvatar.appendChild(menuPhoto);
                    }
                    menuPhoto.src = photo;
                    menuAvatar.querySelector(':scope > svg')?.remove();
                } else {
                    existingMenuPhoto?.remove();
                    if (!menuAvatar.querySelector(':scope > svg')) {
                        menuAvatar.appendChild(createAccountMenuIcon('user', ''));
                    }
                }
                menuStatus.textContent = user
                    ? (profile?.username
                        ? `${profile.username}@yaxshi_niyat.com`
                        : (user.email || profile?.phone || (user.phoneNumber ? `${user.phoneNumber} — telefon orqali kirdingiz` : 'Google orqali kirdingiz')))
                    : 'Profilga kirmagansiz';
                logoutText.textContent = user ? 'Chiqish' : 'Ro‘yxatdan o‘tish / kirish';
                logoutItem.classList.toggle('is-logout', Boolean(user));
                logoutIcon.innerHTML = accountMenuIcons[user ? 'logout' : 'user'];
                updateAccountStatus(user);
            }

            getFirebaseAuth().then(function (client) {
                accountClient = client;
                const { auth, onAuthStateChanged, db, doc, getDoc, setDoc, serverTimestamp } = client;
                onAuthStateChanged(auth, function (user) {
                    updateAccountUI(user);
                    if (user) {
                        syncAccountProfile(user, { db, doc, getDoc, setDoc, serverTimestamp }, function (updatedUser) {
                            if (currentUser === updatedUser && button.isConnected) {
                                updateAccountUI(updatedUser, false);
                            }
                        });
                    }
                }, function (error) {
                    console.error('Firebase auth state listener failed:', error.code || error.message);
                });
            }).catch(function (error) {
                console.error('Firebase Authentication could not initialize:', error.code || error.message);
            });

            button.addEventListener('site:refresh-account', function () {
                if (!button.isConnected) return;
                const requestId = ++accountRefreshRequest;
                const user = currentUser;
                if (!user || !accountClient) {
                    updateAccountUI(user, false);
                    return;
                }
                syncAccountProfile(user, accountClient, function (updatedUser) {
                    if (
                        requestId === accountRefreshRequest &&
                        currentUser === updatedUser &&
                        button.isConnected
                    ) {
                        updateAccountUI(updatedUser, false);
                    }
                });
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

            window.addEventListener('site:open-auth', function () {
                openAuthDialog('login');
            });

            const notificationButton = headerActions?.querySelector('.header-notifications');
            notificationButton?.addEventListener('click', function () {
                if (!currentUser) {
                    openAuthDialog('login');
                    return;
                }
                showAccountToast('Yangi bildirishnomalar yo‘q.');
            });

            menu.querySelector('.account-menu-close').addEventListener('click', closeMenu);
            authDialog.addEventListener('close', function () {
                button.focus();
            });

            button.addEventListener('click', function () {
                const isOpening = menu.hidden;
                menu.hidden = !isOpening;
                button.setAttribute('aria-expanded', String(isOpening));
            });

            menu.querySelectorAll('.account-menu-item:not(.admin-menu-item)').forEach(function (item) {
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

                    const label = item.querySelector('span')?.textContent;
                    if (label === 'Mening profilim') {
                        const profile = getStoredProfile(currentUser);
                        const preview = profileDialog.querySelector('.profile-preview');
                        const previewDefault = profileDialog.querySelector('.profile-preview-default');
                        const photo = profile?.photo || currentUser?.photoURL || '';
                        const nameInput = profileDialog.querySelector('#profile-name-input');
                        nameInput.value = profile?.name || currentUser?.displayName || '';
                        profileDialog.querySelector('#profile-phone-input').value =
                            profile?.phone || currentUser?.phoneNumber || '';
                        profileDialog.querySelector('#profile-address-input').value = profile?.address || '';
                        profileDialog.querySelector('.profile-display-name').textContent =
                            profile?.name || currentUser?.displayName || 'Foydalanuvchi';
                        selectedProfilePhoto = photo;
                        removedProfilePhoto = false;
                        preview.src = photo;
                        preview.hidden = !photo;
                        previewDefault.hidden = Boolean(photo);
                        profileDialog.querySelector('.profile-remove-photo').hidden = !profile?.photo;
                        closeMenu();
                        profileDialog.showModal();
                        return;
                    }

                    if (label === 'Savatcham') {
                        openAccountSection('cart');
                        return;
                    }

                    if (label === 'Sevimlilar') {
                        if (!currentUser) {
                            openAuthDialog('login');
                            return;
                        }
                        openAccountSection('favorites');
                        return;
                    }

                    if (currentUser) {
                        closeMenu();

                        if (label === 'Sozlamalar') {
                            const notificationToggle = settingsDialog.querySelector('#notification-toggle');
                            const darkToggle = settingsDialog.querySelector('#dark-toggle');
                            notificationToggle.checked = localStorage.getItem('notifications-enabled') !== 'off';
                            darkToggle.checked = document.documentElement.classList.contains('dark-mode');
                            settingsDialog.showModal();
                            return;
                        }

                        if (label === 'Bildirishnomalar') {
                            showAccountToast('Yangi bildirishnomalar yo‘q.');
                            return;
                        }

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

            let selectedProfilePhoto = '';
            let removedProfilePhoto = false;
            const profilePhotoInput = profileDialog.querySelector('#profile-photo-input');
            profilePhotoInput.addEventListener('change', function () {
                const file = profilePhotoInput.files?.[0];
                if (!file) return;
                if (!file.type.startsWith('image/') || file.size > 700 * 1024) {
                    showAccountToast('Rasm PNG/JPG/WebP formatida va 700 KB dan kichik bo‘lsin.');
                    profilePhotoInput.value = '';
                    return;
                }

                const reader = new FileReader();
                reader.onload = function () {
                    selectedProfilePhoto = String(reader.result);
                    removedProfilePhoto = false;
                    const preview = profileDialog.querySelector('.profile-preview');
                    const previewDefault = profileDialog.querySelector('.profile-preview-default');
                    preview.src = selectedProfilePhoto;
                    preview.hidden = false;
                    previewDefault.hidden = true;
                    profileDialog.querySelector('.profile-remove-photo').hidden = false;
                };
                reader.readAsDataURL(file);
            });

            profileDialog.querySelector('.profile-remove-photo').addEventListener('click', function () {
                selectedProfilePhoto = '';
                removedProfilePhoto = true;
                profilePhotoInput.value = '';
                const fallbackPhoto = currentUser?.photoURL || '';
                const preview = profileDialog.querySelector('.profile-preview');
                const previewDefault = profileDialog.querySelector('.profile-preview-default');
                preview.src = fallbackPhoto;
                preview.hidden = !fallbackPhoto;
                previewDefault.hidden = Boolean(fallbackPhoto);
                profileDialog.querySelector('.profile-remove-photo').hidden = true;
            });

            profileDialog.querySelector('.profile-save').addEventListener('click', async function () {
                const name = profileDialog.querySelector('#profile-name-input').value.trim();
                const phone = profileDialog.querySelector('#profile-phone-input').value.trim();
                const address = profileDialog.querySelector('#profile-address-input').value.trim();
                const profileUser = currentUser;
                const previous = getStoredProfile(currentUser) || {};
                const profile = {
                    name,
                    phone,
                    address,
                    photo: removedProfilePhoto
                        ? ''
                        : selectedProfilePhoto || previous.photo || currentUser?.photoURL || ''
                };
                if (!saveStoredProfile(currentUser, profile)) {
                    showAccountToast('Profil saqlanmadi. Brauzer xotirasida joy bo‘shating yoki kichikroq rasm tanlang.');
                    return;
                }
                profileDialog.querySelector('.profile-display-name').textContent = name || 'Foydalanuvchi';
                updateAccountUI(currentUser);
                window.dispatchEvent(new CustomEvent('site-profile-updated', {
                    detail: { profileId: getAccountProfileId(currentUser), profile: profile, previousProfile: previous }
                }));
                if (profileUser) {
                    try {
                        const client = await getFirebaseAuth();
                        await client.setDoc(
                            client.doc(client.db, 'userProfiles', profileUser.uid),
                            getProfileDocument(profile, client.serverTimestamp)
                        );
                    } catch (error) {
                        console.error('Profil Firebase’ga saqlanmadi:', error.code || error.message);
                        showAccountToast('Profil qurilmaga saqlandi, ammo bulutga saqlanmadi. Qayta urinib ko‘ring.');
                        return;
                    }
                }
                profileDialog.close();
                showAccountToast(profileUser ? 'Profil akkauntingizga saqlandi.' : 'Profil ushbu qurilmaga saqlandi.');
            });

            settingsDialog.querySelector('#notification-toggle').addEventListener('change', function (event) {
                localStorage.setItem('notifications-enabled', event.target.checked ? 'on' : 'off');
                if (event.target.checked && 'Notification' in window && Notification.permission === 'default') {
                    Notification.requestPermission();
                }
            });

            settingsDialog.querySelector('#dark-toggle').addEventListener('change', function (event) {
                document.documentElement.classList.toggle('dark-mode', event.target.checked);
                localStorage.setItem('yaxshi-niyat-dark-mode', event.target.checked ? 'dark' : 'light');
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

    }

    function handleRouteChanged() {
        initializeAccountButtons();
        document.querySelector('.user-account[data-account-initialized]')?.dispatchEvent(
            new Event('site:refresh-account')
        );
    }

    initializeAccountButtons();
    window.addEventListener('site:route-changed', handleRouteChanged);
});
