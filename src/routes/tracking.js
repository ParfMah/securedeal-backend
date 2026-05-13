/**
 * SECUREDEAL — Routes Tracking (MongoDB - public)
 */
'use strict';

const router = require('express').Router();
const { Transaction, TrackingEvent } = require('../models/index');
const logger = require('../utils/logger');

router.get('/:ref', async (req, res) => {
  try {
    const ref = req.params.ref.toUpperCase().trim();

    const transaction = await Transaction.findOne({ reference: ref })
      .populate('productId', 'title images')
      .select('reference status amountTotal currency acompteAmount estimatedEta actualDelivery qrCodeData deliveryAddress locationCity locationCountry productId');

    if (!transaction) return res.status(404).json({ error: 'Transaction introuvable.' });

    const events = await TrackingEvent.find({ transactionId: transaction._id })
      .sort({ createdAt: 1 })
      .select('eventType eventLabel eventDetail location isMilestone createdAt');

    res.json({ transaction, events });
  } catch (err) {
    logger.error(`GET /tracking/${req.params.ref}: ${err.message}`);
    res.status(500).json({ error: 'Erreur serveur.' });
  }
});

module.exports = router;
