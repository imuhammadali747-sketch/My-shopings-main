const path = require('path');
const fs = require('fs/promises');
const { randomUUID } = require('node:crypto');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const express = require('express');
const nodemailer = require('nodemailer');
const TelegramBot = require('node-telegram-bot-api');
const axios = require('axios');
const generateProductBack = require('./netlify/functions/_shared/generate-product-back');
const submitOrderFunction = require('./netlify/functions/submit-order');
const manageAdminStaffFunction = require('./netlify/functions/manage-admin-staff');
const clickProStartFunction = require('./netlify/functions/click-pro-start');
const clickMerchantCallbackFunction = require('./netlify/functions/click-merchant-callback');
const { getFirebaseAdmin } = require('./netlify/functions/_shared/firebase-admin');
const { createApprovedProduct, parseProductRequestCaption } = require('./product-request-helpers');

const app = express();
const PORT = process.env.PORT || 3000;
const uploadedImagesDirectory = path.join(__dirname, 'uploads');
const deploymentAssetsUploadsDirectory = path.join(__dirname, 'deployment-assets', 'uploads');
const maxTelegramProductImageSize = 5 * 1024 * 1024;
const allowedProductRequesterIds = new Set(
    (process.env.TELEGRAM_PRODUCT_REQUEST_ALLOWED_IDS || '')
        .split(',')
        .map(value => value.trim())
        .filter(Boolean)
);
const productRequestsEnabled = allowedProductRequesterIds.size > 0;
const uploadedImageExtensions = {
    'image/jpeg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp',
    'image/gif': '.gif'
};
const uploadedMediaExtensions = {
    'video/mp4': '.mp4',
    'video/webm': '.webm',
    'model/gltf-binary': '.glb'
};

async function persistUploadForVercel(sourcePath) {
    await fs.mkdir(deploymentAssetsUploadsDirectory, { recursive: true });
    await fs.copyFile(sourcePath, path.join(deploymentAssetsUploadsDirectory, path.basename(sourcePath)));
}

// Middleware
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true }));
app.use((req, res, next) => {
    if (['/db.json', '/db.json.tmp'].includes(req.path.toLowerCase())) {
        return res.sendStatus(404);
    }
    next();
});
app.get(['/mahsulotlar', '/xizmatlar', '/biz-haqimizda', '/boglanish'], (req, res) => {
    res.sendFile(path.join(__dirname, 'dist', 'index.html'));
});
app.use(express.static(path.join(__dirname, 'dist')));
app.use(express.static(__dirname));
app.use((req, res, next) => {
    const origin = req.headers.origin;
    const allowedOrigins = new Set([
        'http://localhost:5500',
        'http://127.0.0.1:5500',
        'http://localhost:5501',
        'http://127.0.0.1:5501'
    ]);

    let isAllowedOrigin = Boolean(origin && allowedOrigins.has(origin));
    if (origin && !isAllowedOrigin) {
        try {
            const parsedOrigin = new URL(origin);
            isAllowedOrigin = ['localhost', '127.0.0.1', '[::1]'].includes(parsedOrigin.hostname) &&
                ['http:', 'https:'].includes(parsedOrigin.protocol);
        } catch {
            isAllowedOrigin = false;
        }
    }

    if (origin && isAllowedOrigin) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    }

    if (req.method === 'OPTIONS') {
        return res.sendStatus(204);
    }

    next();
});

app.get('/product/:productId', (req, res) => {
    if (!/^[a-zA-Z0-9_-]{1,100}$/.test(req.params.productId)) {
        return res.sendStatus(404);
    }
    res.sendFile(path.join(__dirname, 'dist', 'index.html'));
});

const databaseFile = path.join(__dirname, 'db.json');

async function readDatabase() {
    const contents = await fs.readFile(databaseFile, 'utf8');
    const database = JSON.parse(contents);
    if (!database || typeof database !== 'object' || Array.isArray(database)) {
        throw new Error('db.json noto‘g‘ri formatda.');
    }
    if (!Array.isArray(database.categories)) {
        database.categories = ['Umumiy', 'Santexnika'];
    }
    if (!Array.isArray(database.units)) {
        database.units = ['dona', 'kg', 'metr'];
    }
    if (!database.categoryImages || typeof database.categoryImages !== 'object' ||
        Array.isArray(database.categoryImages)) {
        database.categoryImages = {};
    }
    if (!database.catalogMenu || typeof database.catalogMenu !== 'object' ||
        Array.isArray(database.catalogMenu)) {
        database.catalogMenu = {};
    }
    if (!Array.isArray(database.roles)) {
        database.roles = [];
    }
    if (!Array.isArray(database.products)) database.products = [];
    if (!Array.isArray(database.productRequests)) database.productRequests = [];
    if (!Array.isArray(database.warehouseItems)) database.warehouseItems = [];
    return database;
}

async function writeDatabase(database) {
    const temporaryFile = `${databaseFile}.tmp`;
    await fs.writeFile(temporaryFile, `${JSON.stringify(database, null, 2)}\n`, 'utf8');
    await fs.rename(temporaryFile, databaseFile);
}

const isVercelRuntime = process.env.VERCEL === '1' || Boolean(process.env.VERCEL_ENV);

async function getVercelFirestore() {
    if (!isVercelRuntime &&
        !process.env.FIREBASE_SERVICE_ACCOUNT_JSON &&
        !process.env.FIREBASE_SERVICE_ACCOUNT_JSON_) return null;
    const firebase = getFirebaseAdmin();
    return firebase.firestore();
}

async function saveProductToFirestore(product) {
    try {
        const firestore = await getVercelFirestore();
        if (!firestore) return null;

        const reference = firestore.collection('products').doc(product.id);
        const snapshot = await reference.get();
        const existing = snapshot.exists ? snapshot.data() : {};
        const now = new Date().toISOString();
        const savedProduct = {
            ...existing,
            ...product,
            createdAt: existing.createdAt || now,
            updatedAt: now
        };
        await reference.set(savedProduct, { merge: true });
        return savedProduct;
    } catch (error) {
        console.error('Mahsulot lokal serverdan Firestorega sinxronlanmadi:', error.message);
        return null;
    }
}

async function deleteProductFromFirestore(productId) {
    const firestore = await getVercelFirestore();
    if (!firestore) return false;
    await firestore.collection('products').doc(productId).delete();
    return true;
}

async function getFirestoreCatalogValues(settingId, fallback) {
    const firestore = await getVercelFirestore();
    if (!firestore) return fallback;
    const snapshot = await firestore.collection('catalogSettings').doc(settingId).get();
    const values = snapshot.exists ? snapshot.data()?.values : null;
    return Array.isArray(values) ? values : fallback;
}

function isValidCategoryImageUrl(value) {
    if (typeof value !== 'string' || value.length > 2048) return false;
    if (/^\/uploads\/[a-zA-Z0-9._-]+$/.test(value)) return true;
    try {
        return new URL(value).protocol === 'https:';
    } catch {
        return false;
    }
}

function normalizeCategoryImages(images, categories) {
    if (!images || typeof images !== 'object' || Array.isArray(images)) return {};
    return Object.fromEntries(Object.entries(images).filter(([category, imageUrl]) =>
        categories.includes(category) && isValidCategoryImageUrl(imageUrl)
    ));
}

async function saveLocalOrder(data, orderId) {
    const database = await readDatabase();
    if (!Array.isArray(database.orders)) database.orders = [];

    const items = data.items.map(item => ({
        productId: item.productId,
        name: item.name,
        price: Number(item.price),
        unit: typeof item.unit === 'string' ? item.unit : '',
        quantity: Number(item.quantity)
    }));
    const id = typeof orderId === 'string' && orderId.trim()
        ? orderId.trim()
        : randomUUID();
    const existingOrder = database.orders.find(order => order && order.id === id);
    const savedOrder = {
        id,
        name: data.name,
        phone: data.phone,
        email: data.email || '',
        items,
        totalEstimate: items.reduce((sum, item) => sum + item.price * item.quantity, 0),
        deadlineRequired: data.deadlineRequired === true,
        deadlineDate: data.deadlineRequired === true ? data.deadlineDate || '' : '',
        status: existingOrder?.status || 'new',
        source: 'local',
        createdAt: existingOrder?.createdAt || new Date().toISOString()
    };

    const orderIndex = database.orders.findIndex(order => order && order.id === id);
    if (orderIndex === -1) {
        database.orders.push(savedOrder);
    } else {
        database.orders[orderIndex] = savedOrder;
    }
    await writeDatabase(database);
    return savedOrder;
}

function isLocalRequest(req) {
    return new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']).has(req.socket.remoteAddress);
}

async function requireProductRequestAdmin(req, res, next) {
    if (isLocalRequest(req)) {
        req.productRequestAdmin = { uid: 'local-admin', email: 'local-admin' };
        return next();
    }

    const authorization = req.get('authorization') || '';
    const tokenMatch = authorization.match(/^Bearer\s+(.+)$/i);
    if (!tokenMatch) {
        return res.status(401).json({ success: false, message: 'Admin hisobiga kiring.' });
    }

    try {
        const firebase = getFirebaseAdmin();
        const decodedToken = await firebase.auth().verifyIdToken(tokenMatch[1], true);
        const isBoss = decodedToken.email?.toLowerCase() === 'imuhammadali747@gmail.com';
        const hasPermission = Array.isArray(decodedToken.adminSections) &&
            decodedToken.adminSections.includes('product-requests');
        if (!isBoss && !hasPermission) {
            return res.status(403).json({ success: false, message: 'Mahsulot so‘rovlarini boshqarish ruxsati yo‘q.' });
        }
        req.productRequestAdmin = decodedToken;
        return next();
    } catch (error) {
        if ([
            'auth/id-token-expired',
            'auth/id-token-revoked',
            'auth/argument-error',
            'auth/invalid-id-token'
        ].includes(error.code)) {
            return res.status(401).json({ success: false, message: 'Firebase sessiyasi eskirgan. Qayta kiring.' });
        }
        console.error('Mahsulot so‘rovi admini tekshirilmadi:', error.message);
        return res.status(503).json({ success: false, message: 'Admin tekshiruvi hozircha ishlamayapti.' });
    }
}

async function requireAdminSection(sectionId, req, res, next) {
    if (isLocalRequest(req)) {
        req.adminContext = { uid: 'local-admin', email: 'local-admin' };
        return next();
    }
    const authorization = req.get('authorization') || '';
    const tokenMatch = authorization.match(/^Bearer\s+(.+)$/i);
    if (!tokenMatch) {
        return res.status(401).json({ success: false, message: 'Admin hisobiga kiring.' });
    }
    try {
        const firebase = getFirebaseAdmin();
        const decodedToken = await firebase.auth().verifyIdToken(tokenMatch[1], true);
        const isBoss = decodedToken.email?.toLowerCase() === 'imuhammadali747@gmail.com';
        const hasPermission = Array.isArray(decodedToken.adminSections) &&
            decodedToken.adminSections.includes(sectionId);
        if (!isBoss && !hasPermission) {
            return res.status(403).json({ success: false, message: 'Bu bo‘limni boshqarish ruxsati yo‘q.' });
        }
        req.adminContext = decodedToken;
        return next();
    } catch (error) {
        return res.status(401).json({ success: false, message: 'Admin sessiyasi noto‘g‘ri yoki eskirgan.' });
    }
}

async function authorizeAdminSectionRequest(req, sectionId) {
    if (isLocalRequest(req)) return { uid: 'local-admin', email: 'local-admin' };
    const authorization = req.get('authorization') || '';
    const tokenMatch = authorization.match(/^Bearer\s+(.+)$/i);
    if (!tokenMatch) {
        const error = new Error('Admin hisobiga kiring.');
        error.statusCode = 401;
        throw error;
    }
    const firebase = getFirebaseAdmin();
    const decodedToken = await firebase.auth().verifyIdToken(tokenMatch[1], true);
    const isBoss = decodedToken.email?.toLowerCase() === 'imuhammadali747@gmail.com';
    const hasPermission = Array.isArray(decodedToken.adminSections) &&
        decodedToken.adminSections.includes(sectionId);
    if (!isBoss && !hasPermission) {
        const error = new Error('Bu bo‘limni boshqarish ruxsati yo‘q.');
        error.statusCode = 403;
        throw error;
    }
    return decodedToken;
}

async function authorizeBossRequest(req) {
    if (isLocalRequest(req)) return { uid: 'local-admin', email: 'imuhammadali747@gmail.com' };
    const authorization = req.get('authorization') || '';
    const tokenMatch = authorization.match(/^Bearer\s+(.+)$/i);
    if (!tokenMatch) {
        const error = new Error('Admin hisobiga kiring.');
        error.statusCode = 401;
        throw error;
    }
    const firebase = getFirebaseAdmin();
    const decodedToken = await firebase.auth().verifyIdToken(tokenMatch[1], true);
    if (decodedToken.email?.toLowerCase() !== 'imuhammadali747@gmail.com') {
        const error = new Error('Rollarni faqat boshliq boshqarishi mumkin.');
        error.statusCode = 403;
        throw error;
    }
    return decodedToken;
}

let productRequestMutationQueue = Promise.resolve();

function serializeProductRequestMutation(operation) {
    const result = productRequestMutationQueue.then(operation);
    productRequestMutationQueue = result.catch(() => {});
    return result;
}

function validateProduct(product, id) {
    if (!product || typeof product !== 'object' || Array.isArray(product)) return null;
    if (!/^[a-zA-Z0-9_-]{1,100}$/.test(id)) return null;
    if (typeof product.name !== 'string' || !product.name.trim() || product.name.length > 150) return null;
    if (typeof product.category !== 'string' || !product.category.trim() || product.category.length > 100) return null;
    if (typeof product.price !== 'number' || !Number.isFinite(product.price) || product.price <= 0) return null;
    if (typeof product.unit !== 'string' || !product.unit.trim() || product.unit.length > 30) return null;
    if (typeof product.imageUrl !== 'string' || !product.imageUrl.trim() || product.imageUrl.length > 2048) return null;

    const optionalStringFields = ['badge', 'visualFrontUrl', 'visualBackUrl', 'videoUrl', 'modelUrl'];
    if (optionalStringFields.some(field =>
        product[field] !== undefined && (typeof product[field] !== 'string' || product[field].length > 2048)
    )) return null;
    if (product.images !== undefined &&
        (!Array.isArray(product.images) ||
            product.images.length > 10 ||
            product.images.some(image =>
                typeof image !== 'string' || !image.trim() || image.length > 2048
            ))) return null;
    if (product.order !== undefined && (!Number.isInteger(product.order) || product.order < 0)) return null;
    if (product.active !== undefined && typeof product.active !== 'boolean') return null;
    if (product.displayId !== undefined &&
        (!Number.isInteger(product.displayId) || product.displayId < 1)) return null;

    return {
        id,
        name: product.name.trim(),
        category: product.category.trim(),
        price: product.price,
        unit: product.unit.trim(),
        imageUrl: product.imageUrl.trim(),
        videoUrl: typeof product.videoUrl === 'string' ? product.videoUrl.trim() : '',
        modelUrl: typeof product.modelUrl === 'string' ? product.modelUrl.trim() : '',
        ...(product.displayId !== undefined ? { displayId: product.displayId } : {}),
        ...(product.badge ? { badge: product.badge.trim() } : {}),
        ...(product.visualFrontUrl ? { visualFrontUrl: product.visualFrontUrl } : {}),
        ...(product.visualBackUrl ? { visualBackUrl: product.visualBackUrl } : {}),
        ...(product.images !== undefined
            ? { images: product.images.map(image => image.trim()) }
            : {}),
        ...(product.order !== undefined ? { order: product.order } : {}),
        ...(product.active !== undefined ? { active: product.active } : {})
    };
}

function validateWarehouseItem(item) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return null;
    if (typeof item.name !== 'string' || !item.name.trim() || item.name.length > 150) return null;
    if (!['1-filial', '2-filial', '3-filial', '4-filial', '5-filial'].includes(item.branch)) return null;
    if (typeof item.price !== 'number' || !Number.isFinite(item.price) || item.price < 0) return null;
    if (!['available', 'low', 'out', 'frozen'].includes(item.status)) return null;
    if (typeof item.imageUrl !== 'string' || !item.imageUrl.trim() || item.imageUrl.length > 2048) return null;

    return {
        name: item.name.trim(),
        branch: item.branch,
        price: item.price,
        status: item.status,
        imageUrl: item.imageUrl.trim()
    };
}

function getUniqueLikeUserIds(userIds) {
    if (!Array.isArray(userIds)) return [];
    return [...new Set(userIds.filter(userId =>
        typeof userId === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(userId)
    ))];
}

function toggleProductLikeUser(userIds, userId) {
    const uniqueUserIds = new Set(getUniqueLikeUserIds(userIds));
    const liked = !uniqueUserIds.has(userId);
    if (liked) {
        uniqueUserIds.add(userId);
    } else {
        uniqueUserIds.delete(userId);
    }

    return {
        userIds: [...uniqueUserIds],
        count: uniqueUserIds.size,
        liked
    };
}

function setProductLikeUser(userIds, userId, liked) {
    const uniqueUserIds = new Set(getUniqueLikeUserIds(userIds));
    if (liked) {
        uniqueUserIds.add(userId);
    } else {
        uniqueUserIds.delete(userId);
    }

    return {
        userIds: [...uniqueUserIds],
        count: uniqueUserIds.size,
        liked: uniqueUserIds.has(userId)
    };
}

app.get('/api/products', async (req, res) => {
    try {
        const projectCatalogProduct = product => ({
            id: product.id,
            name: product.name || '',
            category: product.category || '',
            price: Number(product.price) || 0,
            unit: product.unit || 'dona',
            imageUrl: product.imageUrl || product.image || '',
            badge: product.badge || '',
            displayId: product.displayId || product.id,
            images: Array.isArray(product.images) ? product.images : [],
            videoUrl: product.videoUrl || '',
            modelUrl: product.modelUrl || '',
            order: Number.isInteger(product.order) ? product.order : 0,
            active: product.active !== false
        });
        if (isVercelRuntime) {
            const firestore = await getVercelFirestore();
            if (!firestore) throw new Error('Firestore sozlanmagan.');
            const collection = firestore.collection('products');
            const snapshot = await collection.get();
            const catalogProducts = snapshot.docs
                .map(doc => ({ id: doc.id, ...doc.data() }))
                .filter(product => req.query.includeInactive === 'true' || product.active !== false);
            return res.json({ products: catalogProducts.map(projectCatalogProduct) });
        }
        const database = await readDatabase();
        const products = database.products.filter(product =>
            product && (req.query.includeInactive === 'true' || product.active !== false)
        ).map(projectCatalogProduct);
        res.json({ products });
    } catch (error) {
        console.error('Mahsulotlar backenddan o‘qilmadi:', error);
        res.status(500).json({ success: false, message: 'Mahsulotlar backenddan o‘qilmadi.' });
    }
});

app.get('/api/admin/product-requests', requireProductRequestAdmin, async (req, res) => {
    const filter = typeof req.query.status === 'string' ? req.query.status : 'all';
    const allowedStatuses = new Set(['all', 'pending', 'accepted', 'rejected']);
    if (!allowedStatuses.has(filter)) {
        return res.status(400).json({ success: false, message: 'So‘rov holati noto‘g‘ri.' });
    }

    try {
        if (isVercelRuntime) {
            const firestore = await getVercelFirestore();
            if (!firestore) throw new Error('Firestore sozlanmagan.');
            const snapshot = await firestore.collection('productRequests').get();
            const requests = snapshot.docs
                .map(doc => ({ id: doc.id, ...doc.data() }))
                .filter(request => filter === 'all' || request.status === filter)
                .sort((left, right) => String(right.createdAt).localeCompare(String(left.createdAt)));
            return res.json({ success: true, requests });
        }
        const database = await readDatabase();
        const requests = database.productRequests
            .filter(request => filter === 'all' || request.status === filter)
            .sort((left, right) => String(right.createdAt).localeCompare(String(left.createdAt)));
        res.json({ success: true, requests });
    } catch (error) {
        console.error('Mahsulot so‘rovlari yuklanmadi:', error.message);
        res.status(500).json({ success: false, message: 'Mahsulot so‘rovlari yuklanmadi.' });
    }
});

app.post('/api/admin/product-requests/:requestId/approve', requireProductRequestAdmin, async (req, res) => {
    const edited = req.body?.edited;
    const approvedRequestData = edited && typeof edited === 'object' ? {
        code: typeof edited.code === 'string' ? edited.code.trim() : undefined,
        name: typeof edited.name === 'string' ? edited.name.trim() : undefined,
        category: typeof edited.category === 'string' ? edited.category.trim() : undefined,
        unit: typeof edited.unit === 'string' ? edited.unit.trim() : undefined,
        price: Number(edited.price),
        imageUrl: typeof edited.imageUrl === 'string' ? edited.imageUrl.trim() : undefined
    } : null;
    if (approvedRequestData) {
        if (!/^[a-zA-Z0-9_-]{1,100}$/.test(approvedRequestData.code || '') ||
            !approvedRequestData.name || approvedRequestData.name.length > 150 ||
            !approvedRequestData.category || approvedRequestData.category.length > 100 ||
            !approvedRequestData.unit || approvedRequestData.unit.length > 30 ||
            !Number.isSafeInteger(approvedRequestData.price) || approvedRequestData.price <= 0 ||
            (approvedRequestData.imageUrl !== undefined &&
                (approvedRequestData.imageUrl.length === 0 || approvedRequestData.imageUrl.length > 2048))) {
            return res.status(400).json({
                success: false,
                message: 'Tahrirlangan mahsulot kodi, nomi, kategoriyasi, birligi yoki narxi noto‘g‘ri.'
            });
        }
    }

    if (isVercelRuntime) {
        try {
            const firestore = await getVercelFirestore();
            if (!firestore) throw new Error('Firestore sozlanmagan.');
            const requestRef = firestore.collection('productRequests').doc(req.params.requestId);
            const requestSnapshot = await requestRef.get();
            if (!requestSnapshot.exists) {
                return res.status(404).json({ success: false, message: 'Mahsulot so‘rovi topilmadi.' });
            }
            const request = { id: requestSnapshot.id, ...requestSnapshot.data() };
            if (request.status !== 'pending') {
                return res.status(409).json({ success: false, message: 'Bu so‘rov avval ko‘rib chiqilgan.' });
            }
            if (approvedRequestData) Object.assign(request, approvedRequestData);
            const productSnapshot = await firestore.collection('products').doc(request.code).get();
            if (productSnapshot.exists) {
                return res.status(409).json({ success: false, message: 'Bu mahsulot kodi bazada allaqachon mavjud.' });
            }
            const productsSnapshot = await firestore.collection('products').get();
            const existingProducts = productsSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
            let product;
            try {
                product = createApprovedProduct(request, existingProducts, request.imageUrl);
            } catch (error) {
                return res.status(400).json({ success: false, message: error.message });
            }
            const now = new Date().toISOString();
            await firestore.collection('products').doc(request.code).set({
                ...product,
                createdAt: product.createdAt || now,
                updatedAt: now
            });
            await requestRef.set({
                ...request,
                status: 'accepted',
                reviewedAt: now,
                reviewedBy: req.productRequestAdmin?.uid || 'admin'
            }, { merge: true });
            const notificationSent = await notifyProductRequester(
                request,
                `✅ Mahsulot so‘rovingiz qabul qilindi.\n${request.code} — ${request.name}`
            );
            return res.json({ success: true, product, notificationSent });
        } catch (error) {
            console.error('Vercel so‘rovi qabul qilinmadi:', error.message);
            return res.status(error.statusCode || 500).json({
                success: false,
                message: error.message || 'So‘rovni qabul qilib bo‘lmadi.'
            });
        }
    }

    try {
        const result = await serializeProductRequestMutation(async () => {
            const database = await readDatabase();
            const request = database.productRequests.find(item => item.id === req.params.requestId);
            if (!request) {
                const error = new Error('Mahsulot so‘rovi topilmadi.');
                error.statusCode = 404;
                throw error;
            }
            if (request.status !== 'pending') {
                const error = new Error('Bu so‘rov avval ko‘rib chiqilgan.');
                error.statusCode = 409;
                throw error;
            }
            if (approvedRequestData) {
                ['code', 'name', 'category', 'unit', 'price', 'imageUrl'].forEach(function (field) {
                    if (approvedRequestData[field] !== undefined) {
                        request[field] = approvedRequestData[field];
                    }
                });
            }
            const duplicateRequest = database.productRequests.find(item =>
                item.id !== request.id &&
                String(item.code).toLowerCase() === String(request.code).toLowerCase() &&
                ['pending', 'accepted'].includes(item.status)
            );
            if (duplicateRequest) {
                const error = new Error('Bu mahsulot kodi boshqa so‘rovda yoki bazada allaqachon mavjud.');
                error.statusCode = 409;
                throw error;
            }

            let product;
            try {
                product = createApprovedProduct(request, database.products, request.imageUrl);
            } catch (error) {
                error.statusCode = 409;
                throw error;
            }
            database.products.push(product);
            request.status = 'accepted';
            request.reviewedAt = new Date().toISOString();
            request.reviewedBy = req.productRequestAdmin.uid;
            await writeDatabase(database);
            return { product, request: { ...request } };
        });

        const notificationSent = await notifyProductRequester(
            result.request,
            `✅ Mahsulot so‘rovingiz qabul qilindi.\n${result.request.code} — ${result.request.name}`
        );
        res.json({ success: true, product: result.product, notificationSent });
    } catch (error) {
        if (error.statusCode) {
            return res.status(error.statusCode).json({ success: false, message: error.message });
        }
        console.error('Mahsulot so‘rovi qabul qilinmadi:', error.message);
        res.status(500).json({ success: false, message: 'So‘rovni qabul qilib bo‘lmadi.' });
    }
});

app.post('/api/admin/product-requests/:requestId/reject', requireProductRequestAdmin, async (req, res) => {
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
    if (!reason || reason.length > 500) {
        return res.status(400).json({ success: false, message: 'Rad etish sababini kiriting (500 belgigacha).' });
    }

    if (isVercelRuntime) {
        try {
            const firestore = await getVercelFirestore();
            if (!firestore) throw new Error('Firestore sozlanmagan.');
            const requestRef = firestore.collection('productRequests').doc(req.params.requestId);
            const snapshot = await requestRef.get();
            if (!snapshot.exists) {
                return res.status(404).json({ success: false, message: 'Mahsulot so‘rovi topilmadi.' });
            }
            const request = { id: snapshot.id, ...snapshot.data() };
            if (request.status !== 'pending') {
                return res.status(409).json({ success: false, message: 'Bu so‘rov avval ko‘rib chiqilgan.' });
            }
            const now = new Date().toISOString();
            await requestRef.set({
                ...request,
                status: 'rejected',
                rejectionReason: reason,
                reviewedAt: now,
                reviewedBy: req.productRequestAdmin?.uid || 'admin'
            }, { merge: true });
            const notificationSent = await notifyProductRequester(
                request,
                `❌ Mahsulot so‘rovingiz rad etildi.\n${request.code} — ${request.name}\nSabab: ${reason}`
            );
            return res.json({ success: true, notificationSent });
        } catch (error) {
            return res.status(error.statusCode || 500).json({
                success: false,
                message: error.message || 'So‘rovni rad qilib bo‘lmadi.'
            });
        }
    }

    try {
        const request = await serializeProductRequestMutation(async () => {
            const database = await readDatabase();
            const existingRequest = database.productRequests.find(item => item.id === req.params.requestId);
            if (!existingRequest) {
                const error = new Error('Mahsulot so‘rovi topilmadi.');
                error.statusCode = 404;
                throw error;
            }
            if (existingRequest.status !== 'pending') {
                const error = new Error('Bu so‘rov avval ko‘rib chiqilgan.');
                error.statusCode = 409;
                throw error;
            }

            existingRequest.status = 'rejected';
            existingRequest.rejectionReason = reason;
            existingRequest.reviewedAt = new Date().toISOString();
            existingRequest.reviewedBy = req.productRequestAdmin.uid;
            await writeDatabase(database);
            return { ...existingRequest };
        });

        const notificationSent = await notifyProductRequester(
            request,
            `❌ Mahsulot so‘rovingiz rad etildi.\n${request.code} — ${request.name}\nSabab: ${reason}`
        );
        res.json({ success: true, notificationSent });
    } catch (error) {
        if (error.statusCode) {
            return res.status(error.statusCode).json({ success: false, message: error.message });
        }
        console.error('Mahsulot so‘rovi rad etilmadi:', error.message);
        res.status(500).json({ success: false, message: 'So‘rovni rad qilib bo‘lmadi.' });
    }
});

app.get('/api/categories', async (req, res) => {
    try {
        if (isVercelRuntime) {
            const firestore = await getVercelFirestore();
            if (!firestore) throw new Error('Firestore sozlanmagan.');
            const snapshot = await firestore.collection('catalogSettings').doc('categories').get();
            const data = snapshot.exists ? snapshot.data() : {};
            const categories = Array.isArray(data?.values) ? data.values : ['Umumiy', 'Santexnika'];
            return res.json({
                success: true,
                categories,
                categoryImages: normalizeCategoryImages(data?.images, categories)
            });
        }
        const database = await readDatabase();
        const categories = database.categories
            .filter(category => typeof category === 'string' && category.trim())
            .map(category => category.trim());
        res.json({
            success: true,
            categories,
            categoryImages: normalizeCategoryImages(database.categoryImages, categories)
        });
    } catch (error) {
        console.error('Kategoriyalar yuklanmadi:', error.message);
        res.status(500).json({ success: false, message: 'Kategoriyalar yuklanmadi.' });
    }
});

app.post('/api/categories', async (req, res) => {
    if (!isLocalRequest(req) && !isVercelRuntime) {
        return res.status(403).json({ success: false, message: 'Kategoriyalarni faqat lokal admin saqlashi mumkin.' });
    }
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    if (!name || name.length > 100) {
        return res.status(400).json({ success: false, message: 'Kategoriya nomini kiriting (100 belgigacha).' });
    }

    if (isVercelRuntime) {
        try {
            await authorizeAdminSectionRequest(req, 'products');
            const categories = await getFirestoreCatalogValues('categories', ['Umumiy', 'Santexnika']);
            if (categories.some(category => String(category).trim().toLocaleLowerCase() === name.toLocaleLowerCase())) {
                return res.status(409).json({ success: false, message: 'Bu kategoriya allaqachon mavjud.' });
            }
            const nextCategories = [...categories, name];
            const firestore = await getVercelFirestore();
            await firestore.collection('catalogSettings').doc('categories').set({ values: nextCategories }, { merge: true });
            return res.status(201).json({ success: true, categories: nextCategories });
        } catch (error) {
            return res.status(error.statusCode || 500).json({
                success: false,
                message: error.message || 'Kategoriyani qo‘shib bo‘lmadi.'
            });
        }
    }

    try {
        const database = await readDatabase();
        const exists = database.categories.some(category =>
            String(category).trim().toLocaleLowerCase() === name.toLocaleLowerCase()
        );
        if (exists) {
            return res.status(409).json({ success: false, message: 'Bu kategoriya allaqachon mavjud.' });
        }
        database.categories.push(name);
        await writeDatabase(database);
        res.status(201).json({ success: true, categories: database.categories });
    } catch (error) {
        console.error('Kategoriya qo‘shilmadi:', error.message);
        res.status(500).json({ success: false, message: 'Kategoriyani qo‘shib bo‘lmadi.' });
    }
});

app.delete('/api/categories/:categoryName', async (req, res) => {
    if (!isLocalRequest(req) && !isVercelRuntime) {
        return res.status(403).json({ success: false, message: 'Kategoriyalarni faqat lokal admin o‘chirishi mumkin.' });
    }
    const name = req.params.categoryName.trim();
    if (!name) {
        return res.status(400).json({ success: false, message: 'Kategoriya nomi noto‘g‘ri.' });
    }

    if (isVercelRuntime) {
        try {
            await authorizeAdminSectionRequest(req, 'products');
            const firestore = await getVercelFirestore();
            const categories = await getFirestoreCatalogValues('categories', ['Umumiy', 'Santexnika']);
            const productsSnapshot = await firestore.collection('products')
                .where('category', '==', name)
                .limit(1)
                .get();
            if (!productsSnapshot.empty) {
                return res.status(409).json({
                    success: false,
                    message: 'Bu kategoriya mahsulotlarda ishlatilgan, avval mahsulotlarni boshqa kategoriyaga o‘tkazing.'
                });
            }
            const nextCategories = categories.filter(category =>
                String(category).trim().toLocaleLowerCase() !== name.toLocaleLowerCase()
            );
            if (nextCategories.length === categories.length) {
                return res.status(404).json({ success: false, message: 'Kategoriya topilmadi.' });
            }
            const categoryImages = normalizeCategoryImages(
                (await firestore.collection('catalogSettings').doc('categories').get()).data()?.images,
                nextCategories
            );
            await firestore.collection('catalogSettings').doc('categories').set({
                values: nextCategories,
                images: categoryImages
            }, { merge: true });
            return res.json({ success: true, categories: nextCategories, categoryImages });
        } catch (error) {
            return res.status(error.statusCode || 500).json({
                success: false,
                message: error.message || 'Kategoriyani o‘chirib bo‘lmadi.'
            });
        }
    }

    try {
        const database = await readDatabase();
        const usedByProduct = database.products.some(product =>
            String(product.category || '').trim().toLocaleLowerCase() === name.toLocaleLowerCase()
        );
        if (usedByProduct) {
            return res.status(409).json({
                success: false,
                message: 'Bu kategoriya mahsulotlarda ishlatilgan, avval mahsulotlarni boshqa kategoriyaga o‘tkazing.'
            });
        }
        const nextCategories = database.categories.filter(category =>
            String(category).trim().toLocaleLowerCase() !== name.toLocaleLowerCase()
        );
        if (nextCategories.length === database.categories.length) {
            return res.status(404).json({ success: false, message: 'Kategoriya topilmadi.' });
        }
        database.categories = nextCategories;
        delete database.categoryImages[name];
        await writeDatabase(database);
        res.json({
            success: true,
            categories: database.categories,
            categoryImages: normalizeCategoryImages(database.categoryImages, database.categories)
        });
    } catch (error) {
        console.error('Kategoriya o‘chirilmadi:', error.message);
        res.status(500).json({ success: false, message: 'Kategoriyani o‘chirib bo‘lmadi.' });
    }
});

app.put('/api/categories/:categoryName/image', async (req, res) => {
    if (!isLocalRequest(req) && !isVercelRuntime) {
        return res.status(403).json({ success: false, message: 'Kategoriyalarni faqat lokal admin yoki Vercel admin saqlashi mumkin.' });
    }

    const name = req.params.categoryName.trim();
    const imageUrl = req.body?.imageUrl;
    if (!name || name.length > 100 ||
        (imageUrl !== '' && !isValidCategoryImageUrl(imageUrl))) {
        return res.status(400).json({ success: false, message: 'Kategoriya yoki rasm manzili noto‘g‘ri.' });
    }

    try {
        if (isVercelRuntime) await authorizeAdminSectionRequest(req, 'products');

        if (isVercelRuntime) {
            const firestore = await getVercelFirestore();
            if (!firestore) throw new Error('Firestore sozlanmagan.');
            const reference = firestore.collection('catalogSettings').doc('categories');
            const snapshot = await reference.get();
            const data = snapshot.exists ? snapshot.data() : {};
            const categories = Array.isArray(data?.values) ? data.values : ['Umumiy', 'Santexnika'];
            if (!categories.includes(name)) {
                return res.status(404).json({ success: false, message: 'Kategoriya topilmadi.' });
            }
            const categoryImages = normalizeCategoryImages(data?.images, categories);
            if (imageUrl) categoryImages[name] = imageUrl;
            else delete categoryImages[name];
            await reference.set({ values: categories, images: categoryImages }, { merge: true });
            return res.json({ success: true, categoryImages });
        }

        const database = await readDatabase();
        if (!database.categories.includes(name)) {
            return res.status(404).json({ success: false, message: 'Kategoriya topilmadi.' });
        }
        if (imageUrl) database.categoryImages[name] = imageUrl;
        else delete database.categoryImages[name];
        await writeDatabase(database);
        res.json({
            success: true,
            categoryImages: normalizeCategoryImages(database.categoryImages, database.categories)
        });
    } catch (error) {
        console.error('Kategoriya rasmi saqlanmadi:', error);
        res.status(error.statusCode || 500).json({
            success: false,
            message: error.message || 'Kategoriya rasmini saqlab bo‘lmadi.'
        });
    }
});

app.get('/api/catalog-menu', async (req, res) => {
    try {
        if (isVercelRuntime) {
            const firestore = await getVercelFirestore();
            if (!firestore) throw new Error('Firestore sozlanmagan.');
            const snapshot = await firestore.collection('catalogSettings').doc('catalogMenu').get();
            const catalogMenu = snapshot.exists && snapshot.data()?.menu
                ? snapshot.data().menu
                : {};
            return res.json({ success: true, catalogMenu });
        }
        const database = await readDatabase();
        res.json({ success: true, catalogMenu: database.catalogMenu || {} });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Katalog menyusi yuklanmadi.' });
    }
});

app.put('/api/catalog-menu', async (req, res) => {
    const catalogMenu = req.body?.catalogMenu;
    if (!catalogMenu || typeof catalogMenu !== 'object' || Array.isArray(catalogMenu)) {
        return res.status(400).json({ success: false, message: 'Katalog menyusi noto‘g‘ri formatda.' });
    }

    try {
        if (isVercelRuntime) {
            await authorizeAdminSectionRequest(req, 'products');
            const firestore = await getVercelFirestore();
            await firestore.collection('catalogSettings').doc('catalogMenu').set({ menu: catalogMenu }, { merge: true });
            return res.json({ success: true, catalogMenu });
        }
        if (!isLocalRequest(req)) {
            return res.status(403).json({ success: false, message: 'Katalogni faqat admin saqlashi mumkin.' });
        }
        const database = await readDatabase();
        database.catalogMenu = catalogMenu;
        await writeDatabase(database);
        res.json({ success: true, catalogMenu });
    } catch (error) {
        res.status(error.statusCode || 500).json({
            success: false,
            message: error.message || 'Katalog menyusi saqlanmadi.'
        });
    }
});

app.get('/api/units', async (req, res) => {
    try {
        if (isVercelRuntime) {
            const units = await getFirestoreCatalogValues('units', ['dona', 'kg', 'metr']);
            return res.json({ success: true, units });
        }
        const database = await readDatabase();
        res.json({
            success: true,
            units: database.units
                .filter(unit => typeof unit === 'string' && unit.trim())
                .map(unit => unit.trim())
        });
    } catch (error) {
        console.error('O‘lchov birliklari yuklanmadi:', error.message);
        res.status(500).json({ success: false, message: 'O‘lchov birliklari yuklanmadi.' });
    }
});

app.post('/api/units', async (req, res) => {
    if (!isLocalRequest(req) && !isVercelRuntime) {
        return res.status(403).json({ success: false, message: 'Birliklarni faqat lokal admin saqlashi mumkin.' });
    }
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    if (!name || name.length > 30) {
        return res.status(400).json({ success: false, message: 'Birlik nomini kiriting (30 belgigacha).' });
    }

    if (isVercelRuntime) {
        try {
            await authorizeAdminSectionRequest(req, 'products');
            const units = await getFirestoreCatalogValues('units', ['dona', 'kg', 'metr']);
            if (units.some(unit => String(unit).trim().toLocaleLowerCase() === name.toLocaleLowerCase())) {
                return res.status(409).json({ success: false, message: 'Bu o‘lchov birligi allaqachon mavjud.' });
            }
            const nextUnits = [...units, name];
            const firestore = await getVercelFirestore();
            await firestore.collection('catalogSettings').doc('units').set({ values: nextUnits }, { merge: true });
            return res.status(201).json({ success: true, units: nextUnits });
        } catch (error) {
            return res.status(error.statusCode || 500).json({
                success: false,
                message: error.message || 'O‘lchov birligini qo‘shib bo‘lmadi.'
            });
        }
    }

    try {
        const database = await readDatabase();
        const exists = database.units.some(unit =>
            String(unit).trim().toLocaleLowerCase() === name.toLocaleLowerCase()
        );
        if (exists) {
            return res.status(409).json({ success: false, message: 'Bu o‘lchov birligi allaqachon mavjud.' });
        }
        database.units.push(name);
        await writeDatabase(database);
        res.status(201).json({ success: true, units: database.units });
    } catch (error) {
        console.error('O‘lchov birligi qo‘shilmadi:', error.message);
        res.status(500).json({ success: false, message: 'O‘lchov birligini qo‘shib bo‘lmadi.' });
    }
});

app.delete('/api/units/:unitName', async (req, res) => {
    if (!isLocalRequest(req) && !isVercelRuntime) {
        return res.status(403).json({ success: false, message: 'Birliklarni faqat lokal admin o‘chirishi mumkin.' });
    }
    const name = decodeURIComponent(req.params.unitName).trim();
    if (!name) {
        return res.status(400).json({ success: false, message: 'O‘lchov birligi noto‘g‘ri.' });
    }

    if (isVercelRuntime) {
        try {
            await authorizeAdminSectionRequest(req, 'products');
            const firestore = await getVercelFirestore();
            const units = await getFirestoreCatalogValues('units', ['dona', 'kg', 'metr']);
            const productsSnapshot = await firestore.collection('products')
                .where('unit', '==', name)
                .limit(1)
                .get();
            if (!productsSnapshot.empty) {
                return res.status(409).json({
                    success: false,
                    message: 'Bu birlik mahsulotlarda ishlatilgan, avval mahsulotlarni boshqa birlikka o‘tkazing.'
                });
            }
            const nextUnits = units.filter(unit =>
                String(unit).trim().toLocaleLowerCase() !== name.toLocaleLowerCase()
            );
            if (nextUnits.length === units.length) {
                return res.status(404).json({ success: false, message: 'O‘lchov birligi topilmadi.' });
            }
            await firestore.collection('catalogSettings').doc('units').set({ values: nextUnits }, { merge: true });
            return res.json({ success: true, units: nextUnits });
        } catch (error) {
            return res.status(error.statusCode || 500).json({
                success: false,
                message: error.message || 'O‘lchov birligini o‘chirib bo‘lmadi.'
            });
        }
    }

    try {
        const database = await readDatabase();
        const usedByProduct = database.products.some(product =>
            String(product.unit || '').trim().toLocaleLowerCase() === name.toLocaleLowerCase()
        );
        if (usedByProduct) {
            return res.status(409).json({
                success: false,
                message: 'Bu birlik mahsulotlarda ishlatilgan, avval mahsulotlarni boshqa birlikka o‘tkazing.'
            });
        }
        const nextUnits = database.units.filter(unit =>
            String(unit).trim().toLocaleLowerCase() !== name.toLocaleLowerCase()
        );
        if (nextUnits.length === database.units.length) {
            return res.status(404).json({ success: false, message: 'O‘lchov birligi topilmadi.' });
        }
        database.units = nextUnits;
        await writeDatabase(database);
        res.json({ success: true, units: database.units });
    } catch (error) {
        console.error('O‘lchov birligi o‘chirilmadi:', error.message);
        res.status(500).json({ success: false, message: 'O‘lchov birligini o‘chirib bo‘lmadi.' });
    }
});

const defaultAdminRoles = [
    { name: 'Mahsulot boshqaruvchisi', sections: ['products', 'product-requests'] },
    { name: 'Zakaz boshqaruvchisi', sections: ['orders', 'users'] },
    { name: 'Omborchi', sections: ['warehouse'] },
    { name: 'Kontent menejeri', sections: ['promotions', 'shorts', 'content-manager'] },
    { name: 'Reyting moderatori', sections: ['ratings'] },
    { name: 'Pro menejeri', sections: ['pro'] }
];

const allowedAdminRoleSections = new Set([
    'ratings', 'orders', 'products', 'product-requests', 'warehouse',
    'users', 'pro', 'promotions', 'shorts', 'content-manager'
]);

function normalizeAdminRoles(roles) {
    if (!Array.isArray(roles)) return [];
    return roles
        .filter(role => role && typeof role.name === 'string' && role.name.trim())
        .map(role => ({
            name: role.name.trim().slice(0, 30),
            sections: Array.isArray(role.sections)
                ? [...new Set(role.sections.filter(section => allowedAdminRoleSections.has(section)))]
                : []
        }))
        .filter(role => role.sections.length > 0);
}

async function readAdminRoles() {
    if (isVercelRuntime) {
        const roles = await getFirestoreCatalogValues('adminRoles', defaultAdminRoles);
        return normalizeAdminRoles(roles);
    }
    const database = await readDatabase();
    const roles = normalizeAdminRoles(database.roles);
    return roles.length ? roles : defaultAdminRoles;
}

async function writeAdminRoles(roles) {
    const normalized = normalizeAdminRoles(roles);
    if (isVercelRuntime) {
        const firestore = await getVercelFirestore();
        if (!firestore) throw new Error('Firestore sozlanmagan.');
        await firestore.collection('catalogSettings').doc('adminRoles').set({
            values: normalized
        }, { merge: true });
        return normalized;
    }
    const database = await readDatabase();
    database.roles = normalized;
    await writeDatabase(database);
    return normalized;
}

app.get('/api/admin/roles', async (req, res) => {
    try {
        const roles = await readAdminRoles();
        res.json({ success: true, roles });
    } catch (error) {
        console.error('Rollar yuklanmadi:', error.message);
        res.status(500).json({ success: false, message: 'Rollar yuklanmadi.' });
    }
});

app.post('/api/admin/roles', async (req, res) => {
    try {
        await authorizeBossRequest(req);
        const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
        const sections = Array.isArray(req.body?.sections) ? req.body.sections : [];
        if (!name || name.length > 30 || sections.length === 0 ||
            sections.some(section => !allowedAdminRoleSections.has(section))) {
            return res.status(400).json({ success: false, message: 'Rol nomi yoki ruxsatlari noto‘g‘ri.' });
        }
        const roles = await readAdminRoles();
        if (roles.some(role => role.name.toLocaleLowerCase() === name.toLocaleLowerCase())) {
            return res.status(409).json({ success: false, message: 'Bu rol allaqachon mavjud.' });
        }
        const nextRoles = [...roles, { name, sections: [...new Set(sections)] }];
        await writeAdminRoles(nextRoles);
        res.status(201).json({ success: true, roles: normalizeAdminRoles(nextRoles) });
    } catch (error) {
        res.status(error.statusCode || 500).json({
            success: false,
            message: error.message || 'Rol qo‘shilmadi.'
        });
    }
});

app.put('/api/admin/roles/:roleName', async (req, res) => {
    try {
        await authorizeBossRequest(req);
        const originalName = decodeURIComponent(req.params.roleName).trim();
        const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
        const sections = Array.isArray(req.body?.sections) ? req.body.sections : [];
        if (!originalName || !name || name.length > 30 || sections.length === 0 ||
            sections.some(section => !allowedAdminRoleSections.has(section))) {
            return res.status(400).json({ success: false, message: 'Rol nomi yoki ruxsatlari noto‘g‘ri.' });
        }
        const roles = await readAdminRoles();
        const roleIndex = roles.findIndex(role => role.name.toLocaleLowerCase() === originalName.toLocaleLowerCase());
        if (roleIndex === -1) {
            return res.status(404).json({ success: false, message: 'Rol topilmadi.' });
        }
        if (roles.some((role, index) => index !== roleIndex &&
            role.name.toLocaleLowerCase() === name.toLocaleLowerCase())) {
            return res.status(409).json({ success: false, message: 'Bu rol nomi allaqachon mavjud.' });
        }
        roles[roleIndex] = { name, sections: [...new Set(sections)] };
        await writeAdminRoles(roles);
        res.json({ success: true, roles: normalizeAdminRoles(roles) });
    } catch (error) {
        res.status(error.statusCode || 500).json({
            success: false,
            message: error.message || 'Rol saqlanmadi.'
        });
    }
});

app.delete('/api/admin/roles/:roleName', async (req, res) => {
    try {
        await authorizeBossRequest(req);
        const name = decodeURIComponent(req.params.roleName).trim();
        const roles = await readAdminRoles();
        const nextRoles = roles.filter(role => role.name.toLocaleLowerCase() !== name.toLocaleLowerCase());
        if (nextRoles.length === roles.length) {
            return res.status(404).json({ success: false, message: 'Rol topilmadi.' });
        }
        await writeAdminRoles(nextRoles);
        res.json({ success: true, roles: normalizeAdminRoles(nextRoles) });
    } catch (error) {
        res.status(error.statusCode || 500).json({
            success: false,
            message: error.message || 'Rol o‘chirilmadi.'
        });
    }
});

app.post('/api/products/import', async (req, res) => {
    if (!isLocalRequest(req)) {
        return res.status(403).json({ success: false, message: 'Mahsulotlarni faqat lokal serverda import qilish mumkin.' });
    }

    const products = req.body && req.body.products;
    if (!Array.isArray(products) || products.length === 0 || products.length > 250) {
        return res.status(400).json({ success: false, message: 'Bir importda 1–250 ta mahsulot yuboring.' });
    }

    try {
        const firestore = await getVercelFirestore();
        const database = await readDatabase();
        const catalogProducts = firestore
            ? (await firestore.collection('products').get()).docs
                .map(doc => ({ id: doc.id, ...doc.data() }))
            : database.products;
        const existingIds = new Set(catalogProducts.filter(Boolean).map(product => product.id));
        const existingDisplayIds = new Set(catalogProducts
            .filter(product => product && Number.isInteger(Number(product.displayId)))
            .map(product => Number(product.displayId)));
        const errors = [];
        let created = 0;
        let skipped = 0;
        const createdProducts = [];
        const nextOrder = catalogProducts.reduce(
            (maximum, product) => Math.max(maximum, Number(product.order) || 0),
            -1
        ) + 1;

        products.forEach((source, index) => {
            const product = source && validateProduct(source, source.id);
            if (!product) {
                skipped += 1;
                errors.push(`Qator ${index + 2}: mahsulot ma’lumoti noto‘g‘ri.`);
                return;
            }
            if (existingIds.has(product.id) || existingDisplayIds.has(product.displayId)) {
                skipped += 1;
                errors.push(`Qator ${index + 2}: ID yoki ko‘rinadigan raqam avval ishlatilgan.`);
                return;
            }

            const now = new Date().toISOString();
            const productToCreate = {
                ...product,
                order: nextOrder + created,
                createdAt: now,
                updatedAt: now
            };
            createdProducts.push(productToCreate);
            existingIds.add(product.id);
            existingDisplayIds.add(product.displayId);
            created += 1;
        });

        if (created > 0) {
            if (firestore) {
                const batch = firestore.batch();
                createdProducts.forEach(product => {
                    batch.set(firestore.collection('products').doc(product.id), product);
                });
                await batch.commit();
            }

            database.products.push(...createdProducts);
            await writeDatabase(database);
        }
        res.json({ success: true, created, skipped, errors: errors.slice(0, 20) });
    } catch (error) {
        console.error('Excel mahsulotlari backendga import qilinmadi:', error);
        res.status(500).json({ success: false, message: 'Excel mahsulotlarini import qilib bo‘lmadi.' });
    }
});

app.get('/api/warehouse', async (req, res) => {
    if (!isLocalRequest(req)) {
        return res.status(403).json({ success: false, message: 'Ombor ma’lumotlari faqat lokal serverda mavjud.' });
    }

    try {
        const database = await readDatabase();
        res.json({ success: true, items: database.warehouseItems });
    } catch (error) {
        console.error('Ombor ma’lumotlari backenddan o‘qilmadi:', error);
        res.status(500).json({ success: false, message: 'Ombor ma’lumotlari backenddan o‘qilmadi.' });
    }
});

app.post('/api/warehouse/import', async (req, res) => {
    if (!isLocalRequest(req)) {
        return res.status(403).json({ success: false, message: 'Ombor mahsulotlarini faqat lokal serverda import qilish mumkin.' });
    }

    const items = req.body && req.body.items;
    if (!Array.isArray(items) || items.length === 0 || items.length > 250) {
        return res.status(400).json({ success: false, message: 'Bir importda 1–250 ta ombor mahsuloti yuboring.' });
    }

    try {
        const database = await readDatabase();
        const errors = [];
        let created = 0;

        items.forEach((source, index) => {
            const itemData = validateWarehouseItem(source);
            if (!itemData) {
                errors.push(`Qator ${index + 2}: ombor mahsuloti ma’lumoti noto‘g‘ri.`);
                return;
            }
            const now = new Date().toISOString();
            database.warehouseItems.push({
                id: randomUUID(),
                ...itemData,
                createdAt: now,
                updatedAt: now
            });
            created += 1;
        });

        if (created > 0) await writeDatabase(database);
        res.json({
            success: true,
            created,
            skipped: items.length - created,
            errors: errors.slice(0, 20)
        });
    } catch (error) {
        console.error('Excel ombor mahsulotlari backendga import qilinmadi:', error);
        res.status(500).json({ success: false, message: 'Excel ombor mahsulotlarini import qilib bo‘lmadi.' });
    }
});

app.post('/api/warehouse', async (req, res) => {
    if (!isLocalRequest(req)) {
        return res.status(403).json({ success: false, message: 'Ombor ma’lumotlarini faqat lokal serverda saqlash mumkin.' });
    }

    const itemData = validateWarehouseItem(req.body);
    if (!itemData) {
        return res.status(400).json({ success: false, message: 'Ombor mahsuloti ma’lumotlari noto‘g‘ri.' });
    }

    try {
        const database = await readDatabase();
        const now = new Date().toISOString();
        const item = {
            id: randomUUID(),
            ...itemData,
            createdAt: now,
            updatedAt: now
        };
        database.warehouseItems.push(item);
        await writeDatabase(database);
        res.status(201).json({ success: true, item });
    } catch (error) {
        console.error('Ombor mahsuloti backendga saqlanmadi:', error);
        res.status(500).json({ success: false, message: 'Ombor mahsuloti backendga saqlanmadi.' });
    }
});

app.put('/api/warehouse/:itemId', async (req, res) => {
    if (!isLocalRequest(req)) {
        return res.status(403).json({ success: false, message: 'Ombor ma’lumotlarini faqat lokal serverda saqlash mumkin.' });
    }
    if (!/^[a-z0-9][a-z0-9_-]{0,119}$/i.test(req.params.itemId)) {
        return res.status(400).json({ success: false, message: 'Ombor mahsuloti identifikatori noto‘g‘ri.' });
    }

    const itemData = validateWarehouseItem(req.body);
    if (!itemData) {
        return res.status(400).json({ success: false, message: 'Ombor mahsuloti ma’lumotlari noto‘g‘ri.' });
    }

    try {
        const database = await readDatabase();
        const itemIndex = database.warehouseItems.findIndex(item => item && item.id === req.params.itemId);
        if (itemIndex === -1) {
            return res.status(404).json({ success: false, message: 'Ombor mahsuloti topilmadi.' });
        }

        const existingItem = database.warehouseItems[itemIndex];
        const item = {
            ...existingItem,
            ...itemData,
            updatedAt: new Date().toISOString()
        };
        database.warehouseItems[itemIndex] = item;
        await writeDatabase(database);
        res.json({ success: true, item });
    } catch (error) {
        console.error('Ombor mahsuloti backendga saqlanmadi:', error);
        res.status(500).json({ success: false, message: 'Ombor mahsuloti backendga saqlanmadi.' });
    }
});

app.delete('/api/warehouse/:itemId', async (req, res) => {
    if (!isLocalRequest(req)) {
        return res.status(403).json({ success: false, message: 'Ombor ma’lumotlarini faqat lokal serverdan o‘chirish mumkin.' });
    }
    if (!/^[a-z0-9][a-z0-9_-]{0,119}$/i.test(req.params.itemId)) {
        return res.status(400).json({ success: false, message: 'Ombor mahsuloti identifikatori noto‘g‘ri.' });
    }

    try {
        const database = await readDatabase();
        const itemIndex = database.warehouseItems.findIndex(item => item && item.id === req.params.itemId);
        if (itemIndex === -1) {
            return res.status(404).json({ success: false, message: 'Ombor mahsuloti topilmadi.' });
        }
        database.warehouseItems.splice(itemIndex, 1);
        await writeDatabase(database);
        res.json({ success: true });
    } catch (error) {
        console.error('Ombor mahsuloti backenddan o‘chirilmadi:', error);
        res.status(500).json({ success: false, message: 'Ombor mahsuloti o‘chirilmadi.' });
    }
});

app.post('/api/uploads/images', (req, res, next) => {
    if (!isLocalRequest(req)) {
        return res.status(403).json({ success: false, message: 'Rasmni faqat lokal serverga yuklash mumkin.' });
    }
    const contentType = String(req.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!Object.prototype.hasOwnProperty.call(uploadedImageExtensions, contentType)) {
        return res.status(415).json({ success: false, message: 'JPG, PNG, WEBP yoki GIF rasm tanlang.' });
    }
    express.raw({ type: Object.keys(uploadedImageExtensions), limit: '5mb' })(req, res, next);
}, async (req, res) => {
    if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
        return res.status(400).json({ success: false, message: 'Rasm fayli bo‘sh.' });
    }

    try {
        await fs.mkdir(uploadedImagesDirectory, { recursive: true });
        const extension = uploadedImageExtensions[String(req.get('content-type') || '').split(';')[0].trim().toLowerCase()];
        const fileName = `${randomUUID()}${extension}`;
        const uploadedPath = path.join(uploadedImagesDirectory, fileName);
        await fs.writeFile(uploadedPath, req.body, { flag: 'wx' });
        await persistUploadForVercel(uploadedPath);
        res.status(201).json({ success: true, imageUrl: `/uploads/${fileName}` });
    } catch (error) {
        console.error('Mahsulot rasmi yuklanmadi:', error);
        res.status(500).json({ success: false, message: 'Rasmni serverga saqlab bo‘lmadi.' });
    }
});

app.post('/api/uploads/media', (req, res, next) => {
    if (!isLocalRequest(req)) {
        return res.status(403).json({ success: false, message: '3D mediani faqat lokal serverga yuklash mumkin.' });
    }
    const contentType = String(req.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!Object.prototype.hasOwnProperty.call(uploadedMediaExtensions, contentType)) {
        return res.status(415).json({ success: false, message: 'MP4, WEBM yoki GLB faylini tanlang.' });
    }
    express.raw({ type: Object.keys(uploadedMediaExtensions), limit: '100mb' })(req, res, next);
}, async (req, res) => {
    const contentType = String(req.get('content-type') || '').split(';')[0].trim().toLowerCase();
    const maxSize = contentType === 'model/gltf-binary' ? 50 * 1024 * 1024 : 100 * 1024 * 1024;
    if (!Buffer.isBuffer(req.body) || req.body.length === 0 || req.body.length > maxSize) {
        return res.status(400).json({ success: false, message: '3D media fayli bo‘sh yoki ruxsat etilgan hajmdan katta.' });
    }

    try {
        await fs.mkdir(uploadedImagesDirectory, { recursive: true });
        const fileName = `${randomUUID()}${uploadedMediaExtensions[contentType]}`;
        await fs.writeFile(path.join(uploadedImagesDirectory, fileName), req.body, { flag: 'wx' });
        res.status(201).json({ success: true, mediaUrl: `/uploads/${fileName}` });
    } catch (error) {
        console.error('Mahsulot 3D mediani yuklab bo‘lmadi:', error);
        res.status(500).json({ success: false, message: '3D mediani serverga saqlab bo‘lmadi.' });
    }
});

app.get('/api/products/:productId', async (req, res) => {
    if (!/^[a-zA-Z0-9_-]{1,100}$/.test(req.params.productId)) {
        return res.status(400).json({ success: false, message: 'Mahsulot identifikatori noto‘g‘ri.' });
    }

    res.set('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
    try {
        const firestore = await getVercelFirestore();
        if (firestore) {
            let snapshot = await firestore.collection('products').doc(req.params.productId).get();
            if (!snapshot.exists) {
                const displaySnapshot = await firestore.collection('products')
                    .where('displayId', '==', Number(req.params.productId))
                    .limit(1)
                    .get();
                if (!displaySnapshot.empty) snapshot = displaySnapshot.docs[0];
            }
            if (!snapshot.exists || snapshot.data?.().active === false) {
                return res.status(404).json({ success: false, message: 'Mahsulot topilmadi.' });
            }
            const product = snapshot.id
                ? { id: snapshot.id, ...snapshot.data() }
                : snapshot.data();
            return res.json({ product });
        }
        const database = await readDatabase();
        const product = database.products.find(item =>
            item && item.id === req.params.productId && item.active !== false
        ) || database.products.find(item =>
            item && String(item.displayId) === req.params.productId && item.active !== false
        );
        if (!product) {
            return res.status(404).json({ success: false, message: 'Mahsulot topilmadi.' });
        }
        res.json({ product });
    } catch (error) {
        console.error('Mahsulot ma’lumoti backenddan o‘qilmadi:', error);
        res.status(500).json({ success: false, message: 'Mahsulot ma’lumoti backenddan o‘qilmadi.' });
    }
});

app.put('/api/products/:productId', async (req, res) => {
    if (isVercelRuntime) {
        try {
            await authorizeAdminSectionRequest(req, 'products');
        } catch (error) {
            return res.status(error.statusCode || 401).json({
                success: false,
                message: error.message || 'Admin ruxsati tekshirilmadi.'
            });
        }
        const product = validateProduct(req.body, req.params.productId);
        if (!product) {
            return res.status(400).json({ success: false, message: 'Mahsulot ma’lumotlari noto‘g‘ri.' });
        }
        try {
            const firestore = await getVercelFirestore();
            if (!firestore) throw new Error('Firestore sozlanmagan.');
            const reference = firestore.collection('products').doc(product.id);
            const snapshot = await reference.get();
            const existing = snapshot.exists ? snapshot.data() : {};
            const savedProduct = {
                ...existing,
                ...product,
                createdAt: existing.createdAt || new Date().toISOString(),
                updatedAt: new Date().toISOString()
            };
            await reference.set(savedProduct, { merge: true });
            return res.json({ success: true, product: savedProduct });
        } catch (error) {
            console.error('Mahsulot Firestorega saqlanmadi:', error);
            return res.status(500).json({ success: false, message: 'Mahsulot saqlanmadi.' });
        }
    }

    if (!isLocalRequest(req)) {
        return res.status(403).json({ success: false, message: 'Mahsulotlarni faqat lokal serverda saqlash mumkin.' });
    }

    const product = validateProduct(req.body, req.params.productId);
    if (!product) {
        return res.status(400).json({ success: false, message: 'Mahsulot ma’lumotlari noto‘g‘ri.' });
    }

    try {
        const firestoreProduct = await saveProductToFirestore(product);
        const database = await readDatabase();
        const productIndex = database.products.findIndex(item => item && item.id === product.id);
        const existingProduct = productIndex === -1 ? null : database.products[productIndex];
        const savedProduct = {
            ...(firestoreProduct || existingProduct),
            ...product,
            createdAt: firestoreProduct?.createdAt || existingProduct?.createdAt || new Date().toISOString(),
            updatedAt: new Date().toISOString()
        };

        if (firestoreProduct) {
            savedProduct.createdAt = firestoreProduct.createdAt;
            savedProduct.updatedAt = firestoreProduct.updatedAt;
        }

        if (productIndex === -1) {
            database.products.push(savedProduct);
        } else {
            database.products[productIndex] = savedProduct;
        }

        await writeDatabase(database);
        res.json({ success: true, product: savedProduct });
    } catch (error) {
        console.error('Mahsulot backendga saqlanmadi:', error);
        res.status(500).json({ success: false, message: 'Mahsulot backendga saqlanmadi.' });
    }
});

app.delete('/api/products/:productId', async (req, res) => {
    if (isVercelRuntime) {
        try {
            await authorizeAdminSectionRequest(req, 'products');
        } catch (error) {
            return res.status(error.statusCode || 401).json({
                success: false,
                message: error.message || 'Admin ruxsati tekshirilmadi.'
            });
        }
        if (!/^[a-zA-Z0-9_-]{1,100}$/.test(req.params.productId)) {
            return res.status(400).json({ success: false, message: 'Mahsulot identifikatori noto‘g‘ri.' });
        }
        try {
            const firestore = await getVercelFirestore();
            if (!firestore) throw new Error('Firestore sozlanmagan.');
            await firestore.collection('products').doc(req.params.productId).delete();
            return res.json({ success: true });
        } catch (error) {
            console.error('Mahsulot Firestoredan o‘chirilmadi:', error);
            return res.status(500).json({ success: false, message: 'Mahsulot o‘chirilmadi.' });
        }
    }

    if (!isLocalRequest(req)) {
        return res.status(403).json({ success: false, message: 'Mahsulotlarni faqat lokal serverda o‘chirish mumkin.' });
    }
    if (!/^[a-zA-Z0-9_-]{1,100}$/.test(req.params.productId)) {
        return res.status(400).json({ success: false, message: 'Mahsulot identifikatori noto‘g‘ri.' });
    }

    try {
        const deletedFromFirestore = await deleteProductFromFirestore(req.params.productId);
        const database = await readDatabase();
        const productIndex = database.products.findIndex(item => item && item.id === req.params.productId);
        if (productIndex === -1 && !deletedFromFirestore) {
            return res.status(404).json({ success: false, message: 'Mahsulot topilmadi.' });
        }
        if (productIndex !== -1) {
            database.products.splice(productIndex, 1);
            await writeDatabase(database);
        }
        res.json({ success: true });
    } catch (error) {
        console.error('Mahsulot backenddan o‘chirilmadi:', error);
        res.status(500).json({ success: false, message: 'Mahsulot o‘chirilmadi.' });
    }
});

app.get('/api/products/:productId/likes', async (req, res) => {
    if (!/^[a-zA-Z0-9_-]{1,100}$/.test(req.params.productId)) {
        return res.status(400).json({ success: false, message: 'Mahsulot identifikatori noto‘g‘ri.' });
    }

    try {
        const database = await readDatabase();
        const record = (database.productLikes || []).find(item => item.productId === req.params.productId);
        const userId = typeof req.query.userId === 'string' ? req.query.userId : '';
        const userIds = new Set(getUniqueLikeUserIds(record?.userIds));
        res.json({
            count: userIds.size,
            liked: Boolean(userId && userIds.has(userId))
        });
    } catch (error) {
        console.error('Mahsulot yoqtirishlari backenddan o‘qilmadi:', error);
        res.status(500).json({ success: false, message: 'Yoqtirishlar backenddan o‘qilmadi.' });
    }
});

app.post('/api/products/:productId/likes', async (req, res) => {
    if (!isLocalRequest(req)) {
        return res.status(403).json({ success: false, message: 'Yoqtirishlarni faqat lokal serverda saqlash mumkin.' });
    }
    if (!/^[a-zA-Z0-9_-]{1,100}$/.test(req.params.productId) ||
        typeof req.body?.userId !== 'string' ||
        !/^[a-zA-Z0-9_-]{1,128}$/.test(req.body.userId)) {
        return res.status(400).json({ success: false, message: 'Mahsulot yoki foydalanuvchi identifikatori noto‘g‘ri.' });
    }

    try {
        const database = await readDatabase();
        if (!Array.isArray(database.productLikes)) database.productLikes = [];
        let record = database.productLikes.find(item => item.productId === req.params.productId);
        if (!record) {
            record = { productId: req.params.productId, userIds: [] };
            database.productLikes.push(record);
        }
        const likeState = toggleProductLikeUser(record.userIds, req.body.userId);
        record.userIds = likeState.userIds;

        await writeDatabase(database);
        res.json({ count: likeState.count, liked: likeState.liked });
    } catch (error) {
        console.error('Mahsulot yoqtirishi backendga saqlanmadi:', error);
        res.status(500).json({ success: false, message: 'Yoqtirish backendga saqlanmadi.' });
    }
});

app.put('/api/products/:productId/likes', async (req, res) => {
    if (!isLocalRequest(req)) {
        return res.status(403).json({ success: false, message: 'Yoqtirishlarni faqat lokal serverda saqlash mumkin.' });
    }
    if (!/^[a-zA-Z0-9_-]{1,100}$/.test(req.params.productId) ||
        typeof req.body?.userId !== 'string' ||
        !/^[a-zA-Z0-9_-]{1,128}$/.test(req.body.userId) ||
        typeof req.body?.liked !== 'boolean') {
        return res.status(400).json({ success: false, message: 'Mahsulot yoki foydalanuvchi ma’lumoti noto‘g‘ri.' });
    }

    try {
        const database = await readDatabase();
        if (!Array.isArray(database.productLikes)) database.productLikes = [];
        let record = database.productLikes.find(item => item.productId === req.params.productId);
        if (!record) {
            record = { productId: req.params.productId, userIds: [] };
            database.productLikes.push(record);
        }
        const likeState = setProductLikeUser(record.userIds, req.body.userId, req.body.liked);
        record.userIds = likeState.userIds;

        await writeDatabase(database);
        res.json({ count: likeState.count, liked: likeState.liked });
    } catch (error) {
        console.error('Mahsulot yoqtirish holati backendga saqlanmadi:', error);
        res.status(500).json({ success: false, message: 'Yoqtirish backendga saqlanmadi.' });
    }
});

async function forwardNetlifyFunction(handler, req, res) {
    const result = await handler({
        httpMethod: req.method,
        headers: req.headers,
        body: JSON.stringify(req.body || {})
    });
    Object.entries(result.headers || {}).forEach(([name, value]) => {
        res.setHeader(name, value);
    });
    res.status(result.statusCode).send(result.body);
}

app.post('/api/click-pro-start', (req, res) => forwardNetlifyFunction(clickProStartFunction.handler, req, res));
app.post('/api/manage-admin-staff', (req, res) =>
    forwardNetlifyFunction(manageAdminStaffFunction.handler, req, res)
);
app.post('/.netlify/functions/manage-admin-staff', (req, res) =>
    forwardNetlifyFunction(manageAdminStaffFunction.handler, req, res)
);
app.post('/.netlify/functions/click-merchant-callback', (req, res) =>
    forwardNetlifyFunction(clickMerchantCallbackFunction.handler, req, res)
);

app.get('/api/orders', async (req, res) => {
    if (!isLocalRequest(req)) {
        return res.status(403).json({ success: false, message: 'Zakazlar faqat lokal admin uchun mavjud.' });
    }

    try {
        const database = await readDatabase();
        const orders = (database.orders || [])
            .filter(Boolean)
            .sort((left, right) => String(right.createdAt || '').localeCompare(String(left.createdAt || '')));
        res.json({ success: true, orders });
    } catch (error) {
        console.error('Lokal zakazlar yuklanmadi:', error);
        res.status(500).json({ success: false, message: 'Lokal zakazlar yuklanmadi.' });
    }
});

app.post('/api/set-order-schedule', async (req, res) => {
    if (!isLocalRequest(req)) {
        return res.status(403).json({ success: false, message: 'Zakazlarni faqat lokal admin o‘zgartirishi mumkin.' });
    }

    const orderId = typeof req.body?.orderId === 'string' ? req.body.orderId.trim() : '';
    const status = typeof req.body?.status === 'string' ? req.body.status : '';
    const scheduledAtValue = req.body?.scheduledAt;
    const scheduledAt = typeof scheduledAtValue === 'string' && scheduledAtValue
        ? new Date(scheduledAtValue)
        : null;
    const allowedStatuses = new Set(['new', 'contacted', 'scheduled', 'completed', 'cancelled']);
    if (!orderId || orderId.length > 120 || !allowedStatuses.has(status) ||
        (scheduledAtValue !== null && scheduledAtValue !== undefined &&
            (typeof scheduledAtValue !== 'string' || !scheduledAtValue || Number.isNaN(scheduledAt?.getTime())))) {
        return res.status(400).json({ success: false, message: 'Buyurtma raqami, holati yoki sanasi noto‘g‘ri.' });
    }

    try {
        const database = await readDatabase();
        const orderIndex = (database.orders || []).findIndex(order => order && order.id === orderId);
        if (orderIndex === -1) {
            return res.status(404).json({ success: false, message: 'Buyurtma topilmadi.' });
        }
        const existingOrder = database.orders[orderIndex];
        database.orders[orderIndex] = {
            ...existingOrder,
            status,
            ...(scheduledAt ? {
                scheduledAt: scheduledAt.toISOString(),
                scheduledAtUpdatedAt: new Date().toISOString()
            } : {})
        };
        await writeDatabase(database);
        res.json({ success: true });
    } catch (error) {
        console.error('Lokal zakaz muddati saqlanmadi:', error);
        res.status(500).json({ success: false, message: 'Zakaz muddati saqlanmadi.' });
    }
});

app.post('/api/generate-product-back', async (req, res) => {
    try {
        const { imageDataUrl, productName } = req.body || {};
        const image = await generateProductBack({ imageDataUrl, productName });
        res.json({ success: true, imageDataUrl: image });
    } catch (error) {
        console.error('AI mahsulot rasmi yaratilmadi:', error.message);
        const status = error.statusCode || 500;
        res.status(status).json({
            success: false,
            message: error.publicMessage || 'AI rasm yaratishda xatolik yuz berdi.'
        });
    }
});

async function handleSubmitOrder(req, res) {
    const result = await submitOrderFunction.handler({
        httpMethod: req.method,
        headers: req.headers,
        body: JSON.stringify(req.body || {})
    });

    let responseBody;
    try {
        responseBody = JSON.parse(result.body || '{}');
    } catch {
        responseBody = { success: false, message: 'Serverdan to‘g‘ri javob kelmadi.' };
    }

    let savedLocally = false;
    if (result.statusCode === 200) {
        try {
            await saveLocalOrder(req.body || {}, responseBody.id);
            savedLocally = true;
        } catch (error) {
            console.error('Zakaz lokal admin ro‘yxatiga saqlanmadi:', error);
        }
    }

    responseBody.savedLocally = savedLocally;
    responseBody.success = Boolean(responseBody.success || savedLocally);
    if (savedLocally && !responseBody.savedToFirebase && !responseBody.telegramSent) {
        responseBody.message = 'Buyurtma lokal admin ro‘yxatiga saqlandi.';
    }

    Object.entries(result.headers || {}).forEach(([name, value]) => {
        res.setHeader(name, value);
    });
    res.status(result.statusCode).send(JSON.stringify(responseBody));
}

app.options('/.netlify/functions/submit-order', (req, res) => {
    res.status(204).set({
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type'
    }).send();
});

app.post(['/.netlify/functions/submit-order', '/api/submit-order'], handleSubmitOrder);

// Nodemailer transporter
const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS
    }
});

// Telegram bot
const bot = process.env.TELEGRAM_BOT_TOKEN ? new TelegramBot(process.env.TELEGRAM_BOT_TOKEN) : null;

app.get('/api/telegram/image/:fileId', async (req, res) => {
    if (!bot) return res.status(503).json({ success: false, message: 'Telegram bot sozlanmagan.' });
    try {
        const fileLink = await bot.getFileLink(req.params.fileId);
        const response = await axios.get(fileLink, { responseType: 'stream', timeout: 15000 });
        if (response.headers['content-type']) {
            res.setHeader('Content-Type', response.headers['content-type']);
        }
        res.setHeader('Cache-Control', 'public, max-age=3600');
        response.data.pipe(res);
    } catch (error) {
        console.error('Telegram rasm olib bo‘lmadi:', error.message);
        res.status(404).json({ success: false, message: 'Telegram rasmi topilmadi.' });
    }
});

app.post('/api/telegram/webhook', async (req, res) => {
    const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
    if (secret && req.get('x-telegram-bot-api-secret-token') !== secret) {
        return res.status(403).json({ success: false, message: 'Noto‘g‘ri Telegram webhook secret.' });
    }
    if (!bot) return res.status(503).json({ success: false, message: 'Telegram bot sozlanmagan.' });

    const message = req.body?.message;
    if (!message || message.chat?.type !== 'private' || !message.from) {
        return res.json({ success: true });
    }
    if (message.text && /^\/start(?:@\w+)?(?:\s|$)/i.test(message.text)) {
        await bot.sendMessage(message.chat.id, [
            `Telegram user ID: ${message.from.id}`,
            '',
            'Mahsulot rasmini caption sifatida quyidagi format bilan yuboring:',
            '',
            '📦 YANGI MAHSULOT',
            '',
            '🆔 Code: 147',
            '📌 Name: anker gayka 10x60',
            '📂 Category: Umumiy',
            '📏 Unit: Dona',
            '💰 Sales narxi: 1300'
        ].join('\n'));
        return res.json({ success: true });
    }

    const allowedIds = (process.env.TELEGRAM_PRODUCT_REQUEST_ALLOWED_IDS || '')
        .split(',')
        .map(value => value.trim())
        .filter(Boolean);
    if (!allowedIds.includes(String(message.from.id))) {
        await bot.sendMessage(message.chat.id, 'Bu bot orqali mahsulot yuborish uchun ruxsatingiz yo‘q.');
        return res.json({ success: false });
    }

    const parsed = parseProductRequestCaption(message.caption);
    const photo = Array.isArray(message.photo) ? message.photo[message.photo.length - 1] : null;
    if (!photo || !parsed) {
        await bot.sendMessage(message.chat.id, 'Mahsulot rasmi va caption andozasi birga yuborilishi kerak.');
        return res.json({ success: false });
    }

    try {
        const employeeName = [message.from.first_name, message.from.last_name]
            .filter(Boolean)
            .join(' ') || message.from.username || 'Telegram xodimi';
        const request = {
            id: randomUUID(),
            ...parsed,
            imageFileId: photo.file_id,
            imageUrl: `/api/telegram/image/${encodeURIComponent(photo.file_id)}`,
            employeeName,
            employeeTelegramId: String(message.from.id),
            employeeChatId: String(message.chat.id),
            status: 'pending',
            createdAt: new Date().toISOString()
        };

        if (isVercelRuntime) {
            const firestore = await getVercelFirestore();
            if (!firestore) throw new Error('Firestore sozlanmagan.');
            const snapshot = await firestore.collection('products').doc(parsed.code).get();
            if (snapshot.exists) throw new Error('Bu mahsulot kodi bazada allaqachon mavjud.');
            await firestore.collection('productRequests').doc(request.id).set(request);
        } else {
            const database = await readDatabase();
            database.productRequests.push(request);
            await writeDatabase(database);
        }
        await bot.sendMessage(message.chat.id, `✅ So‘rovingiz adminga yuborildi.\n${parsed.code} — ${parsed.name}`);
        return res.json({ success: true });
    } catch (error) {
        console.error('Telegram webhook so‘rovini saqlamadi:', error.message);
        await bot.sendMessage(message.chat.id, error.message || 'So‘rov saqlanmadi.');
        return res.status(400).json({ success: false, message: error.message });
    }
});

async function notifyProductRequester(request, text) {
    if (!request.employeeChatId) return false;
    return sendTelegramMessage(request.employeeChatId, text);
}

async function sendTelegramMessage(chatId, text) {
    if (!bot) return false;
    try {
        await bot.sendMessage(chatId, text);
        return true;
    } catch (error) {
        console.error('Telegram xabari yuborilmadi:', error.code || 'Telegram API xatosi');
        return false;
    }
}

if (bot) {
    const pendingTelegramProductPhotos = new Map();
    const pendingTelegramProductText = new Map();

    bot.on('message', async function (message) {
        if (message.chat?.type !== 'private' || !message.from) return;
        console.log(`Telegram xabari qabul qilindi: sender=${message.from.id}, chat=${message.chat.id}, photo=${Array.isArray(message.photo)}, caption=${Boolean(message.caption)}`);
        if (message.text && /^\/start(?:@\w+)?(?:\s|$)/i.test(message.text)) {
            const senderId = String(message.from.id);
            const isAllowed = allowedProductRequesterIds.has(senderId);
            await sendTelegramMessage(message.chat.id, [
                `Telegram user ID: ${senderId}`,
                '',
                isAllowed
                    ? '✅ Sizga mahsulot yuborish ruxsati berilgan.'
                    : '❌ Sizga mahsulot yuborish ruxsati berilmagan.',
                '',
                'Mahsulot yuborish uchun rasmga quyidagi andozani caption sifatida kiriting:',
                '',
                '📦 YANGI MAHSULOT',
                '',
                '🆔 Code: 147',
                '📌 Name: anker gayka 10x60',
                '📂 Category: Umumiy',
                '📏 Unit: Dona',
                '💰 Sales narxi: 1300'
            ].join('\n'));
            if (!productRequestsEnabled) return;
            if (!isAllowed) return;
            return;
        }
        if (!productRequestsEnabled) {
            await sendTelegramMessage(message.chat.id, 'Mahsulot so‘rovlari hozircha sozlanmagan. Admin bilan bog‘laning.');
            return;
        }
        if (!allowedProductRequesterIds.has(String(message.from.id))) {
            await sendTelegramMessage(message.chat.id, 'Bu bot orqali mahsulot yuborish uchun ruxsatingiz yo‘q.');
            return;
        }
        if (message.text) {
            const parsedText = parseProductRequestCaption(message.text);
            if (parsedText) {
                pendingTelegramProductText.set(String(message.chat.id), {
                    parsed: parsedText,
                    employeeName: [message.from.first_name, message.from.last_name]
                        .filter(Boolean)
                        .join(' ') || message.from.username || 'Telegram xodimi'
                });
                await sendTelegramMessage(message.chat.id, 'Ma’lumotlar qabul qilindi. Endi mahsulot rasmini yuboring.');
                return;
            }
        }
        if (message.text && pendingTelegramProductPhotos.has(String(message.chat.id))) {
            const pending = pendingTelegramProductPhotos.get(String(message.chat.id));
            pendingTelegramProductPhotos.delete(String(message.chat.id));
            const parsed = parseProductRequestCaption(message.text);
            if (!parsed) {
                await sendTelegramMessage(message.chat.id, 'Ma’lumotlar andozaga mos emas. Rasmni qayta yuboring va barcha maydonlarni to‘liq caption text sifatida birga yuboring.');
                return;
            }
            try {
                const request = await serializeProductRequestMutation(async () => {
                    const database = await readDatabase();
                    const duplicateProduct = database.products.some(product =>
                        product && String(product.id).toLowerCase() === parsed.code.toLowerCase()
                    );
                    const duplicateRequest = database.productRequests.some(item =>
                        item &&
                        String(item.code).toLowerCase() === parsed.code.toLowerCase() &&
                        ['pending', 'accepted'].includes(item.status)
                    );
                    if (duplicateProduct || duplicateRequest) {
                        throw new Error('Bu mahsulot kodi avval yuborilgan yoki bazada mavjud.');
                    }
                    const createdAt = new Date().toISOString();
                    const employeeName = pending.employeeName;
                    const productRequest = {
                        id: randomUUID(),
                        ...parsed,
                        imageUrl: pending.imageUrl,
                        employeeName,
                        employeeTelegramId: String(message.from.id),
                        employeeChatId: String(message.chat.id),
                        status: 'pending',
                        createdAt
                    };
                    database.productRequests.push(productRequest);
                    await writeDatabase(database);
                    return productRequest;
                });
                await sendTelegramMessage(
                    message.chat.id,
                    `✅ So‘rovingiz adminga yuborildi.\n${request.code} — ${request.name}`
                );
            } catch (error) {
                console.error('Telegram mahsulot so‘rovi saqlanmadi:', error.message);
                await sendTelegramMessage(message.chat.id, error.message || 'So‘rov saqlanmadi. Keyinroq qayta urinib ko‘ring.');
            }
            return;
        }
        if (Array.isArray(message.photo) && message.photo.length && !message.caption) {
            try {
                await fs.mkdir(uploadedImagesDirectory, { recursive: true });
                const photo = message.photo[message.photo.length - 1];
                const downloadedPath = await bot.downloadFile(photo.file_id, uploadedImagesDirectory);
                const photoStats = await fs.stat(downloadedPath);
                if (photoStats.size === 0 || photoStats.size > maxTelegramProductImageSize) {
                    await fs.unlink(downloadedPath);
                    await sendTelegramMessage(message.chat.id, 'Mahsulot rasmi bo‘sh yoki 5 MB dan katta.');
                    return;
                }
                await persistUploadForVercel(downloadedPath);
                const employeeName = [message.from.first_name, message.from.last_name]
                    .filter(Boolean)
                    .join(' ') || message.from.username || 'Telegram xodimi';
                const pendingText = pendingTelegramProductText.get(String(message.chat.id));
                if (pendingText) {
                    pendingTelegramProductText.delete(String(message.chat.id));
                    const parsed = pendingText.parsed;
                    try {
                        const request = await serializeProductRequestMutation(async () => {
                            const database = await readDatabase();
                            const duplicateProduct = database.products.some(product =>
                                product && String(product.id).toLowerCase() === parsed.code.toLowerCase()
                            );
                            const duplicateRequest = database.productRequests.some(item =>
                                item &&
                                String(item.code).toLowerCase() === parsed.code.toLowerCase() &&
                                ['pending', 'accepted'].includes(item.status)
                            );
                            if (duplicateProduct || duplicateRequest) {
                                throw new Error('Bu mahsulot kodi avval yuborilgan yoki bazada mavjud.');
                            }
                            const createdAt = new Date().toISOString();
                            const productRequest = {
                                id: randomUUID(),
                                ...parsed,
                                imageUrl: `/uploads/${encodeURIComponent(path.basename(downloadedPath))}`,
                                employeeName: pendingText.employeeName,
                                employeeTelegramId: String(message.from.id),
                                employeeChatId: String(message.chat.id),
                                status: 'pending',
                                createdAt
                            };
                            database.productRequests.push(productRequest);
                            await writeDatabase(database);
                            return productRequest;
                        });
                        await sendTelegramMessage(
                            message.chat.id,
                            `✅ So‘rovingiz adminga yuborildi.\n${request.code} — ${request.name}`
                        );
                    } catch (error) {
                        console.error('Telegram mahsulot so‘rovi saqlanmadi:', error.message);
                        await sendTelegramMessage(message.chat.id, error.message || 'So‘rov saqlanmadi. Keyinroq qayta urinib ko‘ring.');
                    }
                    return;
                }
                pendingTelegramProductPhotos.set(String(message.chat.id), {
                    imageUrl: `/uploads/${encodeURIComponent(path.basename(downloadedPath))}`,
                    employeeName
                });
                await sendTelegramMessage(message.chat.id, 'Rasm qabul qilindi. Endi mahsulot ma’lumotlarini quyidagi formatda yozib yuboring:\n\n🆔 Code: 147\n📌 Name: anker gayka 10x60\n📂 Category: Umumiy\n📏 Unit: Dona\n💰 Sales narxi: 1300');
            } catch (error) {
                console.error('Telegram mahsulot rasmi saqlanmadi:', error.message);
                await sendTelegramMessage(message.chat.id, 'Rasm saqlanmadi. Keyinroq qayta yuboring.');
            }
            return;
        }

        if (!Array.isArray(message.photo) || !message.photo.length || !message.caption) {
            await sendTelegramMessage(message.chat.id, 'Mahsulot rasmi va to‘ldirilgan andozani caption sifatida birga yuboring. Andozani ko‘rish uchun /start bosing.');
            return;
        }

        const parsed = parseProductRequestCaption(message.caption);
        if (!parsed) {
            await sendTelegramMessage(message.chat.id, 'Ma’lumotlar andozaga mos emas. /start ni bosib, barcha maydonlarni to‘ldirib qayta yuboring.');
            return;
        }

        try {
            const request = await serializeProductRequestMutation(async () => {
                const database = await readDatabase();
                const duplicateProduct = database.products.some(product =>
                    product && String(product.id).toLowerCase() === parsed.code.toLowerCase()
                );
                const duplicateRequest = database.productRequests.some(item =>
                    item &&
                    String(item.code).toLowerCase() === parsed.code.toLowerCase() &&
                    ['pending', 'accepted'].includes(item.status)
                );
                if (duplicateProduct || duplicateRequest) {
                    throw new Error('Bu mahsulot kodi avval yuborilgan yoki bazada mavjud.');
                }

                await fs.mkdir(uploadedImagesDirectory, { recursive: true });
                const photo = message.photo[message.photo.length - 1];
                const downloadedPath = await bot.downloadFile(photo.file_id, uploadedImagesDirectory);
                const photoStats = await fs.stat(downloadedPath);
                if (photoStats.size === 0 || photoStats.size > maxTelegramProductImageSize) {
                    await fs.unlink(downloadedPath);
                    throw new Error('Mahsulot rasmi bo‘sh yoki 5 MB dan katta.');
                }
                await persistUploadForVercel(downloadedPath);
                const createdAt = new Date().toISOString();
                const employeeName = [message.from.first_name, message.from.last_name]
                    .filter(Boolean)
                    .join(' ') || message.from.username || 'Telegram xodimi';
                const productRequest = {
                    id: randomUUID(),
                    ...parsed,
                    imageUrl: `/uploads/${encodeURIComponent(path.basename(downloadedPath))}`,
                    employeeName,
                    employeeTelegramId: String(message.from.id),
                    employeeChatId: String(message.chat.id),
                    status: 'pending',
                    createdAt
                };
                database.productRequests.push(productRequest);
                await writeDatabase(database);
                return productRequest;
            });

            await sendTelegramMessage(
                message.chat.id,
                `✅ So‘rovingiz adminga yuborildi.\n${request.code} — ${request.name}`
            );
        } catch (error) {
            console.error('Telegram mahsulot so‘rovi saqlanmadi:', error.message);
            await sendTelegramMessage(message.chat.id, error.message || 'So‘rov saqlanmadi. Keyinroq qayta urinib ko‘ring.');
        }
    });

    bot.on('polling_error', function (error) {
        console.error('Telegram bot polling xatosi:', error.code || 'Telegram API xatosi');
    });
}

async function sendEskizSms(phone, message) {
    if (!process.env.ESKIZ_EMAIL || !process.env.ESKIZ_PASSWORD) {
        return { success: false, message: 'Eskiz credentials missing' };
    }

    try {
        const loginResponse = await axios.post('https://notify.eskiz.uz/api/auth/login', {
            email: process.env.ESKIZ_EMAIL,
            password: process.env.ESKIZ_PASSWORD
        }, { timeout: 20000 });

        const token = loginResponse.data?.data?.token;
        if (!token) {
            throw new Error('Eskiz token not received');
        }

        await axios.post('https://notify.eskiz.uz/api/message/sms/send', {
            mobile_phone: String(phone).replace(/^\+/, ''),
            message,
            from: 4546
        }, {
            headers: { Authorization: `Bearer ${token}` },
            timeout: 20000
        });

        return { success: true };
    } catch (error) {
        console.error('Eskiz SMS error:', error.response?.data || error.message);
        return { success: false, message: error.response?.data?.message || error.message };
    }
}

// Contact form handler
app.post(['/contact', '/api/contact'], async (req, res) => {
    const { name, email, phone, message, source } = req.body;

    try {
        if (![name, email, message].every(value => typeof value === 'string' && value.trim()) ||
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
            (phone !== undefined && phone !== null && typeof phone !== 'string')) {
            return res.status(400).json({ success: false, message: 'Ism, to‘g‘ri email va xabarni kiriting.' });
        }

        const contactName = name.trim();
        const contactEmail = email.trim();
        const contactPhone = typeof phone === 'string' ? phone.trim() : '';
        const telegramDestination = source === 'homepage' ? 'homepage' : 'contact';
        const telegramGroupId = telegramDestination === 'homepage'
            ? process.env.TELEGRAM_GROUP_ID
            : process.env.TELEGRAM_GROUP_ID_TWO;
        const fullMessage = `Mijozingizdan yangi xabar:\nIsm: ${contactName}\nEmail: ${contactEmail}${contactPhone ? `\nTelefon: ${contactPhone}` : ''}\nXabar: ${message.trim()}`;

        console.log('Yangi xabar qabul qilindi:');
        console.log(fullMessage);

        let emailSent = false;
        if (process.env.EMAIL_USER && process.env.EMAIL_PASS) {
            try {
                const mailOptions = {
                    from: process.env.EMAIL_USER,
                    to: process.env.ADMIN_EMAIL || process.env.EMAIL_USER,
                    subject: 'Yangi kontakt xabari',
                    text: fullMessage,
                    replyTo: contactEmail
                };
                await transporter.sendMail(mailOptions);
                emailSent = true;
                console.log('Email sent');
            } catch (emailError) {
                console.log('Email yuborilmadi:', emailError.message);
            }
        }

        let telegramSent = false;
        const telegramTargets = [
            { destination: telegramDestination, value: telegramGroupId }
        ].map(({ destination, value }) => {
            if (typeof value !== 'string') {
                return null;
            }

            const normalizedTarget = value.trim();
            if (!normalizedTarget) {
                return null;
            }

            if (/^-?\d+$/.test(normalizedTarget)) {
                return { destination, target: normalizedTarget };
            }

            return { destination, target: normalizedTarget.startsWith('@') ? normalizedTarget : `@${normalizedTarget}` };
        }).filter(Boolean);

        const telegramResults = [];
        if (bot && telegramTargets.length > 0) {
            const uniqueTargets = new Map();
            for (const entry of telegramTargets) {
                const existing = uniqueTargets.get(entry.target);
                if (existing) {
                    existing.destinations.push(entry.destination);
                } else {
                    uniqueTargets.set(entry.target, { target: entry.target, destinations: [entry.destination] });
                }
            }

            for (const { target, destinations } of uniqueTargets.values()) {
                try {
                    await bot.sendMessage(target, fullMessage);
                    destinations.forEach(destination => telegramResults.push({ destination, sent: true }));
                    console.log(`Telegram sent to ${target}`);
                } catch (telegramError) {
                    destinations.forEach(destination => telegramResults.push({ destination, sent: false }));
                    console.error(`Telegram yuborilmadi (${target}):`, telegramError.message);
                }
            }
        }
        telegramSent = telegramResults.some(result => result.sent);

        let smsSent = false;
        const smsTarget = typeof process.env.PHONE_NUMBER === 'string' ? process.env.PHONE_NUMBER.trim() : '';
        if (smsTarget) {
            const smsResult = await sendEskizSms(smsTarget, fullMessage);
            smsSent = smsResult.success;
        } else {
            console.warn('SMS yuborilmadi: PHONE_NUMBER sozlanmagan.');
        }

        res.json({
            success: true,
            message: 'Xabar qabul qilindi!',
            emailSent,
            telegramSent,
            telegramAvailable: Boolean(bot),
            telegramResults,
            telegramConfigured: telegramTargets.map(({ destination }) => destination),
            smsConfigured: Boolean(smsTarget),
            smsSent
        });

    } catch (error) {
        console.error('Error:', error);
        res.status(500).json({ success: false, message: 'Xatolik yuz berdi.' });
    }
});

app.use((req, res, next) => {
    if (req.method !== 'GET' || req.path.startsWith('/api/') || !req.accepts('html')) {
        return next();
    }
    return res.sendFile(path.join(__dirname, 'dist', 'index.html'), (error) => {
        if (error) next(error);
    });
});

if (require.main === module) {
    if (bot) {
        bot.startPolling().catch(error => {
            console.error('Telegram bot ishga tushmadi:', error.code || 'Telegram API xatosi');
        });
    } else {
        console.warn('Telegram bot ishlamaydi: TELEGRAM_BOT_TOKEN sozlanmagan.');
    }
    app.listen(PORT, () => {
        console.log(`Server ${PORT} portda ishlamoqda`);
    });
}

module.exports = app;