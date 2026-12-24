const test = require('node:test');
const assert = require('node:assert/strict');
const { createManageAdminStaffHandler } = require('../netlify/functions/manage-admin-staff');

function createEvent(data, authorization = 'Bearer valid-token') {
    return {
        httpMethod: 'POST',
        headers: { authorization },
        body: JSON.stringify(data)
    };
}

function createFirebaseMock(overrides = {}) {
    const targetUser = {
        uid: 'employee-uid',
        email: 'employee@example.com',
        emailVerified: true,
        disabled: false,
        customClaims: { theme: 'dark' }
    };
    const auth = {
        verifyIdToken: async () => ({
            uid: 'boss-uid',
            email: 'imuhammadali747@gmail.com',
            name: 'Muhammadali'
        }),
        listUsers: async () => ({ users: [targetUser] }),
        getUserByEmail: async () => targetUser,
        getUser: async () => targetUser,
        setCustomUserClaims: async (uid, claims) => {
            targetUser.customClaims = claims;
        },
        revokeRefreshTokens: async () => {}
    };
    Object.assign(auth, overrides);
    return {
        auth: () => auth,
        targetUser,
        authMethods: auth
    };
}

test('requires a bearer token before calling Firebase Admin', async function () {
    let firebaseRequested = false;
    const handler = createManageAdminStaffHandler({
        getFirebaseAdmin() {
            firebaseRequested = true;
            throw new Error('Should not be called');
        }
    });

    const result = await handler(createEvent({ action: 'list' }, ''));

    assert.equal(result.statusCode, 401);
    assert.equal(firebaseRequested, false);
});

test('allows only the boss to list and manage staff', async function () {
    const firebase = createFirebaseMock({
        verifyIdToken: async () => ({
            uid: 'staff-uid',
            email: 'staff@example.com',
            adminSections: ['products']
        })
    });
    const handler = createManageAdminStaffHandler({ getFirebaseAdmin: () => firebase });

    const result = await handler(createEvent({ action: 'list' }));

    assert.equal(result.statusCode, 403);
    assert.equal(JSON.parse(result.body).success, false);
});

test('saves validated roles as custom claims and preserves unrelated claims', async function () {
    const firebase = createFirebaseMock();
    const handler = createManageAdminStaffHandler({ getFirebaseAdmin: () => firebase });

    const result = await handler(createEvent({
        action: 'save',
        email: 'EMPLOYEE@example.com',
        roleName: 'Mahsulotlar',
        sections: ['products', 'product-requests', 'warehouse', 'products']
    }));

    assert.equal(result.statusCode, 200);
    assert.deepEqual(firebase.targetUser.customClaims, {
        theme: 'dark',
        adminRole: 'Mahsulotlar',
        adminSections: ['products', 'product-requests', 'warehouse']
    });
});

test('does not grant a role to an unverified account', async function () {
    const firebase = createFirebaseMock();
    firebase.targetUser.emailVerified = false;
    const handler = createManageAdminStaffHandler({ getFirebaseAdmin: () => firebase });

    const result = await handler(createEvent({
        action: 'save',
        email: 'employee@example.com',
        roleName: 'Mahsulotlar',
        sections: ['products']
    }));

    assert.equal(result.statusCode, 409);
    assert.deepEqual(firebase.targetUser.customClaims, { theme: 'dark' });
});

test('removes only staff role claims and preserves unrelated claims', async function () {
    const firebase = createFirebaseMock();
    firebase.targetUser.customClaims = {
        theme: 'dark',
        adminRole: 'Mahsulotlar',
        adminSections: ['products']
    };
    const handler = createManageAdminStaffHandler({ getFirebaseAdmin: () => firebase });

    const result = await handler(createEvent({ action: 'remove', uid: 'employee-uid' }));

    assert.equal(result.statusCode, 200);
    assert.deepEqual(firebase.targetUser.customClaims, { theme: 'dark' });
});
