'use strict';

const express = require('express');
const mongoose = require('mongoose');
const MongoCustomer = require('../models/mongo-customer');
const MongoLoyaltyTier = require('../models/mongo-loyalty-tier');
const { authenticate, isAdmin } = require('../middleware/mongo-auth');
const { calculatePurchase, getTierForSpend } = require('../utils/loyalty');
const { customerPhonesMatch, isValidCustomerPhone } = require('../utils/customer-phone');

const router = express.Router();
const MAX_BONUS_BALANCE = 1_000_000_000;

function validId(id) {
    return mongoose.isValidObjectId(id);
}

function validBonusAmount(amount) {
    return Number.isSafeInteger(amount) && amount > 0;
}

function validateCustomer(body) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
        return 'Ожидается JSON-объект клиента';
    }
    const { name, phone, cardNumber, bonusBalance = 0 } = body;
    if (body.accountEmail !== undefined && body.accountEmail !== '') {
        return 'Аккаунт к карте привязывает покупатель через проверку карты';
    }
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 80) {
        return 'Имя обязательно и должно содержать не более 80 символов';
    }
    if (typeof phone !== 'string' || phone.length > 30 ||
        !isValidCustomerPhone(phone)) {
        return 'Укажите белорусский номер телефона: +375 и 9 цифр номера';
    }
    if (typeof cardNumber !== 'string' || !/^\d{4}$/.test(cardNumber)) {
        return 'Номер карты должен состоять ровно из 4 цифр, например 0001';
    }
    if (!Number.isSafeInteger(bonusBalance) || bonusBalance < 0 ||
        bonusBalance > MAX_BONUS_BALANCE) {
        return `Баланс должен быть целым числом от 0 до ${MAX_BONUS_BALANCE}`;
    }
    return null;
}

function escapeRegex(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

router.get('/', authenticate, isAdmin, async (req, res, next) => {
    try {
        const { phone, cardNumber, search } = req.query;
        const filter = {};

        if (phone !== undefined) {
            if (typeof phone !== 'string' || phone.length > 30) {
                return res.status(400).json({ error: 'Некорректный фильтр phone' });
            }
            filter.phone = { $regex: escapeRegex(phone) };
        }
        if (cardNumber !== undefined) {
            if (typeof cardNumber !== 'string' || !/^\d{4}$/.test(cardNumber)) {
                return res.status(400).json({ error: 'Некорректный фильтр cardNumber' });
            }
            filter.cardNumber = cardNumber;
        }
        if (search !== undefined) {
            if (typeof search !== 'string' || search.trim().length > 100) {
                return res.status(400).json({ error: 'Поисковый запрос не должен превышать 100 символов' });
            }
            const term = escapeRegex(search.trim());
            if (term) {
                filter.$or = [
                    { name: { $regex: term, $options: 'i' } },
                    { phone: { $regex: term, $options: 'i' } },
                    { cardNumber: { $regex: term, $options: 'i' } },
                    { tier: { $regex: term, $options: 'i' } }
                ];
            }
        }

        const customers = await MongoCustomer.find(filter).sort({ createdAt: -1 }).limit(200);
        return res.json(customers);
    } catch (error) {
        return next(error);
    }
});

router.post('/claim', authenticate, async (req, res, next) => {
    if (req.user.role !== 'customer') {
        return res.status(403).json({ error: 'Привязать карту может только покупатель' });
    }

    const { cardNumber, phone } = req.body || {};
    if (typeof cardNumber !== 'string' || !/^\d{4}$/.test(cardNumber.trim())) {
        return res.status(400).json({ error: 'Номер карты должен состоять ровно из 4 цифр' });
    }
    if (typeof phone !== 'string' || phone.length > 30 || !isValidCustomerPhone(phone)) {
        return res.status(400).json({ error: 'Укажите белорусский номер телефона: +375 и 9 цифр номера' });
    }

    try {
        const customer = await MongoCustomer.findOne({ cardNumber: cardNumber.trim() })
            .select('_id userId phone');
        if (!customer || !customerPhonesMatch(customer.phone, phone)) {
            return res.status(404).json({ error: 'Карта не найдена или данные не совпадают' });
        }
        if (customer.userId) {
            return res.status(409).json({ error: 'Карта уже привязана к аккаунту' });
        }

        const linkedCustomer = await MongoCustomer.findOneAndUpdate(
            { _id: customer._id, userId: null },
            { $set: { userId: req.user.id } },
            { new: true, runValidators: true }
        );
        if (!linkedCustomer) {
            return res.status(409).json({ error: 'Карта уже привязана к аккаунту' });
        }
        return res.json(linkedCustomer);
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({ error: 'К вашему аккаунту уже привязана карта' });
        }
        return next(error);
    }
});

router.get('/:id', authenticate, async (req, res, next) => {
    if (!validId(req.params.id)) {
        return res.status(400).json({ error: 'Некорректный id клиента' });
    }
    try {
        const customer = await MongoCustomer.findById(req.params.id);
        if (!customer) {
            return res.status(404).json({ error: 'Клиент не найден' });
        }
        if (req.user.role !== 'admin' && String(customer.userId) !== req.user.id) {
            return res.status(403).json({ error: 'Нет доступа к этой карте лояльности' });
        }
        return res.json(customer);
    } catch (error) {
        return next(error);
    }
});

router.post('/', authenticate, isAdmin, async (req, res, next) => {
    const validationError = validateCustomer(req.body);
    if (validationError) {
        return res.status(400).json({ error: validationError });
    }

    try {
        const activeTiers = await MongoLoyaltyTier.find({ active: true }).lean();
        const customer = await MongoCustomer.create({
            name: req.body.name.trim(),
            phone: req.body.phone.trim(),
            cardNumber: req.body.cardNumber,
            bonusBalance: req.body.bonusBalance ?? 0,
            totalSpend: 0,
            tier: getTierForSpend(activeTiers, 0).name
        });
        return res.status(201).json(customer);
    } catch (error) {
        if (error.code === 11000) {
            if (error.keyPattern && error.keyPattern.userId) {
                return res.status(409).json({ error: 'Этот аккаунт уже привязан к другой карте' });
            }
            return res.status(409).json({ error: 'Карта с таким номером уже существует' });
        }
        return next(error);
    }
});

router.put('/:id', authenticate, isAdmin, async (req, res, next) => {
    if (!validId(req.params.id)) {
        return res.status(400).json({ error: 'Некорректный id клиента' });
    }
    const validationError = validateCustomer(req.body);
    if (validationError) {
        return res.status(400).json({ error: validationError });
    }

    try {
        const customer = await MongoCustomer.findByIdAndUpdate(
            req.params.id,
            {
                name: req.body.name.trim(),
                phone: req.body.phone.trim(),
                cardNumber: req.body.cardNumber,
                ...(req.body.bonusBalance === undefined ? {} : { bonusBalance: req.body.bonusBalance })
            },
            { new: true, runValidators: true }
        );
        if (!customer) {
            return res.status(404).json({ error: 'Клиент не найден' });
        }
        return res.json(customer);
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({ error: 'Карта с таким номером уже существует' });
        }
        return next(error);
    }
});

router.post('/:id/purchases', authenticate, isAdmin, async (req, res, next) => {
    const { amount, bonusesToSpend = 0, receiptId } = req.body || {};
    if (typeof receiptId !== 'string' || !receiptId.trim() || receiptId.trim().length > 80) {
        return res.status(400).json({ error: 'receiptId обязателен и должен содержать не более 80 символов' });
    }
    if (!Number.isFinite(amount) || amount <= 0 ||
        Math.abs(amount * 100 - Math.round(amount * 100)) > 1e-7 ||
        amount > 1_000_000_000) {
        return res.status(400).json({ error: 'Сумма покупки должна быть от 0.01 до 1 000 000 000 BYN с точностью до копеек' });
    }
    if (!Number.isSafeInteger(bonusesToSpend) || bonusesToSpend < 0) {
        return res.status(400).json({ error: 'bonusesToSpend должен быть неотрицательным целым числом' });
    }
    if (!validId(req.params.id)) {
        return res.status(400).json({ error: 'Некорректный id клиента' });
    }

    try {
        const tiers = await MongoLoyaltyTier.find({ active: true }).lean();
        let current = await MongoCustomer.findById(req.params.id);
        if (!current) return res.status(404).json({ error: 'Клиент не найден' });

        for (let attempt = 0; attempt < 5; attempt += 1) {
            if ((current.purchaseHistory || []).some((purchase) => purchase.receiptId === receiptId.trim())) {
                return res.status(409).json({ error: 'Покупка с таким receiptId уже зарегистрирована' });
            }

            const totalSpend = current.totalSpend || 0;
            const bonusBalance = current.bonusBalance || 0;
            let calculation;
            try {
                calculation = calculatePurchase({
                    tiers,
                    totalSpend,
                    purchaseAmount: amount,
                    bonusBalance,
                    bonusesToSpend
                });
            } catch (error) {
                if (error instanceof RangeError) {
                    return res.status(400).json({ error: error.message });
                }
                throw error;
            }

            const bonusDelta = calculation.bonusesEarned - calculation.bonusesSpent;
            if (bonusBalance + bonusDelta > MAX_BONUS_BALANCE) {
                return res.status(400).json({ error: 'Превышен максимальный бонусный баланс' });
            }
            const purchaseRecord = {
                receiptId: receiptId.trim(),
                amount: calculation.purchaseAmount,
                netAmount: calculation.netAmount,
                bonusesSpent: calculation.bonusesSpent,
                bonusesEarned: calculation.bonusesEarned,
                tier: calculation.applicableTier.name
            };
            const bonusTransactions = [];
            if (calculation.bonusesSpent > 0) {
                bonusTransactions.push({
                    kind: 'spend',
                    amount: calculation.bonusesSpent,
                    note: `Оплата по чеку ${receiptId.trim()}`
                });
            }
            if (calculation.bonusesEarned > 0) {
                bonusTransactions.push({
                    kind: 'add',
                    amount: calculation.bonusesEarned,
                    note: `Начисление за чек ${receiptId.trim()}`
                });
            }

            const spendFilter = current.totalSpend === undefined
                ? { $or: [{ totalSpend: 0 }, { totalSpend: { $exists: false } }] }
                : { totalSpend: current.totalSpend };
            const filter = {
                _id: current._id,
                bonusBalance,
                purchaseHistory: { $not: { $elemMatch: { receiptId: receiptId.trim() } } },
                ...spendFilter
            };
            const updated = await MongoCustomer.findOneAndUpdate(
                filter,
                {
                    $inc: {
                        bonusBalance: bonusDelta,
                        totalSpend: calculation.netAmount
                    },
                    $set: { tier: calculation.nextTier.name },
                    $push: {
                        purchaseHistory: purchaseRecord,
                        ...(bonusTransactions.length > 0
                            ? { bonusTransactions: { $each: bonusTransactions, $slice: -100 } }
                            : {})
                    }
                },
                { new: true, runValidators: true },
            );
            if (updated) {
                return res.status(201).json({
                    message: 'Покупка зарегистрирована',
                    purchase: updated.purchaseHistory[updated.purchaseHistory.length - 1],
                    applicableTier: calculation.applicableTier.name,
                    nextTier: calculation.nextTier.name,
                    customer: updated
                });
            }

            current = await MongoCustomer.findById(req.params.id);
            if (!current) return res.status(404).json({ error: 'Клиент не найден' });
        }

        return res.status(409).json({ error: 'Данные клиента часто меняются; повторите регистрацию покупки' });
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({ error: 'Покупка с таким receiptId уже зарегистрирована' });
        }
        return next(error);
    }
});

router.put('/:id/account', authenticate, isAdmin, async (req, res, next) => {
    if (!validId(req.params.id)) {
        return res.status(400).json({ error: 'Некорректный id клиента' });
    }
    const { userId } = req.body || {};
    if (userId !== null) {
        return res.status(403).json({
            error: 'Администратор не может привязать аккаунт; карту регистрирует покупатель'
        });
    }

    try {
        const customer = await MongoCustomer.findByIdAndUpdate(
            req.params.id,
            { $unset: { userId: 1 } },
            { new: true, runValidators: true }
        );
        if (!customer) {
            return res.status(404).json({ error: 'Клиент не найден' });
        }
        return res.json(customer);
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({ error: 'Пользователь уже привязан к другой карте' });
        }
        return next(error);
    }
});

router.post('/:id/bonuses/add', authenticate, isAdmin, async (req, res, next) => {
    const { amount, note = '' } = req.body || {};
    if (!validBonusAmount(amount) || typeof note !== 'string' || note.length > 200) {
        return res.status(400).json({
            error: 'amount должен быть положительным целым числом, note — строкой до 200 символов'
        });
    }
    if (!validId(req.params.id)) {
        return res.status(400).json({ error: 'Некорректный id клиента' });
    }

    try {
        const customer = await MongoCustomer.findOneAndUpdate(
            { _id: req.params.id, bonusBalance: { $lte: MAX_BONUS_BALANCE - amount } },
            {
                $inc: { bonusBalance: amount },
                $push: {
                    bonusTransactions: {
                        $each: [{ kind: 'add', amount, note: note.trim() }],
                        $slice: -100
                    }
                }
            },
            { new: true, runValidators: true }
        );
        if (!customer) {
            const exists = await MongoCustomer.exists({ _id: req.params.id });
            if (!exists) {
                return res.status(404).json({ error: 'Клиент не найден' });
            }
            return res.status(400).json({ error: 'Превышен максимальный бонусный баланс' });
        }
        return res.json({ message: 'Бонусы успешно начислены', customer });
    } catch (error) {
        return next(error);
    }
});

router.post('/:id/bonuses/spend', authenticate, isAdmin, async (req, res, next) => {
    const { amount, note = '' } = req.body || {};
    if (!validBonusAmount(amount) || typeof note !== 'string' || note.length > 200) {
        return res.status(400).json({
            error: 'amount должен быть положительным целым числом, note — строкой до 200 символов'
        });
    }
    if (!validId(req.params.id)) {
        return res.status(400).json({ error: 'Некорректный id клиента' });
    }

    try {
        const accessFilter = { _id: req.params.id };
        const customer = await MongoCustomer.findOneAndUpdate(
            { ...accessFilter, bonusBalance: { $gte: amount } },
            {
                $inc: { bonusBalance: -amount },
                $push: {
                    bonusTransactions: {
                        $each: [{ kind: 'spend', amount, note: note.trim() }],
                        $slice: -100
                    }
                }
            },
            { new: true, runValidators: true }
        );
        if (customer) {
            return res.json({ message: 'Бонусы успешно списаны', customer });
        }

        const existingCustomer = await MongoCustomer.findOne(accessFilter).select('_id');
        if (!existingCustomer) {
            return res.status(404).json({ error: 'Клиент не найден' });
        }
        return res.status(400).json({ error: 'Недостаточно бонусов на счете' });
    } catch (error) {
        return next(error);
    }
});

router.delete('/:id', authenticate, isAdmin, async (req, res, next) => {
    if (!validId(req.params.id)) {
        return res.status(400).json({ error: 'Некорректный id клиента' });
    }
    try {
        const customer = await MongoCustomer.findByIdAndDelete(req.params.id);
        if (!customer) {
            return res.status(404).json({ error: 'Клиент не найден' });
        }
        return res.json({ message: 'Клиент успешно удален', customer });
    } catch (error) {
        return next(error);
    }
});

module.exports = router;
