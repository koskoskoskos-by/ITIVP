'use strict';

const fs = require('fs');
const path = require('path');

const LOG_WRITE_ERROR_CODE = 'REQUEST_LOG_WRITE_FAILED';
const LOG_WRITE_PUBLIC_MESSAGE =
    'Не удалось сохранить журнал запроса. Проверьте доступ к папке logs и повторите попытку.';

function createRequestLogger(options = {}) {
    const logDirectory = options.logDirectory || path.join(__dirname, '..', 'logs');
    const logPath = path.join(logDirectory, 'requests.log');

    return async function requestLogger(req, res, next) {
        const entry = JSON.stringify({
            method: req.method,
            url: req.originalUrl,
            requestedAt: new Date().toISOString()
        }) + '\n';

        try {
            await fs.promises.mkdir(logDirectory, { recursive: true });
            await fs.promises.appendFile(logPath, entry, { encoding: 'utf8' });
        } catch (cause) {
            const error = new Error(LOG_WRITE_PUBLIC_MESSAGE);
            error.code = LOG_WRITE_ERROR_CODE;
            error.status = 500;
            error.publicMessage = LOG_WRITE_PUBLIC_MESSAGE;
            error.cause = cause;
            console.error('Ошибка записи журнала запросов:', cause);
            return next(error);
        }

        return next();
    };
}

module.exports = { createRequestLogger, LOG_WRITE_ERROR_CODE };
