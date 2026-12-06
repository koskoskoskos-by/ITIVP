'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { calculatePurchase, getTierForSpend } = require('../utils/loyalty');

const tiers = [
    {
        name: 'Bronze',
        minSpend: 0,
        cashbackRate: 0.5,
        maxRedemptionPercent: 10,
        active: true
    },
    {
        name: 'Silver',
        minSpend: 500,
        cashbackRate: 1,
        maxRedemptionPercent: 20,
        active: true
    },
    {
        name: 'Gold',
        minSpend: 2500,
        cashbackRate: 2,
        maxRedemptionPercent: 30,
        active: true
    }
];

test('selects the highest active tier reached by lifetime spend', () => {
    assert.equal(getTierForSpend(tiers, 499.99).name, 'Bronze');
    assert.equal(getTierForSpend(tiers, 500).name, 'Silver');
    assert.equal(getTierForSpend(tiers, 2500).name, 'Gold');
});

test('applies the current tier rate, redemption cap, and updates lifetime spend', () => {
    const result = calculatePurchase({
        tiers,
        totalSpend: 490,
        purchaseAmount: 20,
        bonusBalance: 50,
        bonusesToSpend: 2
    });

    test('earns whole points at the current tier cashback rate', () => {
        const result = calculatePurchase({
            tiers,
            totalSpend: 500,
            purchaseAmount: 100,
            bonusBalance: 0
        });

        assert.equal(result.applicableTier.name, 'Silver');
        assert.equal(result.bonusesEarned, 1);
    });

    test('ignores inactive tiers when selecting the applicable level', () => {
        const result = getTierForSpend([
            ...tiers,
            {
                name: 'Inactive',
                minSpend: 100,
                cashbackRate: 99,
                maxRedemptionPercent: 99,
                active: false
            }
        ], 200);

        assert.equal(result.name, 'Bronze');
    });

    assert.equal(result.applicableTier.name, 'Bronze');
    assert.equal(result.bonusesSpent, 2);
    assert.equal(result.netAmount, 18);
    assert.equal(result.bonusesEarned, 0);
    assert.equal(result.newTotalSpend, 508);
    assert.equal(result.nextTier.name, 'Silver');
});

test('rejects redemption above the applicable tier limit or available balance', () => {
    assert.throws(() => calculatePurchase({
        tiers,
        totalSpend: 0,
        purchaseAmount: 100,
        bonusBalance: 50,
        bonusesToSpend: 11
    }), /не более 10/);

    assert.throws(() => calculatePurchase({
        tiers,
        totalSpend: 0,
        purchaseAmount: 100,
        bonusBalance: 5,
        bonusesToSpend: 6
    }), /Недостаточно бонусов/);
});

test('does not award points for the part of a purchase paid with bonuses', () => {
    const result = calculatePurchase({
        tiers: [{ ...tiers[0], cashbackRate: 10, maxRedemptionPercent: 50 }],
        totalSpend: 0,
        purchaseAmount: 10,
        bonusBalance: 20,
        bonusesToSpend: 5
    });

    assert.equal(result.netAmount, 5);
    assert.equal(result.bonusesEarned, 0);
});

test('rejects invalid monetary precision and malformed bonus amounts', () => {
    assert.throws(() => calculatePurchase({
        tiers,
        totalSpend: 0,
        purchaseAmount: 1.001,
        bonusBalance: 0
    }), /точностью до копеек/);

    assert.throws(() => calculatePurchase({
        tiers,
        totalSpend: 0,
        purchaseAmount: 10,
        bonusBalance: 10,
        bonusesToSpend: 1.5
    }), /целым числом/);
});
