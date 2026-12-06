require('dotenv').config();
const express = require('express');
const path = require('path');
const { Op } = require('sequelize');
const { Customer, User } = require('./models');
const authRoutes = require('./routes/auth');
const { authenticate, isAdmin } = require('./middleware/auth');
const loyaltyPages = require('./routes/loyalty-pages');
const {
    CUSTOMER_TIERS,
    MAX_BONUS_BALANCE,
    isValidBelarusPhone,
    isValidBonusBalance,
    isValidCardNumber
} = require('./utils/customer-validation');
const { createRequestLogger } = require('./middleware/request-logger');
const app = express();

function validateCustomerData(body, requireBonusBalance) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
        return { error: 'Передайте данные клиента в виде объекта.' };
    }

    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
    const cardNumber = typeof body.cardNumber === 'string' ? body.cardNumber.trim() : '';
    const tier = body.tier === undefined || body.tier === ''
        ? 'Standard'
        : typeof body.tier === 'string' ? body.tier.trim() : '';
    const bonusBalance = body.bonusBalance === undefined && !requireBonusBalance
        ? 0
        : body.bonusBalance;

    if (!name || name.length > 80 || /[\u0000-\u001f\u007f]/.test(name)) {
        return { error: 'Имя обязательно и должно содержать не более 80 символов.' };
    }
    if (!isValidBelarusPhone(phone)) {
        return { error: 'Укажите белорусский номер телефона: +375 и 9 цифр.' };
    }
    if (!isValidCardNumber(cardNumber)) {
        return { error: 'Номер карты должен состоять ровно из 4 цифр, например 0001.' };
    }
    if (!isValidBonusBalance(bonusBalance)) {
        return { error: `Бонусный баланс должен быть целым числом от 0 до ${MAX_BONUS_BALANCE}.` };
    }
    if (!CUSTOMER_TIERS.includes(tier)) {
        return { error: 'Выберите допустимый уровень программы лояльности.' };
    }

    return {
        data: { name, phone, cardNumber, bonusBalance, tier }
    };
}

app.use(createRequestLogger({ logDirectory: path.join(__dirname, 'logs') }));

app.use(express.json({ limit: '16kb' }));
app.use(express.urlencoded({ extended: false, limit: '16kb', parameterLimit: 20 }));
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use('/auth', authRoutes);

app.get('/profile', authenticate, async (req, res, next) => {
    try {
        const user = await User.findByPk(req.user.id, {
            attributes: ['id', 'email', 'role', 'createdAt'],
            include: [{
                model: Customer,
                as: 'loyaltyAccount',
                attributes: ['id', 'name', 'phone', 'cardNumber', 'bonusBalance', 'tier']
            }]
        });
        if (!user) return res.status(404).json({ error: 'Пользователь не найден' });
        res.json(user);
    } catch (error) {
        next(error);
    }
});

app.use('/customers', authenticate);

app.get('/customers', isAdmin, async (req, res, next) => {
    try {
        const { phone, cardNumber, search } = req.query;
        const whereClause = {};

        if (search !== undefined) {
            if (typeof search !== 'string' || search.trim().length > 100) {
                return res.status(400).json({ error: 'Поисковый запрос должен содержать не более 100 символов' });
            }

            const searchTerm = search.trim();
            if (searchTerm) {
                whereClause[Op.or] = [
                    { name: { [Op.iLike]: `%${searchTerm}%` } },
                    { phone: { [Op.iLike]: `%${searchTerm}%` } },
                    { cardNumber: { [Op.iLike]: `%${searchTerm}%` } },
                    { tier: { [Op.iLike]: `%${searchTerm}%` } }
                ];
            }
        }
        
        if (phone) {
            whereClause.phone = { [Op.substring]: phone }; 
        }
        if (cardNumber) {
            whereClause.cardNumber = cardNumber;
        }
        
        const result = await Customer.findAll({ where: whereClause });
        res.json(result);
    } catch (error) {
        next(error);
    }
});

app.get('/customers/:id', async (req, res, next) => {
    try {
        const customer = await Customer.findByPk(req.params.id);
        if (!customer) return res.status(404).json({ error: 'Клиент не найден' });
        if (req.user.role !== 'admin' && customer.userId !== req.user.id) {
            return res.status(403).json({ error: 'Нет доступа к этой карте лояльности' });
        }
        
        res.json(customer);
    } catch (error) {
        next(error);
    }
});

app.post('/customers', isAdmin, async (req, res, next) => {
    try {
        const validation = validateCustomerData(req.body, false);
        if (validation.error) {
            return res.status(400).json({ error: validation.error });
        }
        const newCustomer = await Customer.create(validation.data);
        res.status(201).json(newCustomer);
    } catch (error) {
        if (error.name === 'SequelizeUniqueConstraintError') {
            return res.status(409).json({ error: 'Карта с таким номером уже существует' });
        }
        next(error);
    }
});

app.put('/customers/:id', isAdmin, async (req, res, next) => {
    try {
        const validation = validateCustomerData(req.body, true);
        if (validation.error) {
            return res.status(400).json({ error: validation.error });
        }
        const customer = await Customer.findByPk(req.params.id);
        if (!customer) return res.status(404).json({ error: 'Клиент не найден' });
        await customer.update(validation.data);
        res.json(customer);
    } catch (error) {
        if (error.name === 'SequelizeUniqueConstraintError') {
            return res.status(409).json({ error: 'Карта с таким номером уже существует' });
        }
        next(error);
    }
});

app.put('/customers/:id/account', isAdmin, async (req, res, next) => {
    try {
        const { userId } = req.body || {};
        if (userId !== null && (!Number.isInteger(userId) || userId < 1)) {
            return res.status(400).json({ error: 'userId должен быть положительным целым числом или null' });
        }

        const customer = await Customer.findByPk(req.params.id);
        if (!customer) return res.status(404).json({ error: 'Клиент не найден' });

        if (userId !== null && !(await User.findByPk(userId))) {
            return res.status(404).json({ error: 'Пользователь не найден' });
        }

        await customer.update({ userId });
        return res.json(customer);
    } catch (error) {
        if (error.name === 'SequelizeUniqueConstraintError') {
            return res.status(409).json({ error: 'Пользователь уже привязан к другой карте лояльности' });
        }
        return next(error);
    }
});

app.post('/customers/:id/bonuses/add', isAdmin, async (req, res, next) => {
    try {
        const amount = req.body && !Array.isArray(req.body) ? req.body.amount : undefined;
        if (!Number.isSafeInteger(amount) || amount <= 0 || amount > MAX_BONUS_BALANCE) {
            return res.status(400).json({ error: `Сумма начисления должна быть целым числом от 1 до ${MAX_BONUS_BALANCE}` });
        }
        
        const customer = await Customer.findByPk(req.params.id);
        if (!customer) return res.status(404).json({ error: 'Клиент не найден' });
        if (!isValidBonusBalance(customer.bonusBalance + amount)) {
            return res.status(400).json({ error: `Баланс не может превышать ${MAX_BONUS_BALANCE}` });
        }
        
        customer.bonusBalance += amount;
        await customer.save();
        
        res.json({ message: 'Бонусы успешно начислены', customer });
    } catch (error) {
        next(error);
    }
});

app.post('/customers/:id/bonuses/spend', async (req, res, next) => {
    try {
        const amount = req.body && !Array.isArray(req.body) ? req.body.amount : undefined;
        if (!Number.isSafeInteger(amount) || amount <= 0 || amount > MAX_BONUS_BALANCE) {
            return res.status(400).json({ error: `Сумма списания должна быть целым числом от 1 до ${MAX_BONUS_BALANCE}` });
        }
        
        const customer = await Customer.findByPk(req.params.id);
        if (!customer) return res.status(404).json({ error: 'Клиент не найден' });
        if (req.user.role !== 'admin' && customer.userId !== req.user.id) {
            return res.status(403).json({ error: 'Нет доступа к этой карте лояльности' });
        }
        
        if (customer.bonusBalance < amount) {
            return res.status(400).json({ error: 'Недостаточно бонусов на счете' });
        }
        
        customer.bonusBalance -= amount;
        await customer.save();
        
        res.json({ message: 'Бонусы успешно списаны', customer });
    } catch (error) {
        next(error);
    }
});

app.delete('/customers/:id', isAdmin, async (req, res, next) => {
    try {
        const customer = await Customer.findByPk(req.params.id);
        if (!customer) return res.status(404).json({ error: 'Клиент не найден' });
        
        await customer.destroy();
        
        res.json({ message: 'Клиент успешно удален', customer });
    } catch (error) {
        next(error);
    }
});

app.use('/', loyaltyPages);

app.use(express.static(path.join(__dirname, 'public')));
app.use(express.static(path.resolve(__dirname, '../my-app/dist')));

app.use((req, res) => {
    const isApiRequest = /^\/(auth|customers|profile)(\/|$)/.test(req.path) ||
        req.accepts(['html', 'json']) === 'json';

    if (isApiRequest) {
        return res.status(404).json({ error: 'Маршрут не найден' });
    }

    return res.status(404).render('404', {
        title: 'Страница не найдена',
        user: req.user || { name: 'Гость' }
    });
});

app.use((err, req, res, next) => {
    if (res.headersSent) {
        return next(err);
    }

    console.error(err.stack || err);

    const status = Number.isInteger(err.status) && err.status >= 400 && err.status <= 599
        ? err.status
        : 500;
    const isApiRequest = /^\/(auth|customers|profile)(\/|$)/.test(req.path) ||
        req.accepts(['html', 'json']) === 'json';

    if (isApiRequest) {
        return res.status(status).json({
            error: err.publicMessage || (status >= 500
                ? 'Внутренняя ошибка сервера'
                : 'Некорректный запрос')
        });
    }

    return res.status(status).render('500', {
        statusCode: status,
        title: status >= 500 ? 'Ошибка сервера' : 'Некорректный запрос',
        message: getPublicErrorMessage(err, status)
    }, (renderError, html) => {
        if (renderError) {
            console.error(renderError.stack || renderError);
            return res.status(500).type('html').send(
                '<!doctype html><html lang="ru"><meta charset="utf-8"><title>Ошибка сервера</title>' +
                '<body style="font:16px Arial,sans-serif;background:#f3f6fb;color:#172033;padding:3rem">' +
                '<main style="max-width:640px;margin:auto;background:#fff;padding:2rem;border-radius:12px">' +
                '<h1>Ошибка сервера</h1><p>Не удалось обработать запрос. Попробуйте позже.</p>' +
                '<a href="/">Вернуться на главную</a></main></body></html>'
            );
        }
        return res.send(html);
    });
});

function getPublicErrorMessage(error, status) {
    if (error.publicMessage) {
        return error.publicMessage;
    }

    if (error.type === 'entity.too.large') {
        return 'Размер отправленных данных превышает допустимый лимит.';
    }

    const databaseCode = error.parent?.code || error.original?.code;
    if (
        error.name === 'SequelizeConnectionError' ||
        error.name === 'SequelizeConnectionRefusedError' ||
        error.name === 'SequelizeHostNotFoundError' ||
        ['ECONNREFUSED', 'ENOTFOUND', 'ETIMEDOUT'].includes(databaseCode)
    ) {
        return 'Не удалось подключиться к базе данных. Проверьте доступность PostgreSQL и повторите попытку.';
    }

    return status >= 500
        ? 'Не удалось обработать запрос. Попробуйте позже.'
        : 'Проверьте формат данных запроса и попробуйте снова.';
}

const port = 3000;
app.listen(port, () => console.log(`Server running on port ${port}...`));