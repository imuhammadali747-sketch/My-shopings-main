const cartStorageKey = 'yaxshi-niyat-cart';
const localDemoSessionKey = 'yaxshi-niyat-demo-user';
const localDemoMode = ['localhost', '127.0.0.1'].includes(window.location.hostname);
const localDemoApiOrigin = localDemoMode
    ? (window.location.port === '3000'
        ? window.location.origin
        : `${window.location.protocol}//${window.location.hostname}:3000`)
    : '';
let firebaseClientPromise;

function getLocalDemoUser() {
    try {
        const user = JSON.parse(localStorage.getItem(localDemoSessionKey) || 'null');
        return user && typeof user.uid === 'string' ? user : null;
    } catch (error) {
        console.warn('Demo hisob ma’lumotini o‘qib bo‘lmadi:', error);
        return null;
    }
}

function getFirebaseClient() {
    if (!firebaseClientPromise) {
        firebaseClientPromise = Promise.all([
            import('./firebase-client.js'),
            import('https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js'),
            import('https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js'),
            import('https://www.gstatic.com/firebasejs/11.6.0/firebase-functions.js')
        ]).then(function ([client, authModule, firestoreModule, functionsModule]) {
            return {
                ...client,
                onAuthStateChanged: authModule.onAuthStateChanged,
                doc: firestoreModule.doc,
                getDoc: firestoreModule.getDoc,
                httpsCallable: functionsModule.httpsCallable
            };
        }).catch(function (error) {
            firebaseClientPromise = undefined;
            throw error;
        });
    }
    return firebaseClientPromise;
}

let currentUser = localDemoMode ? getLocalDemoUser() : null;

function setFormStatus(element, message, kind) {
    element.textContent = message;
    element.className = kind ? `${element.dataset.baseClass || element.className.split(' ')[0]} ${kind}` : element.dataset.baseClass || '';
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
        renderCart();
    } else {
        setFormStatus(cartUI.status, 'Savat saqlanmadi. Brauzer xotirasi sozlamalarini tekshiring.', 'is-error');
    }
}

function createRatingForm(card) {
    const productName = card.querySelector('.p-info h3')?.textContent.trim() || 'Mahsulot';
    const productId = card.dataset.productId;
    const actions = document.createElement('div');
    actions.className = 'product-card-actions';
    const addButton = document.createElement('button');
    addButton.className = 'add-to-cart-button';
    addButton.type = 'button';
    addButton.textContent = 'Savatga qo‘shish';
    actions.appendChild(addButton);

    const form = document.createElement('form');
    form.className = 'product-rating-form';
    const scoreLabel = document.createElement('label');
    scoreLabel.textContent = 'Reytingingiz';
    const score = document.createElement('select');
    score.name = 'score';
    score.required = true;
    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = 'Yulduz tanlang';
    score.appendChild(placeholder);
    for (let value = 5; value >= 1; value--) {
        const option = document.createElement('option');
        option.value = String(value);
        option.textContent = `${value} yulduz`;
        score.appendChild(option);
    }
    scoreLabel.appendChild(score);

    const commentLabel = document.createElement('label');
    commentLabel.textContent = 'Izoh (ixtiyoriy)';
    const comment = document.createElement('textarea');
    comment.name = 'comment';
    comment.maxLength = 800;
    comment.placeholder = 'Mahsulot haqida fikringiz...';
    commentLabel.appendChild(comment);
    const submit = document.createElement('button');
    submit.type = 'submit';
    submit.textContent = 'Reyting yuborish';
    const summary = document.createElement('p');
    summary.className = 'product-rating-summary';
    summary.textContent = 'Reytinglar yuklanmoqda...';
    summary.setAttribute('aria-live', 'polite');
    const status = document.createElement('p');
    status.className = 'rating-status';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    form.append(scoreLabel, commentLabel, submit, status);
    actions.append(summary, form);
    card.appendChild(actions);

    addButton.addEventListener('click', function () { addToCart(card); });
    loadRatingSummary(productId, productName, summary);
}

async function loadRatingSummary(productId, productName, summary) {
    if (localDemoMode) {
        summary.textContent = 'Demo rejimida reytinglar mavjud emas.';
        return;
    }

    try {
        const client = await getFirebaseClient();
        const snapshot = await client.getDoc(client.doc(client.db, 'productRatingStats', productId));
        if (!snapshot.exists()) {
            summary.textContent = 'Hali reyting berilmagan.';
            return;
        }

        const stats = snapshot.data();
        summary.replaceChildren();
        const average = document.createElement('strong');
        average.textContent = `${Number(stats.average).toFixed(1)} ★`;
        const count = document.createElement('span');
        count.textContent = ` · ${stats.count} ta baho`;
        summary.append(average, count);
    } catch (error) {
        console.error(`${productName} reytinglari yuklanmadi:`, error);
        summary.textContent = 'Reytinglarni yuklab bo‘lmadi.';
    }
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
    createRatingForm(card);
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
            const client = await getFirebaseClient();
            const submitMessage = client.httpsCallable(client.functions, 'submitGlobalMessage');
            await submitMessage({
                name: formData.get('name'),
                email: formData.get('email'),
                message: formData.get('message')
            });
            form.reset();
            if (currentUser) {
                form.elements.name.value = currentUser.displayName || '';
                form.elements.email.value = currentUser.email || '';
            }
            setFormStatus(status, 'Xabaringiz admin uchun yuborildi.', 'is-success');
        } catch (error) {
            console.error('Bosh sahifa xabari yuborilmadi:', error);
            setFormStatus(status, error.message || 'Xabar yuborilmadi. Keyinroq qayta urinib ko‘ring.', 'is-error');
        } finally {
            button.disabled = false;
        }
        return;
    }

    if (form.classList.contains('product-rating-form')) {
        event.preventDefault();
        const card = form.closest('.product-card');
        const status = form.querySelector('.rating-status');
        const button = form.querySelector('button[type="submit"]');
        if (!currentUser) {
            setFormStatus(status, 'Reyting yuborish uchun avval hisobingizga kiring.', 'is-error');
            return;
        }

        const formData = new FormData(form);
        button.disabled = true;
        setFormStatus(status, 'Reyting yuborilmoqda...', '');
        try {
            const client = await getFirebaseClient();
            const submitRating = client.httpsCallable(client.functions, 'submitRating');
            await submitRating({
                productId: card.dataset.productId,
                productName: card.querySelector('.p-info h3').textContent.trim(),
                score: Number(formData.get('score')),
                comment: formData.get('comment')
            });
            form.reset();
            setFormStatus(status, 'Reytingingiz saqlandi.', 'is-success');
            const summary = card.querySelector('.product-rating-summary');
            await loadRatingSummary(card.dataset.productId, card.querySelector('.p-info h3').textContent.trim(), summary);
        } catch (error) {
            console.error('Mahsulot reytingi yuborilmadi:', error);
            setFormStatus(status, error.message || 'Reyting yuborilmadi. Keyinroq qayta urinib ko‘ring.', 'is-error');
        } finally {
            button.disabled = false;
        }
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
        if (localDemoMode) {
            const response = await fetch(new URL('/api/demo/orders', localDemoApiOrigin), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(orderData)
            });
            const result = await response.json();
            if (!response.ok) throw new Error(result.message || 'Buyurtmani saqlab bo‘lmadi.');
        } else {
            const client = await getFirebaseClient();
            const submitOrder = client.httpsCallable(client.functions, 'submitOrder');
            await submitOrder(orderData);
        }
        const cartCleared = saveCart([]);
        renderCart();
        setFormStatus(
            cartUI.status,
            cartCleared
                ? 'Buyurtma so‘rovingiz yuborildi. Admin siz bilan bog‘lanadi.'
                : 'Buyurtma yuborildi, ammo savatni tozalab bo‘lmadi. Sahifani yangilab savatni tekshiring.',
            cartCleared ? 'is-success' : 'is-error'
        );
        cartUI.form.reset();
    } catch (error) {
        console.error('Buyurtma so‘rovi yuborilmadi:', error);
        const messages = {
            'functions/internal': 'Serverda ichki xatolik yuz berdi. Birozdan so‘ng qayta urinib ko‘ring.',
            'functions/unavailable': 'Serverga ulanib bo‘lmadi. Internetni tekshirib, qayta urinib ko‘ring.'
        };
        setFormStatus(
            cartUI.status,
            messages[error.code] || error.message || 'Buyurtma yuborilmadi. Keyinroq qayta urinib ko‘ring.',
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
    currentUser = user;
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

if (localDemoMode) {
    updateStorefrontUser(currentUser);
    window.addEventListener('site-auth-state-changed', function (event) {
        updateStorefrontUser(event.detail?.user || null);
    });
    window.addEventListener('storage', function (event) {
        if (event.key === localDemoSessionKey) {
            updateStorefrontUser(getLocalDemoUser());
        }
    });
} else {
    getFirebaseClient().then(function (client) {
        client.onAuthStateChanged(client.auth, updateStorefrontUser, function (error) {
            console.error('Firebase auth holati yuklanmadi:', error.code || error.message);
        });
    }).catch(function (error) {
        console.error('Firebase autentifikatsiyasi yuklanmadi:', error.code || error.message);
    });
}

renderCart();
setupProductCards();
window.addEventListener('storage', function (event) {
    if (event.key === cartStorageKey) renderCart();
});
