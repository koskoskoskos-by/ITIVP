'use strict';

const express = require('express');
const mongoose = require('mongoose');
const MongoCustomer = require('../models/mongo-customer');
const MongoLoyaltyTier = require('../models/mongo-loyalty-tier');
const { authenticate, isAdmin } = require('../middleware/mongo-auth');
const { getTierForSpend } = require('../utils/loyalty');

const router = express.Router();

function serializeTier(tier) {
    const data = tier.toObject ? tier.toObject() : tier;
    const { _id, __v, ...fields } = data;
    return { id: _id, ...fields };
}

function validateTier(body) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
        return 'Ожидается JSON-объект уровня';
    }
    if (typeof body.name !== 'string' || !body.name.trim() || body.name.trim().length > 40) {
        return 'Название уровня обязательно и должно содержать не более 40 символов';
    }
    if (!Number.isFinite(body.minSpend) || body.minSpend < 0 ||
        body.minSpend > 1_000_000_000 ||
        Math.abs(body.minSpend * 100 - Math.round(body.minSpend * 100)) > 1e-7) {
        return 'Порог расходов должен быть суммой от 0 до 1 000 000 000 BYN с точностью до копеек';
    }
    if (!Number.isFinite(body.cashbackRate) || body.cashbackRate < 0 || body.cashbackRate > 100) {
        return 'Ставка кешбэка должна быть от 0 до 100 процентов';
    }
    if (!Number.isFinite(body.maxRedemptionPercent) ||
        body.maxRedemptionPercent < 0 || body.maxRedemptionPercent > 100) {
        return 'Лимит списания должен быть от 0 до 100 процентов';
    }
    if (!Number.isSafeInteger(body.pointsExpireDays) ||
        body.pointsExpireDays < 0 || body.pointsExpireDays > 36500) {
        return 'Срок действия должен быть целым числом от 0 до 36500 дней';
    }
    if (typeof body.active !== 'boolean') {
        return 'Поле active должно быть логическим значением';
    }
    return null;
}

function validateRuleSet(tiers) {
    if (!tiers.some((tier) => tier.active && tier.minSpend === 0)) {
        return 'Нужен хотя бы один активный уровень с порогом 0 BYN';
    }
    const names = new Set();
    const thresholds = new Set();
    for (const tier of tiers) {
        const normalizedName = tier.name.trim().toLocaleLowerCase('ru');
        if (names.has(normalizedName)) {
            return 'Названия уровней должны быть уникальными';
        }
        names.add(normalizedName);
        if (thresholds.has(tier.minSpend)) {
            return 'Пороги расходов уровней должны быть уникальными';
        }
        thresholds.add(tier.minSpend);
    }
    return null;
}

async function refreshCustomerTierAssignments(tiers) {
    const customers = await MongoCustomer.find().select('_id totalSpend').lean();
    if (customers.length === 0) return;
    await MongoCustomer.bulkWrite(customers.map((customer) => ({
        updateOne: {
            filter: { _id: customer._id },
            update: {
                $set: {
                    tier: getTierForSpend(tiers, customer.totalSpend || 0).name
                }
            }
        }
    })));
}

router.get('/', async (req, res, next) => {
    try {
        const tiers = await MongoLoyaltyTier.find().sort({ minSpend: 1, _id: 1 });
        return res.json(tiers.map(serializeTier));
    } catch (error) {
        return next(error);
    }
});

router.post('/', authenticate, isAdmin, async (req, res, next) => {
    const validationError = validateTier(req.body);
    if (validationError) return res.status(400).json({ error: validationError });

    if (req.body.id !== undefined && typeof req.body.id !== 'string') {
        return res.status(400).json({ error: 'id уровня должен быть строкой' });
    }
    const id = typeof req.body.id === 'string' ? req.body.id : new mongoose.Types.ObjectId().toString();
    if (!/^[a-z0-9-]{1,60}$/.test(id)) {
        return res.status(400).json({ error: 'id уровня должен содержать латинские буквы, цифры и дефис' });
    }

    try {
        const currentTiers = await MongoLoyaltyTier.find().lean();
        const candidate = {
            _id: id,
            ...req.body,
            name: req.body.name.trim()
        };
        const ruleSetError = validateRuleSet([...currentTiers, candidate]);
        if (ruleSetError) return res.status(400).json({ error: ruleSetError });

        const tier = await MongoLoyaltyTier.create(candidate);
        const updatedTiers = await MongoLoyaltyTier.find({ active: true }).lean();
        await refreshCustomerTierAssignments(updatedTiers);
        return res.status(201).json(serializeTier(tier));
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({ error: 'id, название или порог такого уровня уже используются' });
        }
        return next(error);
    }
});

router.put('/:id', authenticate, isAdmin, async (req, res, next) => {
    if (!/^[a-z0-9-]{1,60}$/.test(req.params.id)) {
        return res.status(400).json({ error: 'Некорректный id уровня' });
    }
    const validationError = validateTier(req.body);
    if (validationError) return res.status(400).json({ error: validationError });

    try {
        const existing = await MongoLoyaltyTier.findById(req.params.id);
        if (!existing) return res.status(404).json({ error: 'Уровень не найден' });

        const currentTiers = await MongoLoyaltyTier.find().lean();
        const candidate = {
            ...existing.toObject(),
            ...req.body,
            name: req.body.name.trim()
        };
        const ruleSetError = validateRuleSet(
            currentTiers.map((tier) => tier._id === req.params.id ? candidate : tier),
        );
        if (ruleSetError) return res.status(400).json({ error: ruleSetError });

        const tier = await MongoLoyaltyTier.findByIdAndUpdate(
            req.params.id,
            { ...req.body, name: req.body.name.trim() },
            { new: true, runValidators: true },
        );
        if (!tier) return res.status(404).json({ error: 'Уровень не найден' });
        const updatedTiers = await MongoLoyaltyTier.find({ active: true }).lean();
        await refreshCustomerTierAssignments(updatedTiers);
        return res.json(serializeTier(tier));
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({ error: 'Название или порог такого уровня уже используются' });
        }
        return next(error);
    }
});

router.delete('/:id', authenticate, isAdmin, async (req, res, next) => {
    if (!/^[a-z0-9-]{1,60}$/.test(req.params.id)) {
        return res.status(400).json({ error: 'Некорректный id уровня' });
    }
    try {
        const tier = await MongoLoyaltyTier.findById(req.params.id);
        if (!tier) return res.status(404).json({ error: 'Уровень не найден' });

        const currentTiers = await MongoLoyaltyTier.find().lean();
        const ruleSetError = validateRuleSet(
            currentTiers.filter((item) => item._id !== req.params.id),
        );
        if (ruleSetError) return res.status(400).json({ error: ruleSetError });

        const inUse = await MongoCustomer.exists({ tier: tier.name });
        if (inUse) {
            return res.status(409).json({ error: 'Нельзя удалить уровень, назначенный клиентам' });
        }
        await tier.deleteOne();
        const updatedTiers = await MongoLoyaltyTier.find({ active: true }).lean();
        await refreshCustomerTierAssignments(updatedTiers);
        return res.json({ message: 'Уровень удалён' });
    } catch (error) {
        return next(error);
    }
});

module.exports = router;
