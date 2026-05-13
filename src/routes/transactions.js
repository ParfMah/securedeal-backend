/**
 * SECUREDEAL — Routes Transactions (MongoDB)
 */
'use strict';

const router = require('express').Router();
const { Transaction, TrackingEvent, Product } = require('../models/index');
const { requireRole, requireVerified } = require('../middleware/auth');
const { sendEmail } = require('../services/emailService');
const logger  = require('../utils/logger');
const { v4: uuidv4 } = require('uuid');
const QRCode  = require('qrcode');
const { paginate } = require('../config/database');

async function generateReference() {
  const year = new Date().getFullYear();
  const num  = Math.floor(10000 + Math.random() * 89999);
  return `SD-${year}-${num}`;
}

// ─── GET /api/transactions ─────────────────────────────────────
router.get('/', async (req, res) => {
  try {
    const { page=1, limit=20, status } = req.query;
    const { limit: lim, skip } = paginate(page, limit);
    const role = req.user.role;

    const filter = {};
    if (role === 'buyer')  filter.buyerId  = req.user.id;
    if (role === 'vendor') filter.vendorId = req.user.id;
    if (status) filter.status = status;

    const transactions = await Transaction.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(lim)
      .populate('productId', 'title images')
      .populate('buyerId', 'firstname lastname')
      .populate('vendorId', 'firstname lastname');

    res.json({ transactions, page: parseInt(page), limit: lim });
  } catch (err) {
    logger.error(`Erreur GET transactions: ${err.message}`);
    res.status(500).json({ error: 'Erreur serveur.' });
  }
});

// ─── POST /api/transactions ────────────────────────────────────
router.post('/', requireRole('buyer'), requireVerified, async (req, res) => {
  const { productId, acomptePct=50, deliveryAddress, notes } = req.body;

  try {
    const product = await Product.findOne({ _id: productId, status: 'active' });
    if (!product) return res.status(404).json({ error: 'Produit introuvable ou indisponible.' });
    if (product.vendorId.toString() === req.user.id) {
      return res.status(400).json({ error: 'Vous ne pouvez pas acheter votre propre produit.' });
    }

    const pct       = Math.max(50, Math.min(100, parseFloat(acomptePct)));
    const reference = await generateReference();
    const qrData    = `${process.env.FRONTEND_URL}/pages/tracking.html?id=${reference}`;
    const qrCode    = await QRCode.toDataURL(qrData);

    const transaction = await Transaction.create({
      reference,
      buyerId:         req.user.id,
      vendorId:        product.vendorId,
      productId,
      amountTotal:     product.price,
      currency:        product.currency,
      acomptePct:      pct,
      acompteAmount:   product.price * pct / 100,
      soldeAmount:     product.price * (100 - pct) / 100,
      deliveryAddress: deliveryAddress || null,
      notes:           notes || null,
      qrCodeData:      qrCode,
      status:          'created',
    });

    await TrackingEvent.create({
      transactionId: transaction._id,
      eventType:     'transaction_created',
      eventLabel:    'Transaction créée',
      eventDetail:   'Accord conclu via SecureDeal',
      performedBy:   req.user.id,
      performedRole: 'buyer',
      isMilestone:   true,
    });

    await sendEmail({
      to: req.user.email,
      subject: `Transaction créée — ${reference}`,
      template: 'transaction_created',
      data: { reference, amount: product.price },
    }).catch(() => {});

    logger.info(`Transaction créée: ${reference} — ${req.user.id}`);
    res.status(201).json({ transaction, reference });
  } catch (err) {
    logger.error(`Erreur POST transaction: ${err.message}`);
    res.status(500).json({ error: 'Erreur lors de la création de la transaction.' });
  }
});

// ─── GET /api/transactions/:id ─────────────────────────────────
router.get('/:id', async (req, res) => {
  try {
    const filter = req.params.id.startsWith('SD-')
      ? { reference: req.params.id.toUpperCase() }
      : { _id: req.params.id };

    const transaction = await Transaction.findOne(filter)
      .populate('productId', 'title images brand model year')
      .populate('buyerId', 'firstname lastname email')
      .populate('vendorId', 'firstname lastname email');

    if (!transaction) return res.status(404).json({ error: 'Transaction introuvable.' });

    if (req.user?.role !== 'admin' &&
        transaction.buyerId._id.toString() !== req.user?.id &&
        transaction.vendorId._id.toString() !== req.user?.id) {
      return res.status(403).json({ error: 'Accès non autorisé à cette transaction.' });
    }

    const events = await TrackingEvent.find({ transactionId: transaction._id }).sort({ createdAt: 1 });

    res.json({ transaction, events });
  } catch (err) {
    res.status(500).json({ error: 'Erreur serveur.' });
  }
});

// ─── PATCH /api/transactions/:id/status ──────────────────────
router.patch('/:id/status', requireRole('admin'), async (req, res) => {
  const { status, detail, location } = req.body;
  const VALID = ['acompte_pending','acompte_paid','pickup_pending','pickup_done',
    'in_transit','customs','delivery_pending','delivered','completed','cancelled','disputed'];
  if (!VALID.includes(status)) return res.status(400).json({ error: 'Statut invalide.' });

  try {
    const transaction = await Transaction.findByIdAndUpdate(
      req.params.id, { status }, { new: true }
    ).populate('buyerId', 'email').populate('vendorId', 'email');

    if (!transaction) return res.status(404).json({ error: 'Transaction introuvable.' });

    await TrackingEvent.create({
      transactionId: req.params.id,
      eventType:     status,
      eventLabel:    `Statut mis à jour: ${status}`,
      eventDetail:   detail || null,
      location:      location || null,
      performedBy:   req.user.id,
      performedRole: 'admin',
      isMilestone:   true,
    });

    const io = req.app.get('io');
    io?.to(`txn-${req.params.id}`).emit('tracking-updated', { status, detail });

    await sendEmail({
      to: transaction.buyerId.email,
      subject: 'Mise à jour de votre transaction',
      template: 'status_update',
      data: { status, reference: transaction.reference },
    }).catch(() => {});

    res.json({ transaction });
  } catch (err) {
    res.status(500).json({ error: 'Erreur serveur.' });
  }
});

module.exports = router;
