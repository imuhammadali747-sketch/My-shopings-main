const uzbekistanLocations = {
    'Andijon': ['Andijon', 'Asaka', 'Xonobod', 'Shahrixon', 'Marhamat', 'Paxtaobod', 'Buloqboshi', 'Baliqchi'],
    'Buxoro': ['Buxoro', 'Kogon', 'Gijduvon', 'Olot', 'Qorako‘l', 'Qorovulbozor', 'Romitan', 'Vobkent'],
    'Farg‘ona': ['Farg‘ona', 'Quvasoy', 'Marg‘ilon', 'Qo‘qon', 'Oltiariq', 'Rishton', 'Qo‘shtepa', 'Beshariq'],
    'Jizzax': ['Jizzax', 'G‘allaorol', 'Do‘stlik', 'Paxtakor', 'Zomin', 'Forish', 'Sharof Rashidov'],
    'Xorazm': ['Urganch', 'Xiva', 'Xonqa', 'Bog‘ot', 'Gurlan', 'Qo‘shko‘pir', 'Shovot', 'Yangiariq'],
    'Namangan': ['Namangan', 'Chust', 'Kosonsoy', 'Pop', 'To‘raqo‘rg‘on', 'Uychi', 'Uchqo‘rg‘on', 'Chortoq'],
    'Navoiy': ['Navoiy', 'Karmana', 'Zarafshon', 'Kattaqo‘rg‘on', 'Nurota', 'Uchquduq', 'Xatirchi'],
    'Qashqadaryo': ['Qarshi', 'Shahrisabz', 'Chiroqchi', 'Koson', 'G‘uzor', 'Kitob', 'Muborak', 'Yakkabog‘'],
    'Qoraqalpog‘iston': ['Nukus', 'Xo‘jayli', 'Chimboy', 'To‘rtko‘l', 'Beruniy', 'Qo‘ng‘irot', 'Moynaq', 'Taxtako‘pir'],
    'Samarqand': ['Samarqand', 'Kattaqo‘rg‘on', 'Urgut', 'Bulung‘ur', 'Jomboy', 'Nurobod', 'Oqdaryo', 'Poyariq'],
    'Sirdaryo': ['Guliston', 'Yangiyer', 'Sirdaryo', 'Shirin', 'Xovos', 'Boyovut', 'Sardoba'],
    'Surxondaryo': ['Termiz', 'Denov', 'Sho‘rchi', 'Jarqo‘rg‘on', 'Qumqo‘rg‘on', 'Boysun', 'Sherobod', 'Uzun'],
    'Toshkent viloyati': ['Angren', 'Bekobod', 'Chirchiq', 'Olmaliq', 'Nurafshon', 'Yangiyo‘l', 'Bo‘ka', 'Parkent', 'Piskent'],
    'Toshkent shahri': ['Toshkent', 'Bektemir tumani', 'Chilonzor tumani', 'Mirzo Ulug‘bek tumani', 'Mirobod tumani', 'Olmazor tumani', 'Sergeli tumani', 'Shayxontohur tumani', 'Uchtepa tumani', 'Yakkasaroy tumani', 'Yashnobod tumani', 'Yunusobod tumani']
};

function getSelectedLocation() {
    const city = localStorage.getItem('selectedUzbekistanLocation');
    const savedRegion = localStorage.getItem('selectedUzbekistanRegion');
    if (city && savedRegion && uzbekistanLocations[savedRegion]?.includes(city)) {
        return { region: savedRegion, city };
    }

    const matchingRegion = Object.entries(uzbekistanLocations)
        .find(([, cities]) => cities.includes(city))?.[0];
    if (city && matchingRegion) {
        localStorage.setItem('selectedUzbekistanRegion', matchingRegion);
        return { region: matchingRegion, city };
    }

    return { region: 'Toshkent shahri', city: 'Toshkent' };
}

function renderSelectedLocation(button, region, city) {
    const locationIcon = document.createElement('i');
    locationIcon.className = 'fa-solid fa-location-dot';
    locationIcon.setAttribute('aria-hidden', 'true');
    const chevron = document.createElement('i');
    chevron.className = 'fa-solid fa-chevron-down market-location-chevron';
    chevron.setAttribute('aria-hidden', 'true');
    button.replaceChildren(locationIcon, document.createTextNode(`${region}, ${city}`), chevron);
}

function createLocationModal() {
    if (document.querySelector('.location-modal')) return;

    const modal = document.createElement('div');
    modal.className = 'location-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'location-modal-title');
    modal.innerHTML = `
        <div class="location-modal-backdrop"></div>
        <div class="location-modal-panel">
            <div class="location-modal-header">
                <button class="location-back" type="button" aria-label="Viloyatlar ro‘yxatiga qaytish" hidden>
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>
                </button>
                <h2 id="location-modal-title">Viloyatni tanlang</h2>
                <button class="location-close" type="button" aria-label="Yopish">
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>
                </button>
            </div>
            <label class="location-search">
                <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m16 16 5 5"/></svg>
                <input type="search" placeholder="Viloyat yoki shahar topish" autocomplete="off">
            </label>
            <div class="location-list" role="list"></div>
        </div>`;
    document.body.appendChild(modal);
}

function renderLocationList(mode, selectedRegion, query) {
    const list = document.querySelector('.location-list');
    const title = document.querySelector('#location-modal-title');
    const search = document.querySelector('.location-search input');
    const back = document.querySelector('.location-back');
    const normalizedQuery = query.trim().toLowerCase();

    list.replaceChildren();

    if (mode === 'regions') {
        title.textContent = 'Viloyatni tanlang';
        search.placeholder = 'Viloyat yoki shahar topish';
        back.hidden = true;

        Object.keys(uzbekistanLocations).forEach(region => {
            const matchesRegion = region.toLowerCase().includes(normalizedQuery);
            const matchesCity = uzbekistanLocations[region].some(city =>
                city.toLowerCase().includes(normalizedQuery)
            );
            if (normalizedQuery && !matchesRegion && !matchesCity) return;
            const item = document.createElement('button');
            item.type = 'button';
            item.className = 'location-item';
            item.dataset.region = region;
            item.innerHTML = `<span>${region}</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>`;
            list.appendChild(item);
        });
        return;
    }

    title.textContent = selectedRegion;
    search.placeholder = 'Shahar yoki tumanni topish';
    back.hidden = false;

    uzbekistanLocations[selectedRegion].forEach(city => {
        if (normalizedQuery && !city.toLowerCase().includes(normalizedQuery)) return;
        const item = document.createElement('button');
        item.type = 'button';
        item.className = 'location-item';
        item.dataset.city = city;
        item.innerHTML = `<span>${city}</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>`;
        list.appendChild(item);
    });
}

function openLocationModal() {
    createLocationModal();
    const modal = document.querySelector('.location-modal');
    const search = modal.querySelector('.location-search input');
    modal.dataset.mode = 'regions';
    modal.dataset.region = '';
    search.value = '';
    renderLocationList('regions', '', '');
    modal.classList.add('is-open');
    document.body.classList.add('location-modal-open');
    window.setTimeout(() => search.focus(), 50);
}

function closeLocationModal() {
    const modal = document.querySelector('.location-modal');
    if (!modal) return;
    modal.classList.remove('is-open');
    document.body.classList.remove('location-modal-open');
}

document.addEventListener('DOMContentLoaded', function () {
    createLocationModal();

    const locationButtons = document.querySelectorAll('.market-location');
    const modal = document.querySelector('.location-modal');
    if (!locationButtons.length || modal.dataset.initialized === 'true') return;
    modal.dataset.initialized = 'true';

    locationButtons.forEach(button => {
        const selectedLocation = getSelectedLocation();
        renderSelectedLocation(button, selectedLocation.region, selectedLocation.city);
        button.addEventListener('click', openLocationModal);
    });

    modal.querySelector('.location-close').addEventListener('click', closeLocationModal);
    modal.querySelector('.location-modal-backdrop').addEventListener('click', closeLocationModal);
    modal.querySelector('.location-back').addEventListener('click', function () {
        modal.dataset.mode = 'regions';
        modal.dataset.region = '';
        modal.querySelector('.location-search input').value = '';
        renderLocationList('regions', '', '');
    });
    modal.querySelector('.location-search input').addEventListener('input', function (event) {
        renderLocationList(modal.dataset.mode, modal.dataset.region, event.target.value);
    });
    modal.querySelector('.location-list').addEventListener('click', function (event) {
        const regionItem = event.target.closest('.location-item[data-region]');
        const cityItem = event.target.closest('.location-item[data-city]');

        if (regionItem) {
            modal.dataset.mode = 'cities';
            modal.dataset.region = regionItem.dataset.region;
            modal.querySelector('.location-search input').value = '';
            renderLocationList('cities', modal.dataset.region, '');
            return;
        }

        if (cityItem) {
            const city = cityItem.dataset.city;
            const region = modal.dataset.region;
            localStorage.setItem('selectedUzbekistanRegion', region);
            localStorage.setItem('selectedUzbekistanLocation', city);
            document.querySelectorAll('.market-location').forEach(button => {
                renderSelectedLocation(button, region, city);
            });
            closeLocationModal();
        }
    });

    document.addEventListener('keydown', function (event) {
        if (event.key === 'Escape') closeLocationModal();
    });
});
