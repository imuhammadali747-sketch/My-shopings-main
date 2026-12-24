const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const { getFirebaseAdmin } = require('../netlify/functions/_shared/firebase-admin');

async function migrate() {
    const firebase = getFirebaseAdmin();
    const db = firebase.firestore();
    const databasePath = path.join(__dirname, '..', 'db.json');
    const database = JSON.parse(fs.readFileSync(databasePath, 'utf8'));

    const batch = db.batch();
    let operations = 0;

    for (const product of database.products || []) {
        if (!product || typeof product.id !== 'string') continue;
        batch.set(db.collection('products').doc(product.id), product, { merge: true });
        operations++;
    }

    batch.set(db.collection('catalogSettings').doc('categories'), {
        values: Array.isArray(database.categories)
            ? database.categories
            : ['Umumiy', 'Santexnika']
    });
    operations++;

    batch.set(db.collection('catalogSettings').doc('units'), {
        values: Array.isArray(database.units)
            ? database.units
            : ['dona', 'kg', 'metr']
    });
    operations++;

    for (const request of database.productRequests || []) {
        if (!request || typeof request.id !== 'string') continue;
        batch.set(db.collection('productRequests').doc(request.id), request, { merge: true });
        operations++;
    }

    await batch.commit();
    console.log(`Firestore migration complete: ${operations} operations.`);
}

migrate().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
});
