const express = require('express');
const app = express();

app.use(express.json());

let customers = [
    { id: 1, name: "Иван Иванов", phone: "+37599912345", cardNumber: "0001", bonusBalance: 150, tier: "Silver" },
    { id: 2, name: "Анна Смирнова", phone: "+375446767678", cardNumber: "0002", bonusBalance: 500, tier: "Gold" }
];

app.get('/customers', (req, res, next) => {
    try {
        const { phone, cardNumber } = req.query;
        let result = customers;
        
        if (phone) {
            result = result.filter(c => c.phone.includes(phone));
        }
        if (cardNumber) {
            result = result.filter(c => c.cardNumber === cardNumber);
        }
        
        res.json(result);
    } catch (error) {
        next(error);
    }
});

app.get('/customers/:id', (req, res, next) => {
    try {
        const customer = customers.find(c => c.id === parseInt(req.params.id));
        if (!customer) return res.status(404).json({ error: 'Клиент не найден' });
        res.json(customer);
    } catch (error) {
        next(error);
    }
});

app.post('/customers', (req, res, next) => {
    try {
        const { name, phone, cardNumber, bonusBalance, tier } = req.body;
        if (!name || !phone || !cardNumber) {
            return res.status(400).json({ error: 'Неверные данные! Обязательные поля: name, phone, cardNumber' });
        }
        
        const newCustomer = {
            id: customers.length > 0 ? Math.max(...customers.map(c => c.id)) + 1 : 1,
            name,
            phone,
            cardNumber,
            bonusBalance: bonusBalance || 0,
            tier: tier || "Standard"
        };
        
        customers.push(newCustomer);
        res.status(201).json(newCustomer);
    } catch (error) {
        next(error);
    }
});

app.put('/customers/:id', (req, res, next) => {
    try {
        const id = parseInt(req.params.id);
        const { name, phone, cardNumber, bonusBalance, tier } = req.body;
        const customerIndex = customers.findIndex(c => c.id === id);
        
        if (customerIndex === -1) return res.status(404).json({ error: 'Клиент не найден' });
        if (!name || !phone || !cardNumber || bonusBalance === undefined) {
            return res.status(400).json({ error: 'Неверные данные! Необходимо передать все поля.' });
        }
        
        customers[customerIndex] = { id, name, phone, cardNumber, bonusBalance, tier: tier || "Standard" };
        res.json(customers[customerIndex]);
    } catch (error) {
        next(error);
    }
});

app.post('/customers/:id/bonuses/add', (req, res, next) => {
    try {
        const id = parseInt(req.params.id);
        const { amount } = req.body;
        const customer = customers.find(c => c.id === id);
        
        if (!customer) return res.status(404).json({ error: 'Клиент не найден' });
        if (!amount || amount <= 0) return res.status(400).json({ error: 'Сумма начисления должна быть больше нуля' });
        
        customer.bonusBalance += amount;
        res.json({ message: 'Бонусы успешно начислены', customer });
    } catch (error) {
        next(error);
    }
});

app.post('/customers/:id/bonuses/spend', (req, res, next) => {
    try {
        const id = parseInt(req.params.id);
        const { amount } = req.body;
        const customer = customers.find(c => c.id === id);
        
        if (!customer) return res.status(404).json({ error: 'Клиент не найден' });
        if (!amount || amount <= 0) return res.status(400).json({ error: 'Сумма списания должна быть больше нуля' });
        if (customer.bonusBalance < amount) return res.status(400).json({ error: 'Недостаточно бонусов на счете' });
        
        customer.bonusBalance -= amount;
        res.json({ message: 'Бонусы успешно списаны', customer });
    } catch (error) {
        next(error);
    }
});

app.delete('/customers/:id', (req, res, next) => {
    try {
        const id = parseInt(req.params.id);
        const customerIndex = customers.findIndex(c => c.id === id);
        
        if (customerIndex === -1) return res.status(404).json({ error: 'Клиент не найден' });
        
        const deletedCustomer = customers.splice(customerIndex, 1);
        res.json(deletedCustomer[0]);
    } catch (error) {
        next(error);
    }
});

app.use((err, req, res, next) => {
    console.error(err.stack);
    res.status(500).json({ error: 'Внутренняя ошибка сервера!' });
});

const port = 3000;
app.listen(port, () => console.log(`Server running on port ${port}...`));
app.set('view engine', 'ejs');
app.set('views', './views');