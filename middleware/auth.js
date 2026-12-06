'use strict';

const jwt = require('jsonwebtoken');
const { User } = require('../models');

function getJwtSecret() {
  if (!process.env.JWT_SECRET) {
    const error = new Error('JWT_SECRET is not configured');
    error.status = 500;
    throw error;
  }

  return process.env.JWT_SECRET;
}

async function authenticate(req, res, next) {
  const authorization = req.get('Authorization');
  const match = authorization && authorization.match(/^Bearer\s+(\S+)$/i);

  if (!match) {
    return res.status(401).json({ error: 'Требуется токен авторизации' });
  }

  try {
    const decoded = jwt.verify(match[1], getJwtSecret(), { algorithms: ['HS256'] });
    if (!decoded || typeof decoded !== 'object' || !Number.isInteger(decoded.id)) {
      return res.status(401).json({ error: 'Недействительный токен' });
    }

    const user = await User.findByPk(decoded.id, {
      attributes: ['id', 'email', 'role']
    });
    if (!user) {
      return res.status(401).json({ error: 'Пользователь больше не существует' });
    }

    req.user = { ...decoded, email: user.email, role: user.role };
    return next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Недействительный или просроченный токен' });
    }
    return next(error);
  }
}

function isAdmin(req, res, next) {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Доступ разрешен только администраторам' });
  }
  return next();
}

module.exports = { authenticate, getJwtSecret, isAdmin };
