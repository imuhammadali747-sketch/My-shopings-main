import { initializeApp, getApps, getApp } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js';
import { getAuth, onAuthStateChanged, signOut } from 'https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js';

const firebaseConfig = {
    apiKey: 'AIzaSyAt80AQgdHW4vON4aF5lIpvOannrEvf_7o',
    authDomain: 'yaxshi-niyat-shop.firebaseapp.com',
    projectId: 'yaxshi-niyat-shop',
    storageBucket: 'yaxshi-niyat-shop.firebasestorage.app',
    messagingSenderId: '917343200596',
    appId: '1:917343200596:web:855ed74551fcf85525d4c1'
};

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);
const adminEmail = 'imuhammadali747@gmail.com';
const shell = document.querySelector('#admin-shell');
const access = document.querySelector('#admin-access');
let productFormInitialized = false;

function formatProductPrice(product) {
    return `${new Intl.NumberFormat('uz-UZ').format(product.price)} so‘m /${product.unit}`;
}

async function loadAdminProducts() {
    const list = document.querySelector('#admin-product-list');
    const status = document.querySelector('#product-list-status');
    status.textContent = 'Yuklanmoqda...';

    try {
        const response = await fetch('/api/products');
        const products = await response.json();
        if (!response.ok || !Array.isArray(products)) {
            throw new Error(products?.message || 'Mahsulotlar ro‘yxatini olib bo‘lmadi.');
        }

        list.replaceChildren();
        products.forEach(function (product) {
            const item = document.createElement('li');
            const details = document.createElement('span');
            const name = document.createElement('strong');
            const category = document.createElement('small');
            const price = document.createElement('strong');

            name.textContent = product.name;
            category.textContent = ` — ${product.category}`;
            details.append(name, category);
            price.textContent = formatProductPrice(product);
            item.append(details, price);
            list.appendChild(item);
        });
        status.textContent = products.length ? '' : 'Hozircha saqlangan mahsulot yo‘q.';
    } catch (error) {
        console.error('Mahsulotlar ro‘yxati yuklanmadi:', error);
        status.textContent = error.message || 'Mahsulotlar ro‘yxatini yuklab bo‘lmadi.';
    }
}

function setupProductForm() {
    if (productFormInitialized) return;
    productFormInitialized = true;

    const form = document.querySelector('#product-form');
    const status = document.querySelector('#product-form-status');
    const submitButton = form.querySelector('button[type="submit"]');

    loadAdminProducts();
    form.addEventListener('submit', async function (event) {
        event.preventDefault();
        submitButton.disabled = true;
        status.textContent = 'Saqlanmoqda...';

        const formData = new FormData(form);
        const payload = {
            name: formData.get('name'),
            category: formData.get('category'),
            price: Number(formData.get('price')),
            unit: formData.get('unit'),
            imageUrl: formData.get('imageUrl')
        };

        try {
            const response = await fetch('/api/products', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            const result = await response.json();
            if (!response.ok || !result?.success) {
                throw new Error(result?.message || 'Mahsulotni saqlab bo‘lmadi.');
            }

            form.reset();
            status.textContent = 'Mahsulot db.json fayliga saqlandi.';
            await loadAdminProducts();
        } catch (error) {
            console.error('Mahsulotni saqlashda xatolik:', error);
            status.textContent = error.message || 'Mahsulotni saqlab bo‘lmadi.';
        } finally {
            submitButton.disabled = false;
        }
    });
}

onAuthStateChanged(auth, function (user) {
    if (user?.email?.toLowerCase() === adminEmail) {
        access.hidden = true;
        shell.hidden = false;
        let profile = null;
        try {
            profile = JSON.parse(localStorage.getItem(`site-profile-${user.uid || user.email}`) || 'null');
        } catch {}
        const name = profile?.name || user.displayName || 'Muhammad Ali';
        const photo = profile?.photo || user.photoURL;
        ['admin-name', 'admin-header-name'].forEach(function (id) {
            const element = document.getElementById(id);
            if (element) element.textContent = name;
        });
        if (photo) {
            ['admin-avatar', 'admin-header-avatar'].forEach(function (id) {
                const element = document.getElementById(id);
                if (element) element.src = photo;
            });
        }
        setupProductForm();
        return;
    }

    shell.hidden = true;
    access.hidden = false;
    access.innerHTML = `
        <div class="admin-access-card">
            <h1>Kirish rad etildi</h1>
            <p>Bu sahifa faqat admin uchun mavjud.</p>
        </div>
    `;
});

document.querySelector('#admin-logout').addEventListener('click', async function () {
    await signOut(auth);
    window.location.href = './index.html';
});
