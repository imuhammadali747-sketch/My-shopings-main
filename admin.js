import { app, auth, db } from './firebase-client.js';
import { onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js';
import {
    getDownloadURL,
    getStorage,
    ref as storageRef,
    uploadBytes
} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-storage.js';
import {
    addDoc,
    collection,
    deleteDoc,
    doc,
    getDoc,
    getDocs,
    limit,
    onSnapshot,
    orderBy,
    query,
    serverTimestamp,
    setDoc,
    updateDoc,
    where,
    writeBatch
} from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js';

const adminEmail = 'imuhammadali747@gmail.com';
const allAdminSectionIds = [
    'dashboard', 'ratings', 'orders', 'products', 'product-requests', 'warehouse', 'users',
    'pro', 'promotions', 'shorts', 'content-manager', 'system'
];
const adminSectionLabels = {
    ratings: 'Reyting statistikasi',
    orders: 'Zakazlar ro‘yxati',
    products: 'Mahsulotlar',
    'product-requests': 'Mahsulot qo‘shish so‘rovlari',
    warehouse: 'Ombor',
    users: 'Foydalanuvchilar',
    pro: 'Pro sahifa sozlamasi',
    promotions: 'Reklama',
    shorts: 'Shorts videolar',
    'content-manager': 'Kontent boshqaruvi'
};
const storage = getStorage(app);
const maxAdminImageSize = 5 * 1024 * 1024;
const maxAdminVideoSize = 100 * 1024 * 1024;
const maxAdminModelSize = 50 * 1024 * 1024;
const allowedAdminImageTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const allowedAdminVideoTypes = new Set(['video/mp4', 'video/webm']);
const uzbekMonthNames = [
    'Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun',
    'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr'
];
const uzbekWeekdayNames = [
    'Yakshanba', 'Dushanba', 'Seshanba', 'Chorshanba',
    'Payshanba', 'Juma', 'Shanba'
];
const shell = document.querySelector('#admin-shell');
const sidebarToggle = document.querySelector('#admin-sidebar-toggle');
const sidebarBackdrop = document.querySelector('.admin-sidebar-backdrop');
const sidebarStateKey = 'admin-sidebar-state';
const adminSectionStateKey = 'admin-active-section';
const access = document.querySelector('#admin-access');
const sectionButtons = document.querySelectorAll('[data-admin-section]');
const sections = document.querySelectorAll('.admin-view');
const currentSectionHeading = document.querySelector('#admin-current-section');
const currentSectionIcon = document.querySelector('#admin-current-icon');
const adminUserName = document.querySelector('#admin-user-name');
const adminUserEmail = document.querySelector('#admin-user-email');
const adminStaffPanel = document.querySelector('#admin-staff-panel');
const adminStaffForm = document.querySelector('#admin-staff-form');
const adminStaffList = document.querySelector('#admin-staff-list');
const adminStaffStatus = document.querySelector('#admin-staff-status');
const adminStaffSaveButton = document.querySelector('#admin-staff-save');
const adminStaffCancelButton = document.querySelector('#admin-staff-cancel');
const adminStaffRoleSelect = document.querySelector('#admin-staff-role');
const adminStaffRoleLabel = document.querySelector('#admin-staff-role-label');
const adminStaffCustomRoleLabel = document.querySelector('#admin-staff-custom-role-label');
const adminStaffCustomRoleInput = adminStaffForm.elements.customRoleName;
const adminRoleForm = document.querySelector('#admin-role-form');
const adminRoleList = document.querySelector('#admin-role-list');
const adminRoleStatus = document.querySelector('#admin-role-status');
const adminRoleSaveButton = document.querySelector('#admin-role-save');
const adminRoleCancelButton = document.querySelector('#admin-role-cancel');
const productRequestList = document.querySelector('#product-request-list');
const productRequestListStatus = document.querySelector('#product-request-list-status');
const productRequestFilters = document.querySelectorAll('[data-product-request-filter]');
const unsubscribeAdminRatings = [];
const unsubscribeAdminRecords = [];
let adminOrders = [];
let cloudAdminOrders = [];
let localAdminOrders = [];
let adminUsers = [];
let localOrdersTimer;
let currentAdminSections = new Set();
let isAdminBoss = false;
let activeAdminUser = null;
let productRequests = [];
let productRequestFilter = 'all';
let productRequestsTimer;

let adminRoleTemplates = {
    'Boshliq': Object.keys(adminSectionLabels),
    'Mahsulot boshqaruvchisi': ['products', 'product-requests'],
    'Zakaz boshqaruvchisi': ['orders', 'users'],
    'Omborchi': ['warehouse'],
    'Kontent menejeri': ['promotions', 'shorts', 'content-manager'],
    'Reyting moderatori': ['ratings'],
    'Pro menejeri': ['pro']
};

function canOpenAdminSection(sectionId) {
    return isAdminBoss ||
        sectionId === 'dashboard' ||
        currentAdminSections.has(sectionId);
}

function isMobileAdminLayout() {
    return window.matchMedia('(max-width: 720px)').matches;
}

function readSidebarState() {
    try {
        const savedState = localStorage.getItem(sidebarStateKey);
        if (savedState === 'open' || savedState === 'collapsed') return savedState;
    } catch (error) {
        console.error('Yon menyu holati o‘qilmadi:', error);
    }
    return isMobileAdminLayout() ? 'collapsed' : 'open';
}

function saveSidebarState(state) {
    try {
        localStorage.setItem(sidebarStateKey, state);
    } catch (error) {
        console.error('Yon menyu holati saqlanmadi:', error);
    }
}

function applySidebarState(state) {
    const isOpen = state === 'open';
    shell.classList.toggle('sidebar-collapsed', !isOpen);
    shell.classList.toggle('sidebar-open', isMobileAdminLayout() && isOpen);
    sidebarToggle.setAttribute('aria-expanded', String(isOpen));
    sidebarToggle.setAttribute('aria-label', isOpen ? 'Yon menyuni yopish' : 'Yon menyuni ochish');
    sidebarToggle.querySelector('i').className = isOpen
        ? 'fa-solid fa-bars'
        : 'fa-solid fa-chevron-right';
}

function setSidebarState(isOpen) {
    const state = isOpen ? 'open' : 'collapsed';
    applySidebarState(state);
    saveSidebarState(state);
}

sidebarToggle.addEventListener('click', function () {
    const isOpen = isMobileAdminLayout()
        ? !shell.classList.contains('sidebar-open')
        : shell.classList.contains('sidebar-collapsed');
    setSidebarState(isOpen);
});

sidebarBackdrop.addEventListener('click', function () {
    setSidebarState(false);
});

window.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && isMobileAdminLayout()) {
        setSidebarState(false);
    }
});

let wasMobileLayout = isMobileAdminLayout();
window.addEventListener('resize', function () {
    const isMobile = isMobileAdminLayout();
    if (isMobile && !wasMobileLayout) {
        setSidebarState(false);
    } else {
        applySidebarState(readSidebarState());
    }
    wasMobileLayout = isMobile;
});

applySidebarState(readSidebarState());

function isLocalAdminHost() {
    return window.location.protocol === 'http:' &&
        ['localhost', '127.0.0.1'].includes(window.location.hostname) &&
        ['5500', '5501', '5502'].includes(window.location.port);
}

sectionButtons.forEach(function (button) {
    button.addEventListener('click', function () {
        const sectionId = button.dataset.adminSection;
        if (!canOpenAdminSection(sectionId)) return;
        sections.forEach(function (section) {
            section.hidden = section.id !== sectionId;
        });
        sectionButtons.forEach(function (sectionButton) {
            const isActive = sectionButton === button;
            sectionButton.classList.toggle('is-active', isActive);
            if (isActive) {
                sectionButton.setAttribute('aria-current', 'page');
            } else {
                sectionButton.removeAttribute('aria-current');
            }

        });
        currentSectionHeading.textContent = button.textContent.trim();
        currentSectionIcon.className = 'fa-solid ' + button.dataset.adminIcon;
        try {
            sessionStorage.setItem(adminSectionStateKey, sectionId);
        } catch (error) {
            console.error('Admin bo‘limi holati saqlanmadi:', error);
        }
        if (isMobileAdminLayout()) setSidebarState(false);
    });
});

function restoreAdminSection() {
    try {
        const savedSection = sessionStorage.getItem(adminSectionStateKey);
        const savedButton = Array.from(sectionButtons).find(function (button) {
            return button.dataset.adminSection === savedSection;
        }) || Array.from(sectionButtons).find(button => button.dataset.adminSection === 'dashboard');
        if (savedButton && canOpenAdminSection(savedButton.dataset.adminSection)) {
            savedButton.click();
        } else {
            Array.from(sectionButtons)
                .find(button => button.dataset.adminSection === 'dashboard')
                ?.click();
        }
    } catch (error) {
        console.error('Admin bo‘limi holati tiklanmadi:', error);
    }
}

function formatTimestamp(timestamp) {
    if (timestamp?.toDate) return timestamp.toDate().toLocaleString('uz-UZ');
    if (typeof timestamp === 'string' || timestamp instanceof Date) {
        const date = timestamp instanceof Date ? timestamp : new Date(timestamp);
        if (!Number.isNaN(date.getTime())) return date.toLocaleString('uz-UZ');
    }
    return '—';
}

function createTableCell(value, className) {
    const cell = document.createElement('td');
    cell.textContent = value;
    if (className) cell.className = className;
    return cell;
}

function formatDeadline(order) {
    if (!order.deadlineRequired) return 'Kerak emas';
    return order.deadlineDate || 'Belgilangan';
}

function toDateInputValue(timestamp) {
    const date = timestamp?.toDate
        ? timestamp.toDate()
        : (typeof timestamp === 'string' || timestamp instanceof Date
            ? new Date(timestamp)
            : null);
    if (!date || Number.isNaN(date.getTime())) return '';
    const offset = date.getTimezoneOffset();
    return new Date(date.getTime() - offset * 60000).toISOString().slice(0, 10);
}

function createOrderScheduleControls(order) {
    const cell = document.createElement('td');
    const scheduledInput = document.createElement('input');
    scheduledInput.type = 'date';
    scheduledInput.className = 'order-schedule-input';
    scheduledInput.value = toDateInputValue(order.scheduledAt);

    const statusSelect = document.createElement('select');
    statusSelect.className = 'order-status-select';
    [
        ['new', 'Yangi'],
        ['contacted', 'Bog‘lanildi'],
        ['scheduled', 'Vaqt belgilandi'],
        ['completed', 'Bajarildi'],
        ['cancelled', 'Bekor qilindi']
    ].forEach(function ([value, label]) {
        const option = document.createElement('option');
        option.value = value;
        option.textContent = label;
        if ((order.status || 'new') === value) option.selected = true;
        statusSelect.appendChild(option);
    });

    const statusCell = document.createElement('td');
    statusCell.className = 'order-status-cell';
    const statusSaveButton = document.createElement('button');
    statusSaveButton.type = 'button';
    statusSaveButton.className = 'order-status-save';
    statusSaveButton.innerHTML = '<i class="fa-solid fa-floppy-disk" aria-hidden="true"></i> Holatini saqlash';
    statusCell.append(statusSelect, statusSaveButton);
    async function submitSchedule(button, status, successIcon, successText, includeScheduledAt = true) {
        scheduledInput.setCustomValidity('');
        button.disabled = true;
        try {
            const isLocalOrder = order.source === 'local';
            const endpoint = isLocalOrder
                ? getAdminLocalBackendUrl('/api/set-order-schedule')
                : '/.netlify/functions/set-order-schedule';
            if (!endpoint) throw new Error('Lokal backend manzili topilmadi.');
            const headers = { 'Content-Type': 'application/json' };
            if (!isLocalOrder) {
                const user = auth.currentUser;
                if (!user) throw new Error('Admin hisobiga qayta kiring.');
                headers.Authorization = `Bearer ${await user.getIdToken()}`;
            }
            const requestBody = {
                orderId: order.id,
                status
            };
            if (includeScheduledAt) {
                requestBody.scheduledAt = scheduledInput.value
                    ? new Date(scheduledInput.value).toISOString()
                    : null;
            }
            const response = await fetch(endpoint, {
                method: 'POST',
                headers,
                body: JSON.stringify(requestBody)
            });
            const result = await response.json();
            if (!response.ok || !result.success) {
                throw new Error(result.message || `Sana saqlanmadi (HTTP ${response.status}).`);
            }

            button.innerHTML = `<i class="fa-solid ${successIcon}" aria-hidden="true"></i> ${successText}`;
        } catch (error) {
            console.error('Zakaz muddati saqlanmadi:', error);
            button.innerHTML = '<i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i> Xatolik';
            button.title = error.message || 'Sana saqlanmadi.';
        } finally {
            window.setTimeout(function () {
                button.disabled = false;
            }, 1800);
        }
    }

    const saveButton = document.createElement('button');
    saveButton.type = 'button';
    saveButton.className = 'order-schedule-save';
    saveButton.innerHTML = '<i class="fa-solid fa-floppy-disk" aria-hidden="true"></i> Saqlash';
    saveButton.addEventListener('click', async function () {
        await submitSchedule(saveButton, statusSelect.value, 'fa-check', 'Saqlandi');
        window.setTimeout(function () {
            saveButton.innerHTML = '<i class="fa-solid fa-floppy-disk" aria-hidden="true"></i> Saqlash';
        }, 1800);
    });

    statusSaveButton.addEventListener('click', async function () {
        await submitSchedule(statusSaveButton, statusSelect.value, 'fa-check', 'Saqlandi', false);
        window.setTimeout(function () {
            statusSaveButton.innerHTML =
                '<i class="fa-solid fa-floppy-disk" aria-hidden="true"></i> Holatini saqlash';
        }, 1800);
    });

    const submitButton = document.createElement('button');
    submitButton.type = 'button';
    submitButton.className = 'order-schedule-save order-schedule-submit';
    submitButton.innerHTML = '<i class="fa-solid fa-paper-plane" aria-hidden="true"></i> Yuborish';
    submitButton.addEventListener('click', async function () {
        if (!scheduledInput.value) {
            scheduledInput.setCustomValidity('Yuborish uchun sana tanlang.');
            scheduledInput.reportValidity();
            return;
        }
        statusSelect.value = 'scheduled';
        await submitSchedule(submitButton, 'scheduled', 'fa-check', 'Yuborildi');
        window.setTimeout(function () {
            submitButton.innerHTML = '<i class="fa-solid fa-paper-plane" aria-hidden="true"></i> Yuborish';
        }, 1800);
    });
    cell.appendChild(scheduledInput);

    return { statusCell, scheduleCell: cell, saveCell: (() => {
        const saveCell = document.createElement('td');
        saveCell.appendChild(saveButton);
        saveCell.appendChild(submitButton);
        return saveCell;
    })() };
}

function getAdminLocalBackendUrl(path) {
    const { hostname, port, protocol } = window.location;
    if (protocol === 'http:' &&
        ['localhost', '127.0.0.1'].includes(hostname) &&
        ['5500', '5501', '5502'].includes(port)) {
        return `http://${hostname}:3000${path}`;
    }
    return path;
}

function isLocalAdminPreview() {
    const { hostname, port, protocol } = window.location;
    return protocol === 'http:' &&
        ['localhost', '127.0.0.1'].includes(hostname) &&
        ['3000', '5500', '5501', '5502'].includes(port);
}

async function getAdminApiHeaders(extraHeaders = {}) {
    const headers = { ...extraHeaders };
    if (activeAdminUser) {
        headers.Authorization = `Bearer ${await activeAdminUser.getIdToken()}`;
    }
    return headers;
}

async function uploadAdminImage(file, section) {
    if (!allowedAdminImageTypes.has(file.type)) {
        throw new Error('JPG, PNG, WEBP yoki GIF rasm tanlang.');
    }
    if (file.size === 0 || file.size > maxAdminImageSize) {
        throw new Error('Rasm bo‘sh yoki hajmi 5 MB dan katta.');
    }

    if (section !== 'products' && section !== 'warehouse') {
        throw new Error('Rasm uchun bo‘lim ruxsati noto‘g‘ri.');
    }
    if (!isLocalAdminPreview() && !canOpenAdminSection(section)) {
        throw new Error('Rasm yuklash uchun tanlangan bo‘lim ruxsati kerak.');
    }
    if (isLocalAdminPreview()) {
        const localEndpoint = getAdminLocalBackendUrl('/api/uploads/images');
        const response = await fetch(localEndpoint, {
            method: 'POST',
            headers: { 'Content-Type': file.type },
            body: file
        });
        const result = await response.json();
        if (!response.ok || !result.success || !result.imageUrl) {
            throw new Error(result.message || 'Rasm yuklanmadi.');
        }
        return result.imageUrl;
    }
    if (!canOpenAdminSection(section)) {
        throw new Error('Rasm yuklash uchun tanlangan bo‘lim ruxsati kerak.');
    }
    const extensionMap = {
        'image/jpeg': '.jpg',
        'image/png': '.png',
        'image/webp': '.webp',
        'image/gif': '.gif'
    };
    const extension = extensionMap[file.type];
    const safeFileName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-100);
    const imageRef = storageRef(storage, `admin-uploads/${section}/${crypto.randomUUID()}-${safeFileName || `image${extension}`}`);
    const uploaded = await uploadBytes(imageRef, file, { contentType: file.type });
    return getDownloadURL(uploaded.ref);
}

async function uploadAdminMedia(file, type) {
    const isVideo = type === 'video';
    const allowedType = isVideo ? allowedAdminVideoTypes.has(file.type) : /\.glb$/i.test(file.name);
    const contentType = isVideo ? file.type : 'model/gltf-binary';
    const maxSize = isVideo ? maxAdminVideoSize : maxAdminModelSize;
    const label = isVideo ? 'MP4 yoki WEBM video' : 'GLB 3D model';
    if (!allowedType) throw new Error(`${label} faylini tanlang.`);
    if (file.size === 0 || file.size > maxSize) {
        throw new Error(`${label} fayli bo‘sh yoki hajmi ${isVideo ? '100 MB' : '50 MB'} dan katta.`);
    }

    if (isLocalAdminPreview()) {
        const localEndpoint = getAdminLocalBackendUrl('/api/uploads/media');
        const response = await fetch(localEndpoint, {
            method: 'POST',
            headers: { 'Content-Type': contentType },
            body: file
        });
        const result = await response.json();
        if (!response.ok || !result.success || !result.mediaUrl) {
            throw new Error(result.message || `${label} yuklanmadi.`);
        }
        return result.mediaUrl;
    }

    if (!canOpenAdminSection('products')) {
        throw new Error('3D media yuklash uchun mahsulot ruxsati kerak.');
    }
    const extension = isVideo ? (file.type === 'video/webm' ? '.webm' : '.mp4') : '.glb';
    const safeFileName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-100);
    const mediaRef = storageRef(storage, `admin-uploads/products/${crypto.randomUUID()}-${safeFileName || `product${extension}`}`);
    const uploaded = await uploadBytes(mediaRef, file, { contentType });
    return getDownloadURL(uploaded.ref);
}

function setProductStatus(message, isError) {
    const status = document.querySelector('#product-editor-status');
    status.textContent = message;
    status.classList.toggle('is-error', Boolean(isError));
}

function createUniqueProductId(products = adminProducts) {
    const usedIds = new Set(products.map(function (product) {
        return String(product.id);
    }));
    let id;
    do {
        id = `product-${crypto.randomUUID()}`;
    } while (usedIds.has(id));
    return id;
}

function getNextProductDisplayId(products = adminProducts, excludedProductId = null) {
    return products.reduce(function (maximum, product) {
        if (product.id === excludedProductId) return maximum;
        return Math.max(maximum, Number(product.displayId) || 0);
    }, 0) + 1;
}

function createExtraImageRow(imageUrl = '') {
    const list = document.querySelector('#product-extra-images-list');
    const row = document.createElement('div');
    row.className = 'product-extra-image-row';

    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.name = 'extraImageFile';
    fileInput.accept = '.jpg,.jpeg,.png,.webp,.gif,image/jpeg,image/png,image/webp,image/gif';
    fileInput.setAttribute('aria-label', 'Qo‘shimcha rasm faylini tanlash');

    const urlInput = document.createElement('input');
    urlInput.type = 'text';
    urlInput.name = 'extraImageUrl';
    urlInput.maxLength = 2048;
    urlInput.value = imageUrl;
    urlInput.placeholder = 'Qo‘shimcha rasm URL manzili';
    urlInput.setAttribute('aria-label', 'Qo‘shimcha rasm URL manzili');

    const removeButton = document.createElement('button');
    removeButton.type = 'button';
    removeButton.className = 'product-extra-image-remove';
    removeButton.setAttribute('aria-label', 'Qo‘shimcha rasmni olib tashlash');
    removeButton.innerHTML = '<i class="fa-solid fa-xmark" aria-hidden="true"></i>';
    removeButton.addEventListener('click', function () {
        row.remove();
    });

    row.append(fileInput, urlInput, removeButton);
    list.appendChild(row);
}

function resetExtraImageRows(images = []) {
    const list = document.querySelector('#product-extra-images-list');
    list.replaceChildren();
    if (images.length === 0) {
        createExtraImageRow();
        return;
    }
    images.forEach(createExtraImageRow);
}

function updateProductAutoToggle(button, isAuto) {
    button.textContent = isAuto ? 'Auto: Yoqilgan' : 'Auto: O‘chirilgan';
    button.setAttribute('aria-pressed', String(isAuto));
    button.classList.toggle('is-auto', isAuto);
}

function resetProductEditor() {
    const form = document.querySelector('#product-editor-form');
    form.reset();
    form.elements.id.disabled = false;
    const savedAutoState = readProductAutoState();
    productIdAuto = savedAutoState.id;
    productDisplayIdAuto = savedAutoState.displayId;
    form.elements.id.readOnly = productIdAuto;
    form.elements.id.value = productIdAuto ? createUniqueProductId() : '';
    form.elements.displayId.readOnly = productDisplayIdAuto;
    form.elements.displayId.value = productDisplayIdAuto
        ? String(getNextProductDisplayId())
        : '';
    form.elements.active.checked = true;
    resetExtraImageRows();
    updateProductAutoToggle(document.querySelector('#product-id-auto-toggle'), productIdAuto);
    updateProductAutoToggle(document.querySelector('#product-display-id-auto-toggle'), productDisplayIdAuto);
    document.querySelector('#product-id-auto-toggle').disabled = false;
    productEditingId = null;
    document.querySelector('#product-editor-title').textContent = 'Yangi mahsulot qo‘shish';
    document.querySelector('#product-save-button').textContent = 'Qo‘shish';
    document.querySelector('#product-cancel-button').hidden = true;
}

function fillProductEditor(product) {
    const form = document.querySelector('#product-editor-form');
    productEditingId = product.id;
    productIdAuto = false;
    productDisplayIdAuto = false;
    form.elements.id.value = product.id || '';
    form.elements.id.disabled = true;
    form.elements.id.readOnly = true;
    form.elements.displayId.value = String(product.displayId || '');
    form.elements.displayId.readOnly = false;
    form.elements.name.value = product.name || '';
    ensureProductCategoryOption(product.category || '');
    form.elements.category.value = product.category || '';
    form.elements.price.value = String(product.price || '');
    ensureProductUnitOption(product.unit || '');
    form.elements.unit.value = product.unit || '';
    form.elements.imageUrl.value = product.imageUrl || '';
    form.elements.imageFile.value = '';
    form.elements.videoUrl.value = product.videoUrl || '';
    form.elements.videoFile.value = '';
    form.elements.modelUrl.value = product.modelUrl || '';
    form.elements.modelFile.value = '';
    resetExtraImageRows(Array.isArray(product.images)
        ? product.images.filter(image => typeof image === 'string' && image.trim())
        : []);
    form.elements.badge.value = product.badge || '';
    form.elements.active.checked = product.active !== false;
    updateProductAutoToggle(document.querySelector('#product-id-auto-toggle'), false);
    document.querySelector('#product-id-auto-toggle').textContent = 'ID qulflangan';
    document.querySelector('#product-id-auto-toggle').disabled = true;
    updateProductAutoToggle(document.querySelector('#product-display-id-auto-toggle'), false);
    document.querySelector('#product-editor-title').textContent = 'Mahsulotni tahrirlash';
    document.querySelector('#product-save-button').textContent = 'Saqlash';
    document.querySelector('#product-cancel-button').hidden = false;
    form.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function createProductAdminCard(product) {
    const card = document.createElement('article');
    card.className = 'product-admin-card';

    const preview = document.createElement('div');
    preview.className = 'product-admin-card-preview';
    const image = document.createElement('img');
    image.src = product.imageUrl || '';
    image.alt = product.name || 'Mahsulot';
    preview.appendChild(image);

    const details = document.createElement('div');
    details.className = 'product-admin-card-details';
    const heading = document.createElement('div');
    heading.className = 'product-admin-card-heading';
    const title = document.createElement('h4');
    title.textContent = product.name || 'Mahsulot';
    const state = document.createElement('span');
    state.className = `product-state${product.active === false ? ' is-inactive' : ''}`;
    state.textContent = product.active === false ? 'Yashirilgan' : 'Faol';
    heading.append(title, state);

    const price = document.createElement('p');
    price.textContent = `${new Intl.NumberFormat('uz-UZ').format(Number(product.price) || 0)} so‘m / ${product.unit || 'dona'}`;
    const meta = document.createElement('p');
    meta.className = 'product-admin-card-meta';
    meta.textContent = `ID: ${product.id} · Raqam: ${product.displayId || '—'} · Kategoriya: ${product.category || '—'}${product.badge ? ` · Yorliq: ${product.badge}` : ''}`;
    details.append(heading, price, meta);

    const actions = document.createElement('div');
    actions.className = 'product-card-actions';
    const editButton = document.createElement('button');
    editButton.type = 'button';
    editButton.className = 'product-edit-button';
    editButton.innerHTML = '<i class="fa-solid fa-pen" aria-hidden="true"></i> Tahrirlash';
    editButton.addEventListener('click', function () {
        fillProductEditor(product);
    });
    const deleteButton = document.createElement('button');
    deleteButton.type = 'button';
    deleteButton.className = 'product-delete-button';
    deleteButton.innerHTML = '<i class="fa-solid fa-trash" aria-hidden="true"></i> O‘chirish';
    deleteButton.addEventListener('click', async function () {
        if (!window.confirm(`"${product.name}" mahsulotini o‘chirmoqchimisiz?`)) return;
        const endpoint = getAdminLocalBackendUrl(`/api/products/${encodeURIComponent(product.id)}`);
        if (!endpoint) {
            setProductStatus('Mahsulotni o‘chirish uchun lokal backendni ishga tushiring.', true);
            return;
        }
        deleteButton.disabled = true;
        setProductStatus('Mahsulot o‘chirilmoqda...', false);
        try {
            const response = await fetch(endpoint, {
                method: 'DELETE',
                headers: await getAdminApiHeaders()
            });
            const result = await response.json();
            if (!response.ok || !result.success) {
                throw new Error(result.message || 'Mahsulot o‘chirilmadi.');
            }
            setProductStatus('Mahsulot o‘chirildi.', false);
            if (productEditingId === product.id) resetProductEditor();
            await loadAdminProducts();
        } catch (error) {
            console.error('Mahsulot o‘chirilmadi:', error);
            setProductStatus(error.message || 'Mahsulot o‘chirilmadi.', true);
            deleteButton.disabled = false;
        }
    });
    actions.append(editButton, deleteButton);
    card.append(preview, details, actions);
    return card;
}

function renderAdminProducts() {
    const list = document.querySelector('#product-admin-list');
    const status = document.querySelector('#product-list-status');
    const searchInput = document.querySelector('#product-admin-search');
    const query = searchInput.value.trim().toLocaleLowerCase('uz');
    const filteredProducts = adminProducts.filter(function (product) {
        const searchableText = [
            product.id,
            product.displayId,
            product.name,
            product.category,
            product.unit
        ].map(function (value) {
            return String(value || '').toLocaleLowerCase('uz');
        }).join(' ');
        return searchableText.includes(query);
    });

    list.replaceChildren();
    status.textContent = query
        ? `${filteredProducts.length} ta natija · jami ${adminProducts.length} ta`
        : `${adminProducts.length} ta mahsulot`;
    if (filteredProducts.length === 0) {
        const empty = document.createElement('p');
        empty.className = 'product-admin-empty';
        empty.textContent = query
            ? 'Qidiruv bo‘yicha mahsulot topilmadi.'
            : 'Hozircha mahsulotlar yo‘q.';
        list.appendChild(empty);
        return;
    }
    filteredProducts.forEach(function (product) {
        list.appendChild(createProductAdminCard(product));
    });
}

document.querySelector('#product-admin-search').addEventListener('input', renderAdminProducts);

async function loadAdminProducts() {
    const endpoint = getAdminLocalBackendUrl('/api/products?includeInactive=true');
    if (!endpoint) {
        document.querySelector('#product-list-status').textContent = 'Lokal backend uchun mahsulotlar yuklanmadi.';
        return;
    }

    try {
        const response = await fetch(endpoint);
        const result = await response.json();
        if (!response.ok || !Array.isArray(result.products)) {
            throw new Error(result.message || 'Mahsulotlar yuklanmadi.');
        }
        adminProducts = result.products;
        renderAdminProducts();
        if (!productEditingId && !document.querySelector('#product-editor-form').elements.name.value) {
            resetProductEditor();
        }
    } catch (error) {
        console.error('Mahsulotlar yuklanmadi:', error);
        document.querySelector('#product-list-status').textContent = 'Mahsulotlar yuklanmadi.';
        setProductStatus('Lokal backend ishga tushganini tekshiring.', true);
    }
}

let adminCategories = ['Umumiy', 'Santexnika'];
let adminCategoryImages = {};
let adminUnits = ['dona', 'kg', 'metr'];

function ensureProductCategoryOption(category) {
    const select = document.querySelector('#product-editor-form').elements.category;
    if (!category) return;
    if (!Array.from(select.options).some(option => option.value === category)) {
        select.add(new Option(category, category));
    }
}

function updateProductCategorySelect() {
    const select = document.querySelector('#product-editor-form').elements.category;
    const selectedCategory = select.value;
    select.replaceChildren(...adminCategories.map(category =>
        new Option(category, category)
    ));
    if (selectedCategory && adminCategories.includes(selectedCategory)) {
        select.value = selectedCategory;
    }
    if (!select.value && adminCategories.length) {
        select.value = adminCategories.includes('Umumiy')
            ? 'Umumiy'
            : adminCategories[0];
    }
}

function ensureProductUnitOption(unit) {
    const select = document.querySelector('#product-editor-form').elements.unit;
    if (!unit) return;
    if (!Array.from(select.options).some(option => option.value === unit)) {
        select.add(new Option(unit, unit));
    }
}

function updateProductUnitSelect() {
    const select = document.querySelector('#product-editor-form').elements.unit;
    const selectedUnit = select.value;
    select.replaceChildren(new Option('Tanlang', ''));
    adminUnits.forEach(unit => select.add(new Option(unit, unit)));
    if (selectedUnit && adminUnits.includes(selectedUnit)) {
        select.value = selectedUnit;
    }
}

function renderAdminCategories() {
    const list = document.querySelector('#product-category-list');
    list.replaceChildren();
    if (!adminCategories.length) {
        const empty = document.createElement('p');
        empty.className = 'product-category-empty';
        empty.textContent = 'Kategoriya yo‘q.';
        list.appendChild(empty);
        return;
    }
    adminCategories.forEach(function (category) {
        const chip = document.createElement('span');
        chip.className = 'product-category-chip product-category-image-chip';
        const imageUrl = adminCategoryImages[category];
        if (imageUrl) {
            const image = document.createElement('img');
            image.src = imageUrl;
            image.alt = '';
            image.loading = 'lazy';
            chip.appendChild(image);
        } else {
            const placeholder = document.createElement('span');
            placeholder.className = 'product-category-image-placeholder';
            placeholder.innerHTML = '<i class="fa-solid fa-image" aria-hidden="true"></i>';
            chip.appendChild(placeholder);
        }
        const name = document.createElement('strong');
        name.textContent = category;
        const uploadLabel = document.createElement('label');
        uploadLabel.className = 'product-category-image-upload';
        uploadLabel.title = imageUrl ? 'Kategoriya rasmini almashtirish' : 'Kategoriya rasmi yuklash';
        const fileInput = document.createElement('input');
        fileInput.type = 'file';
        fileInput.accept = '.jpg,.jpeg,.png,.webp,.gif,image/jpeg,image/png,image/webp,image/gif';
        fileInput.setAttribute('aria-label', `${category} uchun rasm yuklash`);
        const uploadText = document.createElement('span');
        uploadText.innerHTML = imageUrl
            ? '<i class="fa-solid fa-rotate" aria-hidden="true"></i> Almashtirish'
            : '<i class="fa-solid fa-arrow-up-from-bracket" aria-hidden="true"></i> Rasm';
        uploadLabel.append(fileInput, uploadText);
        fileInput.addEventListener('change', async function () {
            const file = fileInput.files[0];
            if (!file) return;
            const status = document.querySelector('#product-category-status');
            status.textContent = `${category} rasmi yuklanmoqda...`;
            try {
                const uploadedImageUrl = await uploadAdminImage(file, 'products');
                const endpoint = getAdminLocalBackendUrl(
                    `/api/categories/${encodeURIComponent(category)}/image`
                );
                const response = await fetch(endpoint, {
                    method: 'PUT',
                    headers: await getAdminApiHeaders({ 'Content-Type': 'application/json' }),
                    body: JSON.stringify({ imageUrl: uploadedImageUrl })
                });
                const result = await response.json();
                if (!response.ok || !result.success || !result.categoryImages) {
                    throw new Error(result.message || 'Kategoriya rasmi saqlanmadi.');
                }
                adminCategoryImages = result.categoryImages;
                renderAdminCategories();
                status.textContent = `${category} rasmi saqlandi.`;
            } catch (error) {
                console.error('Kategoriya rasmi yuklanmadi:', error);
                status.textContent = error.message || 'Kategoriya rasmi yuklanmadi.';
                fileInput.value = '';
            }
        });
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.textContent = '×';
        remove.setAttribute('aria-label', `${category} kategoriyasini o‘chirish`);
        remove.addEventListener('click', function () {
            deleteAdminCategory(category);
        });
        chip.append(name, uploadLabel, remove);
        list.appendChild(chip);
    });
}

let adminCatalogMenu = {};

async function loadCatalogMenu() {
    const endpoint = getAdminLocalBackendUrl('/api/catalog-menu');
    if (!endpoint) return;
    try {
        const response = await fetch(endpoint);
        const result = await response.json();
        if (!response.ok || !result.success) throw new Error(result.message || 'Katalog menyusi yuklanmadi.');
        adminCatalogMenu = result.catalogMenu || {};
        renderCatalogMenu();
    } catch (error) {
        document.querySelector('#catalog-menu-status').textContent =
            error.message || 'Katalog menyusi yuklanmadi.';
    }
}

async function saveCatalogMenu(statusText) {
    const endpoint = getAdminLocalBackendUrl('/api/catalog-menu');
    if (!endpoint) return;
    const status = document.querySelector('#catalog-menu-status');
    try {
        const response = await fetch(endpoint, {
            method: 'PUT',
            headers: await getAdminApiHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify({ catalogMenu: adminCatalogMenu })
        });
        const result = await response.json();
        if (!response.ok || !result.success) throw new Error(result.message || 'Katalog menyusi saqlanmadi.');
        adminCatalogMenu = result.catalogMenu || {};
        renderCatalogMenu();
        status.textContent = statusText;
    } catch (error) {
        status.textContent = error.message || 'Katalog menyusi saqlanmadi.';
    }
}

function renderCatalogMenu() {
    const list = document.querySelector('#catalog-menu-list');
    list.replaceChildren();

    adminCategories.forEach((category) => {
        const card = document.createElement('article');
        card.className = 'catalog-menu-card';

        const heading = document.createElement('div');
        heading.className = 'catalog-menu-card-heading';
        const title = document.createElement('strong');
        title.textContent = category;
        heading.appendChild(title);
        card.appendChild(heading);

        const groups = Array.isArray(adminCatalogMenu[category]?.groups)
            ? adminCatalogMenu[category].groups
            : [];

        groups.forEach((group, groupIndex) => {
            const row = document.createElement('div');
            row.className = 'catalog-menu-group-row';
            const text = document.createElement('div');
            const groupTitle = document.createElement('strong');
            groupTitle.textContent = group.title;
            const items = document.createElement('span');
            items.textContent = (group.items || []).join(', ');
            text.append(groupTitle, items);

            const remove = document.createElement('button');
            remove.type = 'button';
            remove.textContent = '×';
            remove.setAttribute('aria-label', `${group.title} bo‘limini o‘chirish`);
            remove.addEventListener('click', () => {
                groups.splice(groupIndex, 1);
                adminCatalogMenu[category] = { groups };
                saveCatalogMenu(`${category} bo‘limi o‘chirildi.`);
            });
            row.append(text, remove);
            card.appendChild(row);
        });

        const form = document.createElement('form');
        form.className = 'catalog-menu-add-form';
        form.innerHTML = `
            <input name="title" maxlength="100" placeholder="Bo‘lim nomi" required>
            <input name="items" placeholder="Havolalar: birinchi, ikkinchi" required>
            <button type="submit">Qo‘shish</button>
        `;
        form.addEventListener('submit', (event) => {
            event.preventDefault();
            const formData = new FormData(form);
            const titleValue = String(formData.get('title') || '').trim();
            const items = String(formData.get('items') || '')
                .split(',')
                .map((item) => item.trim())
                .filter(Boolean);
            if (!titleValue || !items.length) return;
            groups.push({ title: titleValue, items });
            adminCatalogMenu[category] = { groups };
            saveCatalogMenu(`${category} menyusi saqlandi.`);
        });
        card.appendChild(form);
        list.appendChild(card);
    });
}

async function loadAdminCategories() {
    const endpoint = getAdminLocalBackendUrl('/api/categories');
    if (!endpoint) return;
    try {
        const response = await fetch(endpoint);
        const result = await response.json();
        if (!response.ok || !result.success || !Array.isArray(result.categories)) {
            throw new Error(result.message || 'Kategoriyalar yuklanmadi.');
        }
        adminCategories = result.categories;
        adminCategoryImages = result.categoryImages || {};
        updateProductCategorySelect();
        renderAdminCategories();
        renderCatalogMenu();
    } catch (error) {
        console.error('Kategoriyalar yuklanmadi:', error);
        document.querySelector('#product-category-status').textContent =
            error.message || 'Kategoriyalar yuklanmadi.';
    }
}

async function deleteAdminCategory(category) {
    if (!window.confirm(`"${category}" kategoriyasini o‘chirasizmi?`)) return;
    const endpoint = getAdminLocalBackendUrl(
        `/api/categories/${encodeURIComponent(category)}`
    );
    if (!endpoint) return;
    try {
        const response = await fetch(endpoint, {
            method: 'DELETE',
            headers: await getAdminApiHeaders()
        });
        const result = await response.json();
        if (!response.ok || !result.success) {
            throw new Error(result.message || 'Kategoriya o‘chirilmadi.');
        }
        adminCategories = result.categories;
        adminCategoryImages = result.categoryImages || {};
        updateProductCategorySelect();
        renderAdminCategories();
        renderCatalogMenu();
        document.querySelector('#product-category-status').textContent =
            'Kategoriya o‘chirildi.';
    } catch (error) {
        document.querySelector('#product-category-status').textContent =
            error.message || 'Kategoriya o‘chirilmadi.';
    }
}

document.querySelector('#product-category-form').addEventListener('submit', async function (event) {
    event.preventDefault();
    const form = event.currentTarget;
    const input = form.elements.category;
    const name = input.value.trim();
    if (!name) return;
    const status = document.querySelector('#product-category-status');
    const endpoint = getAdminLocalBackendUrl('/api/categories');
    if (!endpoint) {
        status.textContent = 'Kategoriya qo‘shish uchun lokal backendni ishga tushiring.';
        return;
    }
    try {
        const response = await fetch(endpoint, {
            method: 'POST',
            headers: await getAdminApiHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify({ name })
        });
        const result = await response.json();
        if (!response.ok || !result.success) {
            throw new Error(result.message || 'Kategoriya qo‘shilmadi.');
        }
        adminCategories = result.categories;
        updateProductCategorySelect();
        renderAdminCategories();
        renderCatalogMenu();
        input.value = '';
        status.textContent = 'Kategoriya qo‘shildi.';
    } catch (error) {
        status.textContent = error.message || 'Kategoriya qo‘shilmadi.';
    }
});

function renderAdminUnits() {
    const list = document.querySelector('#product-unit-list');
    list.replaceChildren();
    if (!adminUnits.length) {
        const empty = document.createElement('p');
        empty.className = 'product-category-empty';
        empty.textContent = 'O‘lchov birligi yo‘q.';
        list.appendChild(empty);
        return;
    }
    adminUnits.forEach(function (unit) {
        const chip = document.createElement('span');
        chip.className = 'product-category-chip';
        const name = document.createElement('strong');
        name.textContent = unit;
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.textContent = '×';
        remove.setAttribute('aria-label', `${unit} o‘lchov birligini o‘chirish`);
        remove.addEventListener('click', function () {
            deleteAdminUnit(unit);
        });
        chip.append(name, remove);
        list.appendChild(chip);
    });
}

async function loadAdminUnits() {
    const endpoint = getAdminLocalBackendUrl('/api/units');
    if (!endpoint) return;
    try {
        const response = await fetch(endpoint);
        const result = await response.json();
        if (!response.ok || !result.success || !Array.isArray(result.units)) {
            throw new Error(result.message || 'O‘lchov birliklari yuklanmadi.');
        }
        adminUnits = result.units;
        updateProductUnitSelect();
        renderAdminUnits();
    } catch (error) {
        console.error('O‘lchov birliklari yuklanmadi:', error);
        document.querySelector('#product-unit-status').textContent =
            error.message || 'O‘lchov birliklari yuklanmadi.';
    }
}

async function deleteAdminUnit(unit) {
    if (!window.confirm(`"${unit}" o‘lchov birligini o‘chirasizmi?`)) return;
    const endpoint = getAdminLocalBackendUrl(`/api/units/${encodeURIComponent(unit)}`);
    if (!endpoint) return;
    try {
        const response = await fetch(endpoint, {
            method: 'DELETE',
            headers: await getAdminApiHeaders()
        });
        const result = await response.json();
        if (!response.ok || !result.success) {
            throw new Error(result.message || 'O‘lchov birligi o‘chirilmadi.');
        }
        adminUnits = result.units;
        updateProductUnitSelect();
        renderAdminUnits();
        document.querySelector('#product-unit-status').textContent =
            'O‘lchov birligi o‘chirildi.';
    } catch (error) {
        document.querySelector('#product-unit-status').textContent =
            error.message || 'O‘lchov birligi o‘chirilmadi.';
    }
}

document.querySelector('#product-unit-form').addEventListener('submit', async function (event) {
    event.preventDefault();
    const form = event.currentTarget;
    const input = form.elements.unit;
    const name = input.value.trim();
    if (!name) return;
    const status = document.querySelector('#product-unit-status');
    const endpoint = getAdminLocalBackendUrl('/api/units');
    if (!endpoint) {
        status.textContent = 'O‘lchov birligini qo‘shish uchun lokal backendni ishga tushiring.';
        return;
    }
    try {
        const response = await fetch(endpoint, {
            method: 'POST',
            headers: await getAdminApiHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify({ name })
        });
        const result = await response.json();
        if (!response.ok || !result.success) {
            throw new Error(result.message || 'O‘lchov birligi qo‘shilmadi.');
        }
        adminUnits = result.units;
        updateProductUnitSelect();
        renderAdminUnits();
        input.value = '';
        status.textContent = 'O‘lchov birligi qo‘shildi.';
    } catch (error) {
        status.textContent = error.message || 'O‘lchov birligi qo‘shilmadi.';
    }
});

function formatProductRequestDate(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    return new Intl.DateTimeFormat('uz-UZ', {
        dateStyle: 'medium',
        timeStyle: 'short'
    }).format(date);
}

function getProductRequestStatusLabel(status) {
    if (status === 'accepted') return 'Qabul qilindi';
    if (status === 'rejected') return 'Rad etildi';
    return 'Kutilmoqda';
}

function renderProductRequests() {
    productRequestList.replaceChildren();
    const visibleRequests = productRequestFilter === 'all'
        ? productRequests
        : productRequests.filter(request => request.status === productRequestFilter);
    productRequestListStatus.textContent = `${visibleRequests.length} ta so‘rov`;

    if (!visibleRequests.length) {
        const empty = document.createElement('p');
        empty.className = 'product-request-empty';
        empty.textContent = productRequestFilter === 'all'
            ? 'Hozircha mahsulot qo‘shish so‘rovlari yo‘q.'
            : 'Bu holatda so‘rov topilmadi.';
        productRequestList.appendChild(empty);
        return;
    }

    visibleRequests.forEach(function (request) {
        const card = document.createElement('article');
        card.className = 'product-request-card';

        const preview = document.createElement('div');
        preview.className = 'product-request-preview';
        const image = document.createElement('img');
        image.src = getAdminLocalBackendUrl(request.imageUrl) || request.imageUrl || '';
        image.alt = `${request.name || 'Mahsulot'} rasmi`;
        image.loading = 'lazy';
        image.addEventListener('error', function () {
            preview.textContent = 'Rasm topilmadi';
        }, { once: true });
        preview.appendChild(image);

        const details = document.createElement('div');
        details.className = 'product-request-details';
        const heading = document.createElement('div');
        heading.className = 'product-request-heading';
        const title = document.createElement('h3');
        title.textContent = request.name || 'Nomsiz mahsulot';
        const badge = document.createElement('span');
        badge.className = `product-request-state is-${request.status || 'pending'}`;
        badge.textContent = getProductRequestStatusLabel(request.status);
        heading.append(title, badge);

        const lines = [
            `Kodi: ${request.code || '—'}`,
            `Birligi: ${request.unit || '—'} · Kategoriya: ${request.category || '—'}`,
            `Sotuv narxi: ${new Intl.NumberFormat('uz-UZ').format(Number(request.price) || 0)} so‘m`,
            `Xodim: ${request.employeeName || 'Telegram xodimi'}`,
            `Yuborilgan: ${formatProductRequestDate(request.createdAt)}`
        ];
        const info = document.createElement('div');
        info.className = 'product-request-info';
        let editFields = null;
        if (request.status === 'pending') {
            editFields = document.createElement('div');
            editFields.className = 'product-request-edit-fields';
            const fieldDefinitions = [
                ['code', 'Mahsulot kodi', request.code || '', 'text'],
                ['name', 'Mahsulot nomi', request.name || '', 'text'],
                ['category', 'Kategoriya', request.category || '', 'text'],
                ['unit', 'O‘lchov birligi', request.unit || '', 'text'],
                ['price', 'Sotuv narxi', String(request.price || ''), 'number']
            ];
            fieldDefinitions.forEach(function ([fieldName, labelText, value, inputType]) {
                const label = document.createElement('label');
                label.textContent = labelText;
                const input = document.createElement('input');
                input.type = inputType;
                input.name = fieldName;
                input.value = value;
                input.required = true;
                input.maxLength = fieldName === 'code' ? 100 : fieldName === 'name' ? 150 : fieldName === 'category' ? 100 : fieldName === 'unit' ? 30 : 0;
                if (inputType === 'number') {
                    input.min = '1';
                    input.step = '1';
                }
                label.appendChild(input);
                editFields.appendChild(label);
            });
            const imageLabel = document.createElement('label');
            imageLabel.className = 'product-request-image-editor';
            imageLabel.textContent = 'Mahsulot rasmi';
            const imageInput = document.createElement('input');
            imageInput.type = 'file';
            imageInput.name = 'imageFile';
            imageInput.accept = '.jpg,.jpeg,.png,.webp,.gif,image/jpeg,image/png,image/webp,image/gif';
            imageInput.setAttribute('aria-label', 'To‘g‘ri mahsulot rasmini tanlash');
            imageLabel.appendChild(imageInput);
            editFields.appendChild(imageLabel);
            const requester = document.createElement('p');
            requester.className = 'product-request-requester';
            requester.textContent = `Xodim: ${request.employeeName || 'Telegram xodimi'} · Yuborilgan: ${formatProductRequestDate(request.createdAt)}`;
            editFields.appendChild(requester);
        } else {
            lines.forEach(function (line) {
                const paragraph = document.createElement('p');
                paragraph.textContent = line;
                info.appendChild(paragraph);
            });
        }
        details.append(heading, editFields || info);

        card.append(preview, details);
        if (request.status === 'pending') {
            const actions = document.createElement('div');
            actions.className = 'product-request-actions';
            const approveButton = document.createElement('button');
            approveButton.type = 'button';
            approveButton.className = 'product-request-approve';
            approveButton.textContent = 'Qabul qilish';
            approveButton.addEventListener('click', function () {
                const edited = {};
                let invalid = false;
                editFields.querySelectorAll('input').forEach(function (input) {
                    if (input.type === 'file') return;
                    const value = input.value.trim();
                    if (!value) invalid = true;
                    edited[input.name] = input.name === 'price' ? Number(value) : value;
                });
                if (invalid) {
                    productRequestListStatus.textContent = 'Tahrirlangan mahsulot maydonlari to‘liq emas.';
                    return;
                }
                const imageInput = editFields.querySelector('input[name="imageFile"]');
                reviewProductRequest(request, 'approve', card, '', edited, imageInput?.files?.[0] || null);
            });

            const rejectToggle = document.createElement('button');
            rejectToggle.type = 'button';
            rejectToggle.className = 'product-request-reject';
            rejectToggle.textContent = 'Rad etish';

            const rejectEditor = document.createElement('div');
            rejectEditor.className = 'product-request-reject-editor';
            rejectEditor.hidden = true;
            const reason = document.createElement('textarea');
            reason.maxLength = 500;
            reason.required = true;
            reason.placeholder = 'Rad etish sababini yozing...';
            reason.setAttribute('aria-label', 'Rad etish sababi');
            const rejectConfirm = document.createElement('button');
            rejectConfirm.type = 'button';
            rejectConfirm.className = 'product-request-reject';
            rejectConfirm.textContent = 'Sabab bilan rad etish';
            rejectConfirm.addEventListener('click', function () {
                reviewProductRequest(request, 'reject', card, reason.value);
            });
            rejectToggle.addEventListener('click', function () {
                rejectEditor.hidden = !rejectEditor.hidden;
                if (!rejectEditor.hidden) reason.focus();
            });
            rejectEditor.append(reason, rejectConfirm);
            actions.append(approveButton, rejectToggle, rejectEditor);
            card.appendChild(actions);
        } else if (request.status === 'rejected' && request.rejectionReason) {
            const rejection = document.createElement('p');
            rejection.className = 'product-request-reason';
            rejection.textContent = `Rad etish sababi: ${request.rejectionReason}`;
            card.appendChild(rejection);
        }
        productRequestList.appendChild(card);
    });
}

async function loadProductRequests() {
    const endpoint = getAdminLocalBackendUrl('/api/admin/product-requests');
    if (!endpoint) {
        productRequestListStatus.textContent = 'So‘rovlar hozircha lokal backend orqali ishlaydi.';
        return;
    }

    try {
        const headers = {};
        if (activeAdminUser) {
            headers.Authorization = `Bearer ${await activeAdminUser.getIdToken()}`;
        }
        const response = await fetch(endpoint, {
            headers
        });
        const result = await response.json();
        if (!response.ok || !result.success || !Array.isArray(result.requests)) {
            throw new Error(result.message || 'Mahsulot so‘rovlari yuklanmadi.');
        }
        productRequests = result.requests;
        renderProductRequests();
    } catch (error) {
        console.error('Mahsulot so‘rovlari yuklanmadi:', error);
        productRequestListStatus.textContent = error.message || 'Mahsulot so‘rovlari yuklanmadi.';
    }
}

async function reviewProductRequest(request, action, card, reason = '', edited = null, imageFile = null) {
    const endpoint = getAdminLocalBackendUrl(
        `/api/admin/product-requests/${encodeURIComponent(request.id)}/${action}`
    );
    if (!endpoint) {
        productRequestListStatus.textContent = 'So‘rovni boshqarish uchun lokal backend kerak.';
        return;
    }
    if (action === 'reject' && !reason.trim()) {
        productRequestListStatus.textContent = 'Rad etish sababini kiriting.';
        return;
    }
    if (!activeAdminUser && !getAdminLocalBackendUrl('/api/admin/product-requests')) {
        productRequestListStatus.textContent = 'Amal bajarish uchun admin hisobiga kiring.';
        return;
    }

    card.querySelectorAll('button, textarea').forEach(element => {
        element.disabled = true;
    });
    productRequestListStatus.textContent = action === 'approve'
        ? 'So‘rov qabul qilinmoqda...'
        : 'So‘rov rad etilmoqda...';
    try {
        const headers = { 'Content-Type': 'application/json' };
        if (activeAdminUser) {
            headers.Authorization = `Bearer ${await activeAdminUser.getIdToken()}`;
        }
        if (action === 'approve' && imageFile) {
            productRequestListStatus.textContent = 'To‘g‘ri rasm yuklanmoqda...';
            const uploadedImageUrl = await uploadAdminImage(imageFile, 'products');
            edited.imageUrl = uploadedImageUrl;
        }
        const body = action === 'reject'
            ? { reason: reason.trim() }
            : edited
                ? { edited }
                : {};
        const response = await fetch(endpoint, {
            method: 'POST',
            headers,
            body: JSON.stringify(body)
        });
        const result = await response.json();
        if (!response.ok || !result.success) {
            throw new Error(result.message || 'So‘rov holatini o‘zgartirib bo‘lmadi.');
        }
        await loadProductRequests();
        productRequestListStatus.textContent = result.notificationSent
            ? 'So‘rov saqlandi, xodimga Telegram xabari yuborildi.'
            : 'So‘rov saqlandi, lekin xodimga Telegram xabari yuborilmadi.';
    } catch (error) {
        console.error('Mahsulot so‘rovi ko‘rib chiqilmadi:', error);
        productRequestListStatus.textContent = error.message || 'So‘rov ko‘rib chiqilmadi.';
        card.querySelectorAll('button, textarea').forEach(element => {
            element.disabled = false;
        });
    }
}

productRequestFilters.forEach(function (button) {
    button.addEventListener('click', function () {
        productRequestFilter = button.dataset.productRequestFilter;
        productRequestFilters.forEach(filterButton => {
            filterButton.setAttribute('aria-pressed', String(filterButton === button));
        });
        renderProductRequests();
    });
});

const warehouseBranches = {
    '1-filial': '1-filial · Yangi hayot',
    '2-filial': '2-filial · Samarqand sabxoz',
    '3-filial': '3-filial · Gaiston',
    '4-filial': '4-filial · Yuksalish',
    '5-filial': '5-filial · Axsikent'
};
const warehouseStatuses = {
    available: 'Mavjud',
    low: 'Kam qolgan',
    out: 'Qolmagan',
    frozen: 'Muzlatilgan'
};

function setWarehouseEditorStatus(message, isError) {
    const status = document.querySelector('#warehouse-editor-status');
    status.textContent = message;
    status.classList.toggle('is-error', Boolean(isError));
}

function resetWarehouseEditor() {
    const form = document.querySelector('#warehouse-editor-form');
    form.reset();
    warehouseEditingId = null;
    document.querySelector('#warehouse-editor-title').textContent = 'Omborga mahsulot qo‘shish';
    document.querySelector('#warehouse-save-button').textContent = 'Qo‘shish';
    document.querySelector('#warehouse-cancel-button').hidden = true;
}

function fillWarehouseEditor(item) {
    const form = document.querySelector('#warehouse-editor-form');
    warehouseEditingId = item.id;
    form.elements.name.value = item.name || '';
    form.elements.branch.value = item.branch || '1-filial';
    form.elements.price.value = String(item.price ?? '');
    form.elements.status.value = item.status || 'available';
    form.elements.imageUrl.value = item.imageUrl || '';
    form.elements.imageFile.value = '';
    document.querySelector('#warehouse-editor-title').textContent = 'Ombor mahsulotini tahrirlash';
    document.querySelector('#warehouse-save-button').textContent = 'Saqlash';
    document.querySelector('#warehouse-cancel-button').hidden = false;
    form.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function createWarehouseCard(item) {
    const card = document.createElement('article');
    card.className = 'warehouse-card';

    const preview = document.createElement('div');
    preview.className = 'warehouse-card-preview';
    const image = document.createElement('img');
    image.src = item.imageUrl;
    image.alt = item.name;
    image.loading = 'lazy';
    image.addEventListener('error', function () {
        image.hidden = true;
    }, { once: true });
    preview.appendChild(image);

    const details = document.createElement('div');
    details.className = 'warehouse-card-details';
    const heading = document.createElement('div');
    heading.className = 'warehouse-card-heading';
    const title = document.createElement('h4');
    title.textContent = item.name;
    const state = document.createElement('span');
    state.className = `warehouse-state${item.status === 'low' ? ' is-low' : item.status === 'out' ? ' is-out' : item.status === 'frozen' ? ' is-frozen' : ''}`;
    state.textContent = warehouseStatuses[item.status] || 'Mavjud';
    heading.append(title, state);

    const price = document.createElement('p');
    price.textContent = `${new Intl.NumberFormat('uz-UZ').format(Number(item.price) || 0)} so‘m`;
    const branch = document.createElement('p');
    branch.textContent = warehouseBranches[item.branch] || item.branch || 'Filial ko‘rsatilmagan';
    details.append(heading, price, branch);

    const actions = document.createElement('div');
    actions.className = 'product-card-actions';
    const editButton = document.createElement('button');
    editButton.type = 'button';
    editButton.className = 'product-edit-button';
    editButton.innerHTML = '<i class="fa-solid fa-pen" aria-hidden="true"></i> Tahrirlash';
    editButton.addEventListener('click', function () {
        fillWarehouseEditor(item);
    });

    const deleteButton = document.createElement('button');
    deleteButton.type = 'button';
    deleteButton.className = 'product-delete-button';
    deleteButton.innerHTML = '<i class="fa-solid fa-trash" aria-hidden="true"></i> O‘chirish';
    deleteButton.addEventListener('click', async function () {
        if (!window.confirm(`"${item.name}" mahsulotini ombordan o‘chirmoqchimisiz?`)) return;
        deleteButton.disabled = true;
        setWarehouseEditorStatus('Ombor mahsuloti o‘chirilmoqda...', false);
        try {
            const endpoint = getAdminLocalBackendUrl(`/api/warehouse/${encodeURIComponent(item.id)}`);
            if (endpoint) {
                const response = await fetch(endpoint, { method: 'DELETE' });
                const result = await response.json();
                if (!response.ok || !result.success) {
                    throw new Error(result.message || 'Ombor mahsuloti o‘chirilmadi.');
                }
            } else {
                await deleteDoc(doc(db, 'warehouseItems', item.id));
            }
            setWarehouseEditorStatus('Ombor mahsuloti o‘chirildi.', false);
            if (warehouseEditingId === item.id) resetWarehouseEditor();
            await loadWarehouseItems();
        } catch (error) {
            console.error('Ombor mahsuloti o‘chirilmadi:', error);
            setWarehouseEditorStatus('Ombor mahsulotini o‘chirib bo‘lmadi. Ruxsatlarni tekshiring.', true);
            deleteButton.disabled = false;
        }
    });
    actions.append(editButton, deleteButton);
    card.append(preview, details, actions);
    return card;
}

function renderWarehouseItems() {
    const list = document.querySelector('#warehouse-list');
    const searchTerm = document.querySelector('#warehouse-search').value.trim().toLocaleLowerCase('uz');
    const branchFilter = document.querySelector('#warehouse-branch-filter').value;
    const statusFilter = document.querySelector('#warehouse-status-filter').value;
    const filteredItems = warehouseItems.filter(function (item) {
        return item.name.toLocaleLowerCase('uz').includes(searchTerm) &&
            (!branchFilter || item.branch === branchFilter) &&
            (!statusFilter || item.status === statusFilter);
    });

    list.replaceChildren();
    document.querySelector('#warehouse-list-status').textContent =
        `${filteredItems.length} ta mahsulot · jami ${warehouseItems.length} ta`;
    if (filteredItems.length === 0) {
        const empty = document.createElement('p');
        empty.className = 'warehouse-empty';
        empty.textContent = warehouseItems.length === 0
            ? 'Hozircha omborga mahsulot qo‘shilmagan.'
            : 'Tanlangan qidiruv yoki filtrlarga mos mahsulot topilmadi.';
        list.appendChild(empty);
        return;
    }

    filteredItems.forEach(function (item) {
        list.appendChild(createWarehouseCard(item));
    });
}

async function loadWarehouseItems() {
    const listStatus = document.querySelector('#warehouse-list-status');
    listStatus.textContent = 'Mahsulotlar yuklanmoqda...';
    try {
        const endpoint = getAdminLocalBackendUrl('/api/warehouse');
        if (endpoint) {
            const response = await fetch(endpoint);
            const result = await response.json();
            if (!response.ok || !result.success || !Array.isArray(result.items)) {
                throw new Error(result.message || 'Ombor mahsulotlari yuklanmadi.');
            }
            warehouseItems = result.items;
        } else {
            const snapshot = await getDocs(collection(db, 'warehouseItems'));
            warehouseItems = snapshot.docs.map(function (item) {
                return { id: item.id, ...item.data() };
            });
        }
        warehouseItems.sort(function (left, right) {
            return left.name.localeCompare(right.name, 'uz');
        });
        renderWarehouseItems();
    } catch (error) {
        console.error('Ombor mahsulotlari yuklanmadi:', error);
        listStatus.textContent = 'Ombor mahsulotlarini yuklab bo‘lmadi.';
        setWarehouseEditorStatus('Ombor ma’lumotlarini yuklab bo‘lmadi. Ruxsatlarni tekshiring.', true);
    }
}

document.querySelector('#warehouse-editor-form').addEventListener('submit', async function (event) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const item = {
        name: String(formData.get('name') || '').trim(),
        branch: String(formData.get('branch') || ''),
        price: Number(formData.get('price')),
        status: String(formData.get('status') || ''),
        imageUrl: String(formData.get('imageUrl') || '').trim()
    };
    const imageFile = form.elements.imageFile.files[0];

    if (!item.name || !Object.hasOwn(warehouseBranches, item.branch) ||
        !Number.isFinite(item.price) || item.price < 0 ||
        !Object.hasOwn(warehouseStatuses, item.status) || (!item.imageUrl && !imageFile)) {
        setWarehouseEditorStatus('Ma’lumotlarni to‘ldiring va rasm URL manzili yoki faylini kiriting.', true);
        return;
    }

    const saveButton = document.querySelector('#warehouse-save-button');
    const cancelButton = document.querySelector('#warehouse-cancel-button');
    saveButton.disabled = true;
    cancelButton.disabled = true;
    setWarehouseEditorStatus(warehouseEditingId ? 'Ombor ma’lumoti saqlanmoqda...' : 'Mahsulot omborga qo‘shilmoqda...', false);
    try {
        if (imageFile) {
            setWarehouseEditorStatus('Rasm yuklanmoqda...', false);
            item.imageUrl = await uploadAdminImage(imageFile, 'warehouse');
            form.elements.imageUrl.value = item.imageUrl;
        }
        const endpoint = getAdminLocalBackendUrl(warehouseEditingId
            ? `/api/warehouse/${encodeURIComponent(warehouseEditingId)}`
            : '/api/warehouse');
        if (endpoint) {
            const response = await fetch(endpoint, {
                method: warehouseEditingId ? 'PUT' : 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(item)
            });
            const result = await response.json();
            if (!response.ok || !result.success) {
                throw new Error(result.message || 'Ombor ma’lumoti saqlanmadi.');
            }
            setWarehouseEditorStatus(warehouseEditingId ? 'Ombor ma’lumoti saqlandi.' : 'Mahsulot omborga qo‘shildi.', false);
        } else if (warehouseEditingId) {
            await updateDoc(doc(db, 'warehouseItems', warehouseEditingId), {
                ...item,
                updatedAt: serverTimestamp()
            });
            setWarehouseEditorStatus('Ombor ma’lumoti saqlandi.', false);
        } else {
            await addDoc(collection(db, 'warehouseItems'), {
                ...item,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp()
            });
            setWarehouseEditorStatus('Mahsulot omborga qo‘shildi.', false);
        }
        resetWarehouseEditor();
        await loadWarehouseItems();
    } catch (error) {
        console.error('Ombor ma’lumoti saqlanmadi:', error);
        setWarehouseEditorStatus('Ombor ma’lumotini saqlab bo‘lmadi. Ruxsatlarni tekshiring.', true);
    } finally {
        saveButton.disabled = false;
        cancelButton.disabled = false;
    }
});

document.querySelector('#warehouse-cancel-button').addEventListener('click', function () {
    resetWarehouseEditor();
    setWarehouseEditorStatus('', false);
});
document.querySelector('#warehouse-search').addEventListener('input', renderWarehouseItems);
document.querySelector('#warehouse-branch-filter').addEventListener('change', renderWarehouseItems);
document.querySelector('#warehouse-status-filter').addEventListener('change', renderWarehouseItems);

const spreadsheetImageFallback = './kerakli dokument/logo.png';
const spreadsheetImportBatchSize = 250;
const spreadsheetMaxRows = 10000;
const productImportColumns = {
    code: ['kod', 'code', 'sku', 'mahsulotid', 'productid'],
    name: ['nomi', 'mahsulotnomi', 'name', 'productname'],
    unit: ['olchov', 'olchovbirligi', 'birlik', 'unit', 'measure'],
    category: ['kategoriya', 'category'],
    price: ['sotuvnarxi', 'sotishnarxi', 'narxi', 'price', 'sellingprice'],
    image: ['rasmurl', 'rasmmanzili', 'imageurl'],
    status: ['holati', 'status']
};
const warehouseImportColumns = {
    name: productImportColumns.name,
    price: productImportColumns.price,
    image: productImportColumns.image,
    branch: ['filial', 'branch', 'dokon', 'store', 'branchname'],
    status: ['mavjudlik', 'omborholati', 'holati', 'status']
};

function normalizeSpreadsheetHeader(value) {
    return String(value ?? '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[ʻʼ‘’'`]/g, '')
        .replace(/[^a-z0-9]/g, '');
}

function hasSpreadsheetColumn(row, aliases) {
    const headers = new Set(Object.keys(row).map(normalizeSpreadsheetHeader));
    return aliases.some(function (alias) {
        return headers.has(normalizeSpreadsheetHeader(alias));
    });
}

function getSpreadsheetValue(row, aliases) {
    const values = new Map(Object.entries(row).map(function ([key, value]) {
        return [normalizeSpreadsheetHeader(key), value];
    }));
    for (const alias of aliases) {
        const key = normalizeSpreadsheetHeader(alias);
        if (values.has(key) && String(values.get(key) ?? '').trim()) return values.get(key);
    }
    return '';
}

function isBlankSpreadsheetRow(row) {
    return Object.values(row).every(function (value) {
        return String(value ?? '').trim() === '';
    });
}

async function readSpreadsheetFile(file) {
    if (!window.XLSX) {
        throw new Error('Excel kutubxonasi yuklanmadi. Internet aloqasini tekshirib sahifani qayta oching.');
    }
    if (file.size > 25 * 1024 * 1024) {
        throw new Error('Excel fayli hajmi 25 MB dan katta bo‘lmasligi kerak.');
    }
    const workbook = window.XLSX.read(await file.arrayBuffer(), { type: 'array' });
    const firstSheet = workbook.SheetNames[0];
    if (!firstSheet) throw new Error('Excel faylida varaq topilmadi.');
    const rows = window.XLSX.utils.sheet_to_json(workbook.Sheets[firstSheet], {
        defval: '',
        raw: true,
        blankrows: false
    });
    if (rows.length === 0) throw new Error('Excel varag‘ida import qilinadigan qator yo‘q.');
    if (rows.length > spreadsheetMaxRows) {
        throw new Error(`Excel faylida ${spreadsheetMaxRows} tadan ko‘p qator bor.`);
    }
    return rows;
}

function parseSpreadsheetPrice(value) {
    if (typeof value === 'number') return Number.isFinite(value) ? value : NaN;
    const normalized = String(value ?? '').replace(/[^\d-]/g, '');
    return normalized ? Number(normalized) : NaN;
}

function makeProductImportPlan(rows, existingProducts) {
    const requiredColumns = [
        ['Kod', productImportColumns.code],
        ['Nomi', productImportColumns.name],
        ['O‘lchov', productImportColumns.unit],
        ['Kategoriya', productImportColumns.category],
        ['Sotuv narxi', productImportColumns.price]
    ];
    const missingColumns = requiredColumns
        .filter(function ([, aliases]) { return !hasSpreadsheetColumn(rows[0], aliases); })
        .map(function ([label]) { return label; });
    if (missingColumns.length) {
        throw new Error(`Excel faylida quyidagi ustunlar yo‘q: ${missingColumns.join(', ')}.`);
    }

    const usedIds = new Set(existingProducts.map(product => String(product.id)));
    const usedDisplayIds = new Set(existingProducts.map(product => Number(product.displayId)).filter(Number.isInteger));
    let nextDisplayId = Math.max(0, ...usedDisplayIds) + 1;
    let nextOrder = Math.max(-1, ...existingProducts.map(product => Number(product.order)).filter(Number.isFinite)) + 1;
    const items = [];
    const errors = [];
    let skipped = 0;

    rows.forEach(function (row, index) {
        if (isBlankSpreadsheetRow(row)) return;
        const name = String(getSpreadsheetValue(row, productImportColumns.name)).trim();
        const rawCode = String(getSpreadsheetValue(row, productImportColumns.code)).trim().replace(/\.0$/, '');
        const id = rawCode.replace(/[^a-zA-Z0-9_-]/g, '');
        const price = parseSpreadsheetPrice(getSpreadsheetValue(row, productImportColumns.price));
        if (!name || !id || !Number.isFinite(price) || price <= 0) {
            skipped += 1;
            if (errors.length < 5) errors.push(`Qator ${index + 2}: nom, kod yoki narx noto‘g‘ri.`);
            return;
        }
        if (usedIds.has(id)) {
            skipped += 1;
            if (errors.length < 5) errors.push(`Qator ${index + 2}: ${id} kodi avval ishlatilgan.`);
            return;
        }

        const codeNumber = /^\d+$/.test(rawCode) ? Number(rawCode) : 0;
        let displayId = Number.isSafeInteger(codeNumber) && codeNumber > 0 && !usedDisplayIds.has(codeNumber)
            ? codeNumber
            : nextDisplayId;
        while (usedDisplayIds.has(displayId)) displayId = ++nextDisplayId;
        usedIds.add(id);
        usedDisplayIds.add(displayId);
        nextDisplayId = Math.max(nextDisplayId, displayId + 1);

        const category = String(getSpreadsheetValue(row, productImportColumns.category)).trim();
        const rawStatus = normalizeSpreadsheetHeader(getSpreadsheetValue(row, productImportColumns.status));
        const inactiveStatuses = new Set(['faolemas', 'faolmas', 'inactive', 'hidden', 'yashirilgan', 'false', '0']);
        const imageUrl = String(getSpreadsheetValue(row, productImportColumns.image)).trim();
        items.push({
            id,
            displayId,
            name,
            category: !category || category === '-' ? 'Umumiy' : category,
            price,
            unit: String(getSpreadsheetValue(row, productImportColumns.unit)).trim() || 'dona',
            imageUrl: imageUrl || spreadsheetImageFallback,
            badge: '',
            active: !inactiveStatuses.has(rawStatus),
            order: nextOrder++
        });
    });

    return { items, skipped, errors };
}

function parseWarehouseStatus(value) {
    const status = normalizeSpreadsheetHeader(value);
    if (['muzlatilgan', 'frozen'].includes(status)) return 'frozen';
    if (['kamqolgan', 'low', 'lowstock'].includes(status)) return 'low';
    if (['qolmagan', 'mavjudemas', 'out', 'outofstock', 'unavailable'].includes(status)) return 'out';
    if (['mavjud', 'available', 'instock'].includes(status)) return 'available';
    return 'available';
}

function parseWarehouseBranch(value, fallbackBranch) {
    const branch = String(value ?? '').trim().match(/[1-5]/);
    return branch ? `${branch[0]}-filial` : fallbackBranch;
}

function makeWarehouseImportPlan(rows, fallbackBranch) {
    const missingColumns = [
        ['Nomi', warehouseImportColumns.name],
        ['Sotuv narxi', warehouseImportColumns.price]
    ].filter(function ([, aliases]) {
        return !hasSpreadsheetColumn(rows[0], aliases);
    }).map(function ([label]) {
        return label;
    });
    if (missingColumns.length) {
        throw new Error(`Excel faylida quyidagi ustunlar yo‘q: ${missingColumns.join(', ')}.`);
    }

    const items = [];
    const errors = [];
    let skipped = 0;
    rows.forEach(function (row, index) {
        if (isBlankSpreadsheetRow(row)) return;
        const name = String(getSpreadsheetValue(row, warehouseImportColumns.name)).trim();
        const price = parseSpreadsheetPrice(getSpreadsheetValue(row, warehouseImportColumns.price));
        if (!name || !Number.isFinite(price) || price < 0) {
            skipped += 1;
            if (errors.length < 5) errors.push(`Qator ${index + 2}: nom yoki narx noto‘g‘ri.`);
            return;
        }
        const imageUrl = String(getSpreadsheetValue(row, warehouseImportColumns.image)).trim();
        items.push({
            name,
            branch: parseWarehouseBranch(getSpreadsheetValue(row, warehouseImportColumns.branch), fallbackBranch),
            price,
            status: parseWarehouseStatus(getSpreadsheetValue(row, warehouseImportColumns.status)),
            imageUrl: imageUrl || spreadsheetImageFallback
        });
    });
    return { items, skipped, errors };
}

function setSpreadsheetImportStatus(element, message, isError) {
    element.textContent = message;
    element.classList.toggle('is-error', Boolean(isError));
}

async function getLocalProductsForImport() {
    const endpoint = getAdminLocalBackendUrl('/api/products?includeInactive=true');
    if (!endpoint) {
        throw new Error('Mahsulot importi uchun admin sahifasini 127.0.0.1:5500 da va backendni 3000-portda oching.');
    }
    const response = await fetch(endpoint);
    const result = await response.json();
    if (!response.ok || !Array.isArray(result.products)) {
        throw new Error(result.message || 'Mavjud mahsulotlar yuklanmadi.');
    }
    adminProducts = result.products;
    return adminProducts;
}

async function postImportBatch(endpoint, fieldName, items) {
    const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [fieldName]: items })
    });
    const result = await response.json();
    if (!response.ok || !result.success) {
        throw new Error(result.message || 'Excel fayli import qilinmadi.');
    }
    return result;
}

async function importWarehouseBatch(items) {
    const endpoint = getAdminLocalBackendUrl('/api/warehouse/import');
    if (endpoint) return postImportBatch(endpoint, 'items', items);

    const batch = writeBatch(db);
    items.forEach(function (item) {
        const itemReference = doc(collection(db, 'warehouseItems'));
        batch.set(itemReference, {
            ...item,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
        });
    });
    await batch.commit();
    return { created: items.length, skipped: 0, errors: [] };
}

async function handleSpreadsheetImport(inputId, statusId, kind) {
    const input = document.querySelector(`#${inputId}`);
    const status = document.querySelector(`#${statusId}`);
    input.addEventListener('change', async function () {
        const file = input.files[0];
        if (!file) return;
        input.disabled = true;
        const label = kind === 'products' ? 'mahsulot' : 'ombor mahsuloti';
        let created = 0;
        let skipped = 0;
        try {
            setSpreadsheetImportStatus(status, 'Excel fayli o‘qilmoqda...', false);
            const rows = await readSpreadsheetFile(file);
            let plan;
            if (kind === 'products') {
                const existingProducts = await getLocalProductsForImport();
                plan = makeProductImportPlan(rows, existingProducts);
            } else {
                const fallbackBranch = document.querySelector('#warehouse-import-branch').value;
                plan = makeWarehouseImportPlan(rows, fallbackBranch);
            }

            if (plan.items.length === 0) {
                throw new Error(plan.errors[0] || 'Excel faylida import qilinadigan to‘g‘ri qator topilmadi.');
            }
            skipped = plan.skipped;
            const skippedMessage = plan.skipped ? `\nNoto‘g‘ri yoki takroriy qatorlar: ${plan.skipped}.` : '';
            if (!window.confirm(`${plan.items.length} ta ${label} import qilinadi.${skippedMessage}\nDavom etasizmi?`)) {
                setSpreadsheetImportStatus(status, 'Import bekor qilindi.', false);
                return;
            }

            const importErrors = plan.errors.slice();
            const apiEndpoint = kind === 'products'
                ? getAdminLocalBackendUrl('/api/products/import')
                : getAdminLocalBackendUrl('/api/warehouse/import');
            for (let index = 0; index < plan.items.length; index += spreadsheetImportBatchSize) {
                const chunk = plan.items.slice(index, index + spreadsheetImportBatchSize);
                const result = kind === 'products'
                    ? await postImportBatch(apiEndpoint, 'products', chunk)
                    : await importWarehouseBatch(chunk);
                created += result.created;
                skipped += result.skipped;
                if (Array.isArray(result.errors)) importErrors.push(...result.errors);
                setSpreadsheetImportStatus(status, `Import qilinmoqda: ${created}/${plan.items.length} ta...`, false);
            }

            if (kind === 'products') {
                await loadAdminProducts();
            } else {
                await loadWarehouseItems();
            }
            const errorDetails = importErrors.length ? ` ${importErrors.slice(0, 5).join(' ')}` : '';
            setSpreadsheetImportStatus(
                status,
                `${created} ta ${label} qo‘shildi. ${skipped ? `${skipped} ta qator tashlandi.` : ''}${errorDetails}`,
                skipped > 0
            );
        } catch (error) {
            console.error('Excel importi bajarilmadi:', error);
            const partialImport = created > 0 ? `${created} ta ${label} import bo‘ldi. Qolgan qatorlar bajarilmadi. ` : '';
            setSpreadsheetImportStatus(status, `${partialImport}${error.message || 'Excel faylini import qilib bo‘lmadi.'}`, true);
        } finally {
            input.disabled = false;
            input.value = '';
        }
    });
}

handleSpreadsheetImport('product-excel-file', 'product-import-status', 'products');
handleSpreadsheetImport('warehouse-excel-file', 'warehouse-import-status', 'warehouse');

function getOrderTimestampValue(timestamp) {
    if (timestamp?.toMillis) return timestamp.toMillis();
    if (timestamp?.toDate) return timestamp.toDate().getTime();
    if (typeof timestamp === 'string' || timestamp instanceof Date) {
        const date = timestamp instanceof Date ? timestamp : new Date(timestamp);
        if (!Number.isNaN(date.getTime())) return date.getTime();
    }
    return 0;
}

function renderOrderStatisticChart(element, data, summary) {
    element.replaceChildren();
    element.classList.remove('empty-state');
    element.classList.add('stat-chart');

    const summaryElement = document.createElement('p');
    summaryElement.className = 'stat-chart-summary';
    summaryElement.textContent = summary;

    const bars = document.createElement('div');
    bars.className = 'stat-chart-bars';
    const maxCount = Math.max(1, ...data.map(function (item) { return item.count; }));

    data.forEach(function (item) {
        const column = document.createElement('div');
        column.className = 'stat-chart-column';
        column.title = `${item.label}: ${item.count} ta zakaz`;

        const value = document.createElement('span');
        value.className = 'stat-chart-value';
        value.textContent = String(item.count);

        const bar = document.createElement('span');
        bar.className = 'stat-chart-bar';
        bar.style.height = `${Math.max(8, Math.round(item.count / maxCount * 100))}%`;

        const label = document.createElement('span');
        label.className = 'stat-chart-label';
        label.textContent = item.label;

        column.append(value, bar, label);
        bars.appendChild(column);
    });

    element.append(summaryElement, bars);
}

function renderAdminOrders() {
    const ordersById = new Map();
    cloudAdminOrders.forEach(order => ordersById.set(order.id, order));
    localAdminOrders.forEach(order => {
        if (!ordersById.has(order.id)) ordersById.set(order.id, order);
    });
    adminOrders = Array.from(ordersById.values()).sort((left, right) =>
        getOrderTimestampValue(right.createdAt) - getOrderTimestampValue(left.createdAt)
    );

    document.querySelector('#admin-order-count').textContent = String(adminOrders.length);
    renderOrderRows(adminOrders.slice(0, 5), document.querySelector('#admin-recent-orders'), 6);
    renderOrderRows(adminOrders, document.querySelector('#admin-orders-list'), 9);
    renderTopSellingProducts();
    renderAdminUsers();

    const now = new Date();
    const todayLabel = `${now.getDate()}-${uzbekMonthNames[now.getMonth()].toLowerCase()}`;
    document.querySelector('#admin-daily-period').textContent = `Bugun · ${todayLabel}`;
    const dailyData = Array.from({ length: 7 }, function (_, index) {
        const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (6 - index));
        const count = adminOrders.filter(function (order) {
            const timestamp = getOrderTimestampValue(order.createdAt);
            return timestamp && new Date(timestamp).toDateString() === date.toDateString();
        }).length;
        return {
            count,
            label: uzbekWeekdayNames[date.getDay()]
        };
    });
    const monthlyData = Array.from({ length: 6 }, function (_, index) {
        const date = new Date(now.getFullYear(), now.getMonth() - (5 - index), 1);
        const count = adminOrders.filter(function (order) {
            const timestamp = getOrderTimestampValue(order.createdAt);
            if (!timestamp) return false;
            const orderDate = new Date(timestamp);
            return orderDate.getFullYear() === date.getFullYear() &&
                orderDate.getMonth() === date.getMonth();
        }).length;
        return {
            count,
            label: uzbekMonthNames[date.getMonth()]
        };
    });

    renderOrderStatisticChart(
        document.querySelector('#admin-daily-orders'),
        dailyData,
        `Bugun ${dailyData[dailyData.length - 1].count} ta zakaz`
    );
    renderOrderStatisticChart(
        document.querySelector('#admin-monthly-orders'),
        monthlyData,
        `Bu oy ${monthlyData[monthlyData.length - 1].count} ta zakaz`
    );
}

function renderTopSellingProducts() {
    const target = document.querySelector('#admin-top-selling-products');
    const dashboardTarget = document.querySelector('#admin-dashboard-top-products');
    const totals = new Map();

    adminOrders.forEach(function (order) {
        if (order.status === 'cancelled' || !Array.isArray(order.items)) return;
        order.items.forEach(function (item) {
            const name = typeof item?.name === 'string' ? item.name.trim() : '';
            const quantity = Number(item?.quantity);
            if (!name || !Number.isFinite(quantity) || quantity <= 0) return;

            const key = item.id || name;
            const current = totals.get(key);
            totals.set(key, {
                name,
                quantity: (current?.quantity || 0) + quantity
            });
        });
    });

    const products = Array.from(totals.values())
        .sort((left, right) => right.quantity - left.quantity);

    target.replaceChildren();
    dashboardTarget.replaceChildren();
    if (products.length === 0) {
        const empty = document.createElement('p');
        empty.className = 'empty-state';
        empty.textContent = 'Hozircha sotilgan mahsulotlar yo‘q.';
        target.appendChild(empty);
        dashboardTarget.appendChild(empty.cloneNode(true));
        return;
    }

    products.slice(0, 3).forEach(function (product) {
        const row = document.createElement('div');
        row.className = 'dashboard-top-product';
        const name = document.createElement('span');
        name.textContent = product.name;
        const quantity = document.createElement('strong');
        quantity.textContent = `${new Intl.NumberFormat('uz-UZ').format(product.quantity)} dona`;
        row.append(name, quantity);
        dashboardTarget.appendChild(row);
    });

    const chart = document.createElement('div');
    chart.className = 'top-selling-chart';
    chart.setAttribute('aria-label', 'Eng ko‘p sotilgan mahsulotlar statistikasi');

    const totalQuantity = products.reduce(function (sum, product) {
        return sum + product.quantity;
    }, 0);
    const summary = document.createElement('p');
    summary.className = 'stat-chart-summary';
    summary.textContent = `Barcha ${products.length} mahsulotdan jami ${new Intl.NumberFormat('uz-UZ').format(totalQuantity)} dona sotilgan`;

    const svgNamespace = 'http://www.w3.org/2000/svg';
    const svgWidth = Math.max(1200, products.length * 120);
    const svgHeight = 250;
    const plotLeft = 45;
    const plotRight = 20;
    const plotTop = 28;
    const plotBottom = 55;
    const plotWidth = svgWidth - plotLeft - plotRight;
    const plotHeight = svgHeight - plotTop - plotBottom;
    const maxQuantity = products[0].quantity;

    const lineChart = document.createElementNS(svgNamespace, 'svg');
    lineChart.classList.add('top-selling-line-chart');
    lineChart.setAttribute('viewBox', `0 0 ${svgWidth} ${svgHeight}`);
    lineChart.setAttribute('width', String(svgWidth));
    lineChart.setAttribute('height', String(svgHeight));
    lineChart.setAttribute('role', 'img');
    lineChart.setAttribute('aria-label', 'Barcha mahsulotlarning sotilgan dona soni chiziqli grafikasi');

    const grid = document.createElementNS(svgNamespace, 'g');
    grid.classList.add('top-selling-grid');
    [0, 0.25, 0.5, 0.75, 1].forEach(function (ratio) {
        const y = plotTop + plotHeight * (1 - ratio);
        const line = document.createElementNS(svgNamespace, 'line');
        line.setAttribute('x1', String(plotLeft));
        line.setAttribute('y1', String(y));
        line.setAttribute('x2', String(svgWidth - plotRight));
        line.setAttribute('y2', String(y));
        grid.appendChild(line);

        const value = document.createElementNS(svgNamespace, 'text');
        value.setAttribute('x', String(plotLeft - 8));
        value.setAttribute('y', String(y + 4));
        value.setAttribute('text-anchor', 'end');
        value.textContent = String(Math.round(maxQuantity * ratio));
        grid.appendChild(value);
    });
    lineChart.appendChild(grid);

    const points = products.map(function (product, index) {
        const x = products.length === 1
            ? plotLeft + plotWidth / 2
            : plotLeft + (plotWidth / (products.length - 1)) * index;
        const y = plotTop + plotHeight * (1 - product.quantity / maxQuantity);
        return { product, x, y };
    });

    const polyline = document.createElementNS(svgNamespace, 'polyline');
    polyline.classList.add('top-selling-line');
    polyline.setAttribute('points', points.map(point => `${point.x},${point.y}`).join(' '));
    lineChart.appendChild(polyline);

    points.forEach(function (point) {
        const group = document.createElementNS(svgNamespace, 'g');
        group.classList.add('top-selling-point');

        const circle = document.createElementNS(svgNamespace, 'circle');
        circle.setAttribute('cx', String(point.x));
        circle.setAttribute('cy', String(point.y));
        circle.setAttribute('r', '5');

        const quantity = document.createElementNS(svgNamespace, 'text');
        quantity.classList.add('top-selling-point-value');
        quantity.setAttribute('x', String(point.x));
        quantity.setAttribute('y', String(point.y - 12));
        quantity.setAttribute('text-anchor', 'middle');
        quantity.textContent = `${new Intl.NumberFormat('uz-UZ').format(point.product.quantity)} dona`;

        const label = document.createElementNS(svgNamespace, 'text');
        label.classList.add('top-selling-point-label');
        label.setAttribute('x', String(point.x));
        label.setAttribute('y', String(svgHeight - 20));
        label.setAttribute('text-anchor', 'middle');
        label.textContent = point.product.name;

        group.append(circle, quantity, label);
        lineChart.appendChild(group);
    });

    chart.append(summary, lineChart);
    target.appendChild(chart);
}

async function loadLocalAdminOrders() {
    const endpoint = getAdminLocalBackendUrl('/api/orders');
    if (!endpoint) return;

    try {
        const response = await fetch(endpoint);
        const result = await response.json();
        if (!response.ok || !result.success || !Array.isArray(result.orders)) {
            throw new Error(result.message || 'Lokal zakazlar yuklanmadi.');
        }
        if (JSON.stringify(result.orders) === JSON.stringify(localAdminOrders)) return;
        localAdminOrders = result.orders;
        renderAdminOrders();
    } catch (error) {
        console.warn('Lokal zakazlar yuklanmadi:', error);
    }
}

document.querySelector('#product-editor-form').addEventListener('submit', async function (event) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const saveButton = document.querySelector('#product-save-button');
    const cancelButton = document.querySelector('#product-cancel-button');
    const productId = productEditingId || String(formData.get('id') || '').trim();
    const displayId = Number(formData.get('displayId'));
    const existingProduct = adminProducts.find(function (product) {
        return product.id === productEditingId;
    });
    const duplicateDisplayId = adminProducts.some(function (product) {
        return product.id !== productEditingId && Number(product.displayId) === displayId;
    });

    if (!productId || !/^[a-zA-Z0-9_-]+$/.test(productId)) {
        setProductStatus('Mahsulot ID faqat harf, raqam, tire yoki pastki tire bo‘lishi kerak.', true);
        return;
    }
    if (!Number.isInteger(displayId) || displayId < 1 || duplicateDisplayId) {
        setProductStatus('Ko‘rinadigan raqam musbat va noyob bo‘lishi kerak.', true);
        return;
    }

    const product = {
        id: productId,
        displayId,
        name: String(formData.get('name') || '').trim(),
        category: String(formData.get('category') || '').trim(),
        price: Number(formData.get('price')),
        unit: String(formData.get('unit') || '').trim(),
        imageUrl: String(formData.get('imageUrl') || '').trim(),
        videoUrl: String(formData.get('videoUrl') || '').trim(),
        modelUrl: String(formData.get('modelUrl') || '').trim(),
        badge: String(formData.get('badge') || '').trim(),
        active: form.elements.active.checked,
        order: existingProduct?.order ?? adminProducts.length
    };
    const imageFile = form.elements.imageFile.files[0];
    const videoFile = form.elements.videoFile.files[0];
    const modelFile = form.elements.modelFile.files[0];
    if (!product.imageUrl && !imageFile) {
        setProductStatus('Rasm URL manzilini kiriting yoki rasm faylini tanlang.', true);
        return;
    }

    const endpoint = getAdminLocalBackendUrl(`/api/products/${encodeURIComponent(productId)}`);
    if (!endpoint) {
        setProductStatus('Mahsulot qo‘shish uchun lokal backendni ishga tushiring.', true);
        return;
    }

    saveButton.disabled = true;
    cancelButton.disabled = true;
    setProductStatus(productEditingId ? 'Mahsulot saqlanmoqda...' : 'Mahsulot qo‘shilmoqda...', false);
    try {
        if (imageFile) {
            setProductStatus('Rasm yuklanmoqda...', false);
            product.imageUrl = await uploadAdminImage(imageFile, 'products');
            form.elements.imageUrl.value = product.imageUrl;
        }
        if (videoFile) {
            setProductStatus('3D video yuklanmoqda...', false);
            product.videoUrl = await uploadAdminMedia(videoFile, 'video');
            form.elements.videoUrl.value = product.videoUrl;
        }
        if (modelFile) {
            setProductStatus('3D model yuklanmoqda...', false);
            product.modelUrl = await uploadAdminMedia(modelFile, 'model');
            form.elements.modelUrl.value = product.modelUrl;
        }
        const extraImages = [];
        const extraRows = document.querySelectorAll('#product-extra-images-list .product-extra-image-row');
        for (const row of extraRows) {
            const extraFile = row.querySelector('input[type="file"]').files[0];
            const extraUrlInput = row.querySelector('input[type="text"]');
            if (extraFile) {
                setProductStatus('Qo‘shimcha rasm yuklanmoqda...', false);
                const uploadedUrl = await uploadAdminImage(extraFile, 'products');
                extraUrlInput.value = uploadedUrl;
                extraImages.push(uploadedUrl);
            } else {
                const extraUrl = extraUrlInput.value.trim();
                if (extraUrl) extraImages.push(extraUrl);
            }
        }
        product.images = [...new Set(extraImages)];
        const response = await fetch(endpoint, {
            method: 'PUT',
            headers: await getAdminApiHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify(product)
        });
        const result = await response.json();
        if (!response.ok || !result.success) {
            throw new Error(result.message || 'Mahsulot saqlanmadi.');
        }
        setProductStatus(productEditingId ? 'Mahsulot saqlandi.' : 'Mahsulot qo‘shildi.', false);
        resetProductEditor();
        await loadAdminProducts();
    } catch (error) {
        console.error('Mahsulot saqlanmadi:', error);
        setProductStatus(error.message || 'Mahsulot saqlanmadi.', true);
    } finally {
        saveButton.disabled = false;
        cancelButton.disabled = false;
    }
});

document.querySelector('#product-cancel-button').addEventListener('click', function () {
    resetProductEditor();
    setProductStatus('', false);
});

document.querySelector('#product-id-auto-toggle').addEventListener('click', function () {
    if (productEditingId) return;
    productIdAuto = !productIdAuto;
    const input = document.querySelector('#product-editor-form').elements.id;
    input.readOnly = productIdAuto;
    if (productIdAuto) input.value = createUniqueProductId();
    updateProductAutoToggle(this, productIdAuto);
    saveProductAutoState();
});

document.querySelector('#product-display-id-auto-toggle').addEventListener('click', function () {
    productDisplayIdAuto = !productDisplayIdAuto;
    const input = document.querySelector('#product-editor-form').elements.displayId;
    input.readOnly = productDisplayIdAuto;
    if (productDisplayIdAuto) {
        input.value = String(getNextProductDisplayId(adminProducts, productEditingId));
    }
    updateProductAutoToggle(this, productDisplayIdAuto);
    saveProductAutoState();
});

document.querySelector('#product-add-extra-image').addEventListener('click', function () {
    createExtraImageRow();
});

function renderOrderRows(orders, target, emptyColspan) {
    target.replaceChildren();
    if (orders.length === 0) {
        const row = document.createElement('tr');
        const empty = createTableCell('Hozircha zakazlar yo‘q.', 'table-empty');
        empty.colSpan = emptyColspan;
        row.appendChild(empty);
        target.appendChild(row);
        return;
    }

    orders.forEach(function (order) {
        const row = document.createElement('tr');
        const itemNames = Array.isArray(order.items)
            ? order.items.map(item => `${item.name} × ${item.quantity}`).join(', ')
            : '—';
        const total = `${new Intl.NumberFormat('uz-UZ').format(order.totalEstimate || 0)} so‘m`;
        if (target.id === 'admin-orders-list') {
            const scheduleControls = createOrderScheduleControls(order);
            row.append(
                createTableCell(order.id || '—'),
                createTableCell(order.name || '—'),
                createTableCell(order.phone || '—'),
                createTableCell(itemNames),
                createTableCell(total),
                createTableCell(formatDeadline(order)),
                scheduleControls.statusCell,
                scheduleControls.scheduleCell,
                scheduleControls.saveCell
            );
        } else {
            row.append(
                createTableCell(order.id || '—'),
                createTableCell(order.name || '—'),
                createTableCell(itemNames),
                createTableCell(total),
                createTableCell(order.status === 'new' ? 'Yangi' : order.status || '—'),
                createTableCell(formatTimestamp(order.createdAt))
            );
        }
        target.appendChild(row);
    });
}

function renderAdminUsers() {
    const target = document.querySelector('#admin-users-list');
    target.replaceChildren();
    if (adminUsers.length === 0) {
        const row = document.createElement('tr');
        const empty = createTableCell('Hozircha foydalanuvchilar yo‘q.', 'table-empty');
        empty.colSpan = 5;
        row.appendChild(empty);
        target.appendChild(row);
        return;
    }

    adminUsers.forEach(function (user) {
        const orderCount = adminOrders.filter(function (order) {
            return (user.email && order.email?.toLowerCase() === user.email.toLowerCase()) ||
                (user.phone && order.phone === user.phone);
        }).length;
        const row = document.createElement('tr');
        const provider = String(user.authProvider || user.provider || '').toLowerCase();
        let userType = 'Boshqa';
        if (provider.includes('phone') || provider.includes('telefon')) {
            userType = 'Telefon';
        } else if (provider.includes('google')) {
            userType = 'Google';
        } else if (provider.includes('email') || provider.includes('password')) {
            userType = 'Email';
        } else if (user.phone) {
            userType = 'Telefon';
        } else if (user.email) {
            userType = 'Email';
        }

        row.append(
            createTableCell(user.name || user.email || 'Foydalanuvchi'),
            createTableCell(user.phone || '—'),
            createTableCell(userType),
            createTableCell(orderCount ? `${orderCount} ta zakaz` : 'Zakaz yo‘q'),
            createTableCell('Ro‘yxatdan o‘tgan')
        );
        target.appendChild(row);
    });
}

async function mergeCurrentAdminUser(users) {
    const currentUser = auth.currentUser;
    if (!currentUser?.email) return users;

    const providerId = currentUser.providerData?.[0]?.providerId || '';
    let profile = {};
    try {
        const profileSnapshot = await getDoc(doc(db, 'userProfiles', currentUser.uid));
        if (profileSnapshot.exists()) profile = profileSnapshot.data();
    } catch (error) {
        console.error('Admin profil ma’lumotlari yuklanmadi:', error.code || error.message);
    }
    const adminEntry = {
        name: profile.name || currentUser.displayName || currentUser.email.split('@')[0],
        email: currentUser.email,
        phone: profile.phone || currentUser.phoneNumber || '',
        authProvider: providerId
    };
    const normalizedEmail = currentUser.email.toLowerCase();
    const existingIndex = users.findIndex(function (user) {
        return String(user.email || '').toLowerCase() === normalizedEmail;
    });
    const mergedUsers = [...users];

    if (existingIndex === -1) {
        mergedUsers.push(adminEntry);
    } else {
        const existingUser = mergedUsers[existingIndex];
        mergedUsers[existingIndex] = {
            ...existingUser,
            ...adminEntry,
            phone: profile.phone || currentUser.phoneNumber || existingUser.phone || ''
        };
    }
    return mergedUsers;
}

function startAdminRecords(includeCloud = true) {
    unsubscribeAdminRecords.forEach(function (unsubscribe) { unsubscribe(); });
    unsubscribeAdminRecords.length = 0;
    window.clearInterval(localOrdersTimer);

    if (includeCloud && canOpenAdminSection('orders')) {
        unsubscribeAdminRecords.push(onSnapshot(
            query(collection(db, 'orders'), orderBy('createdAt', 'desc')),
            function (snapshot) {
                cloudAdminOrders = snapshot.docs.map(function (item) {
                    return { id: item.id, ...item.data() };
                });
                renderAdminOrders();
            },
            function (error) {
                console.error('Zakazlar yuklanmadi:', error);
                document.querySelector('#admin-order-count').textContent = '—';
                document.querySelector('#admin-daily-orders').textContent = 'Zakazlarni yuklab bo‘lmadi.';
                document.querySelector('#admin-monthly-orders').textContent = 'Zakazlarni yuklab bo‘lmadi.';
            }
        ));
    } else {
        cloudAdminOrders = [];
    }

    if (canOpenAdminSection('orders')) {
        loadLocalAdminOrders();
        localOrdersTimer = window.setInterval(loadLocalAdminOrders, 5000);
    } else {
        localAdminOrders = [];
        renderAdminOrders();
    }
    if (canOpenAdminSection('products')) loadAdminProducts();

    if (includeCloud && canOpenAdminSection('users')) {
        unsubscribeAdminRecords.push(onSnapshot(
            query(collection(db, 'users'), orderBy('createdAt', 'desc')),
            async function (snapshot) {
                adminUsers = await mergeCurrentAdminUser(snapshot.docs.map(item => item.data()));
                document.querySelector('#admin-user-count').textContent = String(adminUsers.length);
                renderAdminUsers();
            },
            function (error) {
                console.error('Foydalanuvchilar yuklanmadi:', error);
                document.querySelector('#admin-user-count').textContent = '—';
                document.querySelector('#admin-users-list').textContent = 'Foydalanuvchilarni yuklab bo‘lmadi.';
            }
        ));
    } else if (!canOpenAdminSection('users')) {
        adminUsers = [];
        document.querySelector('#admin-user-count').textContent = '—';
        document.querySelector('#admin-users-list').innerHTML =
            '<tr><td class="table-empty" colspan="5">Foydalanuvchilar bo‘limi uchun ruxsat yo‘q.</td></tr>';
    } else {
        adminUsers = [];
        document.querySelector('#admin-user-count').textContent = '0';
        renderAdminUsers();
    }
}

function startAdminRatings() {
    unsubscribeAdminRatings.forEach(function (unsubscribe) { unsubscribe(); });
    unsubscribeAdminRatings.length = 0;

    unsubscribeAdminRatings.push(onSnapshot(
        doc(db, 'ratingStats', 'global'),
        function (snapshot) {
            const stats = snapshot.exists() ? snapshot.data() : {};
            document.querySelector('#admin-rating-count').textContent = String(stats.count || 0);
            document.querySelector('#admin-rating-average').textContent =
                stats.count ? Number(stats.average).toFixed(1) : '—';
            document.querySelectorAll('[data-star-count]').forEach(function (element) {
                element.textContent = String(stats.scoreCounts?.[element.dataset.starCount] || 0);
            });
        },
        function (error) {
            console.error('Reyting statistikasi yuklanmadi:', error);
            document.querySelector('#admin-rating-average').textContent = '—';
            document.querySelector('#admin-rating-count').textContent = '—';
        }
    ));

    unsubscribeAdminRatings.push(onSnapshot(
        query(collection(db, 'productRatingStats'), orderBy('average', 'desc'), limit(3)),
        function (snapshot) {
            const list = document.querySelector('#admin-top-rated-products');
            list.replaceChildren();
            if (snapshot.empty) {
                const empty = document.createElement('li');
                empty.textContent = 'Reyting ma’lumotlari hali mavjud emas.';
                list.appendChild(empty);
                return;
            }

            snapshot.docs.forEach(function (productSnapshot) {
                const product = productSnapshot.data();
                const row = document.createElement('li');
                const name = document.createElement('span');
                name.textContent = product.productName || 'Mahsulot';
                const score = document.createElement('strong');
                score.textContent = `${Number(product.average).toFixed(1)} ★ (${product.count || 0})`;
                row.append(name, score);
                list.appendChild(row);
            });
        },
        function (error) {
            console.error('Yuqori reytingli mahsulotlar yuklanmadi:', error);
            document.querySelector('#admin-top-rated-products').textContent = 'Reytinglarni yuklab bo‘lmadi.';
        }
    ));

    unsubscribeAdminRatings.push(onSnapshot(
        query(collection(db, 'ratings'), orderBy('createdAt', 'desc'), limit(30)),
        function (snapshot) {
            const list = document.querySelector('#admin-review-list');
            list.replaceChildren();
            if (snapshot.empty) {
                const empty = document.createElement('p');
                empty.className = 'empty-state';
                empty.textContent = 'Hozircha mijozlar fikrlari yo‘q.';
                list.appendChild(empty);
                return;
            }

            snapshot.docs.forEach(function (ratingSnapshot) {
                const rating = ratingSnapshot.data();
                const review = document.createElement('article');
                review.className = 'admin-review';
                const heading = document.createElement('h4');
                heading.textContent = `${rating.productName || 'Mahsulot'} · ${rating.score}/5 ★`;
                const comment = document.createElement('p');
                comment.textContent = rating.comment || 'Izoh yozilmagan.';
                const author = document.createElement('small');
                author.textContent = rating.authorName || 'Mijoz';
                review.append(heading, comment, author);
                list.appendChild(review);
            });
        },
        function (error) {
            console.error('Mijozlar fikrlari yuklanmadi:', error);
            const list = document.querySelector('#admin-review-list');
            list.textContent = 'Mijozlar fikrlarini yuklab bo‘lmadi.';
        }
    ));
}

const defaultProPlans = [
    { id: 'free', name: 'FREE', price: 0, discount: 0, period: 'oyiga', badge: 'BEPUL', featured: false, benefits: 'Har qanday xariddan oldin foydalanish\nMahsulot narxi 0% chegirma' },
    { id: 'bronze', name: 'BRONZE', price: 19000, discount: 1, period: 'oyiga', badge: 'BRONZE', featured: false, benefits: '1% mahsulot chegirmasi\nBronze mijozlar uchun maxsus narxlar' },
    { id: 'silver', name: 'SILVER', price: 29000, discount: 2, period: 'oyiga', badge: 'SILVER', featured: false, benefits: '2% mahsulot chegirmasi\nOraliq mijozlar uchun maxsus narxlar' },
    { id: 'vip', name: 'VIP', price: 49000, discount: 3, period: 'oyiga', badge: 'VIP', featured: false, benefits: '3% mahsulot chegirmasi\nVIP buyurtmalar uchun ustuvor xizmat' },
    { id: 'gold', name: 'GOLD', price: 59000, discount: 4, period: 'oyiga', badge: 'TOP', featured: true, benefits: '4% mahsulot chegirmasi\nEng ko‘p tanlanadigan tarif\nShaxsiy menejer va ustuvor yetkazish' }
];
let currentProPlans = defaultProPlans.map(function (plan) { return { ...plan }; });

let promotionEditingId = null;
let adminPromotions = [];
let promotionInitialSnapshotHandled = false;
let productEditingId = null;
let adminProducts = [];
let productIdAuto = true;
let productDisplayIdAuto = true;
let warehouseEditingId = null;
let warehouseItems = [];

const productAutoStateKey = 'yaxshi-niyat-admin-product-auto-state';

function readProductAutoState() {
    try {
        const savedState = JSON.parse(localStorage.getItem(productAutoStateKey) || '{}');
        return {
            id: typeof savedState.id === 'boolean' ? savedState.id : true,
            displayId: typeof savedState.displayId === 'boolean' ? savedState.displayId : true
        };
    } catch (error) {
        console.error('Mahsulot auto holati o‘qilmadi:', error);
        return { id: true, displayId: true };
    }
}

function saveProductAutoState() {
    try {
        localStorage.setItem(productAutoStateKey, JSON.stringify({
            id: productIdAuto,
            displayId: productDisplayIdAuto
        }));
    } catch (error) {
        console.error('Mahsulot auto holati saqlanmadi:', error);
    }
}

function setPromotionStatus(message, isError) {
    const status = document.querySelector('#promotion-editor-status');
    status.textContent = message;
    status.classList.toggle('is-error', Boolean(isError));
}

function resetPromotionEditor() {
    const form = document.querySelector('#promotion-editor-form');
    form.reset();
    form.elements.order.value = '0';
    form.elements.active.checked = true;
    promotionEditingId = null;
    document.querySelector('#promotion-editor-title').textContent = 'Yangi reklama qo‘shish';
    document.querySelector('#promotion-save-button').textContent = 'Qo‘shish';
    document.querySelector('#promotion-cancel-button').hidden = true;
}

function fillPromotionEditor(promotion) {
    const form = document.querySelector('#promotion-editor-form');
    promotionEditingId = promotion.id;
    form.elements.title.value = promotion.title || '';
    form.elements.label.value = promotion.label || '';
    form.elements.image.value = promotion.image || '';
    form.elements.imageAlt.value = promotion.imageAlt || '';
    form.elements.description.value = promotion.description || '';
    form.elements.buttonText.value = promotion.buttonText || '';
    form.elements.href.value = promotion.href || '';
    form.elements.order.value = String(promotion.order ?? 0);
    form.elements.active.checked = promotion.active !== false;
    document.querySelector('#promotion-editor-title').textContent = 'Reklamani tahrirlash';
    document.querySelector('#promotion-save-button').textContent = 'Saqlash';
    document.querySelector('#promotion-cancel-button').hidden = false;
    form.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function createPromotionCard(promotion) {
    const card = document.createElement('article');
    card.className = 'promotion-card';

    const preview = document.createElement('div');
    preview.className = 'promotion-card-preview';
    const image = document.createElement('img');
    image.src = promotion.image;
    image.alt = promotion.imageAlt || promotion.title;
    preview.appendChild(image);

    const details = document.createElement('div');
    details.className = 'promotion-card-details';
    const heading = document.createElement('div');
    heading.className = 'promotion-card-heading';
    const title = document.createElement('h4');
    title.textContent = promotion.title;
    const state = document.createElement('span');
    state.className = `promotion-state${promotion.active === false ? ' is-inactive' : ''}`;
    state.textContent = promotion.active === false ? 'Yashirilgan' : 'Faol';
    heading.append(title, state);

    const label = document.createElement('p');
    label.className = 'promotion-card-label';
    label.textContent = promotion.label;
    const description = document.createElement('p');
    description.textContent = promotion.description;
    const meta = document.createElement('p');
    meta.className = 'promotion-card-meta';
    meta.textContent = `Tartib: ${promotion.order ?? 0} · Havola: ${promotion.href}`;
    details.append(heading, label, description, meta);

    const actions = document.createElement('div');
    actions.className = 'promotion-card-actions';
    const editButton = document.createElement('button');
    editButton.type = 'button';
    editButton.className = 'promotion-edit-button';
    editButton.innerHTML = '<i class="fa-solid fa-pen" aria-hidden="true"></i> Tahrirlash';
    editButton.addEventListener('click', function () {
        fillPromotionEditor(promotion);
    });
    const deleteButton = document.createElement('button');
    deleteButton.type = 'button';
    deleteButton.className = 'promotion-delete-button';
    deleteButton.innerHTML = '<i class="fa-solid fa-trash" aria-hidden="true"></i> O‘chirish';
    deleteButton.addEventListener('click', async function () {
        if (!window.confirm(`"${promotion.title}" reklamasini o‘chirmoqchimisiz?`)) return;
        deleteButton.disabled = true;
        setPromotionStatus('Reklama o‘chirilmoqda...', false);
        try {
            await deleteDoc(doc(db, 'homePromotions', promotion.id));
            setPromotionStatus('Reklama o‘chirildi.', false);
            if (promotionEditingId === promotion.id) resetPromotionEditor();
        } catch (error) {
            console.error('Reklama o‘chirilmadi:', error);
            setPromotionStatus('Reklamani o‘chirib bo‘lmadi.', true);
            deleteButton.disabled = false;
        }
    });
    actions.append(editButton, deleteButton);
    card.append(preview, details, actions);
    return card;
}

function renderPromotionList() {
    const list = document.querySelector('#promotion-list');
    const status = document.querySelector('#promotion-list-status');
    list.replaceChildren();
    status.textContent = `${adminPromotions.length} ta reklama`;
    if (adminPromotions.length === 0) {
        const empty = document.createElement('p');
        empty.className = 'promotion-empty';
        empty.textContent = 'Hozircha reklamalar yo‘q.';
        list.appendChild(empty);
        return;
    }
    adminPromotions.forEach(function (promotion) {
        list.appendChild(createPromotionCard(promotion));
    });
}

function startAdminPromotions() {
    unsubscribeAdminRecords.push(onSnapshot(
        query(collection(db, 'homePromotions'), orderBy('order', 'asc')),
        async function (snapshot) {
            if (!promotionInitialSnapshotHandled) {
                promotionInitialSnapshotHandled = true;
                if (snapshot.empty) {
                    setPromotionStatus('Dastlabki reklama qo‘shilmoqda...', false);
                    try {
                        await addDoc(collection(db, 'homePromotions'), {
                            title: 'Yasin Sement',
                            label: 'Hamkor brend · Tavsiya',
                            image: './kerakli dokument/yasin-sement-old.png',
                            imageAlt: 'Yasin Sement 50 kg qopi',
                            description: 'Mustahkam qurilish uchun sifatli sement. Yasin Sement mahsulotlarini ko‘rib chiqing.',
                            buttonText: 'Mahsulotlarni ko‘rish',
                            href: './Mahsulotlar/mahsulotlar.html',
                            order: 0,
                            active: true,
                            createdAt: serverTimestamp(),
                            updatedAt: serverTimestamp()
                        });
                        setPromotionStatus('Dastlabki reklama qo‘shildi.', false);
                        return;
                    } catch (error) {
                        console.error('Dastlabki reklama qo‘shilmadi:', error);
                        setPromotionStatus('Dastlabki reklamani qo‘shib bo‘lmadi.', true);
                    }
                }
            }
            adminPromotions = snapshot.docs.map(function (item) {
                return { id: item.id, ...item.data() };
            });
            renderPromotionList();
        },
        function (error) {
            console.error('Reklamalar yuklanmadi:', error);
            document.querySelector('#promotion-list-status').textContent = 'Reklamalarni yuklab bo‘lmadi.';
            setPromotionStatus('Reklamalarni yuklab bo‘lmadi. Firestore ruxsatlarini tekshiring.', true);
        }
    ));
}

document.querySelector('#promotion-editor-form').addEventListener('submit', async function (event) {
    event.preventDefault();
    const form = event.currentTarget;
    const saveButton = document.querySelector('#promotion-save-button');
    const cancelButton = document.querySelector('#promotion-cancel-button');
    const formData = new FormData(form);
    const promotion = {
        title: String(formData.get('title') || '').trim(),
        label: String(formData.get('label') || '').trim(),
        image: String(formData.get('image') || '').trim(),
        imageAlt: String(formData.get('imageAlt') || '').trim(),
        description: String(formData.get('description') || '').trim(),
        buttonText: String(formData.get('buttonText') || '').trim(),
        href: String(formData.get('href') || '').trim(),
        order: Math.max(0, Number(formData.get('order')) || 0),
        active: form.elements.active.checked,
        updatedAt: serverTimestamp()
    };

    saveButton.disabled = true;
    cancelButton.disabled = true;
    setPromotionStatus(promotionEditingId ? 'Reklama saqlanmoqda...' : 'Reklama qo‘shilmoqda...', false);
    try {
        if (promotionEditingId) {
            await updateDoc(doc(db, 'homePromotions', promotionEditingId), promotion);
        } else {
            await addDoc(collection(db, 'homePromotions'), {
                ...promotion,
                createdAt: serverTimestamp()
            });
        }
        setPromotionStatus(promotionEditingId ? 'Reklama saqlandi.' : 'Reklama qo‘shildi.', false);
        resetPromotionEditor();
    } catch (error) {
        console.error('Reklama saqlanmadi:', error);
        setPromotionStatus('Reklamani saqlab bo‘lmadi.', true);
    } finally {
        saveButton.disabled = false;
        cancelButton.disabled = false;
    }
});

document.querySelector('#promotion-cancel-button').addEventListener('click', function () {
    resetPromotionEditor();
    setPromotionStatus('', false);
});

function normalizeProPlans(plans) {
    const supplied = Array.isArray(plans) ? plans : [];
    if (supplied.length < 5) return defaultProPlans.map(function (plan) {
        return { ...plan };
    });
    return defaultProPlans.map(function (fallback) {
        const saved = supplied.find(function (plan) { return plan.id === fallback.id; });
        if (!saved) return fallback;
        const badge = fallback.id === 'gold' && ['ASOSIY · POPULAR', 'POPULAR'].includes(saved.badge)
            ? fallback.badge
            : saved.badge;
        return { ...fallback, ...saved, badge, featured: fallback.id === 'gold' };
    });
}

function renderProPlanEditors(plans) {
    const container = document.querySelector('#pro-plan-editors');
    container.replaceChildren();

    plans.forEach(function (plan, index) {
        const editor = document.createElement('article');
        editor.className = 'pro-plan-editor';
        editor.dataset.planId = plan.id;

        const edit = document.createElement('div');
        edit.className = 'pro-plan-edit-fields';
        const fields = [
            ['name', 'Tarif nomi', plan.name, 'text'],
            ['price', 'Narxi (so‘m / oy)', plan.price, 'number'],
            ['discount', 'Chegirma (%)', plan.discount, 'number'],
            ['period', 'Davr yozuvi', plan.period, 'text'],
            ['badge', 'Yorliq', plan.badge, 'text']
        ];

        fields.forEach(function ([key, labelText, value, type]) {
            const label = document.createElement('label');
            label.textContent = labelText;
            const input = document.createElement('input');
            input.type = type;
            input.dataset.planField = key;
            input.value = String(value ?? '');
            if (type === 'number') {
                input.min = '0';
                input.step = key === 'discount' ? '1' : '1000';
            }
            label.appendChild(input);
            edit.appendChild(label);
        });

        const benefitsLabel = document.createElement('div');
        benefitsLabel.className = 'pro-benefits-field';
        const benefitsTitle = document.createElement('strong');
        benefitsTitle.textContent = 'Tarif foydalari';
        const benefitRows = document.createElement('div');
        benefitRows.className = 'pro-benefit-rows';
        const addBenefitButton = document.createElement('button');
        addBenefitButton.type = 'button';
        addBenefitButton.className = 'pro-benefit-add';
        addBenefitButton.textContent = '+ Foyda qo‘shish';
        benefitsLabel.append(benefitsTitle, benefitRows, addBenefitButton);

        function getBenefitValues() {
            return Array.from(benefitRows.querySelectorAll('[data-plan-benefit]'))
                .map(function (input) { return input.value.trim(); });
        }

        function addBenefitRow(value) {
            const row = document.createElement('div');
            row.className = 'pro-benefit-row';
            const input = document.createElement('input');
            input.type = 'text';
            input.maxLength = 120;
            input.dataset.planBenefit = 'true';
            input.value = value || '';
            input.placeholder = 'Tarif foydasini kiriting';
            input.addEventListener('input', updateActionVisibility);

            const removeButton = document.createElement('button');
            removeButton.type = 'button';
            removeButton.className = 'pro-benefit-remove';
            removeButton.setAttribute('aria-label', 'Foydani olib tashlash');
            removeButton.textContent = '×';
            removeButton.addEventListener('click', function () {
                row.remove();
                updateActionVisibility();
            });
            row.append(input, removeButton);
            benefitRows.appendChild(row);
        }

        function renderBenefitRows(values) {
            benefitRows.replaceChildren();
            values.forEach(addBenefitRow);
        }

        const initialBenefits = String(plan.benefits || '').split('\n').filter(Boolean);
        renderBenefitRows(initialBenefits);
        addBenefitButton.addEventListener('click', function () {
            addBenefitRow('');
            updateActionVisibility();
        });
        edit.appendChild(benefitsLabel);

        const actions = document.createElement('div');
        actions.className = 'pro-plan-card-actions';
        const cancelButton = document.createElement('button');
        cancelButton.type = 'button';
        cancelButton.className = 'pro-plan-cancel-button';
        cancelButton.textContent = 'Bekor qilish';
        cancelButton.hidden = true;
        const saveButton = document.createElement('button');
        saveButton.type = 'button';
        saveButton.className = 'pro-plan-save-button';
        saveButton.innerHTML = '<i class="fa-solid fa-check" aria-hidden="true"></i> Saqlash';
        saveButton.hidden = true;

        const inputs = Array.from(edit.querySelectorAll('[data-plan-field]'));
        const originalValues = new Map(inputs.map(function (input) {
            return [input.dataset.planField, input.value];
        }));
        let originalBenefits = getBenefitValues();
        function updateActionVisibility() {
            const hasChanges = inputs.some(function (input) {
                return input.value !== originalValues.get(input.dataset.planField);
            }) || JSON.stringify(getBenefitValues()) !== JSON.stringify(originalBenefits);
            saveButton.hidden = !hasChanges;
            cancelButton.hidden = !hasChanges;
        }
        inputs.forEach(function (input) {
            input.addEventListener('input', updateActionVisibility);
            input.addEventListener('change', updateActionVisibility);
        });
        cancelButton.addEventListener('click', function () {
            inputs.forEach(function (input) {
                input.value = originalValues.get(input.dataset.planField);
            });
            renderBenefitRows(originalBenefits);
            updateActionVisibility();
        });
        saveButton.addEventListener('click', async function () {
            const status = document.querySelector('#pro-settings-status');
            const getValue = function (field) {
                return editor.querySelector(`[data-plan-field="${field}"]`).value.trim();
            };
            const updatedPlan = {
                id: plan.id,
                name: getValue('name') || plan.name,
                price: Math.max(0, Number(getValue('price')) || 0),
                discount: Math.max(0, Number(getValue('discount')) || 0),
                period: getValue('period') || 'oyiga',
                badge: getValue('badge'),
                featured: plan.id === 'gold',
                benefits: getBenefitValues().filter(Boolean).join('\n')
            };

            saveButton.disabled = true;
            cancelButton.disabled = true;
            status.textContent = `${updatedPlan.name} tarifi saqlanmoqda...`;
            status.classList.remove('is-error');
            try {
                const updatedPlans = currentProPlans.map(function (item) {
                    return item.id === updatedPlan.id ? updatedPlan : item;
                });
                await setDoc(doc(db, 'siteSettings', 'proPlans'), {
                    plans: updatedPlans
                }, { merge: true });
                currentProPlans = updatedPlans;
                status.textContent = `${updatedPlan.name} tarifi saqlandi.`;
                originalValues.clear();
                inputs.forEach(function (input) {
                    originalValues.set(input.dataset.planField, input.value);
                });
                originalBenefits = getBenefitValues();
                updateActionVisibility();
                saveButton.disabled = false;
                cancelButton.disabled = false;
            } catch (error) {
                console.error('Tarif saqlanmadi:', error);
                status.textContent = 'Tarifni saqlab bo‘lmadi.';
                status.classList.add('is-error');
                saveButton.disabled = false;
                cancelButton.disabled = false;
            }
        });
        actions.append(saveButton, cancelButton);

        editor.append(edit, actions);
        container.appendChild(editor);
    });
}

async function loadProSettings() {
    const status = document.querySelector('#pro-settings-status');
    status.textContent = 'Tarif sozlamalari yuklanmoqda...';
    try {
        const snapshot = await getDoc(doc(db, 'siteSettings', 'proPlans'));
        const data = snapshot.exists() ? snapshot.data() : {};
        currentProPlans = normalizeProPlans(data.plans);
        renderProPlanEditors(currentProPlans);
        status.textContent = '';
    } catch (error) {
        console.error('Pro tarif sozlamalari yuklanmadi:', error);
        currentProPlans = defaultProPlans.map(function (plan) { return { ...plan }; });
        renderProPlanEditors(currentProPlans);
        status.textContent = 'Sozlamalarni yuklab bo‘lmadi. Standart tariflar ko‘rsatildi.';
        status.classList.add('is-error');
    }
}

async function manageAdminStaff(data) {
    const { hostname, protocol, port } = window.location;
    const isLocal = protocol === 'http:' &&
        ['localhost', '127.0.0.1'].includes(hostname) &&
        ['3000', '5500', '5501', '5502'].includes(port);
    const user = auth.currentUser;
    if (!user) throw new Error('Admin hisobiga qayta kiring.');

    const endpoint = isLocal
        ? `http://${hostname}:3000/api/manage-admin-staff`
        : '/api/manage-admin-staff';
    const headers = { 'Content-Type': 'application/json' };
    headers.Authorization = `Bearer ${await user.getIdToken()}`;
    const response = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify(data)
    });

    let result;
    try {
        result = await response.json();
    } catch (error) {
        throw new Error('Backend javobi noto‘g‘ri formatda.');
    }
    if (!response.ok || !result.success) {
        throw new Error(result.message || 'Xodim ruxsatini saqlab bo‘lmadi.');
    }
    return result;
}

function setAdminRoleStatus(message, isError) {
    adminRoleStatus.textContent = message;
    adminRoleStatus.classList.toggle('is-error', Boolean(isError));
}

function setAdminRolePermissions(sections) {
    const selected = new Set(sections);
    adminRoleForm.querySelectorAll('input[name="roleSections"]').forEach(function (checkbox) {
        checkbox.checked = selected.has(checkbox.value);
    });
}

function resetAdminRoleForm() {
    adminRoleForm.reset();
    adminRoleForm.elements.editingRole.value = '';
    adminRoleSaveButton.textContent = 'Rol qo‘shish';
    adminRoleCancelButton.hidden = true;
    setAdminRolePermissions([]);
}

function refreshAdminRoleSelect() {
    const currentValue = adminStaffRoleSelect.value;
    adminStaffRoleSelect.replaceChildren();
    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = 'Rolni tanlang';
    adminStaffRoleSelect.appendChild(placeholder);
    Object.keys(adminRoleTemplates).forEach(function (roleName) {
        const option = document.createElement('option');
        option.value = roleName;
        option.textContent = roleName;
        adminStaffRoleSelect.appendChild(option);
    });
    if (Object.hasOwn(adminRoleTemplates, currentValue)) {
        adminStaffRoleSelect.value = currentValue;
    }
}

function renderAdminRoles(roles) {
    adminRoleTemplates = {};
    roles.forEach(function (role) {
        adminRoleTemplates[role.name] = role.sections;
    });
    refreshAdminRoleSelect();
    adminRoleList.replaceChildren();

    if (roles.length === 0) {
        const row = document.createElement('tr');
        const cell = document.createElement('td');
        cell.colSpan = 3;
        cell.className = 'table-empty';
        cell.textContent = 'Rollar hali yo‘q.';
        row.appendChild(cell);
        adminRoleList.appendChild(row);
        return;
    }

    roles.forEach(function (role) {
        const row = document.createElement('tr');
        const nameCell = document.createElement('td');
        nameCell.textContent = role.name;
        const permissionsCell = document.createElement('td');
        permissionsCell.textContent = role.sections
            .map(section => adminSectionLabels[section])
            .filter(Boolean)
            .join(', ');
        const actionsCell = document.createElement('td');

        const editButton = document.createElement('button');
        editButton.type = 'button';
        editButton.className = 'admin-staff-edit';
        editButton.innerHTML = '<i class="fa-solid fa-pen-to-square" aria-hidden="true"></i>';
        editButton.title = 'Tahrirlash';
        editButton.setAttribute('aria-label', 'Tahrirlash');
        editButton.addEventListener('click', function () {
            adminRoleForm.elements.editingRole.value = role.name;
            adminRoleForm.elements.roleName.value = role.name;
            setAdminRolePermissions(role.sections);
            adminRoleSaveButton.textContent = 'Saqlash';
            adminRoleCancelButton.hidden = false;
            setAdminRoleStatus('', false);
            adminRoleForm.scrollIntoView({ behavior: 'smooth', block: 'center' });
        });

        const removeButton = document.createElement('button');
        removeButton.type = 'button';
        removeButton.className = 'admin-staff-remove';
        removeButton.innerHTML = '<i class="fa-solid fa-trash" aria-hidden="true"></i>';
        removeButton.title = 'O‘chirish';
        removeButton.setAttribute('aria-label', 'O‘chirish');
        removeButton.addEventListener('click', async function () {
            if (!window.confirm(`"${role.name}" rolini o‘chirasizmi?`)) return;
            removeButton.disabled = true;
            setAdminRoleStatus('Rol o‘chirilmoqda...', false);
            try {
                const endpoint = getAdminLocalBackendUrl(
                    `/api/admin/roles/${encodeURIComponent(role.name)}`
                );
                const response = await fetch(endpoint, {
                    method: 'DELETE',
                    headers: await getAdminApiHeaders()
                });
                const result = await response.json();
                if (!response.ok || !result.success) throw new Error(result.message || 'Rol o‘chirilmadi.');
                renderAdminRoles(result.roles);
                resetAdminRoleForm();
                setAdminRoleStatus('Rol o‘chirildi.', false);
            } catch (error) {
                console.error('Rol o‘chirilmadi:', error);
                setAdminRoleStatus(error.message || 'Rol o‘chirilmadi.', true);
                removeButton.disabled = false;
            }
        });

        actionsCell.append(editButton, removeButton);
        row.append(nameCell, permissionsCell, actionsCell);
        adminRoleList.appendChild(row);
    });
}

async function loadAdminRoles() {
    if (!isAdminBoss) return;
    try {
        const endpoint = getAdminLocalBackendUrl('/api/admin/roles');
        const response = await fetch(endpoint);
        const result = await response.json();
        if (!response.ok || !result.success) throw new Error(result.message || 'Rollar yuklanmadi.');
        renderAdminRoles(result.roles);
    } catch (error) {
        console.error('Rollar yuklanmadi:', error);
        setAdminRoleStatus(error.message || 'Rollar yuklanmadi.', true);
    }
}

adminRoleForm.addEventListener('submit', async function (event) {
    event.preventDefault();
    if (!isAdminBoss) {
        setAdminRoleStatus('Rollarni faqat boshliq boshqarishi mumkin.', true);
        return;
    }
    const formData = new FormData(adminRoleForm);
    const name = String(formData.get('roleName') || '').trim();
    const sections = Array.from(adminRoleForm.querySelectorAll('input[name="roleSections"]:checked'))
        .map(checkbox => checkbox.value);
    if (!name) {
        setAdminRoleStatus('Rol nomini kiriting.', true);
        return;
    }
    if (sections.length === 0) {
        setAdminRoleStatus('Kamida bitta ruxsat tanlang.', true);
        return;
    }

    const editingRole = String(formData.get('editingRole') || '').trim();
    const endpoint = getAdminLocalBackendUrl(editingRole
        ? `/api/admin/roles/${encodeURIComponent(editingRole)}`
        : '/api/admin/roles');
    adminRoleSaveButton.disabled = true;
    adminRoleCancelButton.disabled = true;
    setAdminRoleStatus(editingRole ? 'Rol saqlanmoqda...' : 'Rol qo‘shilmoqda...', false);
    try {
        const response = await fetch(endpoint, {
            method: editingRole ? 'PUT' : 'POST',
            headers: await getAdminApiHeaders({ 'Content-Type': 'application/json' }),
            body: JSON.stringify({ name, sections })
        });
        const result = await response.json();
        if (!response.ok || !result.success) throw new Error(result.message || 'Rol saqlanmadi.');
        renderAdminRoles(result.roles);
        resetAdminRoleForm();
        setAdminRoleStatus(editingRole ? 'Rol saqlandi.' : 'Rol qo‘shildi.', false);
    } catch (error) {
        console.error('Rol saqlanmadi:', error);
        setAdminRoleStatus(error.message || 'Rol saqlanmadi.', true);
    } finally {
        adminRoleSaveButton.disabled = false;
        adminRoleCancelButton.disabled = false;
    }
});

adminRoleCancelButton.addEventListener('click', function () {
    resetAdminRoleForm();
    setAdminRoleStatus('', false);
});

function setAdminStaffStatus(message, isError) {
    adminStaffStatus.textContent = message;
    adminStaffStatus.classList.toggle('is-error', Boolean(isError));
}

function setAdminStaffPermissions(sections) {
    const selectedSections = new Set(sections);
    adminStaffForm.querySelectorAll('input[name="sections"]').forEach(function (checkbox) {
        checkbox.checked = selectedSections.has(checkbox.value);
    });
}

function updateAdminStaffRoleFields() {
    const isRoleMode = adminStaffForm.elements.roleMode.value === 'role';
    adminStaffRoleLabel.hidden = !isRoleMode;
    adminStaffRoleLabel.style.display = isRoleMode ? '' : 'none';
    adminStaffRoleSelect.required = isRoleMode;
    adminStaffRoleSelect.disabled = !isRoleMode;
    adminStaffCustomRoleLabel.hidden = isRoleMode;
    adminStaffCustomRoleLabel.style.display = isRoleMode ? 'none' : '';
    adminStaffCustomRoleInput.required = !isRoleMode;
    adminStaffCustomRoleInput.disabled = isRoleMode;
    if (isRoleMode) adminStaffCustomRoleInput.value = '';
    else adminStaffRoleSelect.value = '';
}

adminStaffForm.querySelectorAll('input[name="roleMode"]').forEach(function (radio) {
    radio.addEventListener('change', updateAdminStaffRoleFields);
});

adminStaffRoleSelect.addEventListener('change', function () {
    const sections = adminRoleTemplates[adminStaffRoleSelect.value] || [];
    setAdminStaffPermissions(sections);
});

function resetAdminStaffForm() {
    adminStaffForm.reset();
    adminStaffForm.dataset.editingUid = '';
    adminStaffForm.elements.email.readOnly = false;
    adminStaffSaveButton.textContent = 'Xodim qo‘shish';
    adminStaffCancelButton.hidden = true;
    adminStaffForm.elements.roleMode.value = 'role';
    adminStaffRoleSelect.value = '';
    adminStaffCustomRoleLabel.hidden = true;
    adminStaffCustomRoleLabel.style.display = 'none';
    adminStaffRoleLabel.hidden = false;
    adminStaffRoleLabel.style.display = '';
    adminStaffRoleSelect.required = true;
    adminStaffRoleSelect.disabled = false;
    adminStaffCustomRoleInput.required = false;
    adminStaffCustomRoleInput.disabled = true;
    setAdminStaffPermissions([]);
}

function renderAdminStaff(staff) {
    adminStaffList.replaceChildren();
    if (staff.length === 0) {
        const row = document.createElement('tr');
        const cell = document.createElement('td');
        cell.className = 'table-empty';
        cell.colSpan = 4;
        cell.textContent = 'Xodimlar ro‘yxati bo‘sh.';
        row.appendChild(cell);
        adminStaffList.appendChild(row);
        return;
    }

    staff.forEach(function (member) {
        const row = document.createElement('tr');
        const accountCell = document.createElement('td');
        accountCell.textContent = member.displayName
            ? `${member.displayName} · ${member.email}`
            : member.email;
        const roleCell = document.createElement('td');
        roleCell.textContent = member.roleName;
        const permissionsCell = document.createElement('td');
        permissionsCell.textContent = member.isBoss
            ? 'Barcha bo‘limlar'
            : member.sections.map(section => adminSectionLabels[section]).filter(Boolean).join(', ');
        const actionsCell = document.createElement('td');
        if (!member.isBoss) {
            const editButton = document.createElement('button');
            editButton.type = 'button';
            editButton.className = 'admin-staff-edit';
            editButton.innerHTML = '<i class="fa-solid fa-pen-to-square" aria-hidden="true"></i>';
            editButton.title = 'Tahrirlash';
            editButton.setAttribute('aria-label', 'Tahrirlash');
            editButton.addEventListener('click', function () {
                adminStaffForm.dataset.editingUid = member.uid;
                adminStaffForm.elements.email.value = member.email;
                adminStaffForm.elements.email.readOnly = true;
                const hasTemplate = Object.hasOwn(adminRoleTemplates, member.roleName);
                adminStaffForm.elements.roleMode.value = hasTemplate ? 'role' : 'status';
                adminStaffRoleSelect.value = hasTemplate ? member.roleName : '';
                adminStaffCustomRoleInput.value = hasTemplate ? '' : member.roleName;
                updateAdminStaffRoleFields();
                setAdminStaffPermissions(member.sections);
                adminStaffSaveButton.textContent = 'Saqlash';
                adminStaffCancelButton.hidden = false;
                setAdminStaffStatus('', false);
                adminStaffForm.scrollIntoView({ behavior: 'smooth', block: 'center' });
            });

            const removeButton = document.createElement('button');
            removeButton.type = 'button';
            removeButton.className = 'admin-staff-remove';
            removeButton.innerHTML = '<i class="fa-solid fa-trash" aria-hidden="true"></i>';
            removeButton.title = 'O‘chirish';
            removeButton.setAttribute('aria-label', 'O‘chirish');
            removeButton.addEventListener('click', async function () {
                if (!window.confirm(`${member.email} admin ruxsatini olib tashlaysizmi?`)) return;
                removeButton.disabled = true;
                setAdminStaffStatus('Xodim ruxsati olib tashlanmoqda...', false);
                try {
                    await manageAdminStaff({ action: 'remove', uid: member.uid });
                    setAdminStaffStatus('Xodimning admin ruxsati olib tashlandi.', false);
                    await loadAdminStaff();
                } catch (error) {
                    console.error('Xodim ruxsati olib tashlanmadi:', error);
                    setAdminStaffStatus(error.message || 'Xodim ruxsatini olib tashlab bo‘lmadi.', true);
                    removeButton.disabled = false;
                }
            });
            actionsCell.append(editButton, removeButton);
        } else {
            actionsCell.textContent = 'Asosiy boshliq';
        }
        row.append(accountCell, roleCell, permissionsCell, actionsCell);
        adminStaffList.appendChild(row);
    });
}

async function loadAdminStaff() {
    if (!isAdminBoss) return;
    adminStaffList.innerHTML = '<tr><td class="table-empty" colspan="4">Xodimlar yuklanmoqda...</td></tr>';
    try {
        const result = await manageAdminStaff({ action: 'list' });
        renderAdminStaff(result.staff);
    } catch (error) {
        console.error('Adminlar va xodimlar ro‘yxati yuklanmadi:', error);
        adminStaffList.innerHTML = '<tr><td class="table-empty" colspan="4">Xodimlar ro‘yxatini yuklab bo‘lmadi.</td></tr>';
        setAdminStaffStatus(error.message || 'Xodimlar ro‘yxatini yuklab bo‘lmadi.', true);
    }
}

adminStaffForm.addEventListener('submit', async function (event) {
    event.preventDefault();
    if (!isAdminBoss) {
        setAdminStaffStatus('Xodim ruxsatlarini faqat boshliq boshqarishi mumkin.', true);
        return;
    }

    const formData = new FormData(adminStaffForm);
    const roleMode = String(formData.get('roleMode') || 'role');
    const roleName = roleMode === 'status'
        ? String(formData.get('customRoleName') || '').trim()
        : String(formData.get('roleName') || '');
    if (!roleName) {
        setAdminStaffStatus('Rol nomini tanlang yoki kiriting.', true);
        return;
    }
    const sections = Array.from(adminStaffForm.querySelectorAll('input[name="sections"]:checked'))
        .map(checkbox => checkbox.value);
    if (sections.length === 0) {
        setAdminStaffStatus('Kamida bitta bo‘limga ruxsat bering.', true);
        return;
    }

    adminStaffSaveButton.disabled = true;
    adminStaffCancelButton.disabled = true;
    setAdminStaffStatus('Xodim ruxsati saqlanmoqda...', false);
    try {
        await manageAdminStaff({
            action: 'save',
            email: String(formData.get('email') || '').trim(),
            roleName,
            sections
        });
        resetAdminStaffForm();
        setAdminStaffStatus('Xodim ruxsati saqlandi. O‘zgarishlar kuchga kirishi uchun xodim qayta kirishi kerak.', false);
        await loadAdminStaff();
    } catch (error) {
        console.error('Xodim ruxsati saqlanmadi:', error);
        setAdminStaffStatus(error.message || 'Xodim ruxsatini saqlab bo‘lmadi.', true);
    } finally {
        adminStaffSaveButton.disabled = false;
        adminStaffCancelButton.disabled = false;
    }
});

adminStaffCancelButton.addEventListener('click', function () {
    resetAdminStaffForm();
    setAdminStaffStatus('', false);
});

function activateAdminSession(user, permissions, isBoss, includeCloud) {
    window.clearInterval(productRequestsTimer);
    isAdminBoss = isBoss;
    currentAdminSections = new Set(permissions);
    sectionButtons.forEach(function (button) {
        button.hidden = !canOpenAdminSection(button.dataset.adminSection);
    });
    adminStaffPanel.hidden = !isAdminBoss;
    if (isAdminBoss) {
        loadAdminStaff();
        loadAdminRoles();
    }

    adminUserName.textContent = user.displayName || user.email?.split('@')[0] || 'Lokal admin';
    adminUserEmail.textContent = user.email || 'Lokal backend';
    access.hidden = true;
    shell.hidden = false;
    restoreAdminSection();

    startAdminRecords(includeCloud);
    if (canOpenAdminSection('product-requests')) {
        loadProductRequests();
        productRequestsTimer = window.setInterval(loadProductRequests, 5000);
    } else {
        productRequests = [];
        productRequestList.replaceChildren();
    }
    if (includeCloud && canOpenAdminSection('ratings')) {
        startAdminRatings();
    } else {
        unsubscribeAdminRatings.forEach(function (unsubscribe) { unsubscribe(); });
        unsubscribeAdminRatings.length = 0;
    }
    if (canOpenAdminSection('warehouse')) loadWarehouseItems();
    if (canOpenAdminSection('products')) {
        loadAdminCategories();
        loadCatalogMenu();
        loadAdminUnits();
    }
    if (includeCloud && canOpenAdminSection('pro')) loadProSettings();
    if (includeCloud && canOpenAdminSection('promotions')) startAdminPromotions();
}

function denyAdminAccess(error) {
    if (error) console.error('Admin ruxsatlari tekshirilmadi:', error);
    window.clearInterval(productRequestsTimer);
    unsubscribeAdminRatings.forEach(function (unsubscribe) { unsubscribe(); });
    unsubscribeAdminRatings.length = 0;
    unsubscribeAdminRecords.forEach(function (unsubscribe) { unsubscribe(); });
    unsubscribeAdminRecords.length = 0;
    window.clearInterval(localOrdersTimer);
    isAdminBoss = false;
    currentAdminSections = new Set();
    sectionButtons.forEach(button => { button.hidden = true; });
    adminStaffPanel.hidden = true;
    shell.hidden = true;
    access.hidden = false;
    access.innerHTML = `
        <div class="admin-access-card">
            <h1>Kirish rad etildi</h1>
            <p>Bu sahifani ochish uchun boshliqdan ruxsat oling.</p>
        </div>
    `;
}

onAuthStateChanged(auth, async function (user) {
    activeAdminUser = user;
    if (user) {
        try {
            const token = await user.getIdTokenResult(true);
            if (activeAdminUser !== user) return;
            const isBoss = user.email?.toLowerCase() === adminEmail;
            const permissions = isBoss
                ? allAdminSectionIds
                : Array.isArray(token.claims.adminSections)
                    ? token.claims.adminSections.filter(section =>
                        Object.prototype.hasOwnProperty.call(adminSectionLabels, section)
                    )
                    : [];
            if (isBoss || permissions.length > 0) {
                activateAdminSession(user, permissions, isBoss, true);
                return;
            }
        } catch (error) {
            if (activeAdminUser !== user) return;
            denyAdminAccess(error);
            return;
        }
    }

    if (isLocalAdminHost() && !user) {
        activateAdminSession(null, allAdminSectionIds.filter(section => section !== 'system'), false, false);
        return;
    }
    denyAdminAccess();
});

function leaveAdminPage(event) {
    event.preventDefault();
    if (window.parent !== window) {
        window.parent.postMessage({ type: 'site:spa-navigate', to: '/' }, window.location.origin);
        return;
    }
    window.location.assign('./index.html');
}

document.querySelector('#admin-logout').addEventListener('click', leaveAdminPage);
document.querySelector('.admin-brand')?.addEventListener('click', leaveAdminPage);
