'use strict';

const MAX_BONUS_BALANCE = 1_000_000_000;
const CUSTOMER_TIERS = ['Standard', 'Silver', 'Gold', 'Platinum'];

function isValidCardNumber(value) {
    return typeof value === 'string' && /^\d{4}$/.test(value);
}

function isValidBelarusPhone(value) {
    if (typeof value !== 'string' || value.length > 30) {
        return false;
    }

    return /^\+375\d{9}$/.test(value.replace(/[ ()-]/g, ''));
}

function isValidBonusBalance(value) {
    return Number.isSafeInteger(value) && value >= 0 && value <= MAX_BONUS_BALANCE;
}

module.exports = {
    CUSTOMER_TIERS,
    MAX_BONUS_BALANCE,
    isValidBelarusPhone,
    isValidBonusBalance,
    isValidCardNumber
};
