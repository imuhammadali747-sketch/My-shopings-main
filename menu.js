// Hamburger Menu Toggle
document.addEventListener('DOMContentLoaded', function () {
    const hamburger = document.getElementById('hamburger');
    const navMenu = document.getElementById('navMenu');

    if (navMenu && !navMenu.querySelector('.catalog-menu')) {
        const isRootPage = document.querySelector('body')?.classList.contains('product-detail-body') === false &&
            document.location.pathname.split('/').pop() === 'index.html';
        const productPath = isRootPage
            ? './Mahsulotlar/mahsulotlar.html'
            : document.location.pathname.includes('/Mahsulotlar/') ||
              document.location.pathname.includes('/Xizmatlar/') ||
              document.location.pathname.includes('/Biz%20haqimizda/') ||
              document.location.pathname.includes('/Biz haqimizda/') ||
              document.location.pathname.includes('/Bog%27lanish/') ||
              document.location.pathname.includes('/Bog\'lanish/')
                ? '../Mahsulotlar/mahsulotlar.html'
                : '/Mahsulotlar/mahsulotlar.html';
        const homePath = isRootPage
            ? './index.html'
            : document.location.pathname.includes('/Mahsulotlar/') ||
              document.location.pathname.includes('/Xizmatlar/') ||
              document.location.pathname.includes('/Biz%20haqimizda/') ||
              document.location.pathname.includes('/Biz haqimizda/') ||
              document.location.pathname.includes('/Bog%27lanish/') ||
              document.location.pathname.includes('/Bog\'lanish/')
                ? '../index.html'
                : '/index.html';

        const catalogItem = document.createElement('li');
        catalogItem.className = 'catalog-menu';
        catalogItem.innerHTML = `
            <button class="catalog-menu-button" type="button" aria-haspopup="listbox" aria-expanded="false">
                <i class="fa-solid fa-paint-roller" aria-hidden="true"></i>
                <span>Bo‘yoqlar va bezaklar</span>
            </button>
            <div class="catalog-menu-list" role="listbox">
                <a href="${productPath}" role="option"><i class="fa-solid fa-box-open" aria-hidden="true"></i><span>Barcha kataloglar</span></a>
                <a href="${productPath}?discount=true" role="option"><i class="fa-solid fa-percent" aria-hidden="true"></i><span>Chegirmalar</span></a>
                <a href="${homePath}#pro" role="option"><i class="fa-solid fa-crown" aria-hidden="true"></i><span>Tariflar</span></a>
            </div>`;
        navMenu.appendChild(catalogItem);

        const button = catalogItem.querySelector('.catalog-menu-button');
        const menu = catalogItem.querySelector('.catalog-menu-list');
        button.addEventListener('click', function (event) {
            event.stopPropagation();
            const isOpen = catalogItem.classList.toggle('is-open');
            button.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
        });

        document.addEventListener('click', function (event) {
            if (!catalogItem.contains(event.target)) {
                catalogItem.classList.remove('is-open');
                button.setAttribute('aria-expanded', 'false');
            }
        });
    }

    if (hamburger && navMenu) {
        // Toggle menu on hamburger click
        hamburger.addEventListener('click', function () {
            hamburger.classList.toggle('active');
            navMenu.classList.toggle('active');
        });

        // Close menu when a link is clicked
        const navLinks = navMenu.querySelectorAll('a');
        navLinks.forEach(link => {
            link.addEventListener('click', function () {
                hamburger.classList.remove('active');
                navMenu.classList.remove('active');
            });
        });

        // Close menu when clicking outside
        document.addEventListener('click', function (event) {
            const isClickInsideNav = navMenu.contains(event.target);
            const isClickOnHamburger = hamburger.contains(event.target);

            if (!isClickInsideNav && !isClickOnHamburger && navMenu.classList.contains('active')) {
                hamburger.classList.remove('active');
                navMenu.classList.remove('active');
            }
        });
    }
});
