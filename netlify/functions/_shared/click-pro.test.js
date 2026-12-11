const test = require('node:test');
const assert = require('node:assert/strict');
const {
    buildClickPaymentUrl,
    buildClickSignature,
    getCompleteDecision,
    getPrepareDecision,
    hasValidClickSignature,
    startProPayment
} = require('./click-pro');

test('builds the official CLICK payment URL from server-selected values', function () {
    const url = new URL(buildClickPaymentUrl({
        merchantId: '123',
        serviceId: '456',
        returnUrl: 'https://shop.example/'
    }, {
        amount: 19000,
        id: 'abc123'
    }));

    assert.equal(url.origin + url.pathname, 'https://my.click.uz/services/pay/');
    assert.equal(url.searchParams.get('merchant_id'), '123');
    assert.equal(url.searchParams.get('service_id'), '456');
    assert.equal(url.searchParams.get('amount'), '19000.00');
    assert.equal(url.searchParams.get('transaction_param'), 'abc123');
    assert.equal(url.searchParams.get('return_url'), 'https://shop.example/');
});

test('verifies Prepare and Complete signatures with the documented fields', function () {
    const prepare = {
        click_trans_id: '1001',
        service_id: '456',
        merchant_trans_id: 'abc123',
        amount: '19000.00',
        action: '0',
        sign_time: '2026-12-09 12:00:00'
    };
    prepare.sign_string = buildClickSignature(prepare, 'server-only-secret', 0);
    assert.equal(hasValidClickSignature(prepare, 'server-only-secret', 0), true);
    assert.equal(hasValidClickSignature({ ...prepare, amount: '29000.00' }, 'server-only-secret', 0), false);

    const complete = {
        ...prepare,
        action: '1',
        merchant_prepare_id: '42'
    };
    complete.sign_string = buildClickSignature(complete, 'server-only-secret', 1);
    assert.equal(hasValidClickSignature(complete, 'server-only-secret', 1), true);
    assert.equal(hasValidClickSignature(complete, 'wrong-secret', 1), false);
});

test('retries of the same prepared payment are idempotent', function () {
    assert.deepEqual(getPrepareDecision('prepared', true), { success: true, duplicate: true });
    assert.equal(getPrepareDecision('prepared', false).success, undefined);
});

test('a completed payment can never be applied a second time', function () {
    assert.equal(getCompleteDecision('paid', 0).error, -4);
    assert.equal(getCompleteDecision('pending', 0).error, -6);
    assert.equal(getCompleteDecision('prepared', -1).error, -9);
    assert.deepEqual(getCompleteDecision('prepared', 0), { success: true });
});

test('does not open checkout before CLICK credentials exist', async function () {
    const result = await startProPayment({
        httpMethod: 'POST',
        headers: {},
        body: JSON.stringify({ planId: 'gold' })
    }, { env: {} });

    assert.equal(result.statusCode, 503);
    assert.equal(JSON.parse(result.body).success, false);
});
