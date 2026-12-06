'use strict';

const express = require('express');
const { Op } = require('sequelize');
const { Customer } = require('../models');
const {
    CUSTOMER_TIERS,
    MAX_BONUS_BALANCE,
    isValidBelarusPhone,
    isValidBonusBalance,
    isValidCardNumber
} = require('../utils/customer-validation');

const router = express.Router();

function demoAuthorization(req, res, next) {
    const isAuthorized = req.query.auth === '1';
    req.user = req.query.auth === '1'
        ? { name: 'Авторизованный пользователь', isAuthorized }
        : { name: 'Гость', isAuthorized };
    next();
}

function renderAdd(res, user, values, error, status = 200) {
    return res.status(status).render('add', {
        title: 'Добавить клиента',
        user,
        tiers: CUSTOMER_TIERS,
        values,
        error
    });
}

router.get('/', demoAuthorization, async (req, res, next) => {
    try {
        const customers = await Customer.findAll({
            attributes: ['id', 'name', 'phone', 'cardNumber', 'bonusBalance', 'tier', 'createdAt'],
            order: [['id', 'ASC']]
        });

        return res.render('index', {
            title: 'Клиенты программы лояльности',
            user: req.user,
            customers
        });
    } catch (error) {
        return next(error);
    }
});

router.get('/item/:id', demoAuthorization, async (req, res, next) => {
    if (!/^[1-9]\d*$/.test(req.params.id)) {
        return res.status(404).render('404', {
            title: 'Клиент не найден',
            user: req.user
        });
    }

    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id)) {
        return res.status(404).render('404', {
            title: 'Клиент не найден',
            user: req.user
        });
    }

    try {
        const customer = await Customer.findByPk(id, {
            attributes: ['id', 'name', 'phone', 'cardNumber', 'bonusBalance', 'tier', 'createdAt']
        });

        if (!customer) {
            return res.status(404).render('404', {
                title: 'Клиент не найден',
                user: req.user
            });
        }

        return res.render('item', {
            title: `Карта ${customer.cardNumber}`,
            user: req.user,
            customer
        });
    } catch (error) {
        return next(error);
    }
});

router.get('/add', demoAuthorization, (req, res) => {
    renderAdd(res, req.user, { name: '', phone: '', cardNumber: '', bonusBalance: '0', tier: 'Standard' }, null);
});

router.post('/add', demoAuthorization, async (req, res, next) => {
    if (!req.user.isAuthorized) {
        return renderAdd(res, req.user, {
            name: '',
            phone: '',
            cardNumber: '',
            bonusBalance: '0',
            tier: 'Standard'
        }, 'Нет прав.', 403);
    }

    const body = req.body;
    const values = {
        name: typeof body?.name === 'string' ? body.name.trim() : '',
        phone: typeof body?.phone === 'string' ? body.phone.trim() : '',
        cardNumber: typeof body?.cardNumber === 'string' ? body.cardNumber.trim() : '',
        bonusBalance: typeof body?.bonusBalance === 'string' ? body.bonusBalance.trim() : '',
        tier: typeof body?.tier === 'string' ? body.tier.trim() : ''
    };

    if (!values.name || !values.phone || !values.cardNumber || !values.bonusBalance || !values.tier) {
        return renderAdd(res, req.user, values, 'Заполните все поля формы.', 400);
    }

    if (values.name.length > 80 || /[\u0000-\u001f\u007f]/.test(values.name)) {
        return renderAdd(res, req.user, values, 'Имя должно содержать не более 80 символов.', 400);
    }
    if (!isValidBelarusPhone(values.phone)) {
        return renderAdd(res, req.user, values, 'Укажите номер телефона Беларуси в формате +375 XX XXX-XX-XX (9 цифр после кода страны).', 400);
    }
    if (!isValidCardNumber(values.cardNumber)) {
        return renderAdd(res, req.user, values, 'Номер карты должен состоять ровно из 4 цифр, например 0001.', 400);
    }
    const bonusBalance = Number(values.bonusBalance);
    if (
        values.bonusBalance.length > 10 ||
        !/^\d+$/.test(values.bonusBalance) ||
        !isValidBonusBalance(bonusBalance)
    ) {
        return renderAdd(res, req.user, values, `Баланс не может превышать ${MAX_BONUS_BALANCE}.`, 400);
    }
    if (!CUSTOMER_TIERS.includes(values.tier)) {
        return renderAdd(res, req.user, values, 'Выберите допустимый уровень программы лояльности.', 400);
    }
    try {
        const existingCustomer = await Customer.findOne({
            where: {
                cardNumber: {
                    [Op.iLike]: values.cardNumber
                }
            },
            attributes: ['id']
        });

        if (existingCustomer) {
            return renderAdd(res, req.user, values, 'Карта с таким номером уже существует.', 409);
        }

        await Customer.create({
            name: values.name,
            phone: values.phone,
            cardNumber: values.cardNumber,
            bonusBalance,
            tier: values.tier
        });

        return res.redirect(303, '/?auth=1');
    } catch (error) {
        if (error.name === 'SequelizeUniqueConstraintError') {
            return renderAdd(res, req.user, values, 'Карта с таким номером уже существует.', 409);
        }
        return next(error);
    }
});

module.exports = router;
