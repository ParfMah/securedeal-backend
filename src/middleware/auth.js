/**
 * SECUREDEAL — Middleware Authentification JWT
 */
'use strict';

const jwt    = require('jsonwebtoken');
const logger = require('../utils/logger');

const JWT_SECRET  = process.env.JWT_SECRET  || 'securedeal-jwt-secret-change-in-production';
const JWT_EXPIRES = process.env.JWT_EXPIRES || '7d';

/**
 * Génère un token JWT
 */
function generateToken(payload) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES, algorithm: 'HS256' });
}

/**
 * Vérifie le token JWT depuis le header Authorization
 */
function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Token d\'authentification manquant.' });
  }
  const token = authHeader.slice(7);
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Session expirée. Veuillez vous reconnecter.' });
    }
    return res.status(401).json({ error: 'Token invalide.' });
  }
}

/**
 * Vérifie que l'utilisateur a le rôle requis
 */
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Non authentifié.' });
    if (!roles.includes(req.user.role)) {
      logger.warn(`Accès refusé: user ${req.user.id} (${req.user.role}) a tenté d'accéder à une route ${roles.join('/')}`);
      return res.status(403).json({ error: 'Accès non autorisé pour ce rôle.' });
    }
    next();
  };
}

/**
 * Vérifie que le compte est actif et KYC validé
 */
function requireVerified(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Non authentifié.' });
  if (req.user.status !== 'active') {
    return res.status(403).json({ error: 'Compte suspendu ou inactif.' });
  }
  if (req.user.kycStatus !== 'verified' && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Vérification KYC requise pour effectuer cette action.' });
  }
  next();
}

module.exports = { generateToken, authMiddleware, requireRole, requireVerified };
