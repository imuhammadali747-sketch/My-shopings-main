(function () {
    const revealSelector = [
        '.hero > .left',
        '.hero-character',
        '.brand-promo-section',
        '.global-message-copy',
        '.global-message-form',
        '.products > h2',
        '.products > .sub',
        '.products > .search-box',
        '.products > .visual-card',
        '.product-grid > .product-card',
        '.about-container > .about-img',
        '.about-container > .about-text',
        '.about-list > div',
        '.social-block',
        '.why > h2',
        '.why > .subtitle',
        '.why .cards > .card',
        '.matn',
        '.container .card',
        '.container > .right'
    ].join(',');

    const elements = document.querySelectorAll(revealSelector);
    if (!elements.length || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    if (!('IntersectionObserver' in window)) {
        elements.forEach(function (element) {
            element.classList.add('is-visible');
        });
        return;
    }

    const siblingIndexes = new Map();
    const observer = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
            if (!entry.isIntersecting) return;

            const element = entry.target;
            element.classList.add('is-visible');
            observer.unobserve(element);

            function removeRevealClass(event) {
                if (event.propertyName !== 'transform') return;
                element.classList.remove('scroll-reveal');
                element.removeEventListener('transitionend', removeRevealClass);
            }

            element.addEventListener('transitionend', removeRevealClass);
        });
    }, {
        threshold: 0.12,
        rootMargin: '0px 0px -32px 0px'
    });

    elements.forEach(function (element) {
        const parent = element.parentElement;
        const siblingIndex = siblingIndexes.get(parent) || 0;
        siblingIndexes.set(parent, siblingIndex + 1);
        element.style.setProperty('--reveal-delay', `${Math.min(siblingIndex * 90, 360)}ms`);
        element.classList.add('scroll-reveal');

        const bounds = element.getBoundingClientRect();
        if (bounds.top < window.innerHeight * 0.9 && bounds.bottom > 0) {
            element.classList.add('is-visible');
            window.setTimeout(function () {
                element.classList.remove('scroll-reveal');
            }, 700 + Math.min(siblingIndex * 90, 360));
        } else {
            observer.observe(element);
        }
    });
}());
