'use strict';

const mongoose = require('mongoose');

const chatMessageSchema = new mongoose.Schema({
    senderId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'MongoUser',
        required: true
    },
    recipientId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'MongoUser',
        required: true
    },
    content: {
        type: String,
        required: true,
        trim: true,
        maxlength: 2000
    }
}, {
    timestamps: { createdAt: true, updatedAt: false },
    collection: 'chat_messages'
});

chatMessageSchema.index({ senderId: 1, recipientId: 1, createdAt: 1 });
chatMessageSchema.index({ recipientId: 1, senderId: 1, createdAt: 1 });

module.exports = mongoose.models.ChatMessage ||
    mongoose.model('ChatMessage', chatMessageSchema);
