/**
 * SECUREDEAL — Modèle User (MongoDB/Mongoose)
 */
'use strict';

const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  role:                  { type: String, enum: ['buyer','vendor','admin'], required: true },
  firstname:             { type: String, required: true, trim: true },
  lastname:              { type: String, required: true, trim: true },
  email:                 { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash:          { type: String, required: true },
  phone:                 { type: String, default: null },
  address:               { type: String, default: null },
  city:                  { type: String, default: null },
  zip:                   { type: String, default: null },
  country:               { type: String, default: 'FR' },
  nationality:           { type: String, default: null },
  birthdate:             { type: Date, default: null },
  companyName:           { type: String, default: null },
  sellerType:            { type: String, default: null },
  locationCountry:       { type: String, default: null },
  preferredLanguage:     { type: String, default: 'fr' },

  // Auth
  emailVerified:         { type: Boolean, default: false },
  emailVerifyToken:      { type: String, default: null },
  passwordResetToken:    { type: String, default: null },
  passwordResetExpiresAt:{ type: Date, default: null },

  // Status
  status:    { type: String, enum: ['pending','active','suspended','banned'], default: 'pending' },
  kycStatus: { type: String, enum: ['pending','submitted','verified','rejected'], default: 'pending' },
  trustScore:{ type: Number, default: 0 },

  // KYC
  kycVerifiedAt:   { type: Date, default: null },
  kycRejectedAt:   { type: Date, default: null },
  kycRejectReason: { type: String, default: null },

  // Suspension
  suspendedReason: { type: String, default: null },
  suspendedAt:     { type: Date, default: null },

  // Login
  lastLoginAt: { type: Date, default: null },
  lastLoginIp: { type: String, default: null },

}, { timestamps: true });

userSchema.index({ status: 1, kycStatus: 1 });

module.exports = mongoose.model('User', userSchema);
