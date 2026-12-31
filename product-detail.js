const productDetailStatus = document.querySelector('#product-detail-status');
const productDetailContent = document.querySelector('#product-detail-content');
const actionGrid = document.querySelector('#product-detail-grid');
const quantityOutput = document.querySelector('#product-quantity');
const addToCartButton = document.querySelector('#product-add-to-cart');
const removeFavoriteButton = document.querySelector('#product-remove-favorite');
const actionStatus = document.querySelector('#product-action-status');
const reviewForm = document.querySelector('#product-review-form');
const reviewSubmitButton = reviewForm.querySelector('button[type="submit"]');
const reviewStatus = document.querySelector('#product-review-status');
const productDetailBackLink = document.querySelector('.product-detail-back');
let activeProduct;
let quantity = 1;
let reviewClient;
let reviewFunctions;
let reviewUser = null;
let unsubscribeProductReviews;
let reviewSetupPromise;
const productCacheKey = 'yaxshi-niyat-product-cache';
const productCacheMaxAge = 5 * 60 * 1000;
let modelViewerPromise;

productDetailBackLink?.addEventListener('click', function (event) {
    if (window.parent === window) return;
    const destination = new URL(productDetailBackLink.href, window.location.href);
    if (destination.origin !== window.location.origin) return;
    event.preventDefault();
    window.parent.postMessage({
        type: 'site:spa-navigate',
        to: `${destination.pathname}${destination.search}${destination.hash}`
    }, window.location.origin);
});

function loadModelViewer() {
    if (!modelViewerPromise) {
        modelViewerPromise = new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.type = 'module';
            script.src = 'https://cdn.jsdelivr.net/npm/@google/model-viewer@4.1.0/dist/model-viewer.min.js';
            script.onload = resolve;
            script.onerror = function () {
                modelViewerPromise = undefined;
                reject(new Error('3D model ko‘ruvchisi yuklanmadi.'));
            };
            document.body.appendChild(script);
        });
    }
    return modelViewerPromise;
}

function readCachedProduct(productId) {
    try {
        const cache = JSON.parse(localStorage.getItem(productCacheKey) || '{}');
        const entry = cache[productId];
        if (!entry || !entry.product || Date.now() - entry.savedAt > productCacheMaxAge) return null;
        return entry.product;
    } catch (error) {
        console.warn('Mahsulot keshini o‘qib bo‘lmadi:', error);
        return null;
    }
}

function saveCachedProduct(product) {
    try {
        const cache = JSON.parse(localStorage.getItem(productCacheKey) || '{}');
        cache[product.id] = { product, savedAt: Date.now() };
        if (Number.isFinite(Number(product.displayId))) {
            cache[String(product.displayId)] = { product, savedAt: Date.now() };
        }
        localStorage.setItem(productCacheKey, JSON.stringify(cache));
    } catch (error) {
        console.warn('Mahsulot keshini saqlab bo‘lmadi:', error);
    }
}

function getProductApiUrl(productId) {
    const { hostname, port, protocol } = window.location;
    const isLocalPreview = protocol === 'http:' &&
        ['localhost', '127.0.0.1'].includes(hostname) &&
        ['5500', '5501', '5502'].includes(port);
    const path = `/api/products/${encodeURIComponent(productId)}`;
    return isLocalPreview ? `http://${hostname}:3000${path}` : path;
}

let renderedProduct = null;

window.addEventListener('site:language-change', function () {
    if (!renderedProduct) return;
    const currentPrice = Number(renderedProduct.discountPrice) > 0
        ? Number(renderedProduct.discountPrice)
        : Number(renderedProduct.price);
    document.querySelector('#product-price').textContent = formatPrice(currentPrice);
    document.querySelector('#product-unit').textContent = formatUnit(renderedProduct.unit);
    const originalPrice = document.querySelector('#product-original-price');
    if (Number(renderedProduct.originalPrice) > currentPrice) {
        originalPrice.textContent = formatPrice(Number(renderedProduct.originalPrice));
    }
});

function displayProductId(product) {
    const ids = { 'sement-m400': 1, gisht: 2, tunka: 3, boyoq: 4 };
    return Number.isInteger(product.displayId) && product.displayId > 0
        ? product.displayId
        : ids[product.id] || product.id;
}

function formatPrice(value) {
    const language = window.yaxshiNiyatLanguage?.getLanguage() || 'uz';
    const locale = language === 'ru' ? 'ru-RU' : language === 'en' ? 'en-US' : 'uz-UZ';
    const currency = window.yaxshiNiyatLanguage?.translateText('so‘m') || 'so‘m';
    return `${new Intl.NumberFormat(locale).format(value)} ${currency}`;
}

function formatUnit(unit) {
    const value = unit || 'dona';
    return window.yaxshiNiyatLanguage?.translateText(value) || value;
}

function getProductImages(product) {
    const candidates = [
        product.imageUrl || product.image,
        ...(Array.isArray(product.images) ? product.images : []),
        product.visualFrontUrl,
        product.visualBackUrl
    ];
    return [...new Set(candidates.filter(image => typeof image === 'string' && image.trim()))];
}

function renderGallery(product) {
    const mainImage = document.querySelector('#product-main-image');
    const mainVideo = document.querySelector('#product-main-video');
    const mainModel = document.querySelector('#product-main-3d');
    const modelStatus = document.querySelector('#product-3d-status');
    const thumbnails = document.querySelector('#product-thumbnails');
    const mediaControls = document.querySelector('#product-media-controls');
    const viewControls = document.querySelector('#product-image-view-toggle');
    const images = getProductImages(product);
    let activeView = 'image';
    const rawModelUrl = typeof product.modelUrl === 'string' ? product.modelUrl.trim() : '';
    const modelUrl = rawModelUrl ? new URL(rawModelUrl, window.location.origin).href : '';
    if (images.length === 0) throw new Error('Mahsulot rasmi topilmadi.');

    mainVideo.pause();
    mainVideo.removeAttribute('src');
    mainVideo.load();
    mainModel.removeAttribute('src');
    mainModel.hidden = true;
    modelStatus.hidden = true;
    mainImage.src = images[0];
    mainImage.alt = product.name || 'Mahsulot rasmi';
    mainImage.hidden = false;
    mainVideo.hidden = true;
    thumbnails.replaceChildren();
    mediaControls.replaceChildren();

    const mediaOptions = [
        { type: 'image', label: 'Rasmlar', url: null },
        ...(typeof product.videoUrl === 'string' && product.videoUrl.trim()
            ? [{ type: 'video', label: '3D video', url: product.videoUrl.trim() }]
            : [])
    ];

    function selectDisplayView(view) {
        productDetailStatus.textContent = '';
        activeView = view;
        mainVideo.pause();
        mainVideo.removeAttribute('src');
        mainVideo.load();
        mainImage.hidden = view !== 'image';
        mainVideo.hidden = true;
        mainModel.hidden = true;
        modelStatus.hidden = true;
        viewControls.querySelectorAll('button').forEach(button => {
            button.setAttribute('aria-pressed', String(button.dataset.productView === view));
        });
        mediaControls.querySelectorAll('button').forEach(button => {
            button.setAttribute('aria-pressed', 'false');
        });
        if (view === '3d') {
            mainImage.hidden = true;
            if (!modelUrl) {
                modelStatus.textContent = '3D ko‘rinish topilmadi.';
                modelStatus.hidden = false;
                return;
            }
            modelStatus.textContent = '3D model yuklanmoqda...';
            modelStatus.hidden = false;
            loadModelViewer()
                .then(function () {
                    if (activeView !== '3d') return;
                    mainModel.src = modelUrl;
                    mainModel.hidden = false;
                    modelStatus.hidden = true;
                })
                .catch(function (error) {
                    console.error('Mahsulot 3D ko‘ruvchisi yuklanmadi:', error);
                    if (activeView !== '3d') return;
                    modelStatus.textContent = '3D model ko‘ruvchisini yuklab bo‘lmadi.';
                    modelStatus.hidden = false;
                });
        }
    }

    mainModel.addEventListener('load', function () {
        if (activeView === '3d') modelStatus.hidden = true;
    });
    mainModel.addEventListener('error', function () {
        if (activeView !== '3d') return;
        mainModel.hidden = true;
        modelStatus.textContent = '3D model yuklanmadi.';
        modelStatus.hidden = false;
    });

    function selectMedia(option) {
        if (option.type === 'image') {
            selectDisplayView('image');
            return;
        }
        productDetailStatus.textContent = '';
        activeView = 'video';
        mainImage.hidden = true;
        mainModel.hidden = true;
        modelStatus.hidden = true;
        mainVideo.hidden = false;
        mainVideo.pause();
        mainVideo.src = option.url;
        mainVideo.play().catch(function (error) {
            if (error.name !== 'NotAllowedError') {
                console.error('Mahsulot 3D videosi ishga tushmadi:', error);
            }
        });
        viewControls.querySelectorAll('button').forEach(button => {
            button.setAttribute('aria-pressed', 'false');
        });
        mediaControls.querySelectorAll('button').forEach(button => {
            button.setAttribute('aria-pressed', String(button.dataset.mediaType === option.type));
        });
    }

    viewControls.querySelectorAll('button').forEach(button => {
        button.addEventListener('click', function () {
            if (button.dataset.productView === 'image') {
                selectMedia(mediaOptions[0]);
            } else {
                selectDisplayView('3d');
            }
        });
    });

    images.forEach(function (src, index) {
        const thumbnail = document.createElement('button');
        thumbnail.className = 'product-detail-thumbnail';
        thumbnail.type = 'button';
        thumbnail.setAttribute('aria-label', `Mahsulot rasmi ${index + 1}`);
        thumbnail.setAttribute('aria-pressed', String(index === 0));
        const image = document.createElement('img');
        image.src = src;
        image.alt = '';
        image.loading = 'lazy';
        thumbnail.appendChild(image);
        thumbnail.addEventListener('click', function () {
            mainImage.src = src;
            selectMedia(mediaOptions[0]);
            thumbnails.querySelectorAll('button').forEach(button => {
                button.setAttribute('aria-pressed', String(button === thumbnail));
            });
        });
        thumbnails.appendChild(thumbnail);
    });
    thumbnails.hidden = images.length < 2;

    mediaControls.hidden = mediaOptions.length === 1;
    if (!mediaControls.hidden) {
        mediaOptions.forEach(function (option) {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'product-detail-media-button';
            button.textContent = option.label;
            button.dataset.mediaType = option.type;
            button.setAttribute('aria-pressed', 'false');
            button.addEventListener('click', function () {
                selectMedia(option);
            });
            mediaControls.appendChild(button);
        });
    }
    selectMedia(mediaOptions.find(option => option.type === 'video') || mediaOptions[0]);
}

function renderSpecifications(product) {
    const specifications = document.querySelector('#product-specifications');
    const entries = Array.isArray(product.features) && product.features.length
        ? product.features
        : [
            { label: 'Mahsulot ID', value: `#${displayProductId(product)}` },
            { label: 'Kategoriya', value: product.category || 'Ko‘rsatilmagan' },
            { label: 'O‘lchov birligi', value: product.unit || 'dona' },
            { label: 'Markasi', value: product.name || 'Ko‘rsatilmagan' }
        ];

    specifications.replaceChildren();
    entries.forEach(function (entry) {
        if (!entry || typeof entry.label !== 'string' || typeof entry.value !== 'string') return;
        const row = document.createElement('div');
        row.className = 'product-specification-row';
        const label = document.createElement('dt');
        label.textContent = entry.label;
        const value = document.createElement('dd');
        value.textContent = entry.value;
        row.append(label, value);
        specifications.appendChild(row);
    });
}

function createActionSourceCard(product) {
    const card = document.createElement('article');
    card.className = 'product-card';
    card.dataset.productId = product.id;
    card.dataset.productDisplayId = String(displayProductId(product));
    card.dataset.productPrice = String(product.price);
    card.dataset.productUnit = product.unit || 'dona';

    const image = document.createElement('img');
    image.src = product.imageUrl || product.image || '';
    image.alt = product.name || 'Mahsulot';
    const info = document.createElement('div');
    info.className = 'p-info';
    const name = document.createElement('h3');
    name.textContent = product.name || 'Mahsulot';
    const price = document.createElement('div');
    price.className = 'price';
    price.textContent = String(product.price);
    info.append(name, price);
    card.append(image, info);
    return card;
}

function renderProduct(product) {
    renderedProduct = product;
    activeProduct = product;
    document.title = `${product.name} | Yaxshi Niyat Stroy House`;
    document.querySelector('#product-detail-id').textContent = `Mahsulot ID: #${displayProductId(product)}`;
    document.querySelector('#product-name').textContent = product.name || 'Mahsulot';

    const description = typeof product.description === 'string' && product.description.trim()
        ? product.description.trim()
        : `${product.name || 'Mahsulot'} — ${product.category || 'qurilish materiali'}. Mahsulot haqida qo‘shimcha ma’lumot olish uchun filialimizga murojaat qiling.`;
    document.querySelector('#product-description').textContent = description;

    const currentPrice = Number(product.discountPrice) > 0
        ? Number(product.discountPrice)
        : Number(product.price);
    if (!Number.isFinite(currentPrice) || currentPrice <= 0) {
        throw new Error('Mahsulot narxi noto‘g‘ri.');
    }
    document.querySelector('#product-price').textContent = formatPrice(currentPrice);

    const originalPrice = document.querySelector('#product-original-price');
    if (Number(product.originalPrice) > currentPrice) {
        originalPrice.textContent = formatPrice(Number(product.originalPrice));
        originalPrice.hidden = false;
    } else {
        originalPrice.hidden = true;
    }

    const discountBadge = document.querySelector('.product-discount-badge');
    discountBadge.textContent = Number(product.discountPercent) > 0
        ? `${Number(product.discountPercent)}% chegirma`
        : 'Chegirma ma’lumotini so‘rang';
    document.querySelector('#product-unit').textContent = formatUnit(product.unit);
    renderGallery(product);
    renderSpecifications(product);
    actionGrid.replaceChildren(createActionSourceCard({
        ...product,
        price: currentPrice
    }));
    productDetailStatus.textContent = '';
    productDetailContent.hidden = false;
    document.querySelector('#product-reviews').hidden = false;
}

function renderReviews(ratings) {
    const summary = document.querySelector('#product-rating-summary');
    const reviewSummary = document.querySelector('#product-review-summary');
    const list = document.querySelector('#product-review-list');
    const reviews = ratings.docs
        .map(snapshot => snapshot.data())
        .filter(rating => rating && (rating.comment || Number.isInteger(rating.score)))
        .sort((left, right) => (right.createdAt?.toMillis?.() || 0) - (left.createdAt?.toMillis?.() || 0));
    const scores = reviews
        .map(rating => Number(rating.score))
        .filter(score => Number.isInteger(score) && score >= 1 && score <= 5);
    const average = scores.length
        ? (scores.reduce((total, score) => total + score, 0) / scores.length).toFixed(1)
        : '—';
    summary.textContent = scores.length
        ? `★ ${average} · ${scores.length} ta sharh`
        : 'Hozircha baho berilmagan';
    reviewSummary.textContent = scores.length
        ? `O‘rtacha baho ${average} / 5 · ${scores.length} ta sharh`
        : 'Birinchi bo‘lib mahsulotga baho bering va izoh qoldiring.';

    if (reviews.length === 0) {
        const empty = document.createElement('p');
        empty.className = 'product-review-empty';
        empty.textContent = 'Hozircha mijozlar izohi yo‘q.';
        list.replaceChildren(empty);
        return;
    }

    list.replaceChildren(...reviews.map(function (rating) {
        const article = document.createElement('article');
        article.className = 'product-review-item';
        const heading = document.createElement('h3');
        heading.textContent = `${rating.authorName || 'Mijoz'} · ${rating.score || '—'}/5 ★`;
        const comment = document.createElement('p');
        comment.textContent = rating.comment || 'Izoh yozilmagan.';
        article.append(heading, comment);
        return article;
    }));
}

function subscribeToProductReviews() {
    unsubscribeProductReviews?.();
    const reviewsQuery = reviewClient.query(
        reviewClient.collection(reviewClient.db, 'ratings'),
        reviewClient.where('productId', '==', activeProduct.id)
    );
    unsubscribeProductReviews = reviewClient.onSnapshot(
        reviewsQuery,
        renderReviews,
        function (error) {
            console.error('Mahsulot izohlari sinxronlanmadi:', error);
            document.querySelector('#product-rating-summary').textContent = 'Reytingni yuklab bo‘lmadi.';
            document.querySelector('#product-review-summary').textContent = 'Izohlarni hozircha yuklab bo‘lmadi.';
            const errorMessage = document.createElement('p');
            errorMessage.className = 'product-review-empty is-error';
            errorMessage.textContent = 'Izohlarni yuklab bo‘lmadi. Keyinroq qayta urinib ko‘ring.';
            document.querySelector('#product-review-list').replaceChildren(errorMessage);
        }
    );
}

async function setupReviewFeatures() {
    if (reviewSetupPromise) return reviewSetupPromise;
    reviewSetupPromise = setupReviewFeaturesInternal();
    return reviewSetupPromise;
}

async function setupReviewFeaturesInternal() {
    try {
        const [client, authModule, firestore] = await Promise.all([
            import('./firebase-client.js'),
            import('https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js'),
            import('https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js')
        ]);
        reviewClient = {
            ...client,
            addDoc: firestore.addDoc,
            collection: firestore.collection,
            onSnapshot: firestore.onSnapshot,
            query: firestore.query,
            serverTimestamp: firestore.serverTimestamp,
            where: firestore.where
        };
        reviewFunctions = { onAuthStateChanged: authModule.onAuthStateChanged };
        reviewFunctions.onAuthStateChanged(reviewClient.auth, function (user) {
            reviewUser = user;
            if (!user) reviewStatus.textContent = 'Izoh yozish uchun hisobingizga kiring.';
            else if (reviewStatus.textContent === 'Izoh yozish uchun hisobingizga kiring.') reviewStatus.textContent = '';
        }, function (error) {
            console.error('Izohlar uchun hisob holati aniqlanmadi:', error);
            reviewStatus.textContent = 'Hisob holatini tekshirib bo‘lmadi. Sahifani yangilang.';
        });
        subscribeToProductReviews();
    } catch (error) {
        console.error('Izohlar xizmati ishga tushmadi:', error);
        document.querySelector('#product-rating-summary').textContent = 'Reytinglar mavjud emas.';
        reviewStatus.textContent = 'Izohlar xizmati hozircha ishlamayapti.';
    }
}

function updateQuantity(nextQuantity) {
    quantity = Math.min(99, Math.max(1, nextQuantity));
    quantityOutput.textContent = String(quantity);
}

function setActionResult(button, message, isError) {
    actionStatus.textContent = message;
    actionStatus.classList.toggle('is-error', isError);
    button.disabled = false;
}

document.querySelector('#quantity-decrease').addEventListener('click', function () {
    updateQuantity(quantity - 1);
});
document.querySelector('#quantity-increase').addEventListener('click', function () {
    updateQuantity(quantity + 1);
});

addToCartButton.addEventListener('click', function () {
    if (!activeProduct) return;
    addToCartButton.disabled = true;
    actionStatus.textContent = 'Savatga qo‘shilmoqda...';
    window.dispatchEvent(new CustomEvent('site:add-product-to-cart', {
        detail: {
            productId: activeProduct.id,
            quantity,
            complete: function (success, message) {
                setActionResult(addToCartButton, message, !success);
            }
        }
    }));
});

removeFavoriteButton.addEventListener('click', function () {
    if (!activeProduct) return;
    removeFavoriteButton.disabled = true;
    actionStatus.textContent = 'Sevimlilar tekshirilmoqda...';
    window.dispatchEvent(new CustomEvent('site:remove-product-favorite', {
        detail: {
            productId: activeProduct.id,
            complete: function (success, message) {
                setActionResult(removeFavoriteButton, message, !success);
            }
        }
    }));
});

document.querySelector('#product-share').addEventListener('click', async function () {
    if (!activeProduct) return;
    const shareData = { title: activeProduct.name, url: window.location.href };
    try {
        if (navigator.share) await navigator.share(shareData);
        else {
            await navigator.clipboard.writeText(shareData.url);
            actionStatus.textContent = 'Mahsulot havolasi nusxalandi.';
        }
    } catch (error) {
        if (error.name !== 'AbortError') {
            console.error('Mahsulot havolasi ulashilmadi:', error);
            actionStatus.textContent = 'Havolani ulashib bo‘lmadi.';
            actionStatus.classList.add('is-error');
        }
    }
});

document.querySelector('#product-image-expand').addEventListener('click', async function () {
    const activeMedia = Array.from(document.querySelectorAll('#product-main-image, #product-main-video, #product-main-3d'))
        .find(media => !media.hidden);
    if (!activeMedia) {
        productDetailStatus.textContent = 'Mahsulot media topilmadi.';
        return;
    }
    try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await activeMedia.requestFullscreen();
    } catch (error) {
        console.error('Mahsulot media kattalashtirilmadi:', error);
        productDetailStatus.textContent = 'Mahsulot media ko‘rinishini kattalashtirib bo‘lmadi.';
    }
});

reviewForm.addEventListener('submit', async function (event) {
    event.preventDefault();
    if (!reviewClient || !reviewFunctions || !activeProduct) {
        reviewStatus.textContent = 'Izohlar xizmati hozircha ishlamayapti.';
        return;
    }
    if (!reviewUser) {
        reviewStatus.textContent = 'Izoh yuborish uchun avval hisobingizga kiring.';
        window.dispatchEvent(new CustomEvent('site:open-auth'));
        return;
    }

    const comment = reviewForm.elements.comment.value.trim();
    const score = Number(reviewForm.elements.score.value);
    if (!comment || !Number.isInteger(score) || score < 1 || score > 5) {
        reviewStatus.textContent = 'Baho tanlang va izohingizni yozing.';
        return;
    }

    reviewSubmitButton.disabled = true;
    reviewStatus.textContent = 'Izoh yuborilmoqda...';
    try {
        await reviewClient.addDoc(
            reviewClient.collection(reviewClient.db, 'ratings'),
            {
                productId: activeProduct.id,
                productName: activeProduct.name,
                score,
                comment,
                authorId: reviewUser.uid,
                authorName: reviewUser.displayName || reviewUser.phoneNumber || 'Mijoz',
                createdAt: reviewClient.serverTimestamp()
            }
        );
        reviewForm.reset();
        reviewStatus.textContent = 'Izohingiz yuborildi. Rahmat!';
    } catch (error) {
        console.error('Mahsulot izohi yuborilmadi:', error);
        reviewStatus.textContent = error.message || 'Izoh yuborilmadi. Keyinroq qayta urinib ko‘ring.';
    } finally {
        reviewSubmitButton.disabled = false;
    }
});

async function loadProductDetails() {
    const productId = new URLSearchParams(window.location.search).get('productId') ||
        decodeURIComponent(window.location.pathname.split('/').filter(Boolean).pop() || '');
    if (!/^[a-zA-Z0-9_-]{1,100}$/.test(productId)) {
        productDetailStatus.textContent = 'Mahsulot manzili noto‘g‘ri.';
        return;
    }

    const cachedProduct = readCachedProduct(productId);
    if (cachedProduct) {
        renderProduct(cachedProduct);
        setupReviewFeatures().catch(function (error) {
            console.warn('Mahsulot izohlari yuklanmadi:', error);
        });
    }

    try {
        const response = await fetch(getProductApiUrl(productId), {
            cache: 'default',
            headers: { Accept: 'application/json' }
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.message || `Server javobi: ${response.status}`);
        if (!result.product ||
            (result.product.id !== productId && String(displayProductId(result.product)) !== productId)) {
            throw new Error('Mahsulot topilmadi.');
        }
        saveCachedProduct(result.product);
        if (!cachedProduct || cachedProduct.id !== result.product.id ||
            JSON.stringify(cachedProduct) !== JSON.stringify(result.product)) {
            renderProduct(result.product);
        }
        await setupReviewFeatures();
    } catch (error) {
        console.error('Mahsulot tafsilotlari yuklanmadi:', error);
        if (!cachedProduct) {
            productDetailStatus.textContent = error.message || 'Mahsulot tafsilotlarini yuklab bo‘lmadi.';
        }
    }
}

document.addEventListener('DOMContentLoaded', loadProductDetails);
