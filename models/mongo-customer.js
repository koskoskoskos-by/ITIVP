'use strict';

const mongoose = require('mongoose');

const bonusTransactionSchema = new mongoose.Schema({
    kind: {
        type: String,
        enum: ['add', 'spend'],
        required: true
    },
    amount: {
        type: Number,
        required: true,
        min: 1,
        validate: Number.isSafeInteger
    },
    note: {
        type: String,
        trim: true,
        maxlength: 200,
        default: ''
    },
    createdAt: {
        type: Date,
        default: Date.now
    }
}, { _id: true });

const purchaseSchema = new mongoose.Schema({
    receiptId: {
        type: String,
        required: true,
        trim: true,
        minlength: 1,
        maxlength: 80
    },
    amount: {
        type: Number,
        required: true,
        min: 0.01,
        max: 1_000_000_000
    },
    netAmount: {
        type: Number,
        required: true,
        min: 0,
        max: 1_000_000_000
    },
    bonusesSpent: {
        type: Number,
        required: true,
        min: 0,
        validate: Number.isSafeInteger
    },
    bonusesEarned: {
        type: Number,
        required: true,
        min: 0,
        validate: Number.isSafeInteger
    },
    tier: {
        type: String,
        required: true
    },
    createdAt: {
        type: Date,
        default: Date.now
    }
}, { _id: true });

const mongoCustomerSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        trim: true,
        minlength: 1,
        maxlength: 80
    },
    phone: {
        type: String,
        required: true,
        trim: true,
        maxlength: 30,
        validate: {
            validator(value) {
                return /^\+375\d{9}$/.test(value.replace(/[ ()-]/g, ''));
            },
            message: 'Укажите номер телефона Беларуси: +375 и 9 цифр номера'
        }
    },
    cardNumber: {
        type: String,
        required: true,
        match: /^\d{4}$/,
        unique: true
    },
    bonusBalance: {
        type: Number,
        default: 0,
        min: 0,
        max: 1_000_000_000,
        validate: Number.isSafeInteger
    },
    totalSpend: {
        type: Number,
        default: 0,
        min: 0,
        max: 1_000_000_000,
        validate: {
            validator(value) {
                return Number.isFinite(value) &&
                    Math.abs(value * 100 - Math.round(value * 100)) < 1e-7;
            },
            message: 'Накопленные расходы должны быть суммой в BYN с точностью до копеек'
        }
    },
    tier: {
        type: String,
        trim: true,
        maxlength: 40,
        default: 'Bronze',
        required: true
    },
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'MongoUser'
    },
    bonusTransactions: {
        type: [bonusTransactionSchema],
        default: []
    },
    purchaseHistory: {
        type: [purchaseSchema],
        default: []
    }
}, {
    timestamps: true,
    collection: 'customers'
});

mongoCustomerSchema.index(
    { userId: 1 },
    { unique: true, partialFilterExpression: { userId: { $type: 'objectId' } } }
);
mongoCustomerSchema.index(
    { 'purchaseHistory.receiptId': 1 },
    { unique: true, sparse: true },
);

module.exports = mongoose.models.MongoCustomer ||
    mongoose.model('MongoCustomer', mongoCustomerSchema);
