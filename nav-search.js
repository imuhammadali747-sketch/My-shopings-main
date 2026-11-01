const products = [
    {
        name: 'Sement M-400',
        category: 'Qurilish materiallar',
        price: "45,000 so'm /qop",
        image: 'https://api.cabinet.smart-market.uz/uploads/images/ff808181e54e992006049b1c'
    },
    {
        name: "G'isht",
        category: 'Devor materiallari',
        price: "850 so'm /dona",
        image: 'https://avatars.mds.yandex.net/get-altay/402558/2a00000185e7581ed184885525b75e43e89c/orig'
    },
    {
        name: 'Tunka',
        category: 'Tom yopish',
        price: "35,000 so'm /metr",
        image: 'https://imgp24.ru/i/u_items/thumbs/16504481445321224_384.jpg'
    },
    {
        name: "Bo'yoq Mahsulotlar",
        category: 'Pardozlash',
        price: "85,000 so'm /dona",
        image: 'https://frankfurt.apollo.olxcdn.com/v1/files/6humw1p7mvdv2-UZ/image'
    }
];

function normalizeSearchText(value) {
    return value
        .toLowerCase()
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[ʼ’]/g, "'")
        .replace(/[^a-z0-9]/g, '');
}

document.addEventListener('DOMContentLoaded', function () {
    document.querySelectorAll('.header-search-form').forEach(function (form) {
        const input = form.querySelector('input[name="q"]');
        const suggestions = form.querySelector('.search-suggestions');
        const toggle = form.parentElement.querySelector('.header-search-toggle');
        if (!input || !suggestions) return;

        const productPage = new URL(form.action, window.location.href);
        const initialQuery = new URLSearchParams(window.location.search).get('q');
        if (initialQuery) input.value = initialQuery;

        function closeSuggestions() {
            suggestions.hidden = true;
            input.setAttribute('aria-expanded', 'false');
        }

        function closeMobileSearch() {
            form.classList.remove('is-open');
            if (toggle) toggle.setAttribute('aria-expanded', 'false');
        }

        function showSuggestions(query) {
            suggestions.replaceChildren();
            if (!query) {
                closeSuggestions();
                return;
            }

            const normalizedQuery = normalizeSearchText(query);
            const matches = products.filter(function (product) {
                const searchableText = normalizeSearchText(`${product.name} ${product.category}`);
                return searchableText.includes(normalizedQuery);
            });

            if (matches.length === 0) {
                const emptyMessage = document.createElement('div');
                emptyMessage.className = 'search-suggestions-empty';
                emptyMessage.textContent = 'Mos mahsulot topilmadi.';
                suggestions.appendChild(emptyMessage);
            } else {
                matches.forEach(function (product) {
                    const link = document.createElement('a');
                    link.className = 'search-suggestion';
                    link.setAttribute('role', 'option');
                    link.href = `${productPage.pathname}?q=${encodeURIComponent(product.name)}`;

                    const image = document.createElement('img');
                    image.src = product.image;
                    image.alt = '';
                    image.loading = 'lazy';

                    const copy = document.createElement('span');
                    copy.className = 'search-suggestion-copy';

                    const name = document.createElement('span');
                    name.className = 'search-suggestion-name';
                    name.textContent = product.name;

                    const meta = document.createElement('span');
                    meta.className = 'search-suggestion-meta';
                    meta.textContent = `${product.category} · ${product.price}`;

                    copy.append(name, meta);
                    link.append(image, copy);
                    suggestions.appendChild(link);
                });
            }

            suggestions.hidden = false;
            input.setAttribute('aria-expanded', 'true');
        }

        input.addEventListener('input', function () {
            showSuggestions(input.value.trim());
        });

        input.addEventListener('keydown', function (event) {
            if (event.key === 'Escape') {
                closeSuggestions();
                closeMobileSearch();
            }
        });

        form.addEventListener('submit', closeSuggestions);
        if (toggle) {
            toggle.addEventListener('click', function () {
                const isOpen = form.classList.toggle('is-open');
                toggle.setAttribute('aria-expanded', String(isOpen));
                if (isOpen) input.focus();
                else closeSuggestions();
            });
        }

        document.addEventListener('click', function (event) {
            const clickedToggle = toggle && toggle.contains(event.target);
            if (!form.contains(event.target) && !clickedToggle) {
                closeSuggestions();
                closeMobileSearch();
            }
        });
    });
});
