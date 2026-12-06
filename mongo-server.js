'use strict';

require('dotenv').config();

const http = require('http');
const express = require('express');
const mongoose = require('mongoose');
const { createChatServer } = require('./realtime/chat');
const mongoAuthRoutes = require('./routes/mongo-auth');
const mongoCustomerRoutes = require('./routes/mongo-customers');
const mongoTierRoutes = require('./routes/mongo-tiers');
const MongoUser = require('./models/mongo-user');
const MongoCustomer = require('./models/mongo-customer');
const MongoLoyaltyTier = require('./models/mongo-loyalty-tier');
const defaultLoyaltyTiers = require('./config/default-loyalty-tiers');
const { authenticate } = require('./middleware/mongo-auth');
const { getTierForSpend } = require('./utils/loyalty');

const app = express();
const port = Number(process.env.MONGO_PORT) || 3001;

app.use(express.json({ limit: '16kb' }));
app.use(express.urlencoded({ extended: false, limit: '16kb', parameterLimit: 20 }));
app.use('/auth', (req, res, next) => {
    res.set('Access-Control-Allow-Origin', process.env.CLIENT_ORIGIN || '*');
    res.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    if (req.method === 'OPTIONS') {
        return res.sendStatus(204);
    }
    return next();
});
app.use('/auth', mongoAuthRoutes);
app.use('/customers', mongoCustomerRoutes);
app.use('/tiers', mongoTierRoutes);
app.get('/profile', authenticate, async (req, res, next) => {
    try {
        const user = await MongoUser.findById(req.user.id).select('email role createdAt');
        if (!user) {
            return res.status(404).json({ error: 'Пользователь не найден' });
        }
        const loyaltyAccount = await MongoCustomer.findOne({ userId: user._id })
            .select('name phone cardNumber bonusBalance totalSpend tier bonusTransactions purchaseHistory');
        return res.json({ ...user.toObject(), loyaltyAccount });
    } catch (error) {
        return next(error);
    }
});
app.get('/health', (req, res) => {
    return res.json({ status: 'ok', database: mongoose.connection.readyState === 1 });
});

app.use((req, res) => {
    return res.status(404).json({ error: 'Маршрут не найден' });
});

app.use((error, req, res, next) => {
    if (res.headersSent) {
        return next(error);
    }

    if (error.name === 'ValidationError' || error.name === 'CastError' ||
        error.type === 'entity.parse.failed') {
        return res.status(400).json({ error: 'Некорректные данные запроса' });
    }
    if (error.code === 11000) {
        return res.status(409).json({ error: 'Значение должно быть уникальным' });
    }

    console.error('MongoDB API error:', error);
    const status = Number.isInteger(error.status) && error.status >= 400 && error.status <= 599
        ? error.status
        : 500;
    return res.status(status).json({
        error: status >= 500 ? 'Внутренняя ошибка сервера' : 'Некорректный запрос'
    });
});

async function start() {
    if (!process.env.MONGO_URI) {
        throw new Error('MONGO_URI is not configured. See .env.example.');
    }
    await mongoose.connect(process.env.MONGO_URI);
    await Promise.all([MongoCustomer.init(), MongoLoyaltyTier.init()]);
    await MongoLoyaltyTier.bulkWrite(defaultLoyaltyTiers.map((tier) => ({
        updateOne: {
            filter: { _id: tier._id },
            update: { $setOnInsert: tier },
            upsert: true
        }
    })));
    const activeTiers = await MongoLoyaltyTier.find({ active: true }).lean();
    const initialTier = getTierForSpend(activeTiers, 0).name;
    await MongoCustomer.updateMany(
        { totalSpend: { $exists: false } },
        { $set: { totalSpend: 0, tier: initialTier } },
    );
    await MongoCustomer.updateMany(
        { bonusBalance: { $exists: false } },
        { $set: { bonusBalance: 0 } },
    );
    const server = http.createServer(app);
    createChatServer(server);
    server.listen(port, () => {
        console.log(`MongoDB API and Socket.IO connected and listening on port ${port}`);
    });
}

start().catch((error) => {
    console.error('Could not start MongoDB API:', error);
    process.exitCode = 1;
});
