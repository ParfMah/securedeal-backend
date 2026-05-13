/**
 * SECUREDEAL — Modèles MongoDB: Conversation, Message, Notification, AuditLog, KycDocument
 */
'use strict';

const mongoose = require('mongoose');

// ─── Conversation ─────────────────────────────────────────────
const conversationSchema = new mongoose.Schema({
  buyerId:       { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  vendorId:      { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  transactionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Transaction', default: null },
}, { timestamps: true });

conversationSchema.index({ buyerId: 1, vendorId: 1 });

const Conversation = mongoose.model('Conversation', conversationSchema);

// ─── Message ──────────────────────────────────────────────────
const messageSchema = new mongoose.Schema({
  conversationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Conversation', required: true },
  senderId:       { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  content:        { type: String, required: true, maxlength: 2000 },
  attachments:    { type: [String], default: [] },
  isRead:         { type: Boolean, default: false },
  readAt:         { type: Date, default: null },
  fraudDetected:  { type: Boolean, default: false },
}, { timestamps: true });

messageSchema.index({ conversationId: 1, createdAt: 1 });

const Message = mongoose.model('Message', messageSchema);

// ─── Notification ─────────────────────────────────────────────
const notificationSchema = new mongoose.Schema({
  userId:  { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  type:    { type: String, required: true },
  title:   { type: String, required: true },
  message: { type: String, default: '' },
  isRead:  { type: Boolean, default: false },
  readAt:  { type: Date, default: null },
}, { timestamps: true });

notificationSchema.index({ userId: 1, createdAt: -1 });

const Notification = mongoose.model('Notification', notificationSchema);

// ─── AuditLog ─────────────────────────────────────────────────
const auditLogSchema = new mongoose.Schema({
  userId:     { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  action:     { type: String, required: true },
  entityType: { type: String, default: null },
  entityId:   { type: String, default: null },
  newValues:  { type: mongoose.Schema.Types.Mixed, default: null },
  ipAddress:  { type: String, default: null },
}, { timestamps: true });

auditLogSchema.index({ createdAt: -1 });

const AuditLog = mongoose.model('AuditLog', auditLogSchema);

// ─── KycDocument ──────────────────────────────────────────────
const kycDocumentSchema = new mongoose.Schema({
  userId:   { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  docType:  { type: String, default: 'other' },
  filename: { type: String, required: true },
  filepath: { type: String, required: true },
  fileSize: { type: Number, default: 0 },
  mimeType: { type: String, default: null },
}, { timestamps: true });

const KycDocument = mongoose.model('KycDocument', kycDocumentSchema);

module.exports = { Conversation, Message, Notification, AuditLog, KycDocument };
