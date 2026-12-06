'use strict';

const mongoose = require('mongoose');

const mongoLoyaltyTierSchema = new mongoose.Schema({
    _id: {
        type: String,
        required: true,
        match: /^[a-z0-9-]{1,60}$/
    },
    name: {
        type: String,
        required: true,
        trim: true,
        minlength: 1,
        maxlength: 40
    },
    minSpend: {
        type: Number,
        required: true,
        min: 0,
        max: 1_000_000_000
    },
    cashbackRate: {
        type: Number,
        required: true,
        min: 0,
        max: 100
    },
    maxRedemptionPercent: {
        type: Number,
        required: true,
        min: 0,
        max: 100
    },
    pointsExpireDays: {
        type: Number,
        required: true,
        min: 0,
        max: 36500,
        validate: Number.isSafeInteger
    },
    active: {
        type: Boolean,
        default: true,
        required: true
    }
}, {
    timestamps: true,
    collection: 'loyalty_tiers'
});

mongoLoyaltyTierSchema.index({ minSpend: 1 }, { unique: true });
mongoLoyaltyTierSchema.index(
    { name: 1 },
    { unique: true, collation: { locale: 'en', strength: 2 } },
);

module.exports = mongoose.models.MongoLoyaltyTier ||
    mongoose.model('MongoLoyaltyTier', mongoLoyaltyTierSchema);
