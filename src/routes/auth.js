/**
 * SECUREDEAL — Routes Authentification (MongoDB)
 */
'use strict';

const router  = require('express').Router();
const bcrypt  = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');
const { body, validationResult } = require('express-validator');
const User    = require('../models/User');
const { generateToken, authMiddleware } = require('../middleware/auth');
const { sendEmail } = require('../services/emailService');
const logger  = require('../utils/logger');

const registerRules = [
  body('identity.email').isEmail().normalizeEmail(),
  body('password').isLength({ min: 8 }).matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&._\-]).{8,}$/),
  body('identity.firstname').trim().isLength({ min: 2, max: 100 }),
  body('identity.lastname').trim().isLength({ min: 2, max: 100 }),
  body('role').isIn(['buyer', 'vendor']),
];

const loginRules = [
  body('email').isEmail().normalizeEmail(),
  body('password').notEmpty(),
];

// ─── POST /api/auth/register ──────────────────────────────────
router.post('/register', registerRules, async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(422).json({ error: 'Données invalides.', details: errors.array() });

  const { role, identity, password } = req.body;
  const { email, firstname, lastname, phone, address, city, zip, country, nationality, birthdate } = identity || {};

  try {
    const existing = await User.findOne({ email });
    if (existing) return res.status(409).json({ error: 'Cette adresse email est déjà utilisée.' });

    const passwordHash = await bcrypt.hash(password, 12);
    const verifyToken  = uuidv4();

    const user = await User.create({
      role, firstname, lastname, email, passwordHash,
      phone: phone || null, address: address || null, city: city || null,
      zip: zip || null, country: country || 'FR',
      nationality: nationality || null,
      birthdate: birthdate ? new Date(birthdate) : null,
      emailVerifyToken: verifyToken,
      status: 'pending', kycStatus: 'pending',
    });

    await sendEmail({
      to: email,
      subject: 'Vérifiez votre email SecureDeal',
      template: 'email_verify',
      data: { firstname, token: verifyToken, url: `${process.env.FRONTEND_URL}/pages/auth/verify.html?token=${verifyToken}` },
    }).catch(() => {});

    logger.info(`Nouvel utilisateur inscrit: ${email} (${role})`);

    res.status(201).json({
      message: 'Compte créé avec succès. Vérifiez votre email.',
      user: { id: user._id, role: user.role, email: user.email, firstname, lastname },
    });
  } catch (err) {
    logger.error(`Erreur register: ${err.message}`);
    res.status(500).json({ error: 'Erreur lors de la création du compte.' });
  }
});

// ─── POST /api/auth/login ─────────────────────────────────────
router.post('/login', loginRules, async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(422).json({ error: 'Email ou mot de passe invalide.' });

  const { email, password } = req.body;

  try {
    const user = await User.findOne({ email }).select('+passwordHash');

    if (!user) {
      await new Promise(r => setTimeout(r, 300));
      return res.status(401).json({ error: 'Email ou mot de passe incorrect.' });
    }

    if (user.status === 'banned')     return res.status(403).json({ error: 'Compte banni.' });
    if (user.status === 'suspended')  return res.status(403).json({ error: 'Compte suspendu. Contactez le support.' });

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      await new Promise(r => setTimeout(r, 300));
      return res.status(401).json({ error: 'Email ou mot de passe incorrect.' });
    }

    await User.updateOne({ _id: user._id }, { lastLoginAt: new Date(), lastLoginIp: req.ip });

    const token = generateToken({
      id:        user._id.toString(),
      role:      user.role,
      email:     user.email,
      kycStatus: user.kycStatus,
      status:    user.status,
    });

    logger.info(`Connexion réussie: ${email} (${user.role}) depuis ${req.ip}`);

    res.json({
      token,
      user: {
        id:        user._id,
        role:      user.role,
        email:     user.email,
        name:      `${user.firstname} ${user.lastname}`,
        kycStatus: user.kycStatus,
        verified:  user.emailVerified,
      },
    });
  } catch (err) {
    logger.error(`Erreur login: ${err.message}`);
    res.status(500).json({ error: 'Erreur serveur lors de la connexion.' });
  }
});

// ─── POST /api/auth/forgot-password ──────────────────────────
router.post('/forgot-password', body('email').isEmail().normalizeEmail(), async (req, res) => {
  const { email } = req.body;
  try {
    const user = await User.findOne({ email });
    if (user) {
      const token = uuidv4();
      const exp   = new Date(Date.now() + 30 * 60 * 1000);
      await User.updateOne({ _id: user._id }, { passwordResetToken: token, passwordResetExpiresAt: exp });
      await sendEmail({
        to: email, subject: 'Réinitialisation de mot de passe SecureDeal',
        template: 'password_reset',
        data: { firstname: user.firstname, url: `${process.env.FRONTEND_URL}/pages/auth/forgot-password.html?token=${token}` },
      }).catch(() => {});
    }
    res.json({ message: 'Si cet email existe, un lien de réinitialisation a été envoyé.' });
  } catch (err) {
    logger.error(`Erreur forgot-password: ${err.message}`);
    res.status(500).json({ error: 'Erreur serveur.' });
  }
});

// ─── POST /api/auth/reset-password ───────────────────────────
router.post('/reset-password', [body('token').notEmpty(), body('password').isLength({ min: 8 })], async (req, res) => {
  const { token, password } = req.body;
  try {
    const user = await User.findOne({ passwordResetToken: token, passwordResetExpiresAt: { $gt: new Date() } });
    if (!user) return res.status(400).json({ error: 'Lien invalide ou expiré.' });
    const hash = await bcrypt.hash(password, 12);
    await User.updateOne({ _id: user._id }, { passwordHash: hash, passwordResetToken: null, passwordResetExpiresAt: null });
    res.json({ message: 'Mot de passe réinitialisé avec succès.' });
  } catch (err) {
    res.status(500).json({ error: 'Erreur serveur.' });
  }
});

// ─── GET /api/auth/verify-email ───────────────────────────────
router.get('/verify-email', async (req, res) => {
  const { token } = req.query;
  if (!token) return res.status(400).json({ error: 'Token manquant.' });
  try {
    const result = await User.findOneAndUpdate(
      { emailVerifyToken: token, emailVerified: false },
      { emailVerified: true, emailVerifyToken: null, status: 'active' },
      { new: true }
    );
    if (!result) return res.status(400).json({ error: 'Token invalide ou déjà utilisé.' });
    res.json({ message: 'Email vérifié avec succès. Vous pouvez vous connecter.' });
  } catch (err) {
    res.status(500).json({ error: 'Erreur serveur.' });
  }
});

// ─── GET /api/auth/me ─────────────────────────────────────────
router.get('/me', authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('-passwordHash -emailVerifyToken -passwordResetToken');
    if (!user) return res.status(404).json({ error: 'Utilisateur introuvable.' });
    res.json({ user });
  } catch (err) {
    res.status(500).json({ error: 'Erreur serveur.' });
  }
});

module.exports = router;
