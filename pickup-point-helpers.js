const defaultWorkingHours = [
    'Dushanba: 10:00 - 20:00',
    'Seshanba: 10:00 - 20:00',
    'Chorshanba: 10:00 - 20:00',
    'Payshanba: 10:00 - 20:00',
    'Juma: 10:00 - 20:00',
    'Shanba: 10:00 - 20:00',
    'Yakshanba: 10:00 - 20:00'
].join('\n');

const defaultPickupPoints = [
    {
        city: 'Namangan',
        name: '1-filial · Yangi Hayot',
        address: 'Namangan shahri, Yangi Hayot',
        latitude: 41.022513,
        longitude: 71.565464,
        pickupNote: 'Buyurtmani shu yerdan olib ketish mumkin.',
        workingHours: defaultWorkingHours
    },
    {
        city: 'Namangan',
        name: '2-filial · Samarqand sabxoz',
        address: 'Namangan shahri, Samarqand sabxoz',
        latitude: 41.072296,
        longitude: 71.628699,
        pickupNote: 'Buyurtmani shu yerdan olib ketish mumkin.',
        workingHours: defaultWorkingHours
    },
    {
        city: 'Namangan',
        name: '3-filial · Gaiston',
        address: 'Namangan shahri, Gaiston',
        latitude: 41.100045,
        longitude: 71.641985,
        pickupNote: 'Buyurtmani shu yerdan olib ketish mumkin.',
        workingHours: defaultWorkingHours
    },
    {
        city: 'Namangan',
        name: '4-filial · Yuksalish',
        address: 'Namangan shahri, Yuksalish',
        latitude: 41.031863,
        longitude: 71.548683,
        pickupNote: 'Buyurtmani shu yerdan olib ketish mumkin.',
        workingHours: defaultWorkingHours
    },
    {
        city: 'Namangan',
        name: '5-filial · Axsikent',
        address: 'Namangan shahri, Axsikent',
        latitude: 41.046707,
        longitude: 71.611382,
        pickupNote: 'Buyurtmani shu yerdan olib ketish mumkin.',
        workingHours: defaultWorkingHours
    }
];

function getDefaultPickupPoints() {
    return defaultPickupPoints.map(point => ({ ...point }));
}

function normalizePickupPoints(points) {
    if (!Array.isArray(points) || points.length > 100) return null;

    const normalized = [];
    for (const point of points) {
        if (!point || typeof point !== 'object' || Array.isArray(point)) return null;
        const city = typeof point.city === 'string' ? point.city.trim() : '';
        const name = typeof point.name === 'string' ? point.name.trim() : '';
        const address = typeof point.address === 'string' ? point.address.trim() : '';
        const pickupNote = typeof point.pickupNote === 'string' ? point.pickupNote.trim() : '';
        const workingHours = typeof point.workingHours === 'string' ? point.workingHours.trim() : '';
        const latitude = Number(point.latitude);
        const longitude = Number(point.longitude);

        if (!city || city.length > 80 || !name || name.length > 120 ||
            !address || address.length > 300 || pickupNote.length > 300 ||
            workingHours.length > 2000 || !Number.isFinite(latitude) ||
            latitude < -90 || latitude > 90 || !Number.isFinite(longitude) ||
            longitude < -180 || longitude > 180) {
            return null;
        }

        normalized.push({
            city,
            name,
            address,
            latitude,
            longitude,
            pickupNote,
            workingHours
        });
    }
    return normalized;
}

module.exports = {
    getDefaultPickupPoints,
    normalizePickupPoints
};
