(function () {
    'use strict';

    const storageKey = 'yaxshi-niyat-language';
    let select = document.querySelector('#language-select');
    let flag = document.querySelector('#language-flag');
    let currentLanguage = 'uz';
    const supportedLanguages = ['uz', 'ru', 'en'];
    const languageFlags = {
        uz: '<svg viewBox="0 0 60 30" role="img" aria-label="O‘zbekiston bayrog‘i"><rect width="60" height="10" fill="#0099b5"/><rect y="10" width="60" height="10" fill="#fff"/><rect y="20" width="60" height="10" fill="#1eb53a"/><path d="M0 10h60M0 20h60" stroke="#ce1126" stroke-width="2"/><circle cx="13" cy="5" r="3.2" fill="#fff"/><circle cx="15" cy="4.5" r="3" fill="#0099b5"/><g fill="#fff"><circle cx="21" cy="4" r=".8"/><circle cx="24" cy="4" r=".8"/><circle cx="27" cy="4" r=".8"/><circle cx="30" cy="4" r=".8"/><circle cx="33" cy="4" r=".8"/><circle cx="21" cy="7" r=".8"/><circle cx="24" cy="7" r=".8"/><circle cx="27" cy="7" r=".8"/><circle cx="30" cy="7" r=".8"/><circle cx="33" cy="7" r=".8"/></g></svg>',
        ru: '<svg viewBox="0 0 60 30" role="img" aria-label="Rossiya bayrog‘i"><rect width="60" height="10" fill="#fff"/><rect y="10" width="60" height="10" fill="#0039a6"/><rect y="20" width="60" height="10" fill="#d52b1e"/></svg>',
        en: '<svg viewBox="0 0 60 30" role="img" aria-label="GB bayrog‘i"><rect width="60" height="30" fill="#012169"/><path d="M0 0 60 30M60 0 0 30" stroke="#fff" stroke-width="6"/><path d="M0 0 60 30M60 0 0 30" stroke="#c8102e" stroke-width="2"/><path d="M30 0v30M0 15h60" stroke="#fff" stroke-width="10"/><path d="M30 0v30M0 15h60" stroke="#c8102e" stroke-width="6"/></svg>'
    };
    const languageNames = {
        uz: 'O‘zbekcha',
        ru: 'Русский',
        en: 'English'
    };

    function ensureLanguageSwitcher() {
        if (select) return;

        const label = document.createElement('label');
        label.className = 'language-switcher';
        label.setAttribute('for', 'language-select');

        const headerActions = document.querySelector('.header-actions');
        const marketUtilityActions = document.querySelector('.market-utility-actions');
        const adminTopbar = document.querySelector('.admin-topbar');
        const languageOptions = marketUtilityActions
            ? '<option value="uz">🇺🇿 UZ</option><option value="ru">🇷🇺 RU</option>' +
              '<option value="en">🇬🇧 EN</option>'
            : '<option value="uz">UZ</option><option value="ru">RU</option>' +
              '<option value="en">EN</option>';
        label.innerHTML =
            '<span id="language-flag" aria-hidden="true">🇺🇿</span>' +
            '<select id="language-select" aria-label="Tilni tanlang">' +
            languageOptions + '</select>';
        if (marketUtilityActions) {
            marketUtilityActions.appendChild(label);
        } else if (headerActions) {
            const themeToggle = headerActions.querySelector('.theme-toggle');
            headerActions.insertBefore(label, themeToggle || headerActions.firstChild);
        } else if (adminTopbar) {
            adminTopbar.appendChild(label);
        } else {
            return;
        }

        select = label.querySelector('#language-select');
        flag = label.querySelector('#language-flag');
    }

    function ensureLanguageSwitcherStyles() {
        if (document.querySelector('#language-switcher-style')) return;
        const style = document.createElement('style');
        style.id = 'language-switcher-style';
        style.textContent =
            '.language-switcher{display:inline-flex;height:40px;align-items:center;' +
            'gap:5px;padding:0 7px;border:1px solid rgba(233,239,255,.3);' +
            'border-radius:12px;color:#e9efff;background:rgba(255,255,255,.06)}' +
            '.language-switcher:focus-within{outline:2px solid #ff9a3d;outline-offset:3px}' +
            '.language-switcher #language-flag{font-size:19px;line-height:1}' +
            '.language-switcher #language-flag svg{display:block;width:23px;height:15px;' +
            'border-radius:2px;box-shadow:0 0 0 1px rgba(255,255,255,.35)}' +
            '.language-switcher select{width:43px;border:0;outline:0;color:inherit;' +
            'background:transparent;font:inherit;font-size:13px;font-weight:700;cursor:pointer}' +
            '.language-switcher option{color:#10275e;background:#fff}' +
            '.language-switcher.is-custom{position:relative;gap:0;padding:0;border:0;background:transparent}' +
            '.language-selector-button{height:40px;display:inline-flex;align-items:center;gap:7px;padding:0 8px;' +
            'border:0;border-radius:8px;color:#1f2633;background:transparent;font:inherit;font-size:13px;font-weight:600;cursor:pointer}' +
            '.language-selector-button:hover{background:#eef1f5}' +
            '.language-selector-button::after{content:"";width:7px;height:7px;margin-left:2px;' +
            'border-right:1.5px solid currentColor;border-bottom:1.5px solid currentColor;transform:rotate(45deg) translateY(-2px)}' +
            '.language-selector-button .language-button-flag svg{display:block;width:23px;height:15px;border-radius:2px;' +
            'box-shadow:0 0 0 1px rgba(15,23,42,.12)}' +
            '.language-selector-menu{position:absolute;top:calc(100% + 6px);right:0;width:175px;display:none;' +
            'padding:5px;border:1px solid #e2e5ea;border-radius:8px;background:#fff;box-shadow:0 10px 28px rgba(15,23,42,.16);z-index:10060}' +
            '.language-switcher.is-open .language-selector-menu{display:block}' +
            '.language-selector-option{width:100%;height:44px;display:flex;align-items:center;gap:10px;padding:0 9px;' +
            'border:0;border-radius:6px;color:#20242d;background:#fff;font:inherit;font-size:15px;text-align:left;cursor:pointer}' +
            '.language-selector-option:hover,.language-selector-option.is-active{background:#f1f3f6}' +
            '.language-option-flag svg{display:block;width:23px;height:15px;border-radius:2px}' +
            '.admin-topbar .language-switcher{margin-left:auto;color:#10275e;' +
            'border-color:#dbe3ef;background:#f7f9fc}' +
            '@media(max-width:480px){.language-switcher{height:36px;padding:0 5px}' +
            '.language-switcher select{width:38px}}';
        document.head.appendChild(style);
    }

    function setupCustomLanguageSwitcher() {
        if (!select) return;
        const switcher = select.closest('.language-switcher');
        if (!switcher || switcher.classList.contains('is-custom')) return;

        switcher.classList.add('is-custom');
        const existingFlag = switcher.querySelector('#language-flag');
        if (existingFlag) existingFlag.hidden = true;
        select.hidden = true;

        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'language-selector-button';
        button.setAttribute('aria-haspopup', 'listbox');
        button.setAttribute('aria-expanded', 'false');

        const menu = document.createElement('div');
        menu.className = 'language-selector-menu';
        menu.setAttribute('role', 'listbox');

        supportedLanguages.forEach(function (language) {
            const option = document.createElement('button');
            option.type = 'button';
            option.className = 'language-selector-option';
            option.dataset.language = language;
            option.setAttribute('role', 'option');
            option.innerHTML =
                '<span class="language-option-flag">' + languageFlags[language] + '</span>' +
                '<span>' + languageNames[language] + '</span>';
            menu.appendChild(option);
        });

        switcher.appendChild(button);
        switcher.appendChild(menu);

        button.addEventListener('click', function (event) {
            event.stopPropagation();
            const isOpen = switcher.classList.toggle('is-open');
            button.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
        });

        menu.addEventListener('click', function (event) {
            const option = event.target.closest('[data-language]');
            if (!option) return;
            select.value = option.dataset.language;
            select.dispatchEvent(new Event('change', { bubbles: true }));
            switcher.classList.remove('is-open');
            button.setAttribute('aria-expanded', 'false');
        });

        document.addEventListener('click', function (event) {
            if (!switcher.contains(event.target)) {
                switcher.classList.remove('is-open');
                button.setAttribute('aria-expanded', 'false');
            }
        });

        document.addEventListener('keydown', function (event) {
            if (event.key === 'Escape') {
                switcher.classList.remove('is-open');
                button.setAttribute('aria-expanded', 'false');
            }
        });
    }

    const translations = {
        uz: {
            'page-title': 'Yaxshi Niyat Stroy House',
            'language-label': 'Tilni tanlang',
            'theme-toggle-label': 'Qorong‘i rejimni yoqish',
            'light-mode-label': 'Yorug‘ rejimni yoqish',
            'search-open-label': 'Qidiruvni ochish',
            'search-placeholder': 'Mahsulot qidiring...',
            'search-submit-label': 'Mahsulot qidirish',
            'cart-label': 'Savat',
            'notifications-label': 'Bildirishnomalar',
            'account-menu-label': 'Foydalanuvchi menyusini ochish',
            'menu-open-label': 'Menyuni ochish',
            'nav-home': 'Bosh sahifa',
            'nav-products': 'Mahsulotlar',
            'nav-services': 'Xizmatlar',
            'nav-about': 'Biz haqimizda',
            'nav-contact': 'Bog‘lanish',
            'hero-title': 'Qurilish <br> Mollari <span>Eng Yaxshi</span><br> <span>Narxlarda</span>',
            'hero-description': 'Har qanday qurilish loyihalari uchun yuqori sifatli materiallar. Sement, g‘isht, metall profillar va boshqa barcha qurilish mollari bir joyda!',
            'hero-products': 'Mahsulotlarni Ko‘rish →',
            'hero-contact': 'Biz Bilan Bog‘lanish',
            'stats-customers': 'Mijozlar',
            'stats-products': 'Mahsulotlar',
            'stats-years': 'Yil Tajriba',
            'promo-label': 'Hamkor brend · Tavsiya',
            'promo-title': 'Yasin Sement',
            'promo-description': 'Mustahkam qurilish uchun sifatli sement. Yasin Sement mahsulotlarini ko‘rib chiqing.',
            'promo-link': 'Mahsulotlarni ko‘rish',
            'promo-image-alt': 'Yasin Sement 50 kg qopi',
            'message-eyebrow': 'Biz bilan bog‘laning',
            'message-title': 'Har qanday mavzuda xabar yozing',
            'message-description': 'Mahsulotlar, xizmatlar yoki boshqa savollaringizni yuboring. Xabaringizni admin ko‘rib chiqadi.',
            'form-name': 'Ismingiz',
            'form-email': 'Email',
            'form-message': 'Xabar',
            'form-placeholder': 'Xabaringizni yozing...',
            'form-submit': 'Xabar yuborish',
            'pro-title': 'YAXSHI NIYAT PRO',
            'pro-description': 'O‘zingizga mos tarifni tanlang va maxsus chegirmalardan foydalaning.',
            'footer-pages': 'Sahifalar',
            'footer-about-label': 'Yaxshi Niyat haqida',
            'footer-description': 'Qurilish va ta’mirlash uchun sifatli materiallar, foydali maslahat va ishonchli xizmat.',
            'footer-pages-label': 'Footer sahifa havolalari',
            'footer-contact-label': 'Aloqa ma’lumotlari',
            'footer-location': 'Namangan shahri · 5 ta filial',
            'footer-instagram': 'Instagram kanali',
            'footer-social-label': 'Ijtimoiy tarmoqlar',
            'footer-follow': 'Bizni kuzating',
            'footer-question': 'Savol yuborish',
            'footer-copyright': '© 2026 Yaxshi Niyat Stroy House. Barcha huquqlar himoyalangan.',
            'footer-top': 'Yuqoriga qaytish',
            'admin-panel': 'Admin panel',
            'account-boss': 'Boshliq',
            'account-standard': 'Standart',
            'account-guest': 'Mehmon',
            'hero-video-label': 'Salom berayotgan 3D qurilish qahramoni'
        },
        ru: {
            'page-title': 'Yaxshi Niyat Stroy House',
            'language-label': 'Выберите язык',
            'theme-toggle-label': 'Включить тёмный режим',
            'light-mode-label': 'Включить светлый режим',
            'search-open-label': 'Открыть поиск',
            'search-placeholder': 'Искать товары...',
            'search-submit-label': 'Искать товары',
            'cart-label': 'Корзина',
            'notifications-label': 'Уведомления',
            'account-menu-label': 'Открыть меню пользователя',
            'menu-open-label': 'Открыть меню',
            'nav-home': 'Главная',
            'nav-products': 'Товары',
            'nav-services': 'Услуги',
            'nav-about': 'О нас',
            'nav-contact': 'Контакты',
            'hero-title': 'Строительные <br> материалы <span>по лучшим</span><br> <span>ценам</span>',
            'hero-description': 'Качественные материалы для любых строительных проектов. Цемент, кирпич, металлопрофиль и другие строительные товары — всё в одном месте!',
            'hero-products': 'Посмотреть товары →',
            'hero-contact': 'Связаться с нами',
            'stats-customers': 'Клиентов',
            'stats-products': 'Товаров',
            'stats-years': 'Лет опыта',
            'promo-label': 'Партнерский бренд · Рекомендуем',
            'promo-title': 'Yasin Cement',
            'promo-description': 'Качественный цемент для надёжного строительства. Ознакомьтесь с продукцией Yasin Cement.',
            'promo-link': 'Посмотреть товары',
            'promo-image-alt': 'Мешок цемента Yasin 50 кг',
            'message-eyebrow': 'Свяжитесь с нами',
            'message-title': 'Напишите сообщение по любому вопросу',
            'message-description': 'Отправьте вопросы о товарах, услугах или другие запросы. Администратор рассмотрит ваше сообщение.',
            'form-name': 'Ваше имя',
            'form-email': 'Email',
            'form-message': 'Сообщение',
            'form-placeholder': 'Введите ваше сообщение...',
            'form-submit': 'Отправить сообщение',
            'pro-title': 'YAXSHI NIYAT PRO',
            'pro-description': 'Выберите подходящий тариф и получите специальные скидки.',
            'footer-pages': 'Страницы',
            'footer-about-label': 'О Yaxshi Niyat',
            'footer-description': 'Качественные материалы для строительства и ремонта, полезные советы и надёжный сервис.',
            'footer-pages-label': 'Ссылки страниц футера',
            'footer-contact-label': 'Контактная информация',
            'footer-location': 'Город Наманган · 5 филиалов',
            'footer-instagram': 'Канал Instagram',
            'footer-social-label': 'Социальные сети',
            'footer-follow': 'Следите за нами',
            'footer-question': 'Задать вопрос',
            'footer-copyright': '© 2026 Yaxshi Niyat Stroy House. Все права защищены.',
            'footer-top': 'Наверх',
            'admin-panel': 'Панель администратора',
            'account-boss': 'Руководитель',
            'account-standard': 'Стандарт',
            'account-guest': 'Гость',
            'hero-video-label': '3D-персонаж строитель машет рукой'
        },
        en: {
            'page-title': 'Yaxshi Niyat Stroy House',
            'language-label': 'Choose language',
            'theme-toggle-label': 'Enable dark mode',
            'light-mode-label': 'Enable light mode',
            'search-open-label': 'Open search',
            'search-placeholder': 'Search products...',
            'search-submit-label': 'Search products',
            'cart-label': 'Cart',
            'notifications-label': 'Notifications',
            'account-menu-label': 'Open user menu',
            'menu-open-label': 'Open menu',
            'nav-home': 'Home',
            'nav-products': 'Products',
            'nav-services': 'Services',
            'nav-about': 'About us',
            'nav-contact': 'Contact',
            'hero-title': 'Construction <br> Materials <span>at the best</span><br> <span>prices</span>',
            'hero-description': 'High-quality materials for every construction project. Cement, bricks, metal profiles and all other building supplies in one place!',
            'hero-products': 'View Products →',
            'hero-contact': 'Contact Us',
            'stats-customers': 'Customers',
            'stats-products': 'Products',
            'stats-years': 'Years Experience',
            'promo-label': 'Partner brand · Recommended',
            'promo-title': 'Yasin Cement',
            'promo-description': 'Quality cement for strong construction. Explore Yasin Cement products.',
            'promo-link': 'View products',
            'promo-image-alt': 'Yasin Cement 50 kg bag',
            'message-eyebrow': 'Contact us',
            'message-title': 'Write a message about any topic',
            'message-description': 'Send questions about products, services or anything else. An administrator will review your message.',
            'form-name': 'Your name',
            'form-email': 'Email',
            'form-message': 'Message',
            'form-placeholder': 'Write your message...',
            'form-submit': 'Send message',
            'pro-title': 'YAXSHI NIYAT PRO',
            'pro-description': 'Choose a plan that suits you and enjoy special discounts.',
            'footer-pages': 'Pages',
            'footer-about-label': 'About Yaxshi Niyat',
            'footer-description': 'Quality materials for construction and repair, useful advice and reliable service.',
            'footer-pages-label': 'Footer page links',
            'footer-contact-label': 'Contact information',
            'footer-location': 'Namangan city · 5 branches',
            'footer-instagram': 'Instagram channel',
            'footer-social-label': 'Social networks',
            'footer-follow': 'Follow us',
            'footer-question': 'Ask a question',
            'footer-copyright': '© 2026 Yaxshi Niyat Stroy House. All rights reserved.',
            'footer-top': 'Back to top',
            'admin-panel': 'Admin panel',
            'account-boss': 'Boss',
            'account-standard': 'Standard',
            'account-guest': 'Guest',
            'hero-video-label': '3D construction character waving hello'
        }
    };

    const exactTranslationPairs = [
        ['Bosh sahifa', 'Главная', 'Home'],
        ['Tilni tanlang', 'Выберите язык', 'Choose language'],
        ['Mahsulotlar', 'Товары', 'Products'],
        ['Xizmatlar', 'Услуги', 'Services'],
        ['Biz haqimizda', 'О нас', 'About us'],
        ['Bog‘lanish', 'Контакты', 'Contact'],
        ["Bog'lanish", 'Контакты', 'Contact'],
        ['Mahsulot qidiring...', 'Искать товары...', 'Search products...'],
        ['Mahsulot qidirish', 'Искать товары', 'Search products'],
        ['Qidiruvni ochish', 'Открыть поиск', 'Open search'],
        ['Qorong‘i rejimni yoqish', 'Включить тёмный режим', 'Enable dark mode'],
        ['Yorug‘ rejimni yoqish', 'Включить светлый режим', 'Enable light mode'],
        ['Savat', 'Корзина', 'Cart'],
        ['Bildirishnomalar', 'Уведомления', 'Notifications'],
        ['Foydalanuvchi menyusini ochish', 'Открыть меню пользователя', 'Open user menu'],
        ['Menyuni ochish', 'Открыть меню', 'Open menu'],
        ['Bizning Mahsulotlar', 'Наши товары', 'Our Products'],
        ['Yuqori sifatli qurilish materiallarini eng yaxshi narxlarda', 'Высококачественные строительные материалы по лучшим ценам', 'High-quality construction materials at the best prices'],
        ['Mahsulot tanlang', 'Выберите товар', 'Select a product'],
        ['Yaxshi Niyat Sement M-500 · 3D', 'Yaxshi Niyat Cement M-500 · 3D', 'Yaxshi Niyat Cement M-500 · 3D'],
        ['Rasm yuklang yoki mahsulot tanlang', 'Загрузите изображение или выберите товар', 'Upload an image or select a product'],
        ['3D model yuklanmadi. Server ishlayotganini tekshiring.', '3D-модель не загрузилась. Проверьте работу сервера.', '3D model failed to load. Check that the server is running.'],
        ['Chap/o‘ng aylantirish', 'Поворот влево/вправо', 'Rotate left/right'],
        ['Yuqori/pastga burish', 'Наклон вверх/вниз', 'Tilt up/down'],
        ['Avtomatik', 'Автоматически', 'Automatic'],
        ['O‘chirish', 'Удалить', 'Clear'],
        ['Mahsulotlar yuklanmoqda...', 'Товары загружаются...', 'Loading products...'],
        ['Mahsulotlar backenddan yuklanmadi. Server ishlayotganini tekshiring.', 'Товары не загрузились с backend. Проверьте работу сервера.', 'Products could not be loaded from the backend. Check that the server is running.'],
        ['Mahsulotlar lokal backenddan yuklanmadi. Server ishlayotganini tekshiring.', 'Товары не загрузились с локального backend. Проверьте работу сервера.', 'Products could not be loaded from the local backend. Check that the server is running.'],
        ['Mahsulotlar yuklanmadi. Server ishlayotganini tekshiring.', 'Товары не загрузились. Проверьте работу сервера.', 'Products could not be loaded. Check that the server is running.'],
        ['Mahsulotlar topilmadi.', 'Товары не найдены.', 'No products found.'],
        ['Bu mahsulot uchun rasm topilmadi.', 'Для этого товара изображение не найдено.', 'No image was found for this product.'],
        ['Ko‘rinishni tiklash', 'Сбросить вид', 'Reset view'],
        ['Filtrlar', 'Фильтры', 'Filters'],
        ['Kategoriya', 'Категория', 'Category'],
        ['Barcha kategoriyalar', 'Все категории', 'All categories'],
        ['O‘lchov birligi', 'Единица измерения', 'Unit'],
        ['Barcha birliklar', 'Все единицы', 'All units'],
        ['Mahsulotni aylantirish', 'Повернуть товар', 'Rotate product'],
        ['Mahsulotni yuqoriga yoki pastga qaratish', 'Наклонить товар вверх или вниз', 'Tilt the product up or down'],
        ['Mahsulotning interaktiv 3D modeli', 'Интерактивная 3D-модель товара', 'Interactive 3D model of the product'],
        ['Mahsulot media ko‘rinishi', 'Медиа-варианты товара', 'Product media view'],
        ['Qo‘shimcha rasmlar', 'Дополнительные изображения', 'Additional images'],
        ['Rasmni kattalashtirish', 'Увеличить изображение', 'Enlarge image'],
        ['Nega Bizni Tanlashadi?', 'Почему выбирают нас?', 'Why Choose Us?'],
        ['Mijozlarimizga eng yaxshi xizmat va tajribani taqdim etish bizning ustuvorligimiz', 'Предоставлять нашим клиентам лучший сервис и опыт — наш приоритет', 'Providing our customers with the best service and experience is our priority'],
        ['Yetkazib Berish Xizmati', 'Сервис доставки', 'Delivery Service'],
        ['Yetkazib berish xizmati pullik, buyurtma hajmiga qarab narx belgilanadi', 'Доставка платная, стоимость зависит от объёма заказа', 'Delivery is paid and the price depends on the order volume'],
        ['Sifat Kafolati', 'Гарантия качества', 'Quality Guarantee'],
        ['Barcha qurilish mollariga sertifikat va kafolat', 'Сертификат и гарантия на все строительные материалы', 'Certificate and warranty for all construction materials'],
        ['Professional Maslahat', 'Профессиональная консультация', 'Professional Advice'],
        ['Mutaxassislardan bepul maslahat oling', 'Получите бесплатную консультацию у специалистов', 'Get free advice from specialists'],
        ['Qulay To‘lov', 'Удобная оплата', 'Convenient Payment'],
        ["Qulay To'lov", 'Удобная оплата', 'Convenient Payment'],
        ['Naqd, terminal va click orqali to‘lov', 'Оплата наличными, терминалом или через Click', 'Payment by cash, terminal or Click'],
        ["Naqd, terminal va click orqali to'lov", 'Оплата наличными, терминалом или через Click', 'Payment by cash, terminal or Click'],
        ['Tezkor Xizmat', 'Быстрый сервис', 'Fast Service'],
        ['Buyurtmalar bir kunda tayyor bo‘ladi', 'Заказы готовы в течение одного дня', 'Orders are prepared within one day'],
        ["Buyurtmalar bir kunda tayyor bo'ladi", 'Заказы готовы в течение одного дня', 'Orders are prepared within one day'],
        ['Yuqori Sifat', 'Высокое качество', 'High Quality'],
        ['Faqat original va sertifikatlangan materiallar', 'Только оригинальные и сертифицированные материалы', 'Only genuine and certified materials'],
        ['Biz Haqimizda', 'О нас', 'About Us'],
        ['Qurilish Mollari kompaniyasi 2017 yildan beri qurilish sohasida faoliyat yuritadi. Biz yuqori sifatli qurilish materiallarini eng qulay narxlarda taqdim etamiz.', 'Компания Qurilish Mollari работает в строительной сфере с 2017 года. Мы предлагаем высококачественные строительные материалы по выгодным ценам.', 'Qurilish Mollari has been operating in construction since 2017. We provide high-quality construction materials at affordable prices.'],
        ['Bizda sement, santexnik , metal profillar, kabel , bo‘yoq mahsulotlari va boshqa barcha qurilish mollari keng assortimentda mavjud. Har bir mijozga professional maslahat beramiz.', 'У нас широкий ассортимент цемента, сантехники, металлопрофилей, кабеля, лакокрасочных материалов и других строительных товаров. Каждый клиент получает профессиональную консультацию.', 'We offer a wide range of cement, plumbing, metal profiles, cables, paint and other construction supplies. Every customer receives professional advice.'],
        ["Bizda sement, santexnik , metal profillar, kabel , bo'yoq mahsulotlari va boshqa barcha qurilish mollari keng assortimentda mavjud. Har bir mijozga professional maslahat beramiz.", 'У нас широкий ассортимент цемента, сантехники, металлопрофилей, кабеля, лакокрасочных материалов и других строительных товаров. Каждый клиент получает профессиональную консультацию.', 'We offer a wide range of cement, plumbing, metal profiles, cables, paint and other construction supplies. Every customer receives professional advice.'],
        ['✅ 10 yillik tajriba', '✅ 10 лет опыта', '✅ 10 years of experience'],
        ['✅ Keng assortiment', '✅ Широкий ассортимент', '✅ Wide assortment'],
        ['✅ Sertifikatlangan materiallar', '✅ Сертифицированные материалы', '✅ Certified materials'],
        ['✅ Professional maslahat', '✅ Профессиональная консультация', '✅ Professional advice'],
        ['✅ Qulay narxlar', '✅ Удобные цены', '✅ Affordable prices'],
        ['✅ Tezkor yetkazib berish', '✅ Быстрая доставка', '✅ Fast delivery'],
        ['Ijtimoiy tarmoqlar', 'Социальные сети', 'Social networks'],
        ['Mijozlarimizning fikrlari', 'Отзывы наших клиентов', 'What Our Customers Say'],
        ['Biz haqimizda nima deyishadi?', 'Что говорят о нас?', 'What Do They Say About Us?'],
        ['Mijoz', 'Клиент', 'Customer'],
        ['5 yulduzdan 5', '5 из 5 звёзд', '5 out of 5 stars'],
        ['“Jamoa juda professional va ishini vaqtida bajaradi. Maslahatlar aniq, xizmat sifati yuqori.”', '“Команда очень профессиональна и выполняет работу вовремя. Советы точные, качество сервиса высокое.”', '“The team is very professional and completes the work on time. The advice is clear and the service quality is high.”'],
        ['“Mahsulotlar sifati yaxshi, narxlar tushunarli va yetkazib berish tez amalga oshirildi.”', '“Качество товаров хорошее, цены понятные, доставка выполнена быстро.”', '“The product quality is good, the prices are clear and delivery was fast.”'],
        ['“Xodimlar juda muloyim va savollarga tez javob berishdi. Ishonch bilan tavsiya qilaman.”', '“Сотрудники очень вежливые и быстро отвечали на вопросы. Рекомендую с уверенностью.”', '“The staff were very polite and answered questions quickly. I confidently recommend them.”'],
        ['“Keng assortiment va qulay xizmat. Kerakli mahsulotni tez topib, buyurtma berdik.”', '“Широкий ассортимент и удобный сервис. Быстро нашли нужный товар и сделали заказ.”', '“A wide assortment and convenient service. We quickly found the product we needed and placed an order.”'],
        ['“Sifat va narx mutanosibligi yaxshi. Keyingi buyurtmalarimizni ham shu yerdan beramiz.”', '“Соотношение качества и цены хорошее. Следующие заказы тоже будем делать здесь.”', '“The quality-to-price ratio is good. We will place our next orders here too.”'],
        ['Tezkor yangiliklar', 'Быстрые новости', 'Latest News'],
        ['Yangi mahsulotlar va yangiliklar', 'Новые товары и новости', 'New Products and News'],
        ['Barcha mahsulotlar', 'Все товары', 'All products'],
        ['Yangi mahsulot', 'Новый товар', 'New product'],
        ['Yangi assortiment', 'Новый ассортимент', 'New assortment'],
        ['Qurilish va ta’mirlash uchun yangi sifatli mahsulotlar assortimenti qo‘shildi.', 'Добавлен новый ассортимент качественных товаров для строительства и ремонта.', 'A new assortment of quality construction and repair products has been added.'],
        ['Mahsulotlarni ko‘rish', 'Посмотреть товары', 'View products'],
        ['Yangilik', 'Новость', 'News'],
        ['Tezkor yetkazib berish', 'Быстрая доставка', 'Fast delivery'],
        ['Buyurtmalarni qulay va tez yetkazib berish xizmati orqali qabul qiling.', 'Получайте заказы через удобную и быструю службу доставки.', 'Receive orders through a convenient and fast delivery service.'],
        ['Batafsil ma’lumot', 'Подробная информация', 'More information'],
        ['Taklif', 'Предложение', 'Offer'],
        ['Maxsus takliflar', 'Специальные предложения', 'Special Offers'],
        ['Tanlangan mahsulotlar uchun yangi narxlar va foydali takliflar e’lon qilindi.', 'Для выбранных товаров объявлены новые цены и выгодные предложения.', 'New prices and beneficial offers have been announced for selected products.'],
        ['Takliflarni ko‘rish', 'Посмотреть предложения', 'View offers'],
        ['Shorts video', 'Shorts-видео', 'Shorts videos'],
        ['Qisqa videolar', 'Короткие видео', 'Short Videos'],
        ['Qurilish ishlaridan qisqa lavhalar, yangi mahsulotlar va foydali maslahatlar.', 'Короткие видео о строительных работах, новых товарах и полезных советах.', 'Short clips about construction work, new products and useful advice.'],
        ['Video nomi', 'Название видео', 'Video title'],
        ['Video tavsifi', 'Описание видео', 'Video description'],
        ['Kommentariyalar', 'Комментарии', 'Comments'],
        ['Komment yozing...', 'Напишите комментарий...', 'Write a comment...'],
        ['Yuborish', 'Отправить', 'Send'],
        ['Boshiga qaytish ON', 'Вернуться к началу ВКЛ', 'Loop ON'],
        ['Auto Next OFF', 'Автопереход ВЫКЛ', 'Auto Next OFF'],
        ['Likе', 'Нравится', 'Like'],
        ['Oldingi video', 'Предыдущее видео', 'Previous video'],
        ['Ijro', 'Воспроизвести', 'Play'],
        ['Ovozni o‘chirish', 'Выключить звук', 'Mute'],
        ['Keyingi video', 'Следующее видео', 'Next video'],
        ['Yopish', 'Закрыть', 'Close'],
        ['Biz Bilan Bog‘laning', 'Свяжитесь с нами', 'Contact Us'],
        ["Biz Bilan Bog'laning", 'Свяжитесь с нами', 'Contact Us'],
        ['Savollaringiz bormi? Biz yordam berishga tayyormiz!', 'Есть вопросы? Мы готовы помочь!', 'Have questions? We are ready to help!'],
        ['Telefon', 'Телефон', 'Phone'],
        ['Email manzilingiz', 'Адрес электронной почты', 'Email address'],
        ['Manzil', 'Адрес', 'Address'],
        ['Namangan shahri - 5 ta Filial mavjud', 'В городе Наманган имеется 5 филиалов', '5 branches are available in Namangan'],
        ['Tarmoqlar', 'Сети', 'Networks'],
        ['Xabar Yuborish', 'Отправить сообщение', 'Send Message'],
        ['Xabar yuborish', 'Отправить сообщение', 'Send message'],
        ['Xabar yuborilmoqda...', 'Сообщение отправляется...', 'Sending message...'],
        ['Xabar yuborildi:', 'Сообщение отправлено:', 'Message sent:'],
        ['Mahalliy serverga ulanib bo‘lmadi. Loyiha papkasida npm start buyrug‘ini ishga tushiring.', 'Не удалось подключиться к локальному серверу. Запустите npm start в папке проекта.', 'Could not connect to the local server. Run npm start in the project folder.'],
        ['Xatolik yuz berdi. Keyinroq qayta urinib ko‘ring.', 'Произошла ошибка. Повторите попытку позже.', 'An error occurred. Please try again later.'],
        ['Xabaringizni yozing...', 'Введите ваше сообщение...', 'Write your message...'],
        ['Ismingiz', 'Ваше имя', 'Your name'],
        ['Ismingizni kiriting', 'Введите ваше имя', 'Enter your name'],
        ['Xabaringiz', 'Ваше сообщение', 'Your message'],
        ['Xabar yuborish', 'Отправить сообщение', 'Send message'],
        ['Profil ma’lumoti yuklanmoqda...', 'Данные профиля загружаются...', 'Loading profile information...'],
        ['Profilingizda raqam kiritilmagan.', 'Номер телефона в профиле не указан.', 'No phone number is entered in your profile.'],
        ['Profilingizda raqam yo‘q, shuning uchun telefon raqamini qo‘lda kiriting.', 'В профиле нет номера телефона, поэтому введите номер вручную.', 'Your profile has no phone number, so enter it manually.'],
        ['Hisobga kirsangiz, profilingizdagi ism va emailingiz avtomatik to‘ldiriladi. Mehmon bo‘lsangiz, ismingiz va emailingizni kiriting.', 'Если вы войдёте в аккаунт, имя и email из профиля будут заполнены автоматически. Для гостя введите имя и email вручную.', 'If you sign in, your profile name and email will be filled automatically. Guests should enter their name and email manually.'],
        ['Telefon raqami (profilingizdan):', 'Номер телефона (из профиля):', 'Phone number (from your profile):'],
        ['Profildagi raqamdan foydalanish', 'Использовать номер из профиля', 'Use the number from your profile'],
        ['Telefon raqamingiz', 'Ваш номер телефона', 'Your phone number'],
        ['Mahsulot yuklanmoqda...', 'Товар загружается...', 'Loading product...'],
        ['Yetkazib berish', 'Доставка', 'Delivery'],
        ['Buyurtma hajmiga qarab', 'В зависимости от объёма заказа', 'Depending on the order volume'],
        ['Sifat kafolati', 'Гарантия качества', 'Quality guarantee'],
        ['Sertifikat va kafolat', 'Сертификат и гарантия', 'Certificate and warranty'],
        ['Qulay to‘lov', 'Удобная оплата', 'Convenient payment'],
        ['Naqd, terminal, Click', 'Наличными, терминалом, Click', 'Cash, terminal, Click'],
        ['Chegirma ma’lumotini so‘rang', 'Уточните информацию о скидке', 'Ask about the discount'],
        ['Narxi', 'Цена', 'Price'],
        ['Reytinglar yuklanmoqda...', 'Рейтинги загружаются...', 'Loading ratings...'],
        ['Mahsulotni ulashish', 'Поделиться товаром', 'Share product'],
        ['Mahsulot miqdori', 'Количество товара', 'Product quantity'],
        ['Miqdorni kamaytirish', 'Уменьшить количество', 'Decrease quantity'],
        ['Miqdorni oshirish', 'Увеличить количество', 'Increase quantity'],
        ['Savatga qo‘shish', 'Добавить в корзину', 'Add to cart'],
        ['Mahsulot ma’lumotlari', 'Информация о товаре', 'Product information'],
        ['Filiallar va yetkazib berish', 'Филиалы и доставка', 'Branches and delivery'],
        ['Namangan shahri · 5 ta filial', 'Город Наманган · 5 филиалов', 'Namangan city · 5 branches'],
        ['Yetkazib berish pullik; narxi buyurtma hajmiga qarab belgilanadi.', 'Доставка платная; стоимость определяется объёмом заказа.', 'Delivery is paid; the price depends on the order volume.'],
        ['Filiallar haqida', 'О филиалах', 'About branches'],
        ['Mijozlar izohlari', 'Отзывы клиентов', 'Customer reviews'],
        ['Mahsulot haqida fikringizni qoldiring.', 'Оставьте своё мнение о товаре.', 'Leave your opinion about the product.'],
        ['Baho', 'Оценка', 'Rating'],
        ['Izohingiz', 'Ваш отзыв', 'Your comment'],
        ['Mahsulot haqidagi fikringizni yozing...', 'Напишите своё мнение о товаре...', 'Write your opinion about the product...'],
        ['Izoh yuborish', 'Отправить отзыв', 'Submit review'],
        ['5 — A’lo', '5 — Отлично', '5 — Excellent'],
        ['4 — Yaxshi', '4 — Хорошо', '4 — Good'],
        ['3 — O‘rtacha', '3 — Средне', '3 — Average'],
        ['2 — Yomon', '2 — Плохо', '2 — Poor'],
        ['1 — Juda yomon', '1 — Очень плохо', '1 — Very poor'],
        ['Qurilish va ta’mirlash uchun sifatli materiallar, foydali maslahat va ishonchli xizmat.', 'Качественные материалы для строительства и ремонта, полезные советы и надёжный сервис.', 'Quality materials for construction and repair, useful advice and reliable service.'],
        ['Sahifalar', 'Страницы', 'Pages'],
        ['Yaxshi Niyat haqida', 'О Yaxshi Niyat', 'About Yaxshi Niyat'],
        ['Footer sahifa havolalari', 'Ссылки страниц футера', 'Footer page links'],
        ['Aloqa ma’lumotlari', 'Контактная информация', 'Contact information'],
        ['Biz bilan bog‘lanish', 'Свяжитесь с нами', 'Contact us'],
        ['Biz bilan bog‘laning', 'Свяжитесь с нами', 'Contact us'],
        ['Instagram kanali', 'Канал Instagram', 'Instagram channel'],
        ['Bizni kuzating', 'Следите за нами', 'Follow us'],
        ['Savol yuborish', 'Задать вопрос', 'Ask a question'],
        ['Yuqoriga qaytish', 'Наверх', 'Back to top'],
        ['© 2026 Yaxshi Niyat Stroy House. Barcha huquqlar himoyalangan.', '© 2026 Yaxshi Niyat Stroy House. Все права защищены.', '© 2026 Yaxshi Niyat Stroy House. All rights reserved.'],
        ['Tarifni sotib olish', 'Купить тариф', 'Purchase plan'],
        ['YAXSHI NIYAT PRO', 'YAXSHI NIYAT PRO', 'YAXSHI NIYAT PRO'],
        ['O‘zingizga mos tarifni tanlang va maxsus chegirmalardan foydalaning.', 'Выберите подходящий тариф и получите специальные скидки.', 'Choose a plan that suits you and enjoy special discounts.'],
        ['so‘m', 'сум', 'sum'],
        ['Tarif sotib olish uchun avval hisobingizga kiring.', 'Для покупки тарифа сначала войдите в аккаунт.', 'Sign in to your account before purchasing a plan.'],
        ['To‘lov tayyorlanmoqda...', 'Платёж готовится...', 'Preparing payment...'],
        ['CLICK to‘lovini boshlash imkoni bo‘lmadi.', 'Не удалось начать оплату через CLICK.', 'Could not start the CLICK payment.'],
        ['Bepul tarif', 'Бесплатный тариф', 'Free plan'],
        ['oyiga', 'в месяц', 'per month'],
        ['chegirma', 'скидка', 'discount'],
        ['Har qanday xariddan oldin foydalanish', 'Используйте до любой покупки', 'Use before any purchase'],
        ['Mahsulot narxi 0% chegirma', '0% скидка на цену товара', '0% discount on product price'],
        ['1% mahsulot chegirmasi', '1% скидка на товар', '1% product discount'],
        ['Bronze mijozlar uchun maxsus narxlar', 'Специальные цены для клиентов Bronze', 'Special prices for Bronze customers'],
        ['2% mahsulot chegirmasi', '2% скидка на товар', '2% product discount'],
        ['Oraliq mijozlar uchun maxsus narxlar', 'Специальные цены для промежуточных клиентов', 'Special prices for intermediate customers'],
        ['3% mahsulot chegirmasi', '3% скидка на товар', '3% product discount'],
        ['VIP buyurtmalar uchun ustuvor xizmat', 'Приоритетное обслуживание VIP-заказов', 'Priority service for VIP orders'],
        ['4% mahsulot chegirmasi', '4% скидка на товар', '4% product discount'],
        ['Eng ko‘p tanlanadigan tarif', 'Самый популярный тариф', 'Most popular plan'],
        ['Shaxsiy menejer va ustuvor yetkazish', 'Личный менеджер и приоритетная доставка', 'Personal manager and priority delivery'],
        ['Taxminiy jami', 'Предварительная сумма', 'Estimated total'],
        ['Buyurtma so‘rovi', 'Запрос заказа', 'Order request'],
        ['Kerakli sana', 'Нужная дата', 'Required date'],
        ['Buyurtma so‘rovini yuborish', 'Отправить запрос заказа', 'Submit order request'],
        ['Sevimlilar', 'Избранное', 'Favorites'],
        ['Savatni yopish', 'Закрыть корзину', 'Close cart'],
        ['Sevimlilar oynasini yopish', 'Закрыть избранное', 'Close favorites'],
        ['Muddat kerak', 'Нужен срок', 'Deadline required'],
        ['Email (ixtiyoriy)', 'Email (необязательно)', 'Email (optional)'],
        ['savatga qo‘shildi.', 'добавлен в корзину.', 'added to cart.'],
        ['Savat yuklanmoqda...', 'Корзина загружается...', 'Loading cart...'],
        ['Savatingiz hozircha bo‘sh.', 'Ваша корзина пока пуста.', 'Your cart is currently empty.'],
        ['Olib tashlash', 'Удалить', 'Remove'],
        ['Batafsil ko‘rish', 'Посмотреть подробнее', 'View details'],
        ['Savatga qo‘shilmoqda...', 'Добавляется в корзину...', 'Adding to cart...'],
        ['Sevimlilar tekshirilmoqda...', 'Проверяется избранное...', 'Checking favorites...'],
        ['Mahsulot havolasi nusxalandi.', 'Ссылка на товар скопирована.', 'Product link copied.'],
        ['Havolani ulashib bo‘lmadi.', 'Не удалось поделиться ссылкой.', 'Could not share the link.'],
        ['Mahsulot media ko‘rinishini kattalashtirib bo‘lmadi.', 'Не удалось увеличить медиа-вариант товара.', 'Could not enlarge the product media view.'],
        ['Izohlar xizmati hozircha ishlamayapti.', 'Сервис отзывов временно недоступен.', 'The review service is currently unavailable.'],
        ['Izoh yuborish uchun avval hisobingizga kiring.', 'Для отправки отзыва сначала войдите в аккаунт.', 'Sign in before submitting a review.'],
        ['Baho tanlang va izohingizni yozing.', 'Выберите оценку и напишите отзыв.', 'Choose a rating and write your comment.'],
        ['Izoh yuborilmoqda...', 'Отзыв отправляется...', 'Submitting review...'],
        ['Izohingiz yuborildi. Rahmat!', 'Ваш отзыв отправлен. Спасибо!', 'Your review has been submitted. Thank you!'],
        ['Mahsulot manzili noto‘g‘ri.', 'Неверный адрес товара.', 'The product address is invalid.'],
        ['Hozircha mijozlar izohi yo‘q.', 'Пока нет отзывов клиентов.', 'There are no customer reviews yet.'],
        ['Reytingni yuklib bo‘lmadi.', 'Не удалось загрузить рейтинг.', 'Could not load the rating.'],
        ['Reytingni yuklab bo‘lmadi.', 'Не удалось загрузить рейтинг.', 'Could not load the rating.'],
        ['Izohlarni hozircha yuklab bo‘lmadi.', 'Пока не удалось загрузить отзывы.', 'Could not load comments yet.'],
        ['Izohlarni yuklab bo‘lmadi. Keyinroq qayta urinib ko‘ring.', 'Не удалось загрузить отзывы. Повторите попытку позже.', 'Could not load comments. Try again later.'],
        ['Izoh yozish uchun hisobingizga kiring.', 'Для написания отзыва войдите в аккаунт.', 'Sign in to write a review.'],
        ['Hisob holatini tekshirib bo‘lmadi. Sahifani yangilang.', 'Не удалось проверить состояние аккаунта. Обновите страницу.', 'Could not check account status. Refresh the page.'],
        ['Reytinglar mavjud emas.', 'Рейтинги отсутствуют.', 'Ratings are unavailable.'],
        ['Dashboard', 'Панель управления', 'Dashboard'],
        ['Reyting statistikasi', 'Статистика рейтингов', 'Ratings statistics'],
        ['Mahsulotlar', 'Товары', 'Products'],
        ['Foydalanuvchilar', 'Пользователи', 'Users'],
        ['Reklama', 'Реклама', 'Promotions'],
        ['Tizim boshqaruvi', 'Управление системой', 'System management'],
        ['Bosh sahifaga chiqish', 'Вернуться на главную', 'Return to home page'],
        ['Holatini saqlash', 'Сохранить статус', 'Save status'],
        ['Saqlandi', 'Сохранено', 'Saved'],
        ['Zakazlar ro‘yxati', 'Список заказов', 'Order list'],
        ['Admin panel', 'Панель администратора', 'Admin panel'],
        ['Admin panel | Yaxshi Niyat', 'Панель администратора | Yaxshi Niyat', 'Admin panel | Yaxshi Niyat'],
        ['Admin', 'Администратор', 'Admin'],
        ['Adminlar va xodimlar', 'Администраторы и сотрудники', 'Administrators and staff'],
        ['Amal', 'Действие', 'Action'],
        ['Aniq sana', 'Точная дата', 'Exact date'],
        ['Arxiv', 'Архив', 'Archive'],
        ['Auto: Yoqilgan', 'Авто: выключено', 'Auto: Off'],
        ['Barcha filiallar', 'Все филиалы', 'All branches'],
        ['Barcha holatlar', 'Все статусы', 'All statuses'],
        ['Barcha postlar', 'Все посты', 'All posts'],
        ['Barcha zakazlar va ularning holati', 'Все заказы и их статусы', 'All orders and their statuses'],
        ['Barchasi', 'Все', 'All'],
        ['Bekor qilish', 'Отменить', 'Cancel'],
        ['Birlik qo‘shish', 'Добавить единицу', 'Add unit'],
        ['Bosh sahifada ko‘rsatish', 'Показывать на главной', 'Show on home page'],
        ['Bosh sahifadagi reklama bloklarini qo‘shing, tahrirlang yoki o‘chiring', 'Добавляйте, редактируйте или удаляйте рекламные блоки на главной странице', 'Add, edit or delete promotion blocks on the home page'],
        ['Boshliq', 'Руководитель', 'Boss'],
        ['Bugun', 'Сегодня', 'Today'],
        ['Do‘kon faoliyatining qisqacha ko‘rinishi', 'Краткий обзор работы магазина', 'A brief overview of store activity'],
        ['Eng ko‘p sotilgan mahsulotlar', 'Самые продаваемые товары', 'Best-selling products'],
        ['Eng ko‘p sotilgan top 3', 'Топ 3 самых продаваемых', 'Top 3 best sellers'],
        ['Eng yuqori baholangan mahsulotlar', 'Товары с самым высоким рейтингом', 'Highest-rated products'],
        ['Excel eksportida Kod, Nomi, O‘lchov, Kategoriya va Sotuv narxi ustunlarini tanlang. Rasm bo‘lmasa, keyin tahrirlashda tanlashingiz mumkin.', 'В экспорте Excel выберите столбцы Код, Название, Единица, Категория и Цена продажи. Если нет изображения, его можно выбрать при последующем редактировании.', 'In Excel export, select Code, Name, Unit, Category and Sale Price columns. If there is no image, it can be selected during later editing.'],
        ['Excel faylda Nomi va Sotuv narxi ustunlari bo‘lishi kerak. Filial ustuni bo‘lmasa, quyida tanlangan filialga qo‘shiladi.', 'В Excel-файле должны быть столбцы Название и Цена продажи. Если нет столбца Филиал, товар добавится в выбранный ниже филиал.', 'The Excel file must contain Name and Sale Price columns. If there is no Branch column, the product will be added to the branch selected below.'],
        ['Excel faylini tanlash', 'Выбрать файл Excel', 'Choose Excel file'],
        ['Excel orqali mahsulot qo‘shish', 'Добавить товары через Excel', 'Add products via Excel'],
        ['Excel orqali omborga qo‘shish', 'Добавить на склад через Excel', 'Add to warehouse via Excel'],
        ['Faollik holati', 'Статус активности', 'Activity status'],
        ['Faqat tasdiqlangan hisobiga ega xodim qo‘shiladi. Ruxsatlar uning keyingi kirishida kuchga kiradi.', 'Добавляется только сотрудник с подтверждённым аккаунтом. Права вступят в силу при следующем входе.', 'Only a staff member with a verified account can be added. Permissions take effect on the next sign-in.'],
        ['Filial', 'Филиал', 'Branch'],
        ['Foydalanuvchi ma’lumoti', 'Информация о пользователе', 'User information'],
        ['GLB faylini yuklang (50 MB gacha) yoki URL kiriting. Mahsulot sahifasida avtomatik aylanadi.', 'Загрузите GLB-файл (до 50 МБ) или введите URL. На странице товара он будет вращаться автоматически.', 'Upload a GLB file (up to 50 MB) or enter a URL. It will rotate automatically on the product page.'],
        ['Hali sozlanmagan', 'Ещё не настроено', 'Not configured yet'],
        ['Hamkor brend · Tavsiya', 'Партнерский бренд · Рекомендуем', 'Partner brand · Recommended'],
        ['Har bir filialdagi mahsulot va mavjudlik holatini boshqaring', 'Управляйте товарами и наличием в каждом филиале', 'Manage products and availability in every branch'],
        ['Har bir rasm uchun faylni tanlang yoki URL manzilini kiriting.', 'Для каждого изображения выберите файл или введите URL.', 'For each image, choose a file or enter a URL.'],
        ['Har qanday mavzuda xabar yozing', 'Напишите сообщение по любому вопросу', 'Write a message about any topic'],
        ['Haqiqiy 3D model', 'Настоящая 3D-модель', 'Real 3D model'],
        ['Hozircha foydalanuvchilar yo‘q.', 'Пока нет пользователей.', 'There are no users yet.'],
        ['Hozircha mijozlar fikrlari yo‘q.', 'Пока нет отзывов клиентов.', 'There are no customer reviews yet.'],
        ['Hozircha zakazlar yo‘q.', 'Пока нет заказов.', 'There are no orders yet.'],
        ['Iltimos, kuting.', 'Пожалуйста, подождите.', 'Please wait.'],
        ['Jami baholar', 'Всего оценок', 'Total ratings'],
        ['Jami foydalanuvchilar', 'Всего пользователей', 'Total users'],
        ['Jami zakazlar', 'Всего заказов', 'Total orders'],
        ['Javob qo‘shish', 'Добавить ответ', 'Add reply'],
        ['Kam qolgan', 'Осталось мало', 'Low stock'],
        ['Kategoriya qo‘shish', 'Добавить категорию', 'Add category'],
        ['Komment va javoblarni boshqarish', 'Управление комментариями и ответами', 'Manage comments and replies'],
        ['Kommentariyalarni nazorat qilish', 'Модерация комментариев', 'Moderate comments'],
        ['Kontent boshqaruvi', 'Управление контентом', 'Content management'],
        ['Kontent menejeri', 'Менеджер контента', 'Content manager'],
        ['Ko‘rinadigan raqam', 'Видимый номер', 'Visible number'],
        ['Kunlik statistika', 'Ежедневная статистика', 'Daily statistics'],
        ['Kutilmoqda', 'Ожидается', 'Pending'],
        ['Like va komment statistikasi', 'Статистика лайков и комментариев', 'Like and comment statistics'],
        ['MP4 yoki WEBM video faylini yuklang (100 MB gacha) yoki URL kiriting.', 'Загрузите MP4 или WEBM видео (до 100 МБ) или введите URL.', 'Upload an MP4 or WEBM video (up to 100 MB) or enter a URL.'],
        ['Mahsulot ID', 'ID товара', 'Product ID'],
        ['Mahsulot baholari va mijozlar fikrlari', 'Оценки товара и отзывы клиентов', 'Product ratings and customer reviews'],
        ['Mahsulot boshqaruvchisi', 'Менеджер товаров', 'Product manager'],
        ['Mahsulot kategoriyalari', 'Категории товаров', 'Product categories'],
        ['Mahsulot ma’lumotlarini kiriting. Rasm uchun to‘liq URL yoki lokal fayl yo‘lini kiriting.', 'Введите данные товара. Для изображения укажите полный URL или локальный путь к файлу.', 'Enter product information. For the image, enter a full URL or local file path.'],
        ['Mahsulot nomi', 'Название товара', 'Product name'],
        ['Mahsulot qo‘shing, tahrirlang yoki o‘chiring', 'Добавляйте, редактируйте или удаляйте товары', 'Add, edit or delete products'],
        ['Mahsulot qo‘shish so‘rovlari', 'Запросы на добавление товаров', 'Product addition requests'],
        ['Mahsulot qo‘shishda va filtrda ko‘rinadigan birliklarni boshqaring.', 'Управляйте единицами, которые показываются при добавлении товара и в фильтрах.', 'Manage units shown when adding products and in filters.'],
        ['Mahsulot rasmi, narxi va qaysi filialga tegishli ekanini kiriting.', 'Введите изображение, цену товара и филиал.', 'Enter the product image, price and branch.'],
        ['Mahsulotlar ro‘yxati', 'Список товаров', 'Product list'],
        ['Mahsulotlar statistikasi yuklanmoqda...', 'Статистика товаров загружается...', 'Loading product statistics...'],
        ['Mahsulotlar, xizmatlar yoki boshqa savollaringizni yuboring. Xabaringizni admin ko‘rib chiqadi.', 'Отправьте вопросы о товарах, услугах или другие запросы. Администратор рассмотрит ваше сообщение.', 'Send questions about products, services or anything else. An administrator will review your message.'],
        ['Mahsulotlarni Ko‘rish →', 'Посмотреть товары →', 'View Products →'],
        ['Mahsulotlarni Ko\'rish →', 'Посмотреть товары →', 'View Products →'],
        ["Biz Bilan Bog'lanish", 'Связаться с нами', 'Contact Us'],
        ["Mahsulotlarni Ko'rish →", 'Посмотреть товары →', 'View Products →'],
        ['Eng Yaxshi', 'Лучший', 'Best'],
        ['Mahsulot | Yaxshi Niyat Stroy House', 'Товар | Yaxshi Niyat Stroy House', 'Product | Yaxshi Niyat Stroy House'],
        ['Har qanday qurilish loyihalari uchun yuqori sifatli materiallar. Sement, g‘isht, metall profillar va boshqa barcha qurilish mollari bir joyda!', 'Качественные материалы для любых строительных проектов. Цемент, кирпич, металлопрофиль и другие строительные товары — всё в одном месте!', 'High-quality materials for every construction project. Cement, bricks, metal profiles and all other building supplies in one place!'],
        ["Har qanday qurilish loyihalari uchun yuqori sifatli materiallar. Sement, g'isht, metall profillar va boshqa barcha qurilish mollari bir joyda!", 'Качественные материалы для любых строительных проектов. Цемент, кирпич, металлопрофиль и другие строительные товары — всё в одном месте!', 'High-quality materials for every construction project. Cement, bricks, metal profiles and all other building supplies in one place!'],
        ['Mustahkam qurilish uchun sifatli sement. Yasin Sement mahsulotlarini ko‘rib chiqing.', 'Качественный цемент для надёжного строительства. Ознакомьтесь с продукцией Yasin Cement.', 'Quality cement for strong construction. Explore Yasin Cement products.'],
        ['Matn', 'Текст', 'Text'],
        ['Mavjud', 'В наличии', 'Available'],
        ['Mavjudlik', 'Наличие', 'Availability'],
        ['Mavjudlik holati', 'Статус наличия', 'Availability status'],
        ['Ma’lumot kutilmoqda', 'Ожидаются данные', 'Waiting for data'],
        ['Media manzili (image/gif/video)', 'Адрес медиа (image/gif/video)', 'Media URL (image/gif/video)'],
        ['Mijoz muddati', 'Срок клиента', 'Customer deadline'],
        ['Mijozlar', 'Клиенты', 'Customers'],
        ['Mijozlar fikrlari', 'Отзывы клиентов', 'Customer reviews'],
        ['Mijozlar, faollik va zakazlar tarixi', 'Клиенты, активность и история заказов', 'Customers, activity and order history'],
        ['Mollari', 'Материалы', 'Materials'],
        ['Muzlatilgan', 'Заморожено', 'Frozen'],
        ['Narxi (so‘m)', 'Цена (сум)', 'Price (sum)'],
        ['Narxlarda', 'по ценам', 'at prices'],
        ['Oldindan ko‘rish', 'Предпросмотр', 'Preview'],
        ['Ombor', 'Склад', 'Warehouse'],
        ['Omborchi', 'Складской сотрудник', 'Warehouse staff'],
        ['Ombordagi mahsulotlar', 'Товары на складе', 'Warehouse products'],
        ['Omborga mahsulot qo‘shish', 'Добавить товар на склад', 'Add product to warehouse'],
        ['Oxirgi zakazlar', 'Последние заказы', 'Latest orders'],
        ['Oylik statistika', 'Ежемесячная статистика', 'Monthly statistics'],
        ['O‘lchov birliklari', 'Единицы измерения', 'Units of measurement'],
        ['O‘rtacha reyting', 'Средний рейтинг', 'Average rating'],
        ['Poll', 'Опрос', 'Poll'],
        ['Poll savoli', 'Вопрос опроса', 'Poll question'],
        ['Poll yoqish/o‘chirish', 'Включить/выключить опрос', 'Enable/disable poll'],
        ['Post qo‘shish yoki tahrirlash', 'Добавить или редактировать пост', 'Add or edit post'],
        ['Post statistikasi', 'Статистика постов', 'Post statistics'],
        ['Post turi', 'Тип поста', 'Post type'],
        ['Postni mahkamlash', 'Закрепить пост', 'Pin post'],
        ['Pro menejeri', 'Менеджер PRO', 'PRO manager'],
        ['Pro sahifa sozlamasi', 'Настройки страницы PRO', 'PRO page settings'],
        ['Qabul qilingan', 'Принято', 'Accepted'],
        ['Qolmagan', 'Не осталось', 'None left'],
        ['Qoralama', 'Черновик', 'Draft'],
        ['Qo‘shimcha rasm qo‘shish', 'Добавить дополнительное изображение', 'Add additional image'],
        ['Qo‘shish', 'Добавить', 'Add'],
        ['Quiz', 'Викторина', 'Quiz'],
        ['Quiz savoli', 'Вопрос викторины', 'Quiz question'],
        ['Quiz yoqish/o‘chirish', 'Включить/выключить викторину', 'Enable/disable quiz'],
        ['Qurilish', 'Строительство', 'Construction'],
        ['Rad etilgan', 'Отклонено', 'Rejected'],
        ['Rasm manzili', 'Адрес изображения', 'Image URL'],
        ['Rasm manzili uchun lokal fayl yo‘li yoki to‘liq URL kiriting.', 'Для адреса изображения укажите локальный путь к файлу или полный URL.', 'For the image URL, enter a local file path or full URL.'],
        ['Rasm tavsifi', 'Описание изображения', 'Image description'],
        ['Rejalashtirilgan sana', 'Запланированная дата', 'Scheduled date'],
        ['Rejalashtirish', 'Планировать', 'Schedule'],
        ['Reklama nomi', 'Название рекламы', 'Promotion name'],
        ['Reklama ro‘yxati', 'Список рекламы', 'Promotion list'],
        ['Reklamalar yuklanmoqda...', 'Реклама загружается...', 'Loading promotions...'],
        ['Reyting ma’lumotlari hali mavjud emas.', 'Данные рейтинга пока недоступны.', 'Rating information is not available yet.'],
        ['Reyting moderatori', 'Модератор рейтингов', 'Rating moderator'],
        ['Reytinglar hali mavjud emas', 'Рейтинги пока недоступны', 'Ratings are not available yet'],
        ['Rol', 'Роль', 'Role'],
        ['Rol nomi', 'Название роли', 'Role name'],
        ['Rollar va ruxsatlar', 'Роли и права', 'Roles and permissions'],
        ['Rolni tanlang', 'Выберите роль', 'Choose role'],
        ['Ruxsat beriladigan bo‘limlar', 'Разрешённые разделы', 'Allowed sections'],
        ['Ruxsat tekshirilmoqda...', 'Проверяются права...', 'Checking permissions...'],
        ['Ruxsatlar', 'Права', 'Permissions'],
        ['Saqlash', 'Сохранить', 'Save'],
        ['Saqlash / Yuborish', 'Сохранить / Отправить', 'Save / Send'],
        ['Sayt dizayni', 'Дизайн сайта', 'Website design'],
        ['Sayt va administrator sozlamalari', 'Настройки сайта и администратора', 'Website and administrator settings'],
        ['Saytda ko‘rinadigan mahsulot raqami.', 'Номер товара, отображаемый на сайте.', 'Product number displayed on the website.'],
        ['Saytda ko‘rsatish', 'Показывать на сайте', 'Show on website'],
        ['Saytdagi filtrda ko‘rinadigan kategoriyalarni qo‘shing yoki o‘chiring.', 'Добавляйте или удаляйте категории, которые показываются в фильтре сайта.', 'Add or remove categories shown in the website filter.'],
        ['Sevimlilardan chiqarish', 'Удалить из избранного', 'Remove from favorites'],
        ['Shorts videolar', 'Shorts-видео', 'Shorts videos'],
        ['Sozlamalar', 'Настройки', 'Settings'],
        ['So‘rovlar yuklanmoqda...', 'Запросы загружаются...', 'Loading requests...'],
        ['Standart filial', 'Стандартный филиал', 'Default branch'],
        ['Status', 'Статус', 'Status'],
        ['Status / rol nomi', 'Статус / название роли', 'Status / role name'],
        ['Status nomi', 'Название статуса', 'Status name'],
        ['Summa', 'Сумма', 'Amount'],
        ['Tanlang', 'Выберите', 'Choose'],
        ['Tarif nomlari, narxi, chegirmasi va foydalarini boshqaring', 'Управляйте названиями, ценами, скидками и преимуществами тарифов', 'Manage plan names, prices, discounts and benefits'],
        ['Tartib raqami', 'Порядковый номер', 'Order number'],
        ['Tavsif', 'Описание', 'Description'],
        ['Telefon raqami', 'Номер телефона', 'Phone number'],
        ['Text', 'Текст', 'Text'],
        ['Image', 'Изображение', 'Image'],
        ['Text, Image, GIF, Video, Poll va Quiz postlarini boshqaring', 'Управляйте постами Text, Image, GIF, Video, Poll и Quiz', 'Manage Text, Image, GIF, Video, Poll and Quiz posts'],
        ['Tizimdagi noyob ichki identifikator.', 'Уникальный внутренний идентификатор в системе.', 'Unique internal identifier in the system.'],
        ['Tugma matni', 'Текст кнопки', 'Button text'],
        ['Turi', 'Тип', 'Type'],
        ['Umumiy', 'Общий', 'Overall'],
        ['Umumiy summa', 'Общая сумма', 'Total amount'],
        ['Video', 'Видео', 'Video'],
        ['Video manzili (mp4/webm URL)', 'Адрес видео (mp4/webm URL)', 'Video URL (mp4/webm URL)'],
        ['Video ma’lumotlari', 'Информация о видео', 'Video information'],
        ['Video qo‘shing, tahrirlang, like va kommentlarni nazorat qiling', 'Добавляйте и редактируйте видео, управляйте лайками и комментариями', 'Add and edit videos, manage likes and comments'],
        ['Video ro‘yxati', 'Список видео', 'Video list'],
        ['Xabar', 'Сообщение', 'Message'],
        ['Xavfsizlik', 'Безопасность', 'Security'],
        ['Xodim emaili', 'Email сотрудника', 'Staff email'],
        ['Xodim qo‘shish', 'Добавить сотрудника', 'Add staff'],
        ['Xodim qo‘shishda rol nomini belgilang va ruxsat beriladigan bo‘limlarni tanlang. Boshliq barcha bo‘limlarni boshqaradi.', 'При добавлении сотрудника укажите роль и разрешённые разделы. Руководитель управляет всеми разделами.', 'When adding staff, specify a role and allowed sections. The boss manages all sections.'],
        ['Xodimlar yuklanmoqda...', 'Сотрудники загружаются...', 'Loading staff...'],
        ['Yangi mahsulot qo‘shish', 'Добавить новый товар', 'Add new product'],
        ['Yangi reklama qo‘shish', 'Добавить новую рекламу', 'Add new promotion'],
        ['Yasin Sement', 'Yasin Cement', 'Yasin Cement'],
        ['Yil Tajriba', 'Лет опыта', 'Years Experience'],
        ['Yorliq', 'Метка', 'Label'],
        ['Zakaz boshqaruvchisi', 'Менеджер заказов', 'Order manager'],
        ['Zakaz raqami', 'Номер заказа', 'Order number'],
        ['Zakazlar tarixi', 'История заказов', 'Order history'],
        ['Zakazlar yuklanmoqda...', 'Заказы загружаются...', 'Loading orders...'],
        ['1 yulduz', '1 звезда', '1 star'],
        ['2 yulduz', '2 звезды', '2 stars'],
        ['3 yulduz', '3 звезды', '3 stars'],
        ['4 yulduz', '4 звезды', '4 stars'],
        ['5 yulduz', '5 звёзд', '5 stars'],
        ['1–5 yulduzli baholar', 'Оценки от 1 до 5 звёзд', 'Ratings from 1 to 5 stars'],
        ['24 soatlik post', 'Пост на 24 часа', '24-hour post'],
        ['3D video', '3D-видео', '3D video'],
        ['1-filial · Yangi hayot', '1-филиал · Янги хаёт', 'Branch 1 · Yangi Hayot'],
        ['2-filial · Samarqand sabxoz', '2-филиал · Самарканд сабхоз', 'Branch 2 · Samarqand Sabxoz'],
        ['3-filial · Gaiston', '3-филиал · Гаистон', 'Branch 3 · Gaiston'],
        ['4-filial · Yuksalish', '4-филиал · Юксалиш', 'Branch 4 · Yuksalish'],
        ['5-filial · Axsikent', '5-филиал · Ахсикент', 'Branch 5 · Axsikent'],
        ['Darhol e’lon qilish', 'Опубликовать сразу', 'Publish immediately'],
        ['Havola', 'Ссылка', 'Link'],
        ['Hisob', 'Аккаунт', 'Account'],
        ['Holati', 'Статус', 'Status'],
        ['Sana va vaqt', 'Дата и время', 'Date and time'],
        ['Santexnika', 'Сантехника', 'Plumbing'],
        ['Telegramdan yuborilgan mahsulotlarni tekshirib, qabul qiling yoki rad eting', 'Проверяйте товары, отправленные через Telegram, принимайте или отклоняйте их', 'Review products sent via Telegram and accept or reject them'],
        ['Yangi', 'Новый', 'New'],
        ['Bog‘lanildi', 'Связались', 'Contacted'],
        ['Vaqt belgilandi', 'Время назначено', 'Scheduled'],
        ['Bajarildi', 'Выполнено', 'Completed'],
        ['Bekor qilindi', 'Отменено', 'Cancelled'],
        ['Yuborish', 'Отправить', 'Send'],
        ['Yuborildi', 'Отправлено', 'Sent'],
        ['Xatolik', 'Ошибка', 'Error'],
        ['Tahrirlash', 'Редактировать', 'Edit'],
        ['O‘chirish', 'Удалить', 'Delete'],
        ['Mahsulotni tahrirlash', 'Редактировать товар', 'Edit product'],
        ['Ombor mahsulotini tahrirlash', 'Редактировать товар склада', 'Edit warehouse product'],
        ['Reklamani tahrirlash', 'Редактировать рекламу', 'Edit promotion'],
        ['ID qulflangan', 'ID заблокирован', 'ID locked'],
        ['Mahsulot rasmi', 'Изображение товара', 'Product image'],
        ['Rasm topilmadi', 'Изображение не найдено', 'Image not found'],
        ['Qabul qilish', 'Принять', 'Accept'],
        ['Rad etish', 'Отклонить', 'Reject'],
        ['Sabab bilan rad etish', 'Отклонить с причиной', 'Reject with reason'],
        ['Qabul qilingan', 'Принято', 'Accepted'],
        ['Tahrirlangan mahsulot maydonlari to‘liq emas.', 'Заполнены не все поля редактируемого товара.', 'Not all edited product fields are complete.'],
        ['Rad etish sababini kiriting.', 'Введите причину отклонения.', 'Enter the rejection reason.'],
        ['Amal bajarish uchun admin hisobiga kiring.', 'Для выполнения действия войдите в аккаунт администратора.', 'Sign in to an admin account to perform this action.'],
        ['Kategoriya yo‘q.', 'Категория отсутствует.', 'No category.'],
        ['O‘lchov birligi yo‘q.', 'Единица измерения отсутствует.', 'No unit of measurement.'],
        ['Kategoriya qo‘shildi.', 'Категория добавлена.', 'Category added.'],
        ['O‘lchov birligi qo‘shildi.', 'Единица измерения добавлена.', 'Unit of measurement added.'],
        ['Mahsulotlar yuklanmadi.', 'Товары не загрузились.', 'Products could not be loaded.'],
        ['Lokal backend uchun mahsulotlar yuklanmadi.', 'Товары не загрузились с локального backend.', 'Products could not be loaded for the local backend.'],
        ['Ombor mahsulotlarini yuklab bo‘lmadi.', 'Не удалось загрузить товары склада.', 'Could not load warehouse products.'],
        ['Hozircha sotilgan mahsulotlar yo‘q.', 'Пока нет проданных товаров.', 'There are no sold products yet.'],
        ['Zakazlarni yuklab bo‘lmadi.', 'Не удалось загрузить заказы.', 'Could not load orders.'],
        ['Foydalanuvchilarni yuklab bo‘lmadi.', 'Не удалось загрузить пользователей.', 'Could not load users.'],
        ['Reytinglarni yuklab bo‘lmadi.', 'Не удалось загрузить рейтинги.', 'Could not load ratings.'],
        ['Mijozlar fikrlarini yuklab bo‘lmadi.', 'Не удалось загрузить отзывы клиентов.', 'Could not load customer reviews.'],
        ['Reklamalarni yuklab bo‘lmadi.', 'Не удалось загрузить рекламу.', 'Could not load promotions.'],
        ['Hozircha reklamalar yo‘q.', 'Пока нет рекламы.', 'There are no promotions yet.'],
        ['Tarif foydalari', 'Преимущества тарифа', 'Plan benefits'],
        ['+ Foyda qo‘shish', '+ Добавить преимущество', '+ Add benefit'],
        ['Tarifni saqlab bo‘lmadi.', 'Не удалось сохранить тариф.', 'Could not save the plan.'],
        ['Tarif sozlamalari yuklanmoqda...', 'Настройки тарифов загружаются...', 'Loading plan settings...'],
        ['Sozlamalarni yuklab bo‘lmadi. Standart tariflar ko‘rsatildi.', 'Не удалось загрузить настройки. Показаны стандартные тарифы.', 'Could not load settings. Default plans are shown.'],
        ['Xodimlar ro‘yxati bo‘sh.', 'Список сотрудников пуст.', 'The staff list is empty.'],
        ['Xodimlar ro‘yxatini yuklab bo‘lmadi.', 'Не удалось загрузить список сотрудников.', 'Could not load the staff list.'],
        ['Asosiy boshliq', 'Основной руководитель', 'Main boss'],
        ['Admin hali video qo‘shmagan. Namuna videolar ko‘rsatilmoqda.', 'Администратор ещё не добавил видео. Показаны примерные видео.', 'The admin has not added videos yet. Example videos are displayed.'],
        ['Postlar lentasi', 'Лента постов', 'Posts feed'],
        ['Yangi postlar va yangiliklar', 'Новые посты и новости', 'New posts and updates'],
        ['Hozircha postlar yo‘q.', 'Пока нет постов.', 'There are no posts yet.'],
        ['Qurilish ishlaridan lavha', 'Короткий видеофрагмент строительных работ', 'Construction work clip'],
        ['Yaxshi Niyat jamoasi ish jarayonidan qisqa lavha.', 'Короткий видеофрагмент о работе команды Yaxshi Niyat.', 'A short clip of the Yaxshi Niyat team at work.'],
        ['ta mahsulot', 'товаров', 'products'],
        ['ta natija', 'результатов', 'results'],
        ['ta reklama', 'реклам', 'promotions'],
        ['ta so‘rov', 'запросов', 'requests'],
        ['ta zakaz', 'заказов', 'orders'],
        ['ta', 'шт.', 'items'],
        ['jami', 'всего', 'total'],
        ['ID', 'ID', 'ID'],
        ['Raqam', 'Номер', 'Number'],
        ['Kategoriya', 'Категория', 'Category'],
        ['Tartib', 'Порядок', 'Order'],
        ['Havola', 'Ссылка', 'Link'],
        ['Xodim', 'Сотрудник', 'Staff'],
        ['Yuborilgan', 'Отправлено', 'Sent'],
        ['dona', 'шт.', 'pcs'],
        ['tarifi', 'тариф', 'plan'],
        ['saqlanmoqda...', 'сохраняется...', 'is being saved...'],
        ['saqlandi.', 'сохранён.', 'saved.'],
        ['Bugun', 'Сегодня', 'Today'],
        ['Barcha', 'Всего', 'Total'],
        ['1-Fiali', '1-филиал', 'Branch 1'],
        ['2-Fiali', '2-филиал', 'Branch 2'],
        ['3-Fiali', '3-филиал', 'Branch 3'],
        ['4-Fiali', '4-филиал', 'Branch 4'],
        ['5-Fiali', '5-филиал', 'Branch 5']
    ];

    const exactTranslations = Object.create(null);
    exactTranslationPairs.forEach(function (pair) {
        exactTranslations[pair[0]] = { ru: pair[1], en: pair[2] };
    });

    const originalTextNodes = new WeakMap();
    const originalAttributes = new WeakMap();

    function getExactTranslation(text, language) {
        if (language === 'uz') return text;
        const exact = exactTranslations[text]?.[language];
        if (exact) return exact;

        const t = function (key) {
            return exactTranslations[key]?.[language] || key;
        };
        const numberMatch = text.match(/^(\d+) ta (mahsulot|natija|reklama|so‘rov|zakaz)$/);
        if (numberMatch) {
            const label = numberMatch[2];
            return `${numberMatch[1]} ${t(`ta ${label}`)}`;
        }
        const resultMatch = text.match(/^(\d+) ta natija · jami (\d+) ta$/);
        if (resultMatch) {
            return `${resultMatch[1]} ${t('ta natija')} · ${t('jami')} ${resultMatch[2]} ${t('ta')}`;
        }
        const countMatch = text.match(/^(\d+) ta$/);
        if (countMatch) {
            return `${countMatch[1]} ${t('ta')}`;
        }
        const idMatch = text.match(/^ID: (.+) · Raqam: (.+) · Kategoriya: (.+)$/);
        if (idMatch) {
            return `${t('ID')}: ${idMatch[1]} · ${t('Raqam')}: ${idMatch[2]} · ${t('Kategoriya')}: ${idMatch[3]}`;
        }
        const orderMetaMatch = text.match(/^Tartib: (.+) · Havola: (.+)$/);
        if (orderMetaMatch) {
            return `${t('Tartib')}: ${orderMetaMatch[1]} · ${t('Havola')}: ${orderMetaMatch[2]}`;
        }
        const employeeMatch = text.match(/^Xodim: (.+) · Yuborilgan: (.+)$/);
        if (employeeMatch) {
            return `${t('Xodim')}: ${employeeMatch[1]} · ${t('Yuborilgan')}: ${employeeMatch[2]}`;
        }
        const quantityMatch = text.match(/^([\d,.]+) dona$/);
        if (quantityMatch) {
            return `${quantityMatch[1]} ${t('dona')}`;
        }
        const priceMatch = text.match(/^([\d,.]+) so‘m(?: \/ (.+))?$/);
        if (priceMatch) {
            const period = priceMatch[2]
                ? ` / ${getExactTranslation(priceMatch[2], language)}`
                : '';
            return `${priceMatch[1]} ${t('so‘m')}${period}`;
        }
        const planMatch = text.match(/^(.+) tarifi (saqlanmoqda\.\.\.|saqlandi\.)$/);
        if (planMatch) {
            const state = planMatch[2] === 'saqlanmoqda...' ? 'saqlanmoqda...' : 'saqlandi.';
            return `${planMatch[1]} ${t('tarifi')} ${t(state)}`;
        }
        const todayMatch = text.match(/^Bugun · (.+)$/);
        if (todayMatch) {
            return `${t('Bugun')} · ${todayMatch[1]}`;
        }
        const productSummaryMatch = text.match(/^Barcha (\d+) mahsulotdan jami ([\d,.]+) dona sotilgan$/);
        if (productSummaryMatch) {
            return language === 'ru'
                ? `Всего продано ${productSummaryMatch[2]} шт. из ${productSummaryMatch[1]} товаров`
                : `A total of ${productSummaryMatch[2]} pcs sold from ${productSummaryMatch[1]} products`;
        }
        const ratingMatch = text.match(/^(.+) · ([1-5])\/5 ★$/);
        if (ratingMatch) {
            return `${ratingMatch[1]} · ${ratingMatch[2]}/5 ★`;
        }
        return text;
    }

    function applyExactTextTranslations(language) {
        if (!document.body) return;
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        let node;
        while ((node = walker.nextNode())) {
            const parent = node.parentElement;
            if (!parent || parent.closest('script, style, noscript')) continue;
            let record = originalTextNodes.get(node);
            if (!record) {
                const value = node.nodeValue;
                const trimmed = value.trim();
                if (!trimmed) continue;
                const start = value.indexOf(trimmed);
                record = {
                    original: trimmed,
                    lookup: trimmed.replace(/\s+/g, ' '),
                    prefix: value.slice(0, start),
                    suffix: value.slice(start + trimmed.length)
                };
                originalTextNodes.set(node, record);
            }
            const translated = getExactTranslation(record.lookup || record.original, language);
            node.nodeValue = `${record.prefix}${translated}${record.suffix}`;
        }
    }

    function applyExactAttributes(language) {
        const attributes = ['placeholder', 'aria-label', 'title', 'alt'];
        document.querySelectorAll('*').forEach(function (element) {
            let originals = originalAttributes.get(element);
            if (!originals) {
                originals = {};
                originalAttributes.set(element, originals);
            }
            attributes.forEach(function (attribute) {
                const dataAttribute = attribute === 'aria-label'
                    ? 'data-i18n-aria-label'
                    : `data-i18n-${attribute}`;
                if (element.hasAttribute(dataAttribute)) return;
                if (!Object.prototype.hasOwnProperty.call(originals, attribute)) {
                    originals[attribute] = element.getAttribute(attribute);
                }
                const original = originals[attribute];
                if (original) {
                    element.setAttribute(attribute, getExactTranslation(original, language));
                }
            });
        });
    }

    function applyLanguage(language, notify) {
        const dictionary = translations[language] || translations.uz;
        currentLanguage = supportedLanguages.includes(language) ? language : 'uz';
        document.documentElement.lang = language;

        document.querySelectorAll('[data-i18n]').forEach(function (element) {
            const key = element.dataset.i18n;
            if (dictionary[key]) {
                element.textContent = dictionary[key];
            }
        });

        document.querySelectorAll('[data-i18n-html]').forEach(function (element) {
            const key = element.dataset.i18nHtml;
            if (dictionary[key]) {
                element.innerHTML = dictionary[key];
            }
        });

        document.querySelectorAll('[data-i18n-placeholder]').forEach(function (element) {
            const key = element.dataset.i18nPlaceholder;
            if (dictionary[key]) {
                element.placeholder = dictionary[key];
            }
        });

        document.querySelectorAll('[data-i18n-aria-label]').forEach(function (element) {
            const key = element.dataset.i18nAriaLabel;
            if (dictionary[key]) {
                element.setAttribute('aria-label', dictionary[key]);
            }
        });

        document.querySelectorAll('[data-i18n-title]').forEach(function (element) {
            const key = element.dataset.i18nTitle;
            if (dictionary[key]) {
                element.title = dictionary[key];
            }
        });

        document.querySelectorAll('[data-i18n-alt]').forEach(function (element) {
            const key = element.dataset.i18nAlt;
            if (dictionary[key]) {
                element.alt = dictionary[key];
            }
        });

        applyExactTextTranslations(language);
        applyExactAttributes(language);

        if (select) {
            select.value = language;
        }
        if (flag) {
            const flagContent = languageFlags[language] || languageFlags.uz;
            flag.innerHTML = flagContent;
        }
        if (select) {
            const switcher = select.closest('.language-switcher');
            const button = switcher && switcher.querySelector('.language-selector-button');
            if (button) {
                button.innerHTML =
                    '<span class="language-button-flag">' + (languageFlags[currentLanguage] || languageFlags.uz) + '</span>' +
                    '<span>' + (languageNames[currentLanguage] || languageNames.uz) + '</span>';
            }
            if (switcher) {
                switcher.querySelectorAll('.language-selector-option').forEach(function (option) {
                    option.classList.toggle('is-active', option.dataset.language === currentLanguage);
                    option.setAttribute('aria-selected', option.dataset.language === currentLanguage ? 'true' : 'false');
                });
            }
        }

        if (notify !== false) {
            window.dispatchEvent(new CustomEvent('site:language-change', {
                detail: { language: currentLanguage }
            }));
        }
    }

    const translationObserver = new MutationObserver(function () {
        translationObserver.disconnect();
        applyLanguage(currentLanguage, false);
        translationObserver.observe(document.body, {
            attributes: true,
            attributeFilter: ['data-i18n'],
            childList: true,
            characterData: true,
            subtree: true
        });
    });

    translationObserver.observe(document.body, {
        attributes: true,
        attributeFilter: ['data-i18n'],
        childList: true,
        characterData: true,
        subtree: true
    });

    window.yaxshiNiyatLanguage = {
        translate: function (key) {
            const dictionary = translations[currentLanguage] || translations.uz;
            return dictionary[key] || translations.uz[key] || key;
        },
        translateText: function (text) {
            return getExactTranslation(text, currentLanguage);
        },
        getLanguage: function () {
            return currentLanguage;
        }
    };

    ensureLanguageSwitcherStyles();
    ensureLanguageSwitcher();
    setupCustomLanguageSwitcher();

    if (select) {
        const savedLanguage = localStorage.getItem(storageKey);
        const initialLanguage = supportedLanguages.includes(savedLanguage) ? savedLanguage : 'uz';
        applyLanguage(initialLanguage);

        select.addEventListener('change', function () {
            const language = select.value;
            localStorage.setItem(storageKey, language);
            applyLanguage(language);
        });
    }
})();
