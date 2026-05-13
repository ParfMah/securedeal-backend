/**
 * SECUREDEAL — Serveur Express Principal (MongoDB)
 * Point d'entrée API REST sécurisée
 */
'use strict';

require('dotenv').config();

// Connexion MongoDB au démarrage
require('./config/database');

const express      = require('express');
const helmet       = require('helmet');
const cors         = require('cors');
const compression  = require('compression');
const morgan       = require('morgan');
const cookieParser = require('cookie-parser');
const rateLimit    = require('express-rate-limit');
const path         = require('path');
const http         = require('http');
const { Server }   = require('socket.io');

const logger             = require('./utils/logger');
const errorHandler       = require('./middleware/errorHandler');
const { sanitize }       = require('./middleware/sanitize');
const { authMiddleware } = require('./middleware/auth');

// ─── Routes ───────────────────────────────────────────────────
const authRoutes         = require('./routes/auth');
const productRoutes      = require('./routes/products');
const transactionRoutes  = require('./routes/transactions');
const trackingRoutes     = require('./routes/tracking');

const {
  paymentsRouter: paymentRoutes,
  usersRouter:    userRoutes,
  messagesRouter: messageRoutes,
  adminRouter:    adminRoutes,
  pdfRouter:      pdfRoutes,
  uploadsRouter:  uploadRoutes,
  notifsRouter:   notificationRoutes,
  contactRouter:  contactRoutes,
} = require('./routes/routes');

const app    = express();
const server = http.createServer(app);
const io     = new Server(server, {
  cors: { origin: process.env.FRONTEND_URL || '*', methods: ['GET', 'POST'] },
  pingTimeout: 60000,
});

const PORT     = process.env.PORT     || 5000;
const NODE_ENV = process.env.NODE_ENV || 'development';
const IS_PROD  = NODE_ENV === 'production';

// ─── SÉCURITÉ — Helmet ────────────────────────────────────────
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc:  ["'self'"],
      scriptSrc:   ["'self'", "'unsafe-inline'", 'fonts.googleapis.com'],
      styleSrc:    ["'self'", "'unsafe-inline'", 'fonts.googleapis.com'],
      fontSrc:     ["'self'", 'fonts.gstatic.com'],
      imgSrc:      ["'self'", 'data:', 'https:', 'blob:'],
      connectSrc:  ["'self'", process.env.FRONTEND_URL || '*'],
      frameSrc:    ["'none'"],
      objectSrc:   ["'none'"],
      upgradeInsecureRequests: IS_PROD ? [] : null,
    },
  },
  crossOriginEmbedderPolicy: false,
  hsts: IS_PROD ? { maxAge: 31536000, includeSubDomains: true, preload: true } : false,
}));

// ─── CORS ─────────────────────────────────────────────────────
const corsOrigins = process.env.ALLOWED_ORIGINS
  ? process.env.ALLOWED_ORIGINS.split(',')
  : ['http://localhost:3000', 'http://localhost:5500', 'http://127.0.0.1:5500'];

app.use(cors({
  origin: (origin, callback) => {
    if (!origin || corsOrigins.includes(origin) || !IS_PROD) {
      callback(null, true);
    } else {
      callback(new Error('Non autorisé par CORS'));
    }
  },
  credentials:    true,
  methods:        ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token', 'X-Request-ID'],
  exposedHeaders: ['X-Total-Count', 'X-RateLimit-Remaining'],
  maxAge:         86400,
}));

// ─── Body parsing & cookies ───────────────────────────────────
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(cookieParser(process.env.COOKIE_SECRET || 'securedeal-cookie-secret'));
app.use(compression());
app.use(sanitize);

// ─── Logging ─────────────────────────────────────────────────
if (IS_PROD) {
  app.use(morgan('combined', { stream: { write: msg => logger.info(msg.trim()) } }));
} else {
  app.use(morgan('dev'));
}

// ─── Rate Limiting ────────────────────────────────────────────
const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: IS_PROD ? 200 : 1000,
  standardHeaders: true,
  legacyHeaders:   false,
  message: { error: 'Trop de requêtes, réessayez dans 15 minutes.' },
  skip: (req) => req.ip === '127.0.0.1',
});
app.use('/api/', globalLimiter);

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: { error: 'Trop de tentatives de connexion. Compte temporairement verrouillé.' },
  skipSuccessfulRequests: true,
});

// ─── Headers sécurité ────────────────────────────────────────
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('X-Request-ID', require('uuid').v4());
  next();
});

// ─── Routes API ───────────────────────────────────────────────
app.use('/api/auth',          authLimiter, authRoutes);
app.use('/api/users',         authMiddleware, userRoutes);
app.use('/api/products',      productRoutes);
app.use('/api/transactions',  authMiddleware, transactionRoutes);
//app.use('/api/payments',      authMiddleware, paymentRoutes);
app.use('/api/tracking',      trackingRoutes);
app.use('/api/messages',      authMiddleware, messageRoutes);
app.use('/api/admin',         authMiddleware, adminRoutes);
app.use('/api/pdf',           authMiddleware, pdfRoutes);
app.use('/api/uploads',       authMiddleware, uploadRoutes);
app.use('/api/notifications', authMiddleware, notificationRoutes);
app.use('/api/contact',       contactRoutes);

// ─── Fichiers statiques ───────────────────────────────────────
app.use('/uploads', express.static(path.join(__dirname, '../uploads'), {
  maxAge: IS_PROD ? '7d' : 0,
  etag: true,
}));

// ─── Health check ─────────────────────────────────────────────
app.get('/api/health', (req, res) => {
  const mongoose = require('mongoose');
  res.json({
    status:    'OK',
    service:   'SecureDeal API',
    version:   '1.0.0',
    env:       NODE_ENV,
    db:        mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
    timestamp: new Date().toISOString(),
    uptime:    Math.round(process.uptime()),
  });
});

app.use('/api/*', (req, res) => {
  res.status(404).json({ error: 'Route API introuvable', path: req.originalUrl });
});

app.use(errorHandler);

// ─── Socket.IO ────────────────────────────────────────────────
const connectedUsers = new Map();

io.use((socket, next) => {
  const token = socket.handshake.auth?.token;
  if (!token) return next(new Error('Non autorisé'));
  try {
    const jwt = require('jsonwebtoken');
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'securedeal-jwt-secret');
    socket.user = decoded;
    next();
  } catch {
    next(new Error('Token invalide'));
  }
});

io.on('connection', (socket) => {
  logger.info(`Socket connecté: ${socket.user?.id} (${socket.id})`);
  connectedUsers.set(socket.user?.id, socket.id);

  socket.on('join-transaction', (txnId) => { socket.join(`txn-${txnId}`); });

  socket.on('send-message', async (data) => {
    const { conversationId, content, attachments } = data;
    const ibanRegex = /[A-Z]{2}\d{2}[A-Z0-9]{11,30}/i;
    if (ibanRegex.test(content)) {
      socket.emit('message-blocked', { reason: 'IBAN_DETECTED', message: 'Partage d\'IBAN interdit sur SecureDeal.' });
      logger.warn(`FRAUD_DETECT: IBAN partagé par ${socket.user?.id}`);
      return;
    }
    const message = {
      id: require('uuid').v4(),
      conversationId,
      senderId:   socket.user?.id,
      content:    content.substring(0, 2000),
      attachments: attachments || [],
      createdAt:  new Date().toISOString(),
    };
    io.to(`conv-${conversationId}`).emit('new-message', message);
  });

  socket.on('join-conversation', (cId) => { socket.join(`conv-${cId}`); });
  socket.on('typing', (data) => { socket.to(`conv-${data.conversationId}`).emit('user-typing', { userId: socket.user?.id }); });
  socket.on('tracking-update', (data) => { io.to(`txn-${data.transactionId}`).emit('tracking-updated', data); });
  socket.on('disconnect', () => {
    connectedUsers.delete(socket.user?.id);
    logger.info(`Socket déconnecté: ${socket.user?.id}`);
  });
});

app.set('io', io);

// ─── Démarrage ────────────────────────────────────────────────
server.listen(PORT, () => {
  logger.info(`✅ SecureDeal API démarrée sur le port ${PORT} [${NODE_ENV}]`);
  logger.info(`🔒 Sécurité: Helmet, CORS, Rate-limiting activés`);
  logger.info(`📦 Base: MongoDB Atlas`);
});

process.on('unhandledRejection', (err) => {
  logger.error(`Unhandled Rejection: ${err.message}`);
  if (IS_PROD) { server.close(() => process.exit(1)); }
});

process.on('uncaughtException', (err) => {
  logger.error(`Uncaught Exception: ${err.message}`);
  server.close(() => process.exit(1));
});

process.on('SIGTERM', () => {
  logger.info('SIGTERM reçu — arrêt gracieux');
  server.close(() => { logger.info('Serveur arrêté.'); process.exit(0); });
});

module.exports = { app, server, io };
