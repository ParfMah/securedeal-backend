/**
 * SECUREDEAL — Modèles MongoDB: Category, Product, Transaction, TrackingEvent, Payment
 */
'use strict';

const mongoose = require('mongoose');

// ─── Category ─────────────────────────────────────────────────
const categorySchema = new mongoose.Schema({
  slug:   { type: String, required: true, unique: true },
  nameFr: { type: String, required: true },
  emoji:  { type: String, default: '' },
}, { timestamps: true });

const Category = mongoose.model('Category', categorySchema);

// ─── Product ──────────────────────────────────────────────────
const productSchema = new mongoose.Schema({
  vendorId:        { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  categoryId:      { type: mongoose.Schema.Types.ObjectId, ref: 'Category', required: true },
  title:           { type: String, required: true, trim: true },
  description:     { type: String, default: '' },
  brand:           { type: String, default: null },
  model:           { type: String, default: null },
  year:            { type: Number, default: null },
  conditionState:  { type: String, default: 'used' },
  price:           { type: Number, required: true },
  currency:        { type: String, default: 'EUR' },
  negotiable:      { type: Boolean, default: false },
  availability:    { type: String, default: 'available' },
  pickupMode:      { type: String, default: 'securedeal' },
  locationCity:    { type: String, default: null },
  locationCountry: { type: String, default: 'FR' },
  images:          { type: [String], default: [] },
  status:          { type: String, enum: ['active','review','deactivated','rejected'], default: 'review' },
  rejectedReason:  { type: String, default: null },
  viewsCount:      { type: Number, default: 0 },
}, { timestamps: true });

productSchema.index({ status: 1, vendorId: 1 });
productSchema.index({ categoryId: 1, status: 1 });
productSchema.index({ title: 'text', description: 'text' });

const Product = mongoose.model('Product', productSchema);

// ─── Transaction ──────────────────────────────────────────────
const TRANSACTION_STATUSES = [
  'created','acompte_pending','acompte_paid','pickup_pending','pickup_done',
  'in_transit','customs','delivery_pending','delivered','completed','cancelled','disputed'
];

const transactionSchema = new mongoose.Schema({
  reference:       { type: String, required: true, unique: true },
  buyerId:         { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  vendorId:        { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  productId:       { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  amountTotal:     { type: Number, required: true },
  currency:        { type: String, default: 'EUR' },
  acomptePct:      { type: Number, default: 50 },
  acompteAmount:   { type: Number, default: 0 },
  soldeAmount:     { type: Number, default: 0 },
  deliveryAddress: { type: String, default: null },
  notes:           { type: String, default: null },
  qrCodeData:      { type: String, default: null },
  status:          { type: String, enum: TRANSACTION_STATUSES, default: 'created' },
  escrowLocked:    { type: Boolean, default: false },
  acomptePaidAt:   { type: Date, default: null },
  vendorPaid:      { type: Boolean, default: false },
  vendorPaidAt:    { type: Date, default: null },
  estimatedEta:    { type: Date, default: null },
  actualDelivery:  { type: Date, default: null },
  locationCity:    { type: String, default: null },
  locationCountry: { type: String, default: null },
}, { timestamps: true });

transactionSchema.index({ buyerId: 1, status: 1 });
transactionSchema.index({ vendorId: 1, status: 1 });
transactionSchema.index({ reference: 1 });

const Transaction = mongoose.model('Transaction', transactionSchema);

// ─── TrackingEvent ────────────────────────────────────────────
const trackingEventSchema = new mongoose.Schema({
  transactionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Transaction', required: true },
  eventType:     { type: String, required: true },
  eventLabel:    { type: String, required: true },
  eventDetail:   { type: String, default: null },
  location:      { type: String, default: null },
  performedBy:   { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  performedRole: { type: String, default: null },
  isMilestone:   { type: Boolean, default: false },
}, { timestamps: true });

trackingEventSchema.index({ transactionId: 1, createdAt: 1 });

const TrackingEvent = mongoose.model('TrackingEvent', trackingEventSchema);

// ─── Payment ──────────────────────────────────────────────────
const paymentSchema = new mongoose.Schema({
  transactionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Transaction', required: true },
  paymentType:   { type: String, required: true }, // acompte, solde, vendor_payout
  amount:        { type: Number, required: true },
  status:        { type: String, enum: ['pending','completed','failed','refunded'], default: 'pending' },
  bankReference: { type: String, default: null },
  completedAt:   { type: Date, default: null },
}, { timestamps: true });

const Payment = mongoose.model('Payment', paymentSchema);

module.exports = { Category, Product, Transaction, TrackingEvent, Payment };
