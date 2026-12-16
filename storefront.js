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
                onSnapshot: firestoreModule.onSnapshot,
                orderBy: firestoreModule.orderBy,
                query: firestoreModule.query
            };
        }).catch(function (error) {
            firebaseClientPromise = undefined;
            throw error;
        });
    }
    return firebaseClientPromise;
}

let currentUser = null;
let cartToast;
let cartToastTimer;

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

function readCart() {
    let storedCart;
    try {
        storedCart = localStorage.getItem(cartStorageKey);
    } catch (error) {
        console.error('Savat xotirasiga kirib bo‘lmadi:', error);
        return [];
    }
    if (!storedCart) return [];

    try {
        const cart = JSON.parse(storedCart);
        if (Array.isArray(cart)) return cart;
        throw new Error('Savat ma’lumoti noto‘g‘ri formatda.');
    } catch (error) {
        console.error('Savat ma’lumotini o‘qib bo‘lmadi:', error);
        return [];
    }
}

function saveCart(cart) {
    try {
        localStorage.setItem(cartStorageKey, JSON.stringify(cart));
        return true;
    } catch (error) {
        console.error('Savatni saqlab bo‘lmadi:', error);
        return false;
    }
}

function formatPrice(value) {
    return `${new Intl.NumberFormat('uz-UZ').format(value)} so‘m`;
}

const defaultProPlans = [
    { id: 'free', name: 'FREE', price: 0, discount: 0, period: 'oyiga', badge: 'BEPUL', benefits: 'Har qanday xariddan oldin foydalanish\nMahsulot narxi 0% chegirma' },
    { id: 'bronze', name: 'BRONZE', price: 19000, discount: 1, period: 'oyiga', badge: 'BRONZE', benefits: '1% mahsulot chegirmasi\nBronze mijozlar uchun maxsus narxlar' },
    { id: 'silver', name: 'SILVER', price: 29000, discount: 2, period: 'oyiga', badge: 'SILVER', benefits: '2% mahsulot chegirmasi\nOraliq mijozlar uchun maxsus narxlar' },
    { id: 'vip', name: 'VIP', price: 49000, discount: 3, period: 'oyiga', badge: 'VIP', benefits: '3% mahsulot chegirmasi\nVIP buyurtmalar uchun ustuvor xizmat' },
    { id: 'gold', name: 'GOLD', price: 59000, discount: 4, period: 'oyiga', badge: 'TOP', featured: true, benefits: '4% mahsulot chegirmasi\nEng ko‘p tanlanadigan tarif\nShaxsiy menejer va ustuvor yetkazish' }
];
const proPlansCacheKey = 'yaxshi-niyat-pro-plans';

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

function getProPaymentApiUrl() {
    const localPreviewPorts = new Set(['5500', '5501']);
    if (window.location.protocol === 'http:' &&
        ['localhost', '127.0.0.1'].includes(window.location.hostname) &&
        localPreviewPorts.has(window.location.port)) {
        return `http://${window.location.hostname}:3000/api/click-pro-start`;
    }
    return '/api/click-pro-start';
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

    title.textContent = settings?.title || 'YAXSHI NIYAT PRO';
    description.textContent = settings?.description || 'O‘zingizga mos tarifni tanlang va maxsus chegirmalardan foydalaning.';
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
        amount.textContent = `${formatPrice(plan.price || 0).replace(' so‘m', '')} so‘m`;
        const period = document.createElement('span');
        period.textContent = ` / ${plan.period || 'oyiga'}`;
        price.append(amount, period);

        const discount = document.createElement('p');
        discount.className = 'pro-plan-discount';
        discount.textContent = `${Number(plan.discount) || 0}% chegirma`;

        const benefits = document.createElement('ul');
        benefits.className = 'pro-plan-benefits';
        String(plan.benefits || '').split('\n').filter(Boolean).forEach(function (benefit) {
            const item = document.createElement('li');
            item.textContent = benefit.trim();
            benefits.appendChild(item);
        });

        card.append(heading, price, discount);
        card.appendChild(benefits);

        const button = document.createElement('button');
        button.className = 'pro-plan-button';
        button.type = 'button';
        button.textContent = Number(plan.price) > 0 ? 'Tarifni sotib olish' : 'Bepul tarif';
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

renderProPlans(readCachedProPlans());

getFirebaseClient().then(function (client) {
    client.onSnapshot(
        client.doc(client.db, 'siteSettings', 'proPlans'),
        function (snapshot) {
            const settings = snapshot.exists() ? snapshot.data() : null;
            saveCachedProPlans(settings);
            renderProPlans(settings);
        },
        function (error) {
            console.error('Pro tariflar yuklanmadi:', error);
            renderProPlans(null);
        }
    );
}).catch(function (error) {
    console.error('Pro tariflar Firebase orqali yuklanmadi:', error);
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

function renderCart() {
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

function changeQuantity(productId, delta) {
    const cart = readCart();
    const item = cart.find(function (entry) { return entry.id === productId; });
    if (!item) return;
    item.quantity = Math.max(1, Math.min(99, item.quantity + delta));
    if (saveCart(cart)) renderCart();
}

function removeFromCart(productId) {
    const cart = readCart().filter(function (item) { return item.id !== productId; });
    if (saveCart(cart)) renderCart();
}

function addToCart(card) {
    const productId = card.dataset.productId;
    const productName = card.querySelector('.p-info h3')?.textContent.trim();
    const price = Number(card.dataset.productPrice);
    const unit = card.dataset.productUnit || '';
    if (!productId || !productName || !Number.isFinite(price) || price <= 0) {
        console.error('Mahsulot savatga qo‘shilmadi: mahsulot ma’lumoti noto‘g‘ri.');
        return;
    }

    const cart = readCart();
    const existing = cart.find(function (item) { return item.id === productId; });
    if (existing) {
        existing.quantity = Math.min(99, existing.quantity + 1);
    } else {
        cart.push({ id: productId, name: productName, price, unit, quantity: 1 });
    }

    if (saveCart(cart)) {
        cartUI.status.textContent = `${productName} savatga qo‘shildi.`;
        cartUI.status.className = 'cart-status is-success';
        showCartToast(`${productName} savatga qo‘shildi.`);
        renderCart();
    } else {
        setFormStatus(cartUI.status, 'Savat saqlanmadi. Brauzer xotirasi sozlamalarini tekshiring.', 'is-error');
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

    try {
        const userQuery = currentUser ? `?userId=${encodeURIComponent(currentUser.uid)}` : '';
        const response = await fetch(`/api/products/${encodeURIComponent(card.dataset.productId)}/likes${userQuery}`);
        const result = await response.json();
        if (!response.ok) throw new Error(result.message || `Backend javobi: ${response.status}`);
        setProductLikeButton(button, result.count, result.liked);
    } catch (error) {
        console.error(`${card.dataset.productId} yoqtirishlari yuklanmadi:`, error);
        setProductLikeButton(button, '—', false);
    }
}

async function toggleProductLike(card, button) {
    if (!currentUser) {
        showProductActionMessage(card, 'Yoqtirish uchun hisobingizga kiring.');
        return;
    }

    button.disabled = true;
    try {
        const response = await fetch(`/api/products/${encodeURIComponent(card.dataset.productId)}/likes`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ userId: currentUser.uid })
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.message || `Backend javobi: ${response.status}`);
        setProductLikeButton(button, result.count, result.liked);
        showProductActionMessage(card, result.liked ? 'Mahsulot yoqtirildi.' : 'Yoqtirish olib tashlandi.');
    } catch (error) {
        console.error(`${card.dataset.productId} mahsuloti yoqtirilmadi:`, error);
        showProductActionMessage(card, error.message || 'Yoqtirishda xatolik yuz berdi.', true);
    } finally {
        button.disabled = false;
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
    if (card.dataset.productId === 'sement-m400') {
        document.querySelector('.visual-card')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
    }
    showProductActionMessage(card, 'Bu mahsulot uchun 3D model hali qo‘shilmagan.');
}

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
    product3DButton.addEventListener('click', function () { openProduct3D(card); });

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
    if (!grid) return;
    grid.querySelectorAll('.product-card').forEach(enhanceProductCard);
    const observer = new MutationObserver(function (mutations) {
        mutations.forEach(function (mutation) {
            mutation.addedNodes.forEach(function (node) {
                if (!(node instanceof HTMLElement)) return;
                if (node.matches('.product-card')) enhanceProductCard(node);
                node.querySelectorAll?.('.product-card').forEach(enhanceProductCard);
            });
        });
    });
    observer.observe(grid, { childList: true });
}

function getContactEndpoint() {
    const { hostname, port, protocol } = window.location;
    const host = hostname || 'localhost';
    const isLocalHost = ['localhost', '127.0.0.1', '[::1]'].includes(host);

    if (isLocalHost) {
        if (port === '8888') return '/api/contact';
        if (port === '3000') return '/contact';
        return `${protocol}//${host}:3000/contact`;
    }

    return '/.netlify/functions/contact';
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

    return '/.netlify/functions/submit-order';
}

document.addEventListener('click', function (event) {
    if (event.target.closest('.header-cart')) {
        renderCart();
        cartUI.dialog.showModal();
    }
});

document.addEventListener('submit', async function (event) {
    const form = event.target;
    if (form.id === 'global-message-form') {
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
        const cartCleared = saveCart([]);
        renderCart();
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

const globalMessageForm = document.querySelector('#global-message-form');
const globalMessageStatus = document.querySelector('#global-message-status');
if (globalMessageForm) {
    globalMessageStatus.dataset.baseClass = 'global-message-status';
}

cartUI.status.dataset.baseClass = 'cart-status';

function updateStorefrontUser(user) {
    const previousUid = currentUser?.uid || null;
    currentUser = user;
    if ((user?.uid || null) !== previousUid) {
        document.querySelectorAll('.product-card').forEach(loadProductLikeSummary);
    }
    if (user) {
        const nameInput = cartUI.form.elements.name;
        const phoneInput = cartUI.form.elements.phone;
        const emailInput = cartUI.form.elements.email;
        if (!nameInput.value) nameInput.value = user.displayName || getProfileValue('name');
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

getFirebaseClient().then(function (client) {
    client.onAuthStateChanged(client.auth, updateStorefrontUser, function (error) {
        console.error('Firebase auth holati yuklanmadi:', error.code || error.message);
    });
}).catch(function (error) {
    console.error('Firebase autentifikatsiyasi yuklanmadi:', error.code || error.message);
});

renderCart();
setupProductCards();
window.addEventListener('storage', function (event) {
    if (event.key === cartStorageKey) renderCart();
});
