'use strict';

const mongoose = require('mongoose');

const mongoUserSchema = new mongoose.Schema({
    email: {
        type: String,
        required: true,
        trim: true,
        lowercase: true,
        maxlength: 255,
        match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
        unique: true
    },
    passwordHash: {
        type: String,
        required: true,
        select: false
    },
    role: {
        type: String,
        enum: ['customer', 'admin'],
        default: 'customer',
        required: true
    }
}, {
    timestamps: true,
    collection: 'users'
});

module.exports = mongoose.models.MongoUser || mongoose.model('MongoUser', mongoUserSchema);
