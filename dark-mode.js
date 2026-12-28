const themeToggle = document.querySelector('.theme-toggle');
const darkModeKey = 'yaxshi-niyat-dark-mode';

if (themeToggle) {
    const savedTheme = localStorage.getItem(darkModeKey);
    document.documentElement.classList.toggle('dark-mode', savedTheme === 'dark');

    function updateThemeToggle() {
        const isDarkMode = document.documentElement.classList.contains('dark-mode');
        const labelKey = isDarkMode ? 'light-mode-label' : 'theme-toggle-label';
        const label = window.yaxshiNiyatLanguage?.translate(labelKey) ||
            (isDarkMode ? 'Yorug‘ rejimni yoqish' : 'Qorong‘i rejimni yoqish');
        themeToggle.setAttribute('aria-label', label);
        themeToggle.setAttribute('title', label);
        themeToggle.setAttribute('aria-pressed', String(isDarkMode));
    }

    updateThemeToggle();
    themeToggle.addEventListener('click', function () {
        const isDarkMode = document.documentElement.classList.toggle('dark-mode');
        localStorage.setItem(darkModeKey, isDarkMode ? 'dark' : 'light');
        updateThemeToggle();
    });
    window.addEventListener('site:language-change', updateThemeToggle);
}
