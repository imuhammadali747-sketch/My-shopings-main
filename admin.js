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
