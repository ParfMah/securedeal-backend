/**
 * SECUREDEAL — Routes Produits (MongoDB)
 */
'use strict';

const router   = require('express').Router();
const { Product, Category } = require('../models/index');
const { authMiddleware, requireRole, requireVerified } = require('../middleware/auth');
const logger   = require('../utils/logger');
const { body, validationResult } = require('express-validator');
const { paginate } = require('../config/database');

// ─── GET /api/products ─────────────────────────────────────────
router.get('/', async (req, res) => {
  try {
    const { page=1, limit=20, category, country, minPrice, maxPrice, status='active', search, sort='recent' } = req.query;
    const { limit: lim, skip } = paginate(page, limit);

    const filter = { status };
    if (country)  filter.locationCountry = country;
    if (minPrice || maxPrice) {
      filter.price = {};
      if (minPrice) filter.price.$gte = parseFloat(minPrice);
      if (maxPrice) filter.price.$lte = parseFloat(maxPrice);
    }
    if (search) filter.$text = { $search: search };

    // Category filter by slug
    if (category) {
      const cat = await Category.findOne({ slug: category });
      if (cat) filter.categoryId = cat._id;
    }

    const sortMap = { recent: { createdAt: -1 }, 'price-asc': { price: 1 }, 'price-desc': { price: -1 } };
    const sortObj = sortMap[sort] || sortMap.recent;

    const [products, total] = await Promise.all([
      Product.find(filter)
        .sort(sortObj)
        .skip(skip)
        .limit(lim)
        .populate('categoryId', 'slug nameFr emoji')
        .populate('vendorId', 'firstname lastname trustScore'),
      Product.countDocuments(filter),
    ]);

    res.setHeader('X-Total-Count', total);
    res.json({ products, total, page: parseInt(page) });
  } catch (err) {
    logger.error(`GET /products: ${err.message}`);
    res.status(500).json({ error: 'Erreur serveur.' });
  }
});

// ─── GET /api/products/:id ──────────────────────────────────────
router.get('/:id', async (req, res) => {
  try {
    const product = await Product.findById(req.params.id)
      .populate('categoryId', 'slug nameFr emoji')
      .populate('vendorId', 'firstname lastname trustScore kycStatus companyName sellerType locationCountry createdAt');
    if (!product) return res.status(404).json({ error: 'Produit introuvable.' });
    await Product.updateOne({ _id: req.params.id }, { $inc: { viewsCount: 1 } });
    res.json({ product });
  } catch (err) {
    res.status(500).json({ error: 'Erreur serveur.' });
  }
});

// ─── POST /api/products ─────────────────────────────────────────
router.post('/', authMiddleware, requireRole('vendor'), requireVerified,
  [body('title').trim().isLength({ min: 5, max: 300 }), body('price').isFloat({ min: 1 })],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(422).json({ error: 'Données invalides.', details: errors.array() });

    const { title, description, brand, model, year, conditionState, price, currency='EUR',
            negotiable=false, availability, pickupMode='securedeal', locationCity,
            locationCountry, categoryId, images=[] } = req.body;
    try {
      const product = await Product.create({
        vendorId: req.user.id, categoryId, title, description,
        brand: brand||null, model: model||null, year: year||null,
        conditionState, price, currency, negotiable, availability, pickupMode,
        locationCity: locationCity||null, locationCountry: locationCountry||'FR',
        images, status: 'review',
      });

      logger.info(`Produit créé: ${product._id} par ${req.user.id}`);
      res.status(201).json({ product });
    } catch (err) {
      logger.error(`POST /products: ${err.message}`);
      res.status(500).json({ error: 'Erreur lors de la publication.' });
    }
  }
);

// ─── PATCH /api/products/:id/status (admin) ────────────────────
router.patch('/:id/status', authMiddleware, requireRole('admin'), async (req, res) => {
  const { status, reason } = req.body;
  const VALID = ['active','review','deactivated','rejected'];
  if (!VALID.includes(status)) return res.status(400).json({ error: 'Statut invalide.' });
  try {
    await Product.updateOne({ _id: req.params.id }, { status, rejectedReason: reason||null });
    res.json({ message: 'Statut mis à jour.' });
  } catch (err) {
    res.status(500).json({ error: 'Erreur serveur.' });
  }
});

module.exports = router;
