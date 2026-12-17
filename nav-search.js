let products = [];
const refreshSuggestions = [];
const { hostname, port, protocol } = window.location;
const isLocalPreview = protocol === 'http:' &&
    ['localhost', '127.0.0.1'].includes(hostname) &&
    ['5500', '5501', '5502'].includes(port);
const apiBase = isLocalPreview ? `http://${hostname}:3000` : '';
fetch(`${apiBase}/api/products`)
    .then(function (response) {
        if (!response.ok) throw new Error(`Mahsulotlar yuklanmadi: ${response.status}`);
        return response.json();
    })
    .then(function (result) {
        if (!Array.isArray(result.products)) throw new Error('Backend mahsulotlar ro‘yxatini yubormadi.');
        products = result.products.filter(function (product) {
            return product.active !== false;
        });
        refreshSuggestions.forEach(function (refresh) { refresh(); });
    })
    .catch(function (error) {
        console.error('Mahsulotlarni qidiruvga yuklab bo‘lmadi:', error);
    });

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
                    image.src = product.imageUrl || product.image || '';
                    image.alt = '';
                    image.loading = 'lazy';

                    const copy = document.createElement('span');
                    copy.className = 'search-suggestion-copy';

                    const name = document.createElement('span');
                    name.className = 'search-suggestion-name';
                    name.textContent = product.name;

                    const meta = document.createElement('span');
                    meta.className = 'search-suggestion-meta';
                    const price = new Intl.NumberFormat('uz-UZ').format(Number(product.price) || 0);
                    meta.textContent = `${product.category || ''} · ${price} so‘m/${product.unit || 'dona'}`;

                    copy.append(name, meta);
                    link.append(image, copy);
                    suggestions.appendChild(link);
                });
            }

            suggestions.hidden = false;
            input.setAttribute('aria-expanded', 'true');
        }

        refreshSuggestions.push(function () {
            if (input.value.trim()) showSuggestions(input.value.trim());
        });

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
