/**
 * SECUREDEAL — Routes consolidées (MongoDB)
 * payments, users, messages, notifications, admin, contact, pdf, uploads
 */
'use strict';

const { Transaction, Payment, Product, Category, TrackingEvent } = require('../models/index');
const { Conversation, Message, Notification, AuditLog, KycDocument } = require('../models/social');
const User = require('../models/User');
const { requireRole } = require('../middleware/auth');
const { sendEmail } = require('../services/emailService');
const logger = require('../utils/logger');
const { paginate } = require('../config/database');

// ═══════════════════════════════════════════════════════════════
// PAYMENTS
// ═══════════════════════════════════════════════════════════════
const paymentsRouter = require('express').Router();

paymentsRouter.get('/', async (req, res) => {
  try {
    const role = req.user.role;
    let txnFilter = {};
    if (role === 'buyer')  txnFilter = { buyerId: req.user.id };
    if (role === 'vendor') txnFilter = { vendorId: req.user.id };

    let paymentFilter = {};
    if (role !== 'admin') {
      const txns = await Transaction.find(txnFilter).select('_id');
      paymentFilter.transactionId = { $in: txns.map(t => t._id) };
    }

    const payments = await Payment.find(paymentFilter)
      .sort({ createdAt: -1 })
      .limit(50)
      .populate('transactionId', 'reference amountTotal status');

    res.json({ payments });
  } catch (err) { res.status(500).json({ error: 'Erreur serveur.' }); }
});

paymentsRouter.patch('/:id/confirm', requireRole('admin'), async (req, res) => {
  const { bankReference } = req.body;
  try {
    const pay = await Payment.findByIdAndUpdate(
      req.params.id,
      { status: 'completed', completedAt: new Date(), bankReference },
      { new: true }
    );
    if (!pay) return res.status(404).json({ error: 'Paiement introuvable.' });

    if (pay.paymentType === 'acompte') {
      await Transaction.updateOne({ _id: pay.transactionId }, { status: 'acompte_paid', acomptePaidAt: new Date() });
    }
    if (pay.paymentType === 'vendor_payout') {
      await Transaction.updateOne({ _id: pay.transactionId }, { vendorPaid: true, vendorPaidAt: new Date() });
    }
    res.json({ message: 'Paiement confirmé.' });
  } catch (err) { res.status(500).json({ error: 'Erreur serveur.' }); }
});

module.exports.paymentsRouter = paymentsRouter;

// ═══════════════════════════════════════════════════════════════
// USERS
// ═══════════════════════════════════════════════════════════════
const usersRouter = require('express').Router();

usersRouter.get('/me', async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('-passwordHash -emailVerifyToken -passwordResetToken');
    if (!user) return res.status(404).json({ error: 'Utilisateur introuvable.' });
    res.json({ user });
  } catch (err) { res.status(500).json({ error: 'Erreur serveur.' }); }
});

usersRouter.patch('/me', async (req, res) => {
  const { firstname, lastname, phone, address, city, zip, country, preferredLanguage } = req.body;
  const update = {};
  if (firstname)        update.firstname        = firstname;
  if (lastname)         update.lastname         = lastname;
  if (phone)            update.phone            = phone;
  if (address)          update.address          = address;
  if (city)             update.city             = city;
  if (zip)              update.zip              = zip;
  if (country)          update.country          = country;
  if (preferredLanguage) update.preferredLanguage = preferredLanguage;
  try {
    await User.updateOne({ _id: req.user.id }, update);
    res.json({ message: 'Profil mis à jour.' });
  } catch (err) { res.status(500).json({ error: 'Erreur serveur.' }); }
});

module.exports.usersRouter = usersRouter;

// ═══════════════════════════════════════════════════════════════
// MESSAGES
// ═══════════════════════════════════════════════════════════════
const messagesRouter = require('express').Router();

messagesRouter.get('/conversations', async (req, res) => {
  try {
    const userId = req.user.id;
    const conversations = await Conversation.find({
      $or: [{ buyerId: userId }, { vendorId: userId }]
    })
      .populate('buyerId', 'firstname lastname')
      .populate('vendorId', 'firstname lastname')
      .sort({ updatedAt: -1 });

    const withLastMsg = await Promise.all(conversations.map(async (c) => {
      const lastMsg = await Message.findOne({ conversationId: c._id }).sort({ createdAt: -1 });
      return { ...c.toObject(), lastMsg: lastMsg?.content, lastMsgAt: lastMsg?.createdAt };
    }));

    res.json({ conversations: withLastMsg });
  } catch (err) { res.status(500).json({ error: 'Erreur serveur.' }); }
});

messagesRouter.get('/conversations/:id/messages', async (req, res) => {
  try {
    const conv = await Conversation.findById(req.params.id);
    if (!conv) return res.status(404).json({ error: 'Conversation introuvable.' });

    if (req.user.role !== 'admin' &&
        conv.buyerId.toString() !== req.user.id &&
        conv.vendorId.toString() !== req.user.id) {
      return res.status(403).json({ error: 'Accès non autorisé.' });
    }

    const messages = await Message.find({ conversationId: req.params.id }).sort({ createdAt: 1 });

    await Message.updateMany(
      { conversationId: req.params.id, senderId: { $ne: req.user.id }, isRead: false },
      { isRead: true, readAt: new Date() }
    );

    res.json({ messages });
  } catch (err) { res.status(500).json({ error: 'Erreur serveur.' }); }
});

module.exports.messagesRouter = messagesRouter;

// ═══════════════════════════════════════════════════════════════
// NOTIFICATIONS
// ═══════════════════════════════════════════════════════════════
const notifsRouter = require('express').Router();

notifsRouter.get('/', async (req, res) => {
  try {
    const notifications = await Notification.find({ userId: req.user.id }).sort({ createdAt: -1 }).limit(50);
    const unread = notifications.filter(n => !n.isRead).length;
    res.json({ notifications, unread });
  } catch (err) { res.status(500).json({ error: 'Erreur serveur.' }); }
});

notifsRouter.patch('/read-all', async (req, res) => {
  try {
    await Notification.updateMany({ userId: req.user.id, isRead: false }, { isRead: true, readAt: new Date() });
    res.json({ message: 'Notifications marquées comme lues.' });
  } catch (err) { res.status(500).json({ error: 'Erreur serveur.' }); }
});

module.exports.notifsRouter = notifsRouter;

// ═══════════════════════════════════════════════════════════════
// ADMIN
// ═══════════════════════════════════════════════════════════════
const adminRouter = require('express').Router();
adminRouter.use(requireRole('admin'));

adminRouter.get('/stats', async (req, res) => {
  try {
    const [usersCount, productsCount, txnsCount, escrowResult] = await Promise.all([
      User.countDocuments(),
      Product.countDocuments({ status: 'active' }),
      Transaction.countDocuments({ status: { $nin: ['completed','cancelled'] } }),
      Transaction.aggregate([{ $match: { escrowLocked: true } }, { $group: { _id: null, total: { $sum: '$amountTotal' } } }]),
    ]);
    res.json({
      users:        usersCount,
      products:     productsCount,
      transactions: txnsCount,
      escrow:       escrowResult[0]?.total || 0,
    });
  } catch (err) { res.status(500).json({ error: 'Erreur serveur.' }); }
});

adminRouter.get('/users', async (req, res) => {
  try {
    const { page=1, limit=20, role, kycStatus, status, search } = req.query;
    const { limit: lim, skip } = paginate(page, limit);
    const filter = {};
    if (role)      filter.role      = role;
    if (kycStatus) filter.kycStatus = kycStatus;
    if (status)    filter.status    = status;
    if (search) {
      filter.$or = [
        { email:     { $regex: search, $options: 'i' } },
        { firstname: { $regex: search, $options: 'i' } },
        { lastname:  { $regex: search, $options: 'i' } },
      ];
    }
    const users = await User.find(filter)
      .select('role email firstname lastname kycStatus status trustScore createdAt')
      .sort({ createdAt: -1 }).skip(skip).limit(lim);
    res.json({ users });
  } catch (err) { res.status(500).json({ error: 'Erreur serveur.' }); }
});

adminRouter.patch('/users/:id/status', async (req, res) => {
  const { status, reason } = req.body;
  if (!['active','suspended','banned'].includes(status)) return res.status(400).json({ error: 'Statut invalide.' });
  try {
    const update = { status, suspendedReason: reason||null };
    if (status !== 'active') update.suspendedAt = new Date();
    else update.suspendedAt = null;
    await User.updateOne({ _id: req.params.id }, update);
    await AuditLog.create({ userId: req.user.id, action: `user_${status}`, entityType: 'user', entityId: req.params.id, newValues: { status, reason }, ipAddress: req.ip });
    res.json({ message: `Compte ${status}.` });
  } catch (err) { res.status(500).json({ error: 'Erreur serveur.' }); }
});

adminRouter.patch('/kyc/:userId/approve', async (req, res) => {
  try {
    await User.updateOne({ _id: req.params.userId }, { kycStatus: 'verified', kycVerifiedAt: new Date() });
    const user = await User.findById(req.params.userId).select('email firstname');
    if (user) await sendEmail({ to: user.email, template: 'kyc_approved', data: { firstname: user.firstname } }).catch(() => {});
    res.json({ message: 'KYC approuvé.' });
  } catch (err) { res.status(500).json({ error: 'Erreur serveur.' }); }
});

adminRouter.patch('/kyc/:userId/reject', async (req, res) => {
  const { reason } = req.body;
  try {
    await User.updateOne({ _id: req.params.userId }, { kycStatus: 'rejected', kycRejectedAt: new Date(), kycRejectReason: reason||'' });
    const user = await User.findById(req.params.userId).select('email firstname');
    if (user) await sendEmail({ to: user.email, template: 'kyc_rejected', data: { firstname: user.firstname, reason } }).catch(() => {});
    res.json({ message: 'KYC rejeté.' });
  } catch (err) { res.status(500).json({ error: 'Erreur serveur.' }); }
});

adminRouter.get('/logs', async (req, res) => {
  try {
    const logs = await AuditLog.find().sort({ createdAt: -1 }).limit(200).populate('userId', 'email');
    res.json({ logs });
  } catch (err) { res.status(500).json({ error: 'Erreur serveur.' }); }
});

adminRouter.get('/fraud-alerts', async (req, res) => {
  try {
    const alerts = await Message.find({ fraudDetected: true })
      .sort({ createdAt: -1 })
      .limit(50)
      .populate('senderId', 'email firstname lastname')
      .populate('conversationId');
    res.json({ alerts });
  } catch (err) { res.status(500).json({ error: 'Erreur serveur.' }); }
});

module.exports.adminRouter = adminRouter;

// ═══════════════════════════════════════════════════════════════
// CONTACT
// ═══════════════════════════════════════════════════════════════
const contactRouter = require('express').Router();

contactRouter.post('/', async (req, res) => {
  const { firstname, lastname, email, subject, transaction_id, message } = req.body;
  if (!email || !message) return res.status(422).json({ error: 'Email et message requis.' });
  try {
    await sendEmail({
      to:      'support@securedeal.io',
      subject: `[Support] ${subject || 'Contact client'} — ${email}`,
      html:    `<p><b>De:</b> ${firstname} ${lastname} (${email})</p><p><b>Transaction:</b> ${transaction_id||'—'}</p><p><b>Message:</b><br>${message}</p>`,
    }).catch(() => {});
    res.json({ message: 'Message envoyé avec succès.' });
  } catch (err) { res.status(500).json({ error: 'Erreur serveur.' }); }
});

module.exports.contactRouter = contactRouter;

// ═══════════════════════════════════════════════════════════════
// PDF
// ═══════════════════════════════════════════════════════════════
const pdfRouter = require('express').Router();
const { generateReceiptPDF, generateVendorReportPDF } = require('../services/pdfService');

pdfRouter.post('/receipt/:txnId', async (req, res) => {
  try {
    const txn = await Transaction.findById(req.params.txnId)
      .populate('productId', 'title')
      .populate('buyerId', 'firstname lastname email country')
      .populate('vendorId', 'firstname lastname email country');
    if (!txn) return res.status(404).json({ error: 'Transaction introuvable.' });
    const pdf = await generateReceiptPDF(txn);
    res.json({ filename: pdf.filename, url: `/uploads/pdf/${pdf.filename}` });
  } catch (err) { res.status(500).json({ error: 'Erreur génération PDF.' }); }
});

pdfRouter.post('/vendor-report/:txnId', async (req, res) => {
  try {
    const txn = await Transaction.findById(req.params.txnId)
      .populate('productId', 'title')
      .populate('buyerId', 'firstname lastname');
    if (!txn) return res.status(404).json({ error: 'Transaction introuvable.' });
    const pdf = await generateVendorReportPDF(txn);
    res.json({ filename: pdf.filename, url: `/uploads/pdf/${pdf.filename}` });
  } catch (err) { res.status(500).json({ error: 'Erreur génération PDF.' }); }
});

module.exports.pdfRouter = pdfRouter;

// ═══════════════════════════════════════════════════════════════
// UPLOADS — Cloudinary
// ═══════════════════════════════════════════════════════════════
const uploadsRouter = require('express').Router();
const multer      = require('multer');
const cloudinary  = require('cloudinary').v2;
const { CloudinaryStorage } = require('multer-storage-cloudinary');

// Configuration Cloudinary
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key:    process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

// Storage pour les images produits (transformées automatiquement par Cloudinary)
const imageStorage = new CloudinaryStorage({
  cloudinary,
  params: {
    folder:         'securedeal/images',
    allowed_formats: ['jpg', 'jpeg', 'png', 'webp'],
    transformation: [{ width: 1280, height: 960, crop: 'limit', quality: 'auto:good', fetch_format: 'webp' }],
  },
});

// Storage pour les documents KYC (PDF + images, dossier privé)
const kycStorage = new CloudinaryStorage({
  cloudinary,
  params: (req, file) => ({
    folder:          'securedeal/kyc',
    allowed_formats: ['jpg', 'jpeg', 'png', 'webp', 'pdf'],
    resource_type:   file.mimetype === 'application/pdf' ? 'raw' : 'image',
    public_id:       `kyc_${req.user.id}_${Date.now()}`,
    type:            'authenticated', // accès restreint pour les docs KYC
  }),
});

const fileFilter = (req, file, cb) => {
  const allowed = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
  cb(null, allowed.includes(file.mimetype));
};

const uploadImages = multer({ storage: imageStorage, limits: { fileSize: 10 * 1024 * 1024, files: 20 }, fileFilter });
const uploadKyc    = multer({ storage: kycStorage,    limits: { fileSize: 10 * 1024 * 1024, files: 5  }, fileFilter });

// POST /api/uploads/images
uploadsRouter.post('/images', uploadImages.array('images', 20), async (req, res) => {
  if (!req.files?.length) return res.status(422).json({ error: 'Aucun fichier fourni.' });
  try {
    const urls = req.files.map(f => f.path); // Cloudinary retourne l'URL CDN dans f.path
    res.json({ urls });
  } catch (err) {
    logger.error(`Upload images Cloudinary: ${err.message}`);
    res.status(500).json({ error: 'Erreur lors de l\'upload.' });
  }
});

// POST /api/uploads/kyc
uploadsRouter.post('/kyc', uploadKyc.array('documents', 5), async (req, res) => {
  if (!req.files?.length) return res.status(422).json({ error: 'Aucun fichier fourni.' });
  try {
    const saved = [];
    for (const file of req.files) {
      await KycDocument.create({
        userId:   req.user.id,
        docType:  req.body.doc_type || 'other',
        filename: file.filename || file.public_id,
        filepath: file.path,       // URL Cloudinary
        fileSize: file.size || 0,
        mimeType: file.mimetype,
      });
      saved.push(file.path);
    }
    res.json({ files: saved, message: 'Documents KYC soumis avec succès.' });
  } catch (err) {
    logger.error(`Upload KYC Cloudinary: ${err.message}`);
    res.status(500).json({ error: 'Erreur lors de l\'upload KYC.' });
  }
});

module.exports.uploadsRouter = uploadsRouter;
