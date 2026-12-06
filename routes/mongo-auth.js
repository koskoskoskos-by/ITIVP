'use strict';

const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const MongoUser = require('../models/mongo-user');
const { getJwtSecret } = require('../middleware/mongo-auth');

const router = express.Router();

router.post('/register', async (req, res, next) => {
    try {
        const { email, password } = req.body || {};
        if (typeof email !== 'string' || typeof password !== 'string' ||
            !email.trim() || !password) {
            return res.status(400).json({ error: 'Необходимо указать email и password' });
        }

        const normalizedEmail = email.trim().toLowerCase();
        if (normalizedEmail.length > 255 ||
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
            return res.status(400).json({ error: 'Укажите корректный email' });
        }
        if (password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) {
            return res.status(400).json({ error: 'Пароль должен содержать от 8 до 72 байт' });
        }

        const passwordHash = await bcrypt.hash(password, 10);
        const user = await MongoUser.create({ email: normalizedEmail, passwordHash });
        return res.status(201).json({
            id: user.id,
            email: user.email,
            role: user.role
        });
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({ error: 'Пользователь с таким email уже существует' });
        }
        return next(error);
    }
});

router.post('/login', async (req, res, next) => {
    try {
        const { email, password } = req.body || {};
        if (typeof email !== 'string' || typeof password !== 'string' || !password) {
            return res.status(400).json({ error: 'Необходимо указать email и password' });
        }

        const user = await MongoUser.findOne({
            email: email.trim().toLowerCase()
        }).select('+passwordHash');
        if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
            return res.status(401).json({ error: 'Неверный email или пароль' });
        }

        const token = jwt.sign(
            { id: user.id, email: user.email },
            getJwtSecret(),
            { expiresIn: '1h' }
        );
        return res.json({
            token,
            user: {
                id: user.id,
                email: user.email,
                role: user.role
            }
        });
    } catch (error) {
        return next(error);
    }
});

module.exports = router;
