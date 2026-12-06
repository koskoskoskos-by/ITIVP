'use strict';

function getTierForSpend(tiers, totalSpend) {
    const activeTiers = tiers
        .filter((tier) => tier.active)
        .sort((first, second) => first.minSpend - second.minSpend);

    if (activeTiers.length === 0) {
        throw new Error('В программе должен быть хотя бы один активный уровень');
    }

    let applicableTier = activeTiers[0];
    for (const tier of activeTiers) {
        if (tier.minSpend > totalSpend) break;
        applicableTier = tier;
    }
    return applicableTier;
}

function calculatePurchase({ tiers, totalSpend, purchaseAmount, bonusBalance, bonusesToSpend = 0 }) {
    const amountInCents = Math.round(purchaseAmount * 100);
    const spendInCents = Math.round(totalSpend * 100);
    if (!Number.isSafeInteger(amountInCents) || amountInCents < 1 ||
        Math.abs(purchaseAmount * 100 - amountInCents) > 1e-7) {
        throw new RangeError('Сумма покупки должна быть положительным числом с точностью до копеек');
    }
    if (!Number.isSafeInteger(spendInCents) || spendInCents < 0 ||
        Math.abs(totalSpend * 100 - spendInCents) > 1e-7) {
        throw new RangeError('Накопленные расходы должны быть неотрицательной суммой в BYN');
    }
    if (!Number.isSafeInteger(bonusBalance) || bonusBalance < 0) {
        throw new RangeError('Некорректный бонусный баланс');
    }
    if (!Number.isSafeInteger(bonusesToSpend) || bonusesToSpend < 0) {
        throw new RangeError('Списываемые бонусы должны быть неотрицательным целым числом');
    }

    const applicableTier = getTierForSpend(tiers, totalSpend);
    const maxRedeemable = Math.floor(
        (amountInCents * applicableTier.maxRedemptionPercent) / 10000,
    );
    if (bonusesToSpend > bonusBalance) {
        throw new RangeError('Недостаточно бонусов на счете');
    }
    if (bonusesToSpend > maxRedeemable) {
        throw new RangeError(`Для текущего уровня разрешено списать не более ${maxRedeemable} бонусов`);
    }

    const netAmountInCents = amountInCents - (bonusesToSpend * 100);
    const earnedBonuses = Math.floor(
        (netAmountInCents * applicableTier.cashbackRate) / 10000,
    );
    const newTotalSpendInCents = spendInCents + netAmountInCents;
    if (!Number.isSafeInteger(newTotalSpendInCents) ||
        newTotalSpendInCents > 100_000_000_000) {
        throw new RangeError('Превышен допустимый размер накопленных расходов');
    }

    const newTotalSpend = newTotalSpendInCents / 100;
    return {
        applicableTier,
        nextTier: getTierForSpend(tiers, newTotalSpend),
        purchaseAmount: amountInCents / 100,
        netAmount: netAmountInCents / 100,
        bonusesSpent: bonusesToSpend,
        bonusesEarned: earnedBonuses,
        newTotalSpend
    };
}

module.exports = { calculatePurchase, getTierForSpend };
