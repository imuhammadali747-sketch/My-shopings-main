const cartStorageKey = 'yaxshi-niyat-cart';
let firebaseClientPromise;

function getFirebaseClient() {
    if (!firebaseClientPromise) {
        firebaseClientPromise = Promise.all([
            import('./firebase-client.js'),
            import('https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js'),
            import('https://www.gstatic.com/firebasejs/11.6.0/firebase-functions.js'),
            import('https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js')
        ]).then(function ([client, authModule, functionsModule, firestoreModule]) {
            return {
                ...client,
                onAuthStateChanged: authModule.onAuthStateChanged,
                httpsCallable: functionsModule.httpsCallable,
                collection: firestoreModule.collection,
                doc: firestoreModule.doc,
                getDoc: firestoreModule.getDoc,
                getDocs: firestoreModule.getDocs,
                setDoc: firestoreModule.setDoc,
                deleteDoc: firestoreModule.deleteDoc,
                onSnapshot: firestoreModule.onSnapshot,
                orderBy: firestoreModule.orderBy,
                query: firestoreModule.query,
                serverTimestamp: firestoreModule.serverTimestamp
            };
        }).catch(function (error) {
            firebaseClientPromise = undefined;
            throw error;
        });
    }
    return firebaseClientPromise;
}

let currentUser = null;
let authStateReady = false;
let cartToast;
let cartToastTimer;
let activeCart = [];
let cartReady = false;
let cartSyncUnsubscribe;
let cartLoadVersion = 0;
let cartOwnerUid;

function setFormStatus(element, message, kind) {
    element.textContent = message;
    element.className = kind ? `${element.dataset.baseClass || element.className.split(' ')[0]} ${kind}` : element.dataset.baseClass || '';
}

function showCartToast(message) {
    if (!cartToast) {
        cartToast = document.createElement('div');
        cartToast.className = 'cart-toast';
        cartToast.setAttribute('role', 'status');
        cartToast.setAttribute('aria-live', 'polite');
        document.body.appendChild(cartToast);
    }

    window.clearTimeout(cartToastTimer);
    cartToast.textContent = message;
    cartToast.classList.add('is-visible');
    cartToastTimer = window.setTimeout(function () {
        cartToast.classList.remove('is-visible');
    }, 3200);
}

function normalizeCart(cart) {
    if (!Array.isArray(cart)) return [];
    return cart.filter(function (item) {
        return item && typeof item.id === 'string' && item.id &&
            typeof item.name === 'string' && item.name &&
            Number.isFinite(Number(item.price)) && Number(item.price) > 0 &&
            Number.isInteger(Number(item.quantity)) && Number(item.quantity) > 0;
    }).map(function (item) {
        return {
            id: item.id,
            name: item.name,
            price: Number(item.price),
            unit: typeof item.unit === 'string' ? item.unit : '',
            quantity: Math.min(99, Number(item.quantity))
        };
    });
}

function getCartStorageKey(user = currentUser) {
    return user ? `${cartStorageKey}:${user.uid}` : cartStorageKey;
}

function readStoredCart(storageKey) {
    let storedCart;
    try {
        storedCart = localStorage.getItem(storageKey);
    } catch (error) {
        console.error('Savat xotirasiga kirib bo‘lmadi:', error);
        return [];
    }
    if (!storedCart) return [];

    try {
        const cart = JSON.parse(storedCart);
        if (Array.isArray(cart)) return normalizeCart(cart);
        throw new Error('Savat ma’lumoti noto‘g‘ri formatda.');
    } catch (error) {
        console.error('Savat ma’lumotini o‘qib bo‘lmadi:', error);
        return [];
    }
}

function readCart() {
    return activeCart;
}

function mergeCarts(firstCart, secondCart) {
    const merged = new Map();
    normalizeCart(firstCart).concat(normalizeCart(secondCart)).forEach(function (item) {
        const existing = merged.get(item.id);
        merged.set(item.id, existing
            ? { ...item, quantity: Math.min(99, existing.quantity + item.quantity) }
            : item);
    });
    return Array.from(merged.values());
}

function cacheCart(cart, user = currentUser) {
    try {
        localStorage.setItem(getCartStorageKey(user), JSON.stringify(cart));
        return true;
    } catch (error) {
        console.error('Savat keshini saqlab bo‘lmadi:', error);
        return false;
    }
}

async function saveCart(cart) {
    const normalizedCart = normalizeCart(cart);
    const user = currentUser;
    activeCart = normalizedCart;
    const cached = cacheCart(normalizedCart, user);

    if (!user) return cached;

    try {
        const client = await getFirebaseClient();
        await client.setDoc(
            client.doc(client.db, 'userCarts', user.uid),
            { items: normalizedCart, updatedAt: client.serverTimestamp() }
        );
        return true;
    } catch (error) {
        console.error('Savat akkauntga sinxronlanmadi:', error);
        return false;
    }
}

async function clearCartAfterOrder() {
    cartSyncUnsubscribe?.();
    cartSyncUnsubscribe = undefined;
    ++cartLoadVersion;
    cartOwnerUid = null;
    activeCart = [];
    cartReady = true;
    cacheCart([], currentUser);
    try {
        localStorage.removeItem(cartStorageKey);
    } catch (error) {
        console.error('Mehmon savati tozalanmadi:', error);
    }
    renderCart();

    const saved = await saveCart([]);
    if (saved && currentUser) {
        cartReady = false;
        await loadCartForUser(currentUser);
    } else {
        renderCart();
    }
    return saved;
}

function formatPrice(value) {
    const language = window.yaxshiNiyatLanguage?.getLanguage() || 'uz';
    const locale = language === 'ru' ? 'ru-RU' : language === 'en' ? 'en-US' : 'uz-UZ';
    const currency = window.yaxshiNiyatLanguage?.translateText('so‘m') || 'so‘m';
    return `${new Intl.NumberFormat(locale).format(value)} ${currency}`;
}

const defaultProPlans = [
    { id: 'free', name: 'FREE', price: 0, discount: 0, period: 'oyiga', badge: 'BEPUL', benefits: 'Har qanday xariddan oldin foydalanish\nMahsulot narxi 0% chegirma' },
    { id: 'bronze', name: 'BRONZE', price: 19000, discount: 1, period: 'oyiga', badge: 'BRONZE', benefits: '1% mahsulot chegirmasi\nBronze mijozlar uchun maxsus narxlar' },
    { id: 'silver', name: 'SILVER', price: 29000, discount: 2, period: 'oyiga', badge: 'SILVER', benefits: '2% mahsulot chegirmasi\nOraliq mijozlar uchun maxsus narxlar' },
    { id: 'vip', name: 'VIP', price: 49000, discount: 3, period: 'oyiga', badge: 'VIP', benefits: '3% mahsulot chegirmasi\nVIP buyurtmalar uchun ustuvor xizmat' },
    { id: 'gold', name: 'GOLD', price: 59000, discount: 4, period: 'oyiga', badge: 'TOP', featured: true, benefits: '4% mahsulot chegirmasi\nEng ko‘p tanlanadigan tarif\nShaxsiy menejer va ustuvor yetkazish' }
];
const proPlansCacheKey = 'yaxshi-niyat-pro-plans';
let currentProPlansSettings = null;

function readCachedProPlans() {
    try {
        return JSON.parse(localStorage.getItem(proPlansCacheKey) || 'null');
    } catch (error) {
        console.warn('Pro tarif keshini o‘qib bo‘lmadi:', error);
        return null;
    }
}

function saveCachedProPlans(settings) {
    try {
        localStorage.setItem(proPlansCacheKey, JSON.stringify(settings));
    } catch (error) {
        console.warn('Pro tarif keshini saqlab bo‘lmadi:', error);
    }
}

function getLocalBackendUrl(path) {
    const localPreviewPorts = new Set(['5500', '5501', '5502']);
    const { hostname, port, protocol } = window.location;
    if (protocol === 'http:' &&
        ['localhost', '127.0.0.1'].includes(hostname) &&
        localPreviewPorts.has(port)) {
        return `http://${hostname}:3000${path}`;
    }
    return path;
}

function getProductDetailUrl(productId) {
    const productPath = `/product/${encodeURIComponent(productId)}`;
    const { hostname, port, protocol } = window.location;
    const isLocalPreview = protocol === 'http:' &&
        ['localhost', '127.0.0.1'].includes(hostname) &&
        ['5500', '5501', '5502'].includes(port);
    return isLocalPreview
        ? `${window.location.origin}/product.html?productId=${encodeURIComponent(productId)}`
        : productPath;
}

function getProPaymentApiUrl() {
    return getLocalBackendUrl('/api/click-pro-start');
}

async function beginProPurchase(planId, button, status) {
    if (!currentUser) {
        status.textContent = 'Tarif sotib olish uchun avval hisobingizga kiring.';
        window.dispatchEvent(new CustomEvent('site:open-auth'));
        return;
    }

    button.disabled = true;
    button.textContent = 'To‘lov tayyorlanmoqda...';
    status.textContent = '';
    try {
        const token = await currentUser.getIdToken();
        const response = await fetch(getProPaymentApiUrl(), {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`
            },
            body: JSON.stringify({ planId })
        });
        const responseText = await response.text();
        let result;
        try {
            result = JSON.parse(responseText);
        } catch (error) {
            throw new Error(`Serverdan to‘g‘ri javob kelmadi (HTTP ${response.status}).`);
        }
        if (!response.ok || !result.success || typeof result.paymentUrl !== 'string') {
            throw new Error(result.message || 'CLICK to‘lovini boshlash imkoni bo‘lmadi.');
        }

        window.location.assign(result.paymentUrl);
    } catch (error) {
        console.error('PRO xaridi uchun CLICK to‘lovi boshlanmadi:', error);
        status.textContent = error.message || 'CLICK to‘lovini boshlash imkoni bo‘lmadi.';
        button.textContent = 'Tarifni sotib olish';
    } finally {
        button.disabled = false;
    }
}

function renderProPlans(settings) {
    const grid = document.querySelector('#pro-plans-grid');
    const title = document.querySelector('#pro-plans-title');
    const description = document.querySelector('#pro-plans-description');
    if (!grid) return;

    title.textContent = settings?.title ||
        window.yaxshiNiyatLanguage?.translateText('YAXSHI NIYAT PRO') ||
        'YAXSHI NIYAT PRO';
    description.textContent = settings?.description ||
        window.yaxshiNiyatLanguage?.translateText('O‘zingizga mos tarifni tanlang va maxsus chegirmalardan foydalaning.') ||
        'O‘zingizga mos tarifni tanlang va maxsus chegirmalardan foydalaning.';
    grid.replaceChildren();

    const suppliedPlans = Array.isArray(settings?.plans) ? settings.plans : [];
    const plans = suppliedPlans.length >= 5
        ? defaultProPlans.map(function (fallback) {
            const saved = suppliedPlans.find(function (plan) {
                return plan.id === fallback.id;
            });
            if (!saved) return fallback;
            const badge = fallback.id === 'gold' && ['ASOSIY · POPULAR', 'POPULAR'].includes(saved.badge)
                ? fallback.badge
                : saved.badge;
            return { ...fallback, ...saved, badge, featured: fallback.id === 'gold' };
        })
        : defaultProPlans;
    plans.forEach(function (plan) {
        const card = document.createElement('article');
        card.className = `pro-plan-card${plan.featured || plan.id === 'gold' ? ' pro-plan-featured' : ''}${plan.id === 'silver' ? ' pro-plan-silver' : ''}`;
        if (plan.featured || plan.id === 'gold') card.classList.add('pro-plan-gold');
        if (plan.id === 'vip') card.classList.add('pro-plan-vip');
        if (plan.id === 'bronze') card.classList.add('pro-plan-bronze');

        const heading = document.createElement('div');
        heading.className = 'pro-plan-card-heading';
        const name = document.createElement('h3');
        name.textContent = plan.name || 'Tarif';
        const badge = document.createElement('span');
        badge.className = 'pro-plan-badge';
        badge.textContent = plan.badge || '';
        heading.append(name, badge);

        const price = document.createElement('p');
        price.className = 'pro-plan-price';
        const amount = document.createElement('strong');
        amount.textContent = formatPrice(plan.price || 0);
        const period = document.createElement('span');
        period.textContent = ` / ${window.yaxshiNiyatLanguage?.translateText(plan.period || 'oyiga') ||
            plan.period || 'oyiga'}`;
        price.append(amount, period);

        const discount = document.createElement('p');
        discount.className = 'pro-plan-discount';
        const discountLabel = window.yaxshiNiyatLanguage?.translateText('chegirma') || 'chegirma';
        discount.textContent = `${Number(plan.discount) || 0}% ${discountLabel}`;

        const benefits = document.createElement('ul');
        benefits.className = 'pro-plan-benefits';
        String(plan.benefits || '').split('\n').filter(Boolean).forEach(function (benefit) {
            const item = document.createElement('li');
            item.textContent = window.yaxshiNiyatLanguage?.translateText(benefit.trim()) || benefit.trim();
            benefits.appendChild(item);
        });

        card.append(heading, price, discount);
        card.appendChild(benefits);

        const button = document.createElement('button');
        button.className = 'pro-plan-button';
        button.type = 'button';
        const buttonText = Number(plan.price) > 0 ? 'Tarifni sotib olish' : 'Bepul tarif';
        button.textContent = window.yaxshiNiyatLanguage?.translateText(buttonText) || buttonText;
        if (Number(plan.price) > 0) {
            button.addEventListener('click', function () {
                beginProPurchase(plan.id, button, status);
            });
        } else {
            button.disabled = true;
        }

        const status = document.createElement('p');
        status.className = 'pro-plan-payment-status';
        status.setAttribute('role', 'status');
        status.setAttribute('aria-live', 'polite');
        card.append(button, status);

        grid.appendChild(card);
    });
}

currentProPlansSettings = readCachedProPlans();
renderProPlans(currentProPlansSettings);

window.addEventListener('site:language-change', function () {
    renderProPlans(currentProPlansSettings);
});

getFirebaseClient().then(function (client) {
    client.onSnapshot(
        client.doc(client.db, 'siteSettings', 'proPlans'),
        function (snapshot) {
            const settings = snapshot.exists() ? snapshot.data() : null;
            currentProPlansSettings = settings;
            saveCachedProPlans(settings);
            renderProPlans(settings);
        },
        function (error) {
            console.error('Pro tariflar yuklanmadi:', error);
            currentProPlansSettings = null;
            renderProPlans(null);
        }
    );
}).catch(function (error) {
    console.error('Pro tariflar Firebase orqali yuklanmadi:', error);
    currentProPlansSettings = null;
    renderProPlans(null);
});

const homePromotionsContainer = document.querySelector('#home-promotions');
const homePromotionsFallback = homePromotionsContainer?.innerHTML || '';

function renderHomePromotions(promotions) {
    if (!homePromotionsContainer) return;
    homePromotionsContainer.replaceChildren();

    promotions.filter(function (promotion) {
        return promotion.active !== false;
    }).forEach(function (promotion, index) {
        const section = document.createElement('section');
        section.className = 'brand-promo-section';
        const titleId = `home-promotion-title-${index}`;
        section.setAttribute('aria-labelledby', titleId);

        const imageWrapper = document.createElement('div');
        imageWrapper.className = 'brand-promo-image';
        const image = document.createElement('img');
        image.src = promotion.image || '';
        image.alt = promotion.imageAlt || promotion.title || 'Reklama rasmi';
        image.loading = 'lazy';
        imageWrapper.appendChild(image);

        const copy = document.createElement('div');
        copy.className = 'brand-promo-copy';
        const label = document.createElement('p');
        label.className = 'brand-promo-label';
        label.textContent = promotion.label || '';
        const title = document.createElement('h2');
        title.id = titleId;
        title.textContent = promotion.title || '';
        const description = document.createElement('p');
        description.textContent = promotion.description || '';
        const link = document.createElement('a');
        link.className = 'brand-promo-link';
        link.href = promotion.href || './Mahsulotlar/mahsulotlar.html';
        link.textContent = promotion.buttonText || 'Mahsulotlarni ko‘rish';
        const arrow = document.createElement('span');
        arrow.setAttribute('aria-hidden', 'true');
        arrow.textContent = ' →';
        link.appendChild(arrow);

        copy.append(label, title, description, link);
        section.append(imageWrapper, copy);
        homePromotionsContainer.appendChild(section);
    });
}

getFirebaseClient().then(function (client) {
    client.onSnapshot(
        client.query(
            client.collection(client.db, 'homePromotions'),
            client.orderBy('order', 'asc')
        ),
        function (snapshot) {
            renderHomePromotions(snapshot.docs.map(function (item) {
                return { id: item.id, ...item.data() };
            }));
        },
        function (error) {
            console.error('Bosh sahifa reklamalarini yuklab bo‘lmadi:', error);
            if (homePromotionsContainer) {
                homePromotionsContainer.innerHTML = homePromotionsFallback;
            }
        }
    );
}).catch(function (error) {
    console.error('Bosh sahifa reklamalarini Firebase orqali yuklab bo‘lmadi:', error);
    if (homePromotionsContainer) {
        homePromotionsContainer.innerHTML = homePromotionsFallback;
    }
});

function getProfileValue(field) {
    if (!currentUser) return '';
    try {
        const profile = JSON.parse(localStorage.getItem(`site-profile-${currentUser.uid}`) || 'null');
        return typeof profile?.[field] === 'string' ? profile[field] : '';
    } catch (error) {
        console.error('Profil ma’lumotini savat uchun o‘qib bo‘lmadi:', error);
        return '';
    }
}

function buildCartDialog() {
    const dialog = document.createElement('dialog');
    dialog.className = 'cart-dialog';
    dialog.setAttribute('aria-labelledby', 'cart-dialog-title');

    const inner = document.createElement('div');
    inner.className = 'cart-dialog-inner';
    const header = document.createElement('header');
    header.className = 'cart-dialog-header';
    const title = document.createElement('h2');
    title.id = 'cart-dialog-title';
    title.textContent = 'Savat';
    const closeButton = document.createElement('button');
    closeButton.className = 'cart-close';
    closeButton.type = 'button';
    closeButton.setAttribute('aria-label', 'Savatni yopish');
    closeButton.textContent = '×';
    closeButton.addEventListener('click', function () { dialog.close(); });
    header.append(title, closeButton);

    const items = document.createElement('div');
    items.className = 'cart-items';
    const total = document.createElement('div');
    total.className = 'cart-total';
    const totalLabel = document.createElement('span');
    totalLabel.textContent = 'Taxminiy jami';
    const totalValue = document.createElement('span');
    totalValue.className = 'cart-total-value';
    total.append(totalLabel, totalValue);
    const status = document.createElement('p');
    status.className = 'cart-status';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');

    const form = document.createElement('form');
    form.className = 'cart-checkout-form';
    const formTitle = document.createElement('h3');
    formTitle.textContent = 'Buyurtma so‘rovi';
    form.appendChild(formTitle);
    [
        { name: 'name', label: 'Ismingiz', type: 'text', autocomplete: 'name' },
        { name: 'phone', label: 'Telefon raqamingiz', type: 'tel', autocomplete: 'tel' },
        { name: 'email', label: 'Email (ixtiyoriy)', type: 'email', autocomplete: 'email' }
    ].forEach(function (field) {
        const label = document.createElement('label');
        label.textContent = field.label;
        const input = document.createElement('input');
        input.name = field.name;
        input.type = field.type;
        input.autocomplete = field.autocomplete;
        input.required = field.name !== 'email';
        label.appendChild(input);
        form.appendChild(label);
    });
    const deadlineToggleLabel = document.createElement('label');
    deadlineToggleLabel.className = 'order-deadline-toggle';
    const deadlineToggle = document.createElement('input');
    deadlineToggle.type = 'checkbox';
    deadlineToggle.name = 'deadlineRequired';
    deadlineToggleLabel.append(deadlineToggle, document.createTextNode(' Muddat kerak'));
    form.appendChild(deadlineToggleLabel);

    const deadlineLabel = document.createElement('label');
    deadlineLabel.className = 'order-deadline-field';
    deadlineLabel.textContent = 'Kerakli sana';
    const deadlineInput = document.createElement('input');
    deadlineInput.name = 'deadlineDate';
    deadlineInput.type = 'date';
    deadlineInput.hidden = true;
    deadlineLabel.appendChild(deadlineInput);
    form.appendChild(deadlineLabel);

    deadlineToggle.addEventListener('change', function () {
        deadlineInput.hidden = !deadlineToggle.checked;
        deadlineInput.required = deadlineToggle.checked;
        if (!deadlineToggle.checked) deadlineInput.value = '';
    });

    const submit = document.createElement('button');
    submit.className = 'btn-orange';
    submit.type = 'submit';
    submit.textContent = 'Buyurtma so‘rovini yuborish';
    form.appendChild(submit);

    inner.append(header, items, total, status, form);
    dialog.appendChild(inner);
    document.body.appendChild(dialog);

    return { dialog, items, totalValue, status, form };
}

const cartUI = buildCartDialog();

function buildFavoritesDialog() {
    const dialog = document.createElement('dialog');
    dialog.className = 'cart-dialog favorites-dialog';
    dialog.setAttribute('aria-labelledby', 'favorites-dialog-title');

    const inner = document.createElement('div');
    inner.className = 'cart-dialog-inner';
    const header = document.createElement('header');
    header.className = 'cart-dialog-header';
    const title = document.createElement('h2');
    title.id = 'favorites-dialog-title';
    title.textContent = 'Sevimlilar';
    const closeButton = document.createElement('button');
    closeButton.className = 'cart-close';
    closeButton.type = 'button';
    closeButton.setAttribute('aria-label', 'Sevimlilar oynasini yopish');
    closeButton.textContent = '×';
    closeButton.addEventListener('click', function () { dialog.close(); });
    header.append(title, closeButton);

    const items = document.createElement('div');
    items.className = 'cart-items';
    inner.append(header, items);
    dialog.appendChild(inner);
    document.body.appendChild(dialog);
    return { dialog, items };
}

const favoritesUI = buildFavoritesDialog();

async function loadCartForUser(user) {
    const uid = user?.uid || null;
    if (cartOwnerUid === uid && cartReady) return;

    cartOwnerUid = uid;
    const version = ++cartLoadVersion;
    cartSyncUnsubscribe?.();
    cartSyncUnsubscribe = undefined;
    cartReady = false;
    activeCart = [];
    renderCart();

    if (!user) {
        activeCart = readStoredCart(cartStorageKey);
        cartReady = true;
        renderCart();
        return;
    }

    const guestCart = readStoredCart(cartStorageKey);
    const accountCacheKey = getCartStorageKey(user);
    const cachedAccountCart = readStoredCart(accountCacheKey);

    try {
        const client = await getFirebaseClient();
        if (version !== cartLoadVersion) return;

        const cartRef = client.doc(client.db, 'userCarts', user.uid);
        const snapshot = await client.getDoc(cartRef);
        if (version !== cartLoadVersion) return;

        const cloudCart = snapshot.exists()
            ? normalizeCart(snapshot.data().items)
            : cachedAccountCart;
        const mergedCart = mergeCarts(cloudCart, guestCart);
        const needsCloudWrite = !snapshot.exists() || guestCart.length > 0;

        if (needsCloudWrite) {
            await client.setDoc(cartRef, {
                items: mergedCart,
                updatedAt: client.serverTimestamp()
            });
        }
        if (version !== cartLoadVersion) return;

        if (guestCart.length > 0) {
            try {
                localStorage.removeItem(cartStorageKey);
            } catch (error) {
                console.error('Mehmon savati ko‘chirilgach tozalanmadi:', error);
            }
        }
        cacheCart(mergedCart, user);
        activeCart = mergedCart;
        cartReady = true;
        renderCart();

        cartSyncUnsubscribe = client.onSnapshot(cartRef, function (cartSnapshot) {
            if (version !== cartLoadVersion) return;
            activeCart = cartSnapshot.exists()
                ? normalizeCart(cartSnapshot.data().items)
                : [];
            cacheCart(activeCart, user);
            renderCart();
        }, function (error) {
            console.error('Savat sinxronizatsiyasi to‘xtadi:', error);
            setFormStatus(cartUI.status, 'Savat yangilanishi to‘xtadi. Sahifani yangilang.', 'is-error');
        });
    } catch (error) {
        if (version !== cartLoadVersion) return;
        console.error('Akkaunt savati bulutdan yuklanmadi:', error);
        activeCart = mergeCarts(cachedAccountCart, guestCart);
        cartReady = true;
        renderCart();
        setFormStatus(
            cartUI.status,
            'Akkaunt savatini bulutdan yuklab bo‘lmadi. Internet va ruxsatlarni tekshiring.',
            'is-error'
        );
    }
}

function renderCart() {
    if (!cartReady) {
        document.querySelectorAll('.cart-count').forEach(function (count) {
            count.textContent = '0';
            count.hidden = true;
        });
        const loading = document.createElement('p');
        loading.className = 'cart-empty';
        loading.textContent = 'Savat yuklanmoqda...';
        cartUI.items.replaceChildren(loading);
        cartUI.totalValue.textContent = formatPrice(0);
        cartUI.form.hidden = true;
        return;
    }

    const cart = readCart();
    const itemCount = cart.reduce((total, item) => total + item.quantity, 0);
    document.querySelectorAll('.cart-count').forEach(function (count) {
        count.textContent = String(itemCount);
        count.hidden = itemCount === 0;
    });
    cartUI.items.replaceChildren();

    if (cart.length === 0) {
        const empty = document.createElement('p');
        empty.className = 'cart-empty';
        empty.textContent = 'Savatingiz hozircha bo‘sh.';
        cartUI.items.appendChild(empty);
        cartUI.totalValue.textContent = formatPrice(0);
        cartUI.form.hidden = true;
        return;
    }

    cartUI.form.hidden = false;
    cart.forEach(function (item) {
        const row = document.createElement('article');
        row.className = 'cart-item';
        const info = document.createElement('div');
        const name = document.createElement('h3');
        name.className = 'cart-item-name';
        name.textContent = item.name;
        const price = document.createElement('p');
        price.className = 'cart-item-price';
        price.textContent = `${formatPrice(item.price)} / ${item.unit || 'dona'}`;
        info.append(name, price);

        const controls = document.createElement('div');
        controls.className = 'cart-item-controls';
        const quantity = document.createElement('div');
        quantity.className = 'cart-quantity-control';
        const decrease = document.createElement('button');
        decrease.type = 'button';
        decrease.textContent = '−';
        decrease.setAttribute('aria-label', `${item.name} miqdorini kamaytirish`);
        decrease.addEventListener('click', function () { changeQuantity(item.id, -1); });
        const quantityText = document.createElement('span');
        quantityText.textContent = String(item.quantity);
        const increase = document.createElement('button');
        increase.type = 'button';
        increase.textContent = '+';
        increase.setAttribute('aria-label', `${item.name} miqdorini oshirish`);
        increase.addEventListener('click', function () { changeQuantity(item.id, 1); });
        quantity.append(decrease, quantityText, increase);
        const remove = document.createElement('button');
        remove.className = 'cart-item-remove';
        remove.type = 'button';
        remove.textContent = 'O‘chirish';
        remove.addEventListener('click', function () { removeFromCart(item.id); });
        controls.append(quantity, remove);
        row.append(info, controls);
        cartUI.items.appendChild(row);
    });

    const total = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
    cartUI.totalValue.textContent = formatPrice(total);
}

async function changeQuantity(productId, delta) {
    if (!cartReady) return;
    const cart = readCart();
    const item = cart.find(function (entry) { return entry.id === productId; });
    if (!item) return;
    item.quantity = Math.max(1, Math.min(99, item.quantity + delta));
    const saved = await saveCart(cart);
    renderCart();
    if (!saved) setFormStatus(cartUI.status, 'Savat akkauntga saqlanmadi. Internet va ruxsatlarni tekshiring.', 'is-error');
}

async function removeFromCart(productId) {
    if (!cartReady) return;
    const cart = readCart().filter(function (item) { return item.id !== productId; });
    const saved = await saveCart(cart);
    renderCart();
    if (!saved) setFormStatus(cartUI.status, 'Savat akkauntga saqlanmadi. Internet va ruxsatlarni tekshiring.', 'is-error');
}

async function addToCart(card) {
    if (!authStateReady) {
        showProductActionMessage(card, 'Hisob holati tekshirilmoqda. Biroz kutib qayta urinib ko‘ring.', true);
        return false;
    }
    if (!currentUser) {
        const message = 'Savatga qo‘shish uchun avval hisobingizga kiring.';
        showProductActionMessage(card, message, true);
        showCartToast(message);
        window.dispatchEvent(new CustomEvent('site:open-auth'));
        return false;
    }
    if (!cartReady) {
        setFormStatus(cartUI.status, 'Savat hali yuklanmoqda. Biroz kutib qayta urinib ko‘ring.', 'is-error');
        return false;
    }

    const productId = card.dataset.productId;
    const productName = card.querySelector('.p-info h3')?.textContent.trim();
    const price = Number(card.dataset.productPrice);
    const unit = card.dataset.productUnit || '';
    const quantity = Math.min(99, Math.max(1, Number(card.dataset.cartQuantity) || 1));
    if (!productId || !productName || !Number.isFinite(price) || price <= 0) {
        console.error('Mahsulot savatga qo‘shilmadi: mahsulot ma’lumoti noto‘g‘ri.');
        return false;
    }

    const cart = readCart();
    const existing = cart.find(function (item) { return item.id === productId; });
    if (existing) {
        existing.quantity = Math.min(99, existing.quantity + quantity);
    } else {
        cart.push({ id: productId, name: productName, price, unit, quantity });
    }
    delete card.dataset.cartQuantity;

    if (await saveCart(cart)) {
        const addedText = window.yaxshiNiyatLanguage?.translateText('savatga qo‘shildi.') ||
            'savatga qo‘shildi.';
        cartUI.status.textContent = `${productName} ${addedText}`;
        cartUI.status.className = 'cart-status is-success';
        showCartToast(`${productName} (${quantity} ta) savatga qo‘shildi.`);
        renderCart();
        return true;
    } else {
        renderCart();
        setFormStatus(
            cartUI.status,
            currentUser
                ? 'Savat qurilmada vaqtincha saqlandi, lekin akkauntga sinxronlanmadi. Internet va ruxsatlarni tekshiring.'
                : 'Savat saqlanmadi. Brauzer xotirasi sozlamalarini tekshiring.',
            'is-error'
        );
        return false;
    }
}

function setProductLikeButton(button, count, liked) {
    const icon = document.createElement('i');
    icon.className = liked ? 'fa-solid fa-heart' : 'fa-regular fa-heart';
    icon.setAttribute('aria-hidden', 'true');
    button.replaceChildren(icon);
    button.classList.toggle('is-liked', liked);
    button.setAttribute('aria-pressed', String(liked));
    button.setAttribute('aria-label', liked
        ? `Yoqtirildi, ${count} ta yoqtirish`
        : `Yoqtirish, ${count} ta yoqtirish`);
}

function showProductActionMessage(card, message, isError = false) {
    let status = card.querySelector('.product-action-status');
    if (!status) {
        status = document.createElement('p');
        status.className = 'product-action-status';
        status.setAttribute('role', 'status');
        status.setAttribute('aria-live', 'polite');
        card.querySelector('.product-card-actions').appendChild(status);
    }
    status.textContent = message;
    status.classList.toggle('is-error', isError);
}

async function loadProductLikeSummary(card) {
    const button = card.querySelector('.product-like-button');
    if (!button) return;

    const user = currentUser;
    let count = '—';
    try {
        const response = await fetch(getLocalBackendUrl(
            `/api/products/${encodeURIComponent(card.dataset.productId)}/likes`
        ));
        const result = await response.json();
        if (!response.ok) throw new Error(result.message || `Backend javobi: ${response.status}`);
        count = result.count;
    } catch (error) {
        console.error(`${card.dataset.productId} yoqtirishlari yuklanmadi:`, error);
    }

    if (currentUser?.uid !== user?.uid) return;
    if (!user) {
        setProductLikeButton(button, count, false);
        return;
    }

    try {
        const client = await getFirebaseClient();
        const favorite = await client.getDoc(
            client.doc(client.db, 'userFavorites', user.uid, 'items', card.dataset.productId)
        );
        if (currentUser?.uid !== user.uid) return;
        setProductLikeButton(button, count, favorite.exists());
    } catch (error) {
        if (currentUser?.uid !== user.uid) return;
        console.error(`${card.dataset.productId} sevimlilik holati yuklanmadi:`, error);
        setProductLikeButton(button, '—', false);
    }
}

function getFavoriteProductData(card) {
    return {
        name: card.querySelector('.p-info h3')?.textContent.trim() || '',
        price: Number(card.dataset.productPrice),
        unit: card.dataset.productUnit || '',
        imageUrl: card.querySelector('img')?.src || ''
    };
}

async function setFavoriteForUser(productId, product, liked, user = currentUser) {
    if (!user) throw new Error('Sevimlilarni saqlash uchun hisobingizga kiring.');
    const client = await getFirebaseClient();
    const favoriteRef = client.doc(client.db, 'userFavorites', user.uid, 'items', productId);
    if (liked) {
        await client.setDoc(favoriteRef, {
            productId,
            ...product,
            savedAt: client.serverTimestamp()
        });
    } else {
        await client.deleteDoc(favoriteRef);
    }
}

async function setLocalLikeState(productId, liked, user = currentUser) {
    if (!user) throw new Error('Yoqtirish uchun hisobingizga kiring.');
    const response = await fetch(getLocalBackendUrl(
        `/api/products/${encodeURIComponent(productId)}/likes`
    ), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: user.uid, liked })
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.message || `Backend javobi: ${response.status}`);
    return result;
}

async function toggleProductLike(card, button, desiredLiked) {
    if (!currentUser) {
        const message = desiredLiked === false
            ? 'Sevimlilardan chiqarish uchun avval hisobingizga kiring.'
            : 'Sevimlilarga qo‘shish uchun avval hisobingizga kiring.';
        showProductActionMessage(card, message, true);
        showCartToast('Sevimlilarni saqlash uchun hisobingizga kiring.');
        window.dispatchEvent(new CustomEvent('site:open-auth'));
        return false;
    }

    const user = currentUser;
    button.disabled = true;
    try {
        const client = await getFirebaseClient();
        const favoriteRef = client.doc(
            client.db,
            'userFavorites',
            user.uid,
            'items',
            card.dataset.productId
        );
        const favoriteSnapshot = await client.getDoc(favoriteRef);
        const currentlyLiked = favoriteSnapshot.exists();
        const liked = typeof desiredLiked === 'boolean' ? desiredLiked : !currentlyLiked;
        if (currentlyLiked === liked) {
            showProductActionMessage(card, liked
                ? 'Mahsulot sevimlilaringizda allaqachon bor.'
                : 'Mahsulot sevimlilaringiz ro‘yxatida yo‘q.', !liked);
            return false;
        }
        const product = getFavoriteProductData(card);
        await setFavoriteForUser(card.dataset.productId, product, liked, user);

        let count = '—';
        let countError;
        try {
            count = (await setLocalLikeState(card.dataset.productId, liked, user)).count;
        } catch (error) {
            countError = error;
            console.error(`${card.dataset.productId} yoqtirish sanog‘i yangilanmadi:`, error);
        }

        setProductLikeButton(button, count, liked);
        showProductActionMessage(
            card,
            countError
                ? (liked
                    ? 'Sevimliga saqlandi, ammo like sanog‘i yangilanmadi.'
                    : 'Sevimlilardan olindi, ammo like sanog‘i yangilanmadi.')
                : (liked ? 'Sevimlilarga saqlandi.' : 'Sevimlilardan olib tashlandi.'),
            Boolean(countError)
        );
        window.dispatchEvent(new CustomEvent('site:favorites-changed'));
        if (countError) {
            showCartToast('Sevimli holati saqlandi, ammo like sanog‘i yangilanmadi.');
        }
        return true;
    } catch (error) {
        console.error(`${card.dataset.productId} sevimlilarga saqlanmadi:`, error);
        showProductActionMessage(card, error.message || 'Sevimlilarga saqlashda xatolik yuz berdi.', true);
        return false;
    } finally {
        button.disabled = false;
    }
}

function showFavoritesMessage(message, isError = false) {
    const status = document.createElement('p');
    status.className = 'cart-empty';
    status.textContent = message;
    if (isError) status.classList.add('is-error');
    favoritesUI.items.replaceChildren(status);
}

function renderFavorites(favorites) {
    favoritesUI.items.replaceChildren();
    if (favorites.length === 0) {
        showFavoritesMessage('Hozircha sevimlilarga qo‘shilgan mahsulot yo‘q.');
        return;
    }

    favorites.forEach(function (favorite) {
        const row = document.createElement('article');
        row.className = 'cart-item favorite-item';
        if (favorite.imageUrl) {
            const image = document.createElement('img');
            image.className = 'favorite-item-image';
            image.src = favorite.imageUrl;
            image.alt = '';
            image.loading = 'lazy';
            row.appendChild(image);
        }

        const info = document.createElement('div');
        const name = document.createElement('h3');
        name.className = 'cart-item-name';
        name.textContent = favorite.name || `Mahsulot (${favorite.productId})`;
        const details = document.createElement('p');
        details.className = 'cart-item-price';
        details.textContent = Number.isFinite(favorite.price)
            ? `${formatPrice(favorite.price)}${favorite.unit ? ` / ${favorite.unit}` : ''}`
            : 'Mahsulot narxi mavjud emas';
        info.append(name, details);

        const remove = document.createElement('button');
        remove.className = 'cart-item-remove';
        remove.type = 'button';
        remove.textContent = 'Olib tashlash';
        remove.addEventListener('click', function () {
            removeFavorite(favorite, remove);
        });
        row.append(info, remove);
        favoritesUI.items.appendChild(row);
    });
}

async function refreshFavorites() {
    showFavoritesMessage('Sevimlilar yuklanmoqda...');
    try {
        const user = currentUser;
        if (!user) throw new Error('Sevimlilarni ko‘rish uchun hisobingizga kiring.');
        const client = await getFirebaseClient();
        const response = await client.getDocs(
            client.collection(client.db, 'userFavorites', user.uid, 'items')
        );
        if (currentUser?.uid !== user.uid) return;
        renderFavorites(response.docs.map(function (item) {
            return { productId: item.id, ...item.data() };
        }));
    } catch (error) {
        console.error('Akkaunt sevimlilari yuklanmadi:', error);
        showFavoritesMessage(error.message || 'Sevimlilarni yuklab bo‘lmadi. Keyinroq qayta urinib ko‘ring.', true);
    }
}

async function openFavorites() {
    if (!currentUser) {
        window.dispatchEvent(new CustomEvent('site:open-auth'));
        return;
    }
    if (!favoritesUI.dialog.open) favoritesUI.dialog.showModal();
    await refreshFavorites();
}

async function removeFavorite(favorite, button) {
    if (!currentUser) {
        window.dispatchEvent(new CustomEvent('site:open-auth'));
        return;
    }

    const user = currentUser;
    button.disabled = true;
    try {
        await setFavoriteForUser(favorite.productId, favorite, false, user);
        try {
            await setLocalLikeState(favorite.productId, false, user);
        } catch (error) {
            console.error(`${favorite.productId} like sanog‘i yangilanmadi:`, error);
            showCartToast('Sevimli olib tashlandi, ammo like sanog‘i yangilanmadi.');
        }
        document.querySelectorAll('.product-card').forEach(function (card) {
            if (card.dataset.productId === favorite.productId) loadProductLikeSummary(card);
        });
        await refreshFavorites();
    } catch (error) {
        console.error(`${favorite.productId} sevimlilardan olib tashlanmadi:`, error);
        button.disabled = false;
        showFavoritesMessage(error.message || 'Sevimlini olib tashlab bo‘lmadi. Qayta urinib ko‘ring.', true);
    }
}

async function shareProduct(card) {
    const name = card.querySelector('.p-info h3')?.textContent.trim() || 'Mahsulot';
    const price = Number(card.dataset.productPrice);
    const shareData = {
        title: name,
        text: Number.isFinite(price) ? `${name} — ${formatPrice(price)}` : name,
        url: window.location.href.split('#')[0]
    };

    try {
        if (navigator.share) {
            await navigator.share(shareData);
        } else if (navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(shareData.url);
            showProductActionMessage(card, 'Mahsulot havolasi nusxalandi.');
        } else {
            showProductActionMessage(card, 'Bu brauzerda ulashish qo‘llab-quvvatlanmaydi.', true);
        }
    } catch (error) {
        if (error.name !== 'AbortError') {
            console.error('Mahsulot ulashilmadi:', error);
            showProductActionMessage(card, 'Mahsulotni ulashib bo‘lmadi.', true);
        }
    }
}

function openProduct3D(card) {
    const productId = card.dataset.productId;
    if (!productId) {
        showProductActionMessage(card, 'Mahsulot identifikatori topilmadi.', true);
        return;
    }
    const path = `/3d/${encodeURIComponent(productId)}`;
    const navigationEvent = new CustomEvent('site:spa-navigate', {
        detail: { to: path },
        cancelable: true
    });
    window.dispatchEvent(navigationEvent);
    if (!navigationEvent.defaultPrevented) window.location.assign(path);
}

let productCardObserver = null;
let observedProductGrid = null;

function createProductActions(card) {
    const actions = document.createElement('div');
    actions.className = 'product-card-actions';

    const product3DButton = document.createElement('button');
    product3DButton.className = 'product-3d-button';
    product3DButton.type = 'button';
    const product3DIcon = document.createElement('i');
    product3DIcon.className = 'fa-solid fa-cube';
    product3DIcon.setAttribute('aria-hidden', 'true');
    const product3DLabel = document.createElement('span');
    product3DLabel.textContent = '3D';
    product3DButton.append(product3DIcon, product3DLabel);
    product3DButton.setAttribute('aria-label', 'Mahsulotning 3D ko‘rinishi');
    product3DButton.addEventListener('click', function (event) {
        event.preventDefault();
        event.stopPropagation();
        openProduct3D(card);
    });

    const addButton = document.createElement('button');
    addButton.className = 'add-to-cart-button';
    addButton.type = 'button';
    const addIcon = document.createElement('i');
    addIcon.className = 'fa-solid fa-cart-plus';
    addIcon.setAttribute('aria-hidden', 'true');
    addButton.appendChild(addIcon);
    addButton.setAttribute('aria-label', 'Savatga qo‘shish');
    addButton.title = 'Savatga qo‘shish';
    addButton.addEventListener('click', function () { addToCart(card); });

    const shareButton = document.createElement('button');
    shareButton.className = 'product-share-button';
    shareButton.type = 'button';
    const shareIcon = document.createElement('i');
    shareIcon.className = 'fa-solid fa-share-nodes';
    shareIcon.setAttribute('aria-hidden', 'true');
    shareButton.appendChild(shareIcon);
    shareButton.setAttribute('aria-label', 'Ulashish');
    shareButton.title = 'Ulashish';
    shareButton.addEventListener('click', function () { shareProduct(card); });

    const likeButton = document.createElement('button');
    likeButton.className = 'product-like-button';
    likeButton.type = 'button';
    setProductLikeButton(likeButton, '…', false);
    likeButton.addEventListener('click', function () { toggleProductLike(card, likeButton); });

    actions.append(product3DButton, addButton, shareButton, likeButton);
    if (!document.body.classList.contains('product-detail-body')) {
        const detailLink = document.createElement('a');
        detailLink.className = 'product-detail-link';
        detailLink.href = getProductDetailUrl(card.dataset.productId);
        detailLink.setAttribute('aria-label', 'Mahsulot batafsillarini ko‘rish');
        const detailIcon = document.createElement('i');
        detailIcon.className = 'fa-solid fa-eye';
        detailIcon.setAttribute('aria-hidden', 'true');
        const detailText = document.createElement('span');
        detailText.textContent = 'Batafsil ko‘rish';
        detailLink.append(detailIcon, detailText);
        actions.appendChild(detailLink);

        card.addEventListener('click', function (event) {
            if (event.target.closest('button, a, input, select, textarea')) return;
            detailLink.click();
        });
    }
    card.appendChild(actions);
    loadProductLikeSummary(card);
}

function enhanceProductCard(card) {
    if (card.querySelector('.product-card-actions')) return;
    const name = card.querySelector('.p-info h3')?.textContent.trim();
    const priceElement = card.querySelector('.price');
    if (!name || !priceElement) return;

    if (!card.dataset.productId) {
        card.dataset.productId = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    }
    if (!card.dataset.productPrice) {
        card.dataset.productPrice = priceElement.textContent.replace(/[^\d]/g, '');
    }
    if (!card.dataset.productUnit) {
        card.dataset.productUnit = priceElement.querySelector('small')?.textContent.replace('/', '').trim() || 'dona';
    }
    createProductActions(card);
}

function setupProductCards() {
    const grid = document.querySelector('.product-grid');
    if (grid === observedProductGrid) return;
    productCardObserver?.disconnect();
    productCardObserver = null;
    observedProductGrid = grid;
    if (!grid) return;
    grid.querySelectorAll('.product-card').forEach(enhanceProductCard);
    productCardObserver = new MutationObserver(function (mutations) {
        mutations.forEach(function (mutation) {
            mutation.addedNodes.forEach(function (node) {
                if (!(node instanceof HTMLElement)) return;
                if (node.matches('.product-card')) enhanceProductCard(node);
                node.querySelectorAll?.('.product-card').forEach(enhanceProductCard);
            });
        });
    });
    productCardObserver.observe(grid, { childList: true });
}

const productGridMountObserver = new MutationObserver(setupProductCards);
productGridMountObserver.observe(document.body, { childList: true, subtree: true });
window.addEventListener('site:products-rendered', setupProductCards);
window.addEventListener('site:products-unmounted', function () {
    productCardObserver?.disconnect();
    productCardObserver = null;
    observedProductGrid = null;
});

function getContactEndpoint() {
    const { hostname, port, protocol } = window.location;
    const host = hostname || 'localhost';
    const isLocalHost = ['localhost', '127.0.0.1', '[::1]'].includes(host);

    if (isLocalHost) {
        if (port === '8888') return '/api/contact';
        if (port === '3000') return '/contact';
        return `${protocol}//${host}:3000/contact`;
    }

    return '/api/contact';
}

function getOrderEndpoint() {
    const { hostname, port, protocol } = window.location;
    const host = hostname || 'localhost';
    const isLocalHost = ['localhost', '127.0.0.1', '[::1]'].includes(host);

    if (isLocalHost) {
        if (port === '8888') return '/api/submit-order';
        if (port === '3000') return '/api/submit-order';
        return `${protocol}//${host}:3000/api/submit-order`;
    }

    return '/api/submit-order';
}

document.addEventListener('submit', async function (event) {
    const form = event.target;
    if (form.id === 'global-message-form' && !form.hasAttribute('data-react-managed')) {
        event.preventDefault();
        const button = form.querySelector('button[type="submit"]');
        const status = document.querySelector('#global-message-status');
        const formData = new FormData(form);
        button.disabled = true;
        setFormStatus(status, 'Xabar yuborilmoqda...', '');
        try {
            const response = await fetch(getContactEndpoint(), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    name: formData.get('name'),
                    email: formData.get('email'),
                    message: formData.get('message'),
                    source: 'homepage'
                })
            });
            const responseText = await response.text();
            let result;
            try {
                result = JSON.parse(responseText);
            } catch {
                throw new Error(`Serverdan to‘g‘ri javob kelmadi (HTTP ${response.status}).`);
            }
            if (!response.ok || !result.success) {
                throw new Error(result.message || 'Xabar yuborilmadi.');
            }
            const deliveredToHomepageChat = result.telegramResults?.some(function (entry) {
                return (entry.destination === 'homepage' || entry.destination === 'group') && entry.sent;
            });
            if (!deliveredToHomepageChat) {
                throw new Error('Xabar qabul qilindi, ammo Telegram guruhiga yuborilmadi. Bot tokeni va guruh ID sini tekshiring.');
            }

            form.reset();
            if (currentUser) {
                form.elements.name.value = currentUser.displayName || '';
                form.elements.email.value = currentUser.email || '';
            }
            setFormStatus(status, 'Xabaringiz Telegram guruhiga yuborildi.', 'is-success');
        } catch (error) {
            console.error('Bosh sahifa xabari yuborilmadi:', error);
            setFormStatus(status, error.message || 'Xabar yuborilmadi. Keyinroq qayta urinib ko‘ring.', 'is-error');
        } finally {
            button.disabled = false;
        }
        return;
    }

});

cartUI.form.addEventListener('submit', async function (event) {
    event.preventDefault();
    const cart = readCart();
    if (cart.length === 0) {
        setFormStatus(cartUI.status, 'Savat bo‘sh.', 'is-error');
        return;
    }

    const button = cartUI.form.querySelector('button[type="submit"]');
    const formData = new FormData(cartUI.form);
    button.disabled = true;
    setFormStatus(cartUI.status, 'Buyurtma so‘rovi yuborilmoqda...', '');
    try {
        const orderData = {
            name: formData.get('name'),
            phone: formData.get('phone'),
            email: formData.get('email'),
            deadlineRequired: formData.get('deadlineRequired') === 'on',
            deadlineDate: formData.get('deadlineRequired') === 'on'
                ? formData.get('deadlineDate')
                : '',
            items: cart.map(function (item) {
                return {
                    productId: item.id || item.productId,
                    name: item.name,
                    price: Number(item.price),
                    unit: item.unit,
                    quantity: Number(item.quantity)
                };
            })
        };
        const response = await fetch(getOrderEndpoint(), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(orderData)
        });
        const responseText = await response.text();
        let result;
        try {
            result = JSON.parse(responseText);
        } catch {
            throw new Error(`Serverdan to‘g‘ri javob kelmadi (HTTP ${response.status}).`);
        }
        if (!response.ok || !result.success) {
            throw new Error(result.message || 'Buyurtma so‘rovi yuborilmadi.');
        }
        const cartCleared = await clearCartAfterOrder();
        setFormStatus(
            cartUI.status,
            cartCleared
                ? (result.telegramSent
                    ? 'Buyurtma so‘rovingiz yuborildi. Admin siz bilan bog‘lanadi.'
                    : 'Buyurtma saqlandi, ammo Telegram xabari yuborilmadi. Admin bilan bog‘laning.')
                : 'Buyurtma yuborildi, ammo savatni tozalab bo‘lmadi. Sahifani yangilab savatni tekshiring.',
            cartCleared ? 'is-success' : 'is-error'
        );
        cartUI.form.reset();
    } catch (error) {
        console.error('Buyurtma so‘rovi yuborilmadi:', error);
        setFormStatus(
            cartUI.status,
            error.message || 'Buyurtma yuborilmadi. Keyinroq qayta urinib ko‘ring.',
            'is-error'
        );
    } finally {
        button.disabled = false;
    }
});

document.querySelectorAll('.header-cart').forEach(function (button) {
    button.setAttribute('aria-haspopup', 'dialog');
});

function openCartDialog() {
    renderCart();
    if (!cartUI.dialog.open) cartUI.dialog.showModal();
}

document.addEventListener('click', function (event) {
    if (event.target.closest('.header-cart')) openCartDialog();
});
window.addEventListener('site:open-cart', openCartDialog);
window.addEventListener('site:open-favorites', openFavorites);

window.addEventListener('site:add-product-to-cart', async function (event) {
    const detail = event.detail || {};
    const card = Array.from(document.querySelectorAll('.product-card')).find(function (productCard) {
        return productCard.dataset.productId === detail.productId;
    });
    if (!card) {
        detail.complete?.(false, 'Mahsulot ma’lumoti topilmadi.');
        return;
    }

    card.dataset.cartQuantity = String(detail.quantity);
    try {
        const added = await addToCart(card);
        detail.complete?.(
            added,
            added
                ? 'Mahsulot savatga qo‘shildi.'
                : (currentUser ? 'Mahsulot savatga qo‘shilmadi. Qayta urinib ko‘ring.' : 'Savatga qo‘shish uchun avval hisobingizga kiring.')
        );
    } catch (error) {
        console.error('Mahsulot savatga qo‘shilmadi:', error);
        detail.complete?.(false, error.message || 'Mahsulot savatga qo‘shilmadi.');
    } finally {
        delete card.dataset.cartQuantity;
    }
});

window.addEventListener('site:remove-product-favorite', async function (event) {
    const detail = event.detail || {};
    const card = Array.from(document.querySelectorAll('.product-card')).find(function (productCard) {
        return productCard.dataset.productId === detail.productId;
    });
    const button = card?.querySelector('.product-like-button');
    if (!card || !button) {
        detail.complete?.(false, 'Mahsulot ma’lumoti topilmadi.');
        return;
    }

    try {
        const removed = await toggleProductLike(card, button, false);
        detail.complete?.(
            removed,
            removed
                ? 'Mahsulot sevimlilardan olib tashlandi.'
                : (currentUser ? 'Mahsulot sevimlilardan olib tashlanmadi.' : 'Sevimlilarni boshqarish uchun avval hisobingizga kiring.')
        );
    } catch (error) {
        console.error('Mahsulot sevimlilardan olib tashlanmadi:', error);
        detail.complete?.(false, error.message || 'Mahsulot sevimlilardan olib tashlanmadi.');
    }
});

const globalMessageForm = document.querySelector('#global-message-form');
const globalMessageStatus = document.querySelector('#global-message-status');
if (globalMessageForm) {
    globalMessageStatus.dataset.baseClass = 'global-message-status';
}

cartUI.status.dataset.baseClass = 'cart-status';

function updateStorefrontUser(user) {
    const previousUid = currentUser?.uid || null;
    currentUser = user;
    authStateReady = true;
    const userId = user?.uid || null;
    if (previousUid !== userId || !cartReady) {
        cartUI.form.reset();
        loadCartForUser(user).then(function () {
            window.dispatchEvent(new CustomEvent('site:storefront-user-ready', {
                detail: { uid: userId }
            }));
        });
    }
    if ((user?.uid || null) !== previousUid) {
        document.querySelectorAll('.product-card').forEach(loadProductLikeSummary);
    }
    if (user) {
        const nameInput = cartUI.form.elements.name;
        const phoneInput = cartUI.form.elements.phone;
        const emailInput = cartUI.form.elements.email;
        if (!nameInput.value) nameInput.value = getProfileValue('name') || user.displayName || '';
        if (!phoneInput.value) phoneInput.value = getProfileValue('phone');
        if (!emailInput.value) emailInput.value = user.email || '';
    }
    if (!globalMessageForm || !user) return;
    if (!globalMessageForm.elements.name.value) {
        globalMessageForm.elements.name.value = user.displayName || '';
    }
    if (!globalMessageForm.elements.email.value) {
        globalMessageForm.elements.email.value = user.email || '';
    }
}

window.addEventListener('site-profile-updated', function (event) {
    if (event.detail?.profileId !== currentUser?.uid) return;

    const profile = event.detail.profile || {};
    const previousProfile = event.detail.previousProfile || {};
    const nameInput = cartUI.form.elements.name;
    const phoneInput = cartUI.form.elements.phone;
    if (!nameInput.value || nameInput.value === previousProfile.name || nameInput.value === currentUser.displayName) {
        nameInput.value = profile.name || currentUser.displayName || '';
    }
    if (!phoneInput.value || phoneInput.value === previousProfile.phone) {
        phoneInput.value = profile.phone || '';
    }
});

getFirebaseClient().then(function (client) {
    client.onAuthStateChanged(client.auth, updateStorefrontUser, function (error) {
        console.error('Firebase auth holati yuklanmadi:', error.code || error.message);
        if (!authStateReady) {
            authStateReady = true;
            loadCartForUser(null);
        }
    });
}).catch(function (error) {
    console.error('Firebase autentifikatsiyasi yuklanmadi:', error.code || error.message);
    authStateReady = true;
    loadCartForUser(null);
});

renderCart();
setupProductCards();
window.addEventListener('storage', function (event) {
    if (!currentUser && event.key === cartStorageKey) {
        activeCart = readStoredCart(cartStorageKey);
        renderCart();
    } else if (currentUser && event.key === getCartStorageKey(currentUser)) {
        activeCart = readStoredCart(getCartStorageKey(currentUser));
        renderCart();
    }
});

const requestedAccountView = new URLSearchParams(window.location.search).get('accountView');
if (requestedAccountView === 'cart' || requestedAccountView === 'favorites') {
    const cleanUrl = new URL(window.location.href);
    cleanUrl.searchParams.delete('accountView');
    window.history.replaceState(null, '', `${cleanUrl.pathname}${cleanUrl.search}${cleanUrl.hash}`);
    const openRequestedView = function (event) {
        if (event.detail?.uid !== currentUser?.uid) return;
        window.removeEventListener('site:storefront-user-ready', openRequestedView);
        if (requestedAccountView === 'cart') openCartDialog();
        else openFavorites();
    };
    window.addEventListener('site:storefront-user-ready', openRequestedView);
}
