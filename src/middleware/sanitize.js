/**
 * SECUREDEAL — Middleware Sanitisation Anti-XSS
 */
'use strict';
const xss = require('xss');

const XSS_OPTS = {
  whiteList: {},
  stripIgnoreTag: true,
  stripIgnoreTagBody: ['script', 'style'],
};

function sanitizeValue(val) {
  if (typeof val === 'string') return xss(val.trim(), XSS_OPTS);
  if (Array.isArray(val))      return val.map(sanitizeValue);
  if (val && typeof val === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(val)) out[k] = sanitizeValue(v);
    return out;
  }
  return val;
}

function sanitize(req, res, next) {
  if (req.body)   req.body   = sanitizeValue(req.body);
  if (req.query)  req.query  = sanitizeValue(req.query);
  if (req.params) req.params = sanitizeValue(req.params);
  next();
}

module.exports = { sanitize };
