'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
    customerPhonesMatch,
    isValidCustomerPhone
} = require('../utils/customer-phone');

test('validates Belarusian phone numbers with supported formatting', () => {
    assert.equal(isValidCustomerPhone('+375 (29) 123-45-67'), true);
    assert.equal(isValidCustomerPhone('+371291234567'), false);
});

test('matches the card phone independently of formatting', () => {
    assert.equal(customerPhonesMatch('+375291234567', '+375 (29) 123-45-67'), true);
    assert.equal(customerPhonesMatch('+375291234567', '+375291234568'), false);
});
