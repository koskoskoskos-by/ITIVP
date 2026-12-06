'use strict';

const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const ChatMessage = require('../models/chat-message');
const MongoUser = require('../models/mongo-user');
const { getJwtSecret } = require('../middleware/mongo-auth');

const MAX_MESSAGE_LENGTH = 2000;

function serializeMessage(message) {
    return {
        id: String(message._id),
        senderId: String(message.senderId),
        recipientId: String(message.recipientId),
        content: message.content,
        createdAt: message.createdAt
    };
}

function acknowledge(callback, result) {
    if (typeof callback === 'function') callback(result);
}

function getChatContactRole(role) {
    return role === 'admin' ? 'customer' : 'admin';
}

function buildChatContactsFilter(userId, role) {
    return { _id: { $ne: userId }, role: getChatContactRole(role) };
}

function createChatServer(httpServer) {
    const io = new Server(httpServer, {
        cors: { origin: process.env.CLIENT_ORIGIN || '*' },
        maxHttpBufferSize: 16 * 1024
    });
    const onlineUsers = new Set();

    io.use(async (socket, next) => {
        try {
            const token = socket.handshake.auth?.token;
            if (typeof token !== 'string') {
                return next(new Error('Требуется токен авторизации'));
            }

            const decoded = jwt.verify(token, getJwtSecret(), { algorithms: ['HS256'] });
            if (!decoded || typeof decoded !== 'object' ||
                typeof decoded.id !== 'string' || !mongoose.isValidObjectId(decoded.id)) {
                return next(new Error('Недействительный токен'));
            }

            const user = await MongoUser.findById(decoded.id).select('email role');
            if (!user) return next(new Error('Пользователь не найден'));

            socket.data.user = { id: user.id, email: user.email, role: user.role };
            return next();
        } catch (error) {
            if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
                return next(new Error('Недействительный или просроченный токен'));
            }
            return next(error);
        }
    });

    io.on('connection', (socket) => {
        const { id: userId, role: userRole } = socket.data.user;
        socket.join(userId);
        onlineUsers.add(userId);
        io.emit('presence:update', Array.from(onlineUsers));

        socket.on('chat:users', async (callback) => {
            try {
                const users = await MongoUser.find(buildChatContactsFilter(userId, userRole))
                    .select('email')
                    .sort({ email: 1 })
                    .limit(200)
                    .lean();
                acknowledge(callback, {
                    userId,
                    users: users.map((user) => ({
                        id: String(user._id),
                        email: user.email
                    })),
                    onlineUsers: Array.from(onlineUsers)
                });
            } catch (error) {
                console.error('Не удалось загрузить список пользователей чата:', error);
                acknowledge(callback, { error: 'Не удалось загрузить список пользователей' });
            }
        });

        socket.on('chat:history', async (recipientId, callback) => {
            if (typeof recipientId !== 'string' || !mongoose.isValidObjectId(recipientId) ||
                recipientId === userId) {
                return acknowledge(callback, { error: 'Некорректный собеседник' });
            }

            try {
                const recipient = await MongoUser.exists({
                    _id: recipientId,
                    role: getChatContactRole(userRole)
                });
                if (!recipient) {
                    return acknowledge(callback, { error: 'Собеседник не найден или недоступен' });
                }

                const history = await ChatMessage.find({
                    $or: [
                        { senderId: userId, recipientId },
                        { senderId: recipientId, recipientId: userId }
                    ]
                }).sort({ createdAt: -1 }).limit(100).lean();

                return acknowledge(callback, {
                    messages: history.reverse().map(serializeMessage)
                });
            } catch (error) {
                console.error('Не удалось загрузить историю чата:', error);
                return acknowledge(callback, { error: 'Не удалось загрузить историю сообщений' });
            }
        });

        socket.on('private:send', async (payload, callback) => {
            const recipientId = payload?.recipientId;
            const content = typeof payload?.content === 'string' ? payload.content.trim() : '';

            if (typeof recipientId !== 'string' || !mongoose.isValidObjectId(recipientId) ||
                recipientId === userId) {
                return acknowledge(callback, { error: 'Некорректный получатель сообщения' });
            }
            if (!content || content.length > MAX_MESSAGE_LENGTH) {
                return acknowledge(callback, {
                    error: `Сообщение должно содержать от 1 до ${MAX_MESSAGE_LENGTH} символов`
                });
            }

            try {
                const recipientExists = await MongoUser.exists({
                    _id: recipientId,
                    role: getChatContactRole(userRole)
                });
                if (!recipientExists) {
                    return acknowledge(callback, { error: 'Получатель не найден или недоступен' });
                }

                const savedMessage = await ChatMessage.create({
                    senderId: userId,
                    recipientId,
                    content
                });
                const message = serializeMessage(savedMessage);
                io.to(userId).to(recipientId).emit('private:message', message);
                return acknowledge(callback, { ok: true, message });
            } catch (error) {
                console.error('Не удалось отправить личное сообщение:', error);
                return acknowledge(callback, { error: 'Не удалось отправить сообщение' });
            }
        });

        socket.on('disconnect', () => {
            void io.in(userId).fetchSockets().then((remainingSockets) => {
                if (remainingSockets.length === 0) onlineUsers.delete(userId);
                io.emit('presence:update', Array.from(onlineUsers));
            }).catch((error) => {
                console.error('Не удалось обновить состояние пользователей чата:', error);
            });
        });
    });

    return io;
}

module.exports = { buildChatContactsFilter, createChatServer, getChatContactRole };
