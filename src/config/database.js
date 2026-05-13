/**
 * SECUREDEAL — Configuration MongoDB Atlas
 * Connexion Mongoose sécurisée
 */
'use strict';

const mongoose = require('mongoose');
const logger   = require('../utils/logger');

const MONGODB_URI = process.env.MONGODB_URI;

if (!MONGODB_URI) {
  logger.error('❌ MONGODB_URI manquant dans les variables d\'environnement');
  process.exit(1);
}

const options = {
  serverSelectionTimeoutMS: 10000,
  socketTimeoutMS: 45000,
  maxPoolSize: parseInt(process.env.DB_POOL_MAX) || 20,
  retryWrites: true,
  w: 'majority',
};

mongoose.connection.on('connected', () => {
  logger.info('✅ MongoDB Atlas connecté');
});
mongoose.connection.on('error', (err) => {
  logger.error(`❌ Erreur MongoDB: ${err.message}`);
});
mongoose.connection.on('disconnected', () => {
  logger.warn('⚠️  MongoDB déconnecté — tentative de reconnexion...');
});

async function connectDB() {
  try {
    await mongoose.connect(MONGODB_URI, options);
    logger.info('📦 Connexion MongoDB Atlas établie');
  } catch (err) {
    logger.error(`❌ Impossible de connecter à MongoDB: ${err.message}`);
    logger.warn('⚠️  API en mode dégradé sans base de données');
  }
}

connectDB();

// Helper pagination (compatible avec l'ancien db.paginate)
const paginate = (page = 1, limit = 20) => {
  const p = Math.max(1, parseInt(page));
  const l = Math.min(100, Math.max(1, parseInt(limit)));
  return { limit: l, skip: (p - 1) * l, page: p };
};

module.exports = { mongoose, connectDB, paginate };
