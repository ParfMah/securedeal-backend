/**
 * SECUREDEAL — Gestionnaire d'erreurs global
 */
'use strict';
const logger = require('../utils/logger');

function errorHandler(err, req, res, next) {
  const status = err.status || err.statusCode || 500;
  const isProd  = process.env.NODE_ENV === 'production';

  if (status >= 500) {
    logger.error(`[${status}] ${req.method} ${req.path} — ${err.message}`, {
      stack: err.stack, user: req.user?.id, ip: req.ip,
    });
  }

  res.status(status).json({
    error:   err.message || 'Erreur interne du serveur',
    code:    err.code    || 'INTERNAL_ERROR',
    ...(isProd ? {} : { stack: err.stack }),
  });
}

module.exports = errorHandler;
