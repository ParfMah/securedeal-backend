/**
 * SECUREDEAL — Service Email Nodemailer
 * Templates HTML premium pour tous les emails automatiques
 */
'use strict';

const nodemailer = require('nodemailer');
const logger     = require('../utils/logger');

// ─── Transporter ─────────────────────────────────────────────
const transporter = nodemailer.createTransport({
  host:   process.env.SMTP_HOST   || 'smtp.sendgrid.net',
  port:   parseInt(process.env.SMTP_PORT) || 587,
  secure: process.env.SMTP_SECURE === 'true',
  auth: {
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
  },
  pool: true,
  maxConnections: 5,
  rateDelta: 1000,
  rateLimit: 5,
});

const FROM_EMAIL = process.env.SMTP_FROM_EMAIL || 'noreply@securedeal.io';
const FROM_NAME  = process.env.SMTP_FROM_NAME  || 'SecureDeal';
const FRONT_URL  = process.env.FRONTEND_URL    || 'https://securedeal.io';

// ─── Wrapper email HTML ────────────────────────────────────────
function emailWrapper(content, preheader = '') {
  return `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>SecureDeal</title>
  <meta name="x-apple-disable-message-reformatting">
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { background: #F1F5F9; font-family: 'Helvetica Neue', Arial, sans-serif; color: #334155; }
    .wrapper { max-width: 600px; margin: 40px auto; background: white; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 24px rgba(10,37,64,0.08); }
    .header { background: linear-gradient(135deg, #061A2E 0%, #0A2540 50%, #0D3B6E 100%); padding: 36px 40px; text-align: center; }
    .header-logo { font-family: 'Helvetica Neue', Arial, sans-serif; font-size: 22px; font-weight: 800; color: white; letter-spacing: -0.5px; }
    .header-logo span { color: #00D4FF; font-weight: 300; letter-spacing: 3px; }
    .header-tagline { color: rgba(255,255,255,0.45); font-size: 11px; text-transform: uppercase; letter-spacing: 2px; margin-top: 6px; }
    .body { padding: 40px; }
    .greeting { font-size: 24px; font-weight: 700; color: #0A2540; margin-bottom: 16px; }
    .text { font-size: 15px; line-height: 1.7; color: #475569; margin-bottom: 16px; }
    .btn { display: inline-block; padding: 14px 32px; background: linear-gradient(135deg, #0A2540, #1E6BB8); color: white !important; text-decoration: none; border-radius: 10px; font-weight: 700; font-size: 15px; margin: 20px 0; }
    .info-box { background: #F8FAFB; border: 1px solid #E2E8F0; border-radius: 12px; padding: 20px 24px; margin: 24px 0; }
    .info-row { display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px solid #E2E8F0; font-size: 14px; }
    .info-row:last-child { border-bottom: none; }
    .info-label { color: #94A3B8; font-weight: 500; }
    .info-value { font-weight: 700; color: #0A2540; font-family: 'Courier New', monospace; }
    .amount-box { background: rgba(0,212,255,0.06); border: 1px solid rgba(0,212,255,0.2); border-radius: 12px; padding: 20px 24px; text-align: center; margin: 20px 0; }
    .amount-label { font-size: 12px; color: #94A3B8; text-transform: uppercase; letter-spacing: 1px; }
    .amount-value { font-size: 32px; font-weight: 800; color: #0A2540; margin: 8px 0; font-family: 'Courier New', monospace; }
    .warning { background: rgba(239,68,68,0.06); border-left: 4px solid #EF4444; padding: 16px 20px; border-radius: 0 12px 12px 0; margin: 20px 0; font-size: 13px; color: #64748B; line-height: 1.6; }
    .footer { background: #F8FAFB; padding: 28px 40px; text-align: center; border-top: 1px solid #E2E8F0; }
    .footer-text { font-size: 12px; color: #94A3B8; line-height: 1.7; }
    .footer-links a { color: #64748B; text-decoration: none; margin: 0 8px; font-size: 12px; }
    .divider { height: 1px; background: #E2E8F0; margin: 20px 0; }
    .status-badge { display: inline-block; padding: 6px 16px; border-radius: 999px; font-size: 13px; font-weight: 700; }
    .status-success { background: rgba(16,185,129,0.1); color: #059669; }
    .status-transit { background: rgba(59,130,246,0.1); color: #2563EB; }
    .status-pending { background: rgba(245,158,11,0.1); color: #D97706; }
  </style>
</head>
<body>
  ${preheader ? `<div style="display:none;max-height:0;overflow:hidden;color:transparent">${preheader}</div>` : ''}
  <div class="wrapper">
    <div class="header">
      <div class="header-logo">SECURE<span>DEAL</span></div>
      <div class="header-tagline">Plateforme Internationale Sécurisée</div>
    </div>
    <div class="body">${content}</div>
    <div class="footer">
      <div class="footer-links">
        <a href="${FRONT_URL}">Accueil</a>
        <a href="${FRONT_URL}/pages/tracking.html">Suivi commande</a>
        <a href="${FRONT_URL}/pages/contact.html">Support</a>
        <a href="${FRONT_URL}/pages/legal/mentions-legales.html">Mentions légales</a>
      </div>
      <div class="footer-text" style="margin-top:16px">
        SecureDeal agit comme intermédiaire sécurisé. Ne partagez jamais votre IBAN hors plateforme.<br>
        © ${new Date().getFullYear()} SecureDeal SAS. Tous droits réservés.
      </div>
    </div>
  </div>
</body>
</html>`;
}

// ─── Templates ─────────────────────────────────────────────────
const TEMPLATES = {
  email_verify: (d) => ({
    subject: '✉️ Vérifiez votre adresse email — SecureDeal',
    preheader: 'Cliquez pour activer votre compte SecureDeal',
    html: emailWrapper(`
      <div class="greeting">Bienvenue sur SecureDeal, ${d.firstname} !</div>
      <p class="text">Merci de vous être inscrit sur SecureDeal, la plateforme internationale de commerce sécurisé. Pour activer votre compte, cliquez sur le bouton ci-dessous.</p>
      <div style="text-align:center">
        <a href="${d.url}" class="btn">✓ Vérifier mon email</a>
      </div>
      <p class="text" style="font-size:13px;color:#94A3B8">Ce lien expire dans 24 heures. Si vous n'êtes pas à l'origine de cette inscription, ignorez cet email.</p>
      <div class="warning">⚠️ <strong>Sécurité :</strong> SecureDeal ne vous demandera jamais votre mot de passe par email. Ne partagez jamais vos identifiants.</div>
    `, 'Activez votre compte SecureDeal'),
  }),

  transaction_created: (d) => ({
    subject: `📋 Transaction créée — ${d.reference}`,
    preheader: `Votre transaction ${d.reference} a été créée avec succès`,
    html: emailWrapper(`
      <div class="greeting">Transaction créée avec succès</div>
      <p class="text">Votre transaction SecureDeal a été enregistrée. Voici les détails :</p>
      <div class="info-box">
        <div class="info-row"><span class="info-label">Référence</span><span class="info-value">${d.reference}</span></div>
        <div class="info-row"><span class="info-label">Produit</span><span class="info-value">${d.product || '—'}</span></div>
        <div class="info-row"><span class="info-label">Montant total</span><span class="info-value">${d.amount ? `€ ${parseFloat(d.amount).toLocaleString('fr-FR', {minimumFractionDigits:2})}` : '—'}</span></div>
        <div class="info-row"><span class="info-label">Acompte requis (50%)</span><span class="info-value">${d.amount ? `€ ${(parseFloat(d.amount)*0.5).toLocaleString('fr-FR', {minimumFractionDigits:2})}` : '—'}</span></div>
      </div>
      <p class="text">L'acompte doit être versé <strong>exclusivement via SecureDeal</strong>. Vous recevrez les coordonnées de paiement sécurisées dans votre espace personnel.</p>
      <div style="text-align:center"><a href="${FRONT_URL}/pages/tracking.html?id=${d.reference}" class="btn">📡 Suivre ma transaction</a></div>
      <div class="warning">⚠️ <strong>Important :</strong> Ne versez aucun paiement en dehors de la plateforme SecureDeal. Tout paiement externe ne sera pas couvert par notre garantie escrow.</div>
    `),
  }),

  acompte_received: (d) => ({
    subject: `💰 Acompte reçu — ${d.reference}`,
    preheader: `Votre acompte de ${d.amount} a été sécurisé`,
    html: emailWrapper(`
      <div class="greeting">Acompte reçu et sécurisé ✅</div>
      <p class="text">Nous avons bien reçu votre acompte pour la transaction <strong>${d.reference}</strong>. Les fonds sont maintenant sécurisés en escrow.</p>
      <div class="amount-box">
        <div class="amount-label">Acompte sécurisé en escrow</div>
        <div class="amount-value">€ ${d.amount}</div>
        <div style="font-size:12px;color:#94A3B8;margin-top:4px">Transaction #${d.reference}</div>
      </div>
      <p class="text">SecureDeal conserve les fonds jusqu'à la confirmation de livraison. Le produit va maintenant être récupéré chez le vendeur.</p>
      <div style="text-align:center"><a href="${FRONT_URL}/pages/tracking.html?id=${d.reference}" class="btn">📡 Suivre ma commande</a></div>
    `),
  }),

  product_shipped: (d) => ({
    subject: `🚛 Votre commande est en transit — ${d.reference}`,
    preheader: 'Votre produit est en route !',
    html: emailWrapper(`
      <div class="greeting">Votre commande est en transit 🚛</div>
      <p class="text">Excellente nouvelle ! Votre produit a été récupéré et est maintenant en route vers sa destination.</p>
      <div class="info-box">
        <div class="info-row"><span class="info-label">Transaction</span><span class="info-value">${d.reference}</span></div>
        <div class="info-row"><span class="info-label">Statut</span><span class="info-value"><span class="status-badge status-transit">🚛 En transit</span></span></div>
        <div class="info-row"><span class="info-label">ETA estimée</span><span class="info-value">${d.eta || 'À confirmer'}</span></div>
        ${d.trackingNum ? `<div class="info-row"><span class="info-label">N° de suivi transporteur</span><span class="info-value">${d.trackingNum}</span></div>` : ''}
      </div>
      <div style="text-align:center"><a href="${FRONT_URL}/pages/tracking.html?id=${d.reference}" class="btn">📡 Suivi temps réel</a></div>
    `),
  }),

  delivered: (d) => ({
    subject: `✅ Livraison confirmée — ${d.reference}`,
    preheader: 'Votre commande a été livrée',
    html: emailWrapper(`
      <div class="greeting">Livraison confirmée ✅</div>
      <p class="text">Votre commande <strong>${d.reference}</strong> a été livrée et la signature de réception a été obtenue.</p>
      <div class="info-box">
        <div class="info-row"><span class="info-label">Statut</span><span class="info-value"><span class="status-badge status-success">✅ Livré</span></span></div>
        <div class="info-row"><span class="info-label">Date de livraison</span><span class="info-value">${d.deliveryDate || new Date().toLocaleDateString('fr-FR')}</span></div>
      </div>
      <p class="text">Le solde restant de la transaction sera débité de votre compte et le vendeur sera payé sous 48 heures. Votre quittance PDF est disponible dans votre espace.</p>
      <div style="text-align:center"><a href="${FRONT_URL}/pages/dashboard/buyer.html" class="btn">📄 Télécharger ma quittance</a></div>
    `),
  }),

  vendor_paid: (d) => ({
    subject: `💸 Paiement effectué — ${d.reference}`,
    preheader: `${d.amount} virés sur votre compte bancaire`,
    html: emailWrapper(`
      <div class="greeting">Paiement effectué 💸</div>
      <p class="text">La livraison a été confirmée. Votre paiement net a été viré sur votre compte bancaire.</p>
      <div class="amount-box">
        <div class="amount-label">Montant net viré</div>
        <div class="amount-value">€ ${d.amount}</div>
        <div style="font-size:12px;color:#94A3B8;margin-top:4px">Commission SecureDeal (1.2%) déduite</div>
      </div>
      <div class="info-box">
        <div class="info-row"><span class="info-label">Transaction</span><span class="info-value">${d.reference}</span></div>
        <div class="info-row"><span class="info-label">Montant brut</span><span class="info-value">€ ${d.gross}</span></div>
        <div class="info-row"><span class="info-label">Commission (1.2%)</span><span class="info-value" style="color:#EF4444">- € ${d.commission}</span></div>
        <div class="info-row"><span class="info-label">Net reçu</span><span class="info-value" style="color:#059669">€ ${d.amount}</span></div>
      </div>
      <div style="text-align:center"><a href="${FRONT_URL}/pages/dashboard/vendor.html" class="btn">📊 Mon espace vendeur</a></div>
    `),
  }),

  password_reset: (d) => ({
    subject: '🔑 Réinitialisation de mot de passe — SecureDeal',
    preheader: 'Lien valable 30 minutes',
    html: emailWrapper(`
      <div class="greeting">Réinitialisation de mot de passe</div>
      <p class="text">Bonjour ${d.firstname},<br>Vous avez demandé la réinitialisation de votre mot de passe SecureDeal. Cliquez ci-dessous pour choisir un nouveau mot de passe.</p>
      <div style="text-align:center"><a href="${d.url}" class="btn">🔑 Réinitialiser mon mot de passe</a></div>
      <p class="text" style="font-size:13px;color:#94A3B8">Ce lien expire dans <strong>30 minutes</strong>. Si vous n'avez pas fait cette demande, ignorez cet email.</p>
      <div class="warning">⚠️ SecureDeal ne vous demandera jamais votre mot de passe par téléphone ou par email.</div>
    `),
  }),

  fraud_alert: (d) => ({
    subject: '🚨 Alerte sécurité — SecureDeal',
    preheader: 'Action suspecte détectée sur votre compte',
    html: emailWrapper(`
      <div class="greeting" style="color:#EF4444">🚨 Alerte sécurité</div>
      <p class="text">Une activité suspecte a été détectée sur votre compte SecureDeal.</p>
      <div class="info-box">
        <div class="info-row"><span class="info-label">Type d'alerte</span><span class="info-value">${d.alertType}</span></div>
        <div class="info-row"><span class="info-label">Date/Heure</span><span class="info-value">${new Date().toLocaleString('fr-FR')}</span></div>
        <div class="info-row"><span class="info-label">IP détectée</span><span class="info-value">${d.ip || '—'}</span></div>
      </div>
      <p class="text">Si vous n'êtes pas à l'origine de cette action, contactez immédiatement notre équipe de sécurité.</p>
      <div style="text-align:center"><a href="${FRONT_URL}/pages/contact.html" class="btn" style="background:linear-gradient(135deg,#EF4444,#DC2626)">🚨 Contacter le support sécurité</a></div>
    `),
  }),

  kyc_approved: (d) => ({
    subject: '✅ Identité vérifiée — SecureDeal',
    preheader: 'Votre compte est maintenant entièrement vérifié',
    html: emailWrapper(`
      <div class="greeting">Votre compte est vérifié ✅</div>
      <p class="text">Bonjour ${d.firstname},<br>Votre identité a été vérifiée avec succès par l'équipe SecureDeal. Vous pouvez maintenant effectuer des transactions.</p>
      <div style="text-align:center;padding:20px 0"><div style="font-size:4rem">🎉</div></div>
      <div style="text-align:center"><a href="${FRONT_URL}/pages/auth/login.html" class="btn">Accéder à mon espace</a></div>
    `),
  }),

  kyc_rejected: (d) => ({
    subject: '❌ Documents KYC rejetés — SecureDeal',
    preheader: 'Vos documents nécessitent une correction',
    html: emailWrapper(`
      <div class="greeting">Documents à corriger</div>
      <p class="text">Bonjour ${d.firstname},<br>Malheureusement, nous n'avons pas pu valider vos documents d'identité pour la raison suivante :</p>
      <div class="info-box" style="border-color:rgba(239,68,68,0.3)">
        <p style="color:#EF4444;font-weight:600">${d.reason || 'Document illisible ou incomplet.'}</p>
      </div>
      <p class="text">Veuillez soumettre de nouveaux documents depuis votre espace personnel.</p>
      <div style="text-align:center"><a href="${FRONT_URL}/pages/auth/login.html" class="btn">Renvoyer mes documents</a></div>
    `),
  }),
};

// ─── Fonction principale d'envoi ───────────────────────────────
async function sendEmail({ to, subject, template, data = {}, html: customHtml }) {
  if (!to) { logger.warn('sendEmail: destinataire manquant'); return; }

  let emailContent;
  if (template && TEMPLATES[template]) {
    const rendered = TEMPLATES[template](data);
    emailContent = {
      subject: subject || rendered.subject,
      html:    rendered.html,
    };
  } else {
    emailContent = { subject: subject || 'SecureDeal', html: customHtml || emailWrapper(`<p class="text">${data.message || ''}</p>`) };
  }

  const mailOptions = {
    from:    `"${FROM_NAME}" <${FROM_EMAIL}>`,
    to,
    subject: emailContent.subject,
    html:    emailContent.html,
  };

  try {
    if (!process.env.SMTP_USER) {
      logger.info(`[EMAIL MOCK] To: ${to} | Subject: ${emailContent.subject}`);
      return { messageId: 'mock-' + Date.now() };
    }
    const info = await transporter.sendMail(mailOptions);
    logger.info(`Email envoyé: ${to} — ${emailContent.subject} [${info.messageId}]`);
    return info;
  } catch (err) {
    logger.error(`Erreur envoi email à ${to}: ${err.message}`);
    throw err;
  }
}

module.exports = { sendEmail, TEMPLATES };
