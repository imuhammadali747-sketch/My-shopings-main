import { auth, db } from './firebase-client.js';
import { onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js';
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
const access = document.querySelector('#admin-access');
const sectionButtons = document.querySelectorAll('[data-admin-section]');
const sections = document.querySelectorAll('.admin-view');
const currentSectionHeading = document.querySelector('#admin-current-section');
const currentSectionIcon = document.querySelector('#admin-current-icon');
const adminUserName = document.querySelector('#admin-user-name');
const adminUserEmail = document.querySelector('#admin-user-email');
const notificationList = document.querySelector('#notification-list');
const notificationListStatus = document.querySelector('#notification-list-status');
const notificationSettingsStatus = document.querySelector('#notification-settings-status');
const notificationFilter = document.querySelector('#notification-filter');
const notificationSettings = {
    newOrder: true,
    newUser: true,
    newRating: true,
    newMessage: true,
    telegramEnabled: true
};
let notifications = [];
let unsubscribeNotifications;
const unsubscribeAdminRatings = [];
const unsubscribeAdminRecords = [];
let adminOrders = [];
let cloudAdminOrders = [];
let localAdminOrders = [];
let adminUsers = [];
let localOrdersTimer;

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
        if (isMobileAdminLayout()) setSidebarState(false);
    });
});

function setNotificationStatus(element, message, isError) {
    element.textContent = message;
    element.classList.toggle('is-error', Boolean(isError));
}

function renderNotifications() {
    const filter = notificationFilter.value;
    const visibleNotifications = notifications.filter(function (notification) {
        if (filter === 'unread') return !notification.read;
        if (filter === 'read') return notification.read;
        return true;
    });

    notificationList.replaceChildren();
    if (visibleNotifications.length === 0) {
        const empty = document.createElement('p');
        empty.className = 'notification-empty';
        empty.textContent = filter === 'all' ? 'Hozircha xabarnoma yo‘q.' : 'Bu holatda xabarnoma topilmadi.';
        notificationList.appendChild(empty);
        return;
    }

    visibleNotifications.forEach(function (notification) {
        const item = document.createElement('article');
        item.className = `notification-item${notification.read ? '' : ' is-unread'}`;
        const header = document.createElement('div');
        header.className = 'notification-item-header';
        const title = document.createElement('h5');
        title.textContent = notification.title || 'Yangi xabarnoma';
        const time = document.createElement('time');
        if (notification.createdAt?.toDate) {
            const date = notification.createdAt.toDate();
            time.dateTime = date.toISOString();
            time.textContent = date.toLocaleString('uz-UZ');
        } else {
            time.textContent = 'Hozirgina';
        }
        header.append(title, time);

        const body = document.createElement('p');
        body.textContent = notification.body || '';
        const toggleRead = document.createElement('button');
        toggleRead.type = 'button';
        toggleRead.textContent = notification.read ? 'O‘qilmagan qilish' : 'O‘qilgan qilish';
        toggleRead.addEventListener('click', async function () {
            toggleRead.disabled = true;
            try {
                await updateDoc(doc(db, 'notifications', notification.id), {
                    read: !notification.read,
                    readAt: serverTimestamp()
                });
            } catch (error) {
                console.error('Xabarnoma holati saqlanmadi:', error);
                setNotificationStatus(notificationListStatus, 'Xabarnoma holatini saqlab bo‘lmadi.', true);
                toggleRead.disabled = false;
            }
        });
        item.append(header, body, toggleRead);
        notificationList.appendChild(item);
    });
}

async function loadNotificationSettings() {
    try {
        const snapshot = await getDoc(doc(db, 'notificationSettings', 'admin'));
        const savedSettings = snapshot.exists() ? snapshot.data() : {};
        Object.keys(notificationSettings).forEach(function (key) {
            const value = typeof savedSettings[key] === 'boolean' ? savedSettings[key] : notificationSettings[key];
            const input = document.querySelector(`[data-notification-setting="${key}"]`);
            input.checked = value;
        });
        setNotificationStatus(notificationSettingsStatus, '', false);
    } catch (error) {
        console.error('Xabarnoma sozlamalari yuklanmadi:', error);
        setNotificationStatus(notificationSettingsStatus, 'Sozlamalarni yuklab bo‘lmadi. Firestore ruxsatlarini tekshiring.', true);
    }
}

async function saveNotificationSettings() {
    const button = document.querySelector('#save-notification-settings');
    const settings = {};
    Object.keys(notificationSettings).forEach(function (key) {
        settings[key] = document.querySelector(`[data-notification-setting="${key}"]`).checked;
    });
    button.disabled = true;
    setNotificationStatus(notificationSettingsStatus, 'Sozlamalar saqlanmoqda...', false);

    try {
        await setDoc(doc(db, 'notificationSettings', 'admin'), settings, { merge: true });
        setNotificationStatus(notificationSettingsStatus, 'Xabarnoma sozlamalari saqlandi.', false);
    } catch (error) {
        console.error('Xabarnoma sozlamalari saqlanmadi:', error);
        setNotificationStatus(notificationSettingsStatus, 'Sozlamalarni saqlab bo‘lmadi. Firestore ruxsatlarini tekshiring.', true);
    } finally {
        button.disabled = false;
    }
}

async function markAllNotificationsRead() {
    const button = document.querySelector('#mark-all-notifications-read');
    button.disabled = true;
    try {
        const unread = await getDocs(query(collection(db, 'notifications'), where('read', '==', false)));
        const documents = unread.docs;
        for (let index = 0; index < documents.length; index += 450) {
            const batch = writeBatch(db);
            documents.slice(index, index + 450).forEach(function (notification) {
                batch.update(notification.ref, { read: true, readAt: serverTimestamp() });
            });
            await batch.commit();
        }
        setNotificationStatus(notificationListStatus, `${documents.length} ta xabarnoma o‘qilgan qilindi.`, false);
    } catch (error) {
        console.error('Barcha xabarnomalar o‘qilgan qilinmadi:', error);
        setNotificationStatus(notificationListStatus, 'Xabarnomalarni yangilab bo‘lmadi.', true);
    } finally {
        button.disabled = false;
    }
}

function startAdminNotifications() {
    loadNotificationSettings();
    if (unsubscribeNotifications) unsubscribeNotifications();
    unsubscribeNotifications = onSnapshot(
        query(collection(db, 'notifications'), orderBy('createdAt', 'desc'), limit(100)),
        function (snapshot) {
            notifications = snapshot.docs.map(function (item) {
                return { id: item.id, ...item.data() };
            });
            setNotificationStatus(notificationListStatus, `${notifications.filter(item => !item.read).length} ta o‘qilmagan xabarnoma.`, false);
            renderNotifications();
        },
        function (error) {
            console.error('Xabarnomalar yuklanmadi:', error);
            setNotificationStatus(notificationListStatus, 'Xabarnomalarni yuklab bo‘lmadi. Firestore ruxsatlarini tekshiring.', true);
        }
    );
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
    statusCell.appendChild(statusSelect);
    async function submitSchedule(button, status, successIcon, successText) {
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
            const response = await fetch(endpoint, {
                method: 'POST',
                headers,
                body: JSON.stringify({
                    orderId: order.id,
                    status,
                    scheduledAt: scheduledInput.value
                        ? new Date(scheduledInput.value).toISOString()
                        : null
                })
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
    return null;
}

function setProductStatus(message, isError) {
    const status = document.querySelector('#product-editor-status');
    status.textContent = message;
    status.classList.toggle('is-error', Boolean(isError));
}

function resetProductEditor() {
    const form = document.querySelector('#product-editor-form');
    form.reset();
    form.elements.id.disabled = false;
    form.elements.active.checked = true;
    const nextDisplayId = adminProducts.reduce(function (maximum, product) {
        return Math.max(maximum, Number(product.displayId) || 0);
    }, 0) + 1;
    form.elements.displayId.value = String(nextDisplayId);
    productEditingId = null;
    document.querySelector('#product-editor-title').textContent = 'Yangi mahsulot qo‘shish';
    document.querySelector('#product-save-button').textContent = 'Qo‘shish';
    document.querySelector('#product-cancel-button').hidden = true;
}

function fillProductEditor(product) {
    const form = document.querySelector('#product-editor-form');
    productEditingId = product.id;
    form.elements.id.value = product.id || '';
    form.elements.id.disabled = true;
    form.elements.displayId.value = String(product.displayId || '');
    form.elements.name.value = product.name || '';
    form.elements.category.value = product.category || '';
    form.elements.price.value = String(product.price || '');
    form.elements.unit.value = product.unit || '';
    form.elements.imageUrl.value = product.imageUrl || '';
    form.elements.badge.value = product.badge || '';
    form.elements.active.checked = product.active !== false;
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
            const response = await fetch(endpoint, { method: 'DELETE' });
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
    list.replaceChildren();
    status.textContent = `${adminProducts.length} ta mahsulot`;
    if (adminProducts.length === 0) {
        const empty = document.createElement('p');
        empty.className = 'product-admin-empty';
        empty.textContent = 'Hozircha mahsulotlar yo‘q.';
        list.appendChild(empty);
        return;
    }
    adminProducts.forEach(function (product) {
        list.appendChild(createProductAdminCard(product));
    });
}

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
    out: 'Qolmagan'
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
    state.className = `warehouse-state${item.status === 'low' ? ' is-low' : item.status === 'out' ? ' is-out' : ''}`;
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
            await deleteDoc(doc(db, 'warehouseItems', item.id));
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
        const snapshot = await getDocs(collection(db, 'warehouseItems'));
        warehouseItems = snapshot.docs.map(function (item) {
            return { id: item.id, ...item.data() };
        }).sort(function (left, right) {
            return left.name.localeCompare(right.name, 'uz');
        });
        renderWarehouseItems();
    } catch (error) {
        console.error('Ombor mahsulotlari yuklanmadi:', error);
        listStatus.textContent = 'Ombor mahsulotlarini yuklab bo‘lmadi.';
        setWarehouseEditorStatus('Ombor ma’lumotlarini yuklab bo‘lmadi. Firebase ruxsatlarini tekshiring.', true);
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
        imageUrl: String(formData.get('imageUrl') || '').trim(),
        updatedAt: serverTimestamp()
    };

    if (!item.name || !Object.hasOwn(warehouseBranches, item.branch) ||
        !Number.isFinite(item.price) || item.price < 0 ||
        !Object.hasOwn(warehouseStatuses, item.status) || !item.imageUrl) {
        setWarehouseEditorStatus('Barcha maydonlarni to‘g‘ri to‘ldiring.', true);
        return;
    }

    const saveButton = document.querySelector('#warehouse-save-button');
    const cancelButton = document.querySelector('#warehouse-cancel-button');
    saveButton.disabled = true;
    cancelButton.disabled = true;
    setWarehouseEditorStatus(warehouseEditingId ? 'Ombor ma’lumoti saqlanmoqda...' : 'Mahsulot omborga qo‘shilmoqda...', false);
    try {
        if (warehouseEditingId) {
            await updateDoc(doc(db, 'warehouseItems', warehouseEditingId), item);
            setWarehouseEditorStatus('Ombor ma’lumoti saqlandi.', false);
        } else {
            await addDoc(collection(db, 'warehouseItems'), {
                ...item,
                createdAt: serverTimestamp()
            });
            setWarehouseEditorStatus('Mahsulot omborga qo‘shildi.', false);
        }
        resetWarehouseEditor();
        await loadWarehouseItems();
    } catch (error) {
        console.error('Ombor ma’lumoti saqlanmadi:', error);
        setWarehouseEditorStatus('Ombor ma’lumotini saqlab bo‘lmadi. Firebase ruxsatlarini tekshiring.', true);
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
        badge: String(formData.get('badge') || '').trim(),
        active: form.elements.active.checked,
        order: existingProduct?.order ?? adminProducts.length
    };

    const endpoint = getAdminLocalBackendUrl(`/api/products/${encodeURIComponent(productId)}`);
    if (!endpoint) {
        setProductStatus('Mahsulot qo‘shish uchun lokal backendni ishga tushiring.', true);
        return;
    }

    saveButton.disabled = true;
    cancelButton.disabled = true;
    setProductStatus(productEditingId ? 'Mahsulot saqlanmoqda...' : 'Mahsulot qo‘shilmoqda...', false);
    try {
        const response = await fetch(endpoint, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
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
                createTableCell(order.id.slice(0, 8)),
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
                createTableCell(order.id.slice(0, 8)),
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

    if (includeCloud) {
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

    loadLocalAdminOrders();
    localOrdersTimer = window.setInterval(loadLocalAdminOrders, 5000);
    loadAdminProducts();

    if (includeCloud) {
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
            document.querySelector('#admin-dashboard-rating').textContent =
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
        query(collection(db, 'productRatingStats'), orderBy('average', 'desc'), limit(5)),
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

notificationFilter.addEventListener('change', renderNotifications);
document.querySelector('#save-notification-settings').addEventListener('click', saveNotificationSettings);
document.querySelector('#mark-all-notifications-read').addEventListener('click', markAllNotificationsRead);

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
let warehouseEditingId = null;
let warehouseItems = [];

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

onAuthStateChanged(auth, function (user) {
    if (user?.email?.toLowerCase() === adminEmail) {
        adminUserName.textContent = user.displayName || user.email.split('@')[0];
        adminUserEmail.textContent = user.email;
        access.hidden = true;
        shell.hidden = false;
        startAdminNotifications();
        startAdminRecords();
        startAdminRatings();
        loadWarehouseItems();
        loadProSettings();
        startAdminPromotions();
        return;
    }

    if (isLocalAdminHost() && !user) {
        adminUserName.textContent = 'Lokal admin';
        adminUserEmail.textContent = 'Lokal backend';
        access.hidden = true;
        shell.hidden = false;
        document.querySelector('#warehouse-list-status').textContent = 'Ombor uchun Firebase admin hisobiga kiring.';
        startAdminRecords(false);
        return;
    }

    if (unsubscribeNotifications) {
        unsubscribeNotifications();
        unsubscribeNotifications = undefined;
    }
    unsubscribeAdminRatings.forEach(function (unsubscribe) { unsubscribe(); });
    unsubscribeAdminRatings.length = 0;
    unsubscribeAdminRecords.forEach(function (unsubscribe) { unsubscribe(); });
    unsubscribeAdminRecords.length = 0;
    shell.hidden = true;
    access.hidden = false;
    access.innerHTML = `
        <div class="admin-access-card">
            <h1>Kirish rad etildi</h1>
            <p>Bu sahifa faqat admin uchun mavjud.</p>
        </div>
    `;
});

document.querySelector('#admin-logout').addEventListener('click', function () {
    window.location.assign('./index.html');
});
