'use strict';

function normalizeCustomerPhone(phone) {
    return phone.replace(/[ ()-]/g, '');
}

function isValidCustomerPhone(phone) {
    return typeof phone === 'string' && /^\+375\d{9}$/.test(normalizeCustomerPhone(phone));
}

function customerPhonesMatch(storedPhone, submittedPhone) {
    return isValidCustomerPhone(storedPhone) &&
        isValidCustomerPhone(submittedPhone) &&
        normalizeCustomerPhone(storedPhone) === normalizeCustomerPhone(submittedPhone);
}

module.exports = {
    customerPhonesMatch,
    isValidCustomerPhone,
    normalizeCustomerPhone
};
