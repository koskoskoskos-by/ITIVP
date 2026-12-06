'use strict';

module.exports = [
    {
        _id: 'bronze',
        name: 'Bronze',
        minSpend: 0,
        cashbackRate: 0.5,
        maxRedemptionPercent: 10,
        pointsExpireDays: 180,
        active: true
    },
    {
        _id: 'silver',
        name: 'Silver',
        minSpend: 500,
        cashbackRate: 1,
        maxRedemptionPercent: 20,
        pointsExpireDays: 180,
        active: true
    },
    {
        _id: 'gold',
        name: 'Gold',
        minSpend: 2500,
        cashbackRate: 2,
        maxRedemptionPercent: 30,
        pointsExpireDays: 365,
        active: true
    },
    {
        _id: 'platinum',
        name: 'Platinum',
        minSpend: 10000,
        cashbackRate: 4,
        maxRedemptionPercent: 50,
        pointsExpireDays: 365,
        active: true
    },
    {
        _id: 'premium',
        name: 'Premium',
        minSpend: 25000,
        cashbackRate: 6,
        maxRedemptionPercent: 70,
        pointsExpireDays: 730,
        active: true
    }
];
