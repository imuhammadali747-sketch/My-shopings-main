document.addEventListener('DOMContentLoaded', function () {
    document.querySelectorAll('.pickup-page-brand, .pickup-page-home').forEach(function (link) {
        link.addEventListener('click', function (event) {
            if (window.parent === window) return;
            const destination = new URL(link.href, window.location.href);
            if (destination.origin !== window.location.origin) return;
            event.preventDefault();
            window.parent.postMessage({
                type: 'site:spa-navigate',
                to: `${destination.pathname}${destination.search}${destination.hash}`
            }, window.location.origin);
        });
    });

    const mapElement = document.getElementById('pickup-point-map');
    const citySelect = document.getElementById('pickup-city');
    const mapStatus = document.getElementById('pickup-map-status');
    if (!mapElement || !citySelect || !mapStatus) return;
    if (!window.L || typeof window.L.markerClusterGroup !== 'function') {
        console.error('Xarita kutubxonasi yuklanmadi.');
        mapStatus.textContent = 'Xaritani yuklab bo‘lmadi. Internet aloqasini tekshirib qayta urinib ko‘ring.';
        mapStatus.hidden = false;
        return;
    }

    const points = Array.from(document.querySelectorAll('.pickup-point-item')).map(function (item) {
        return {
            name: item.dataset.name,
            address: item.dataset.address,
            latitude: Number(item.dataset.lat),
            longitude: Number(item.dataset.lng)
        };
    }).filter(function (point) {
        return point.name && point.address &&
            Number.isFinite(point.latitude) && Number.isFinite(point.longitude);
    });

    const cities = {
        namangan: {
            center: [41.0058, 71.6436],
            points: points
        }
    };
    const map = window.L.map(mapElement, { scrollWheelZoom: false });
    window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
    }).addTo(map);

    const markers = window.L.markerClusterGroup({
        maxClusterRadius: 55,
        iconCreateFunction: function (cluster) {
            return window.L.divIcon({
                html: String(cluster.getChildCount()),
                className: 'pickup-marker-cluster',
                iconSize: window.L.point(44, 44)
            });
        }
    }).addTo(map);

    function showCity(cityKey) {
        const city = cities[cityKey];
        markers.clearLayers();
        if (!city) return;
        city.points.forEach(function (point) {
            const popup = document.createElement('div');
            const name = document.createElement('strong');
            const address = document.createElement('p');
            name.textContent = point.name;
            address.textContent = point.address;
            popup.append(name, address);
            const pointIcon = window.L.divIcon({
                html: '<span class="pickup-point-pin"><i class="fa-solid fa-house" aria-hidden="true"></i><strong>YN</strong></span>',
                className: 'pickup-point-marker',
                iconSize: window.L.point(52, 62),
                iconAnchor: window.L.point(26, 60)
            });
            window.L.marker([point.latitude, point.longitude], { icon: pointIcon })
                .bindPopup(popup)
                .addTo(markers);
        });
        if (city.points.length) {
            map.fitBounds(markers.getBounds().pad(0.16));
            mapStatus.hidden = true;
        } else {
            map.setView(city.center, 12);
            mapStatus.textContent = 'Bu shaharda topshirish punkti topilmadi.';
            mapStatus.hidden = false;
        }
        window.setTimeout(function () {
            map.invalidateSize();
        }, 0);
    }

    citySelect.addEventListener('change', function () {
        showCity(citySelect.value);
    });
    showCity(citySelect.value);
});
