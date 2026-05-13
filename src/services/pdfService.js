/**
 * SECUREDEAL — Service Génération PDF Premium
 * Quittances acheteur, rapports vendeur, preuves de livraison
 */
'use strict';

const PDFDocument = require('pdfkit');
const QRCode      = require('qrcode');
const path        = require('path');
const fs          = require('fs');
const { v4: uuidv4 } = require('uuid');
const logger      = require('../utils/logger');

const UPLOADS_DIR = path.join(__dirname, '../../uploads/pdf');
if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });

// Palette couleurs SecureDeal
const COLORS = {
  navy:    '#0A2540',
  blue:    '#1E6BB8',
  cyan:    '#00B8DC',
  grey:    '#64748B',
  light:   '#F1F5F9',
  border:  '#E2E8F0',
  success: '#10B981',
  white:   '#FFFFFF',
};

/** Formate un montant en euros */
const fmt = (n) => `€ ${parseFloat(n || 0).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Génère le QR code en buffer PNG */
async function genQR(data) {
  return QRCode.toBuffer(data, { width: 100, margin: 1, color: { dark: '#0A2540', light: '#FFFFFF' } });
}

// ─── En-tête commune ─────────────────────────────────────────
function drawHeader(doc, title, reference) {
  // Fond dégradé header
  doc.rect(0, 0, doc.page.width, 120).fill(COLORS.navy);
  doc.rect(0, 115, doc.page.width, 6).fill(COLORS.cyan);

  // Logo texte
  doc.font('Helvetica-Bold').fontSize(20).fillColor(COLORS.white)
     .text('SECURE', 50, 35, { continued: true })
     .font('Helvetica').fontSize(20).fillColor(COLORS.cyan)
     .text('DEAL');

  doc.font('Helvetica').fontSize(8).fillColor('rgba(255,255,255,0.45)')
     .text('PLATEFORME INTERNATIONALE SÉCURISÉE', 50, 58);

  // Titre document
  doc.font('Helvetica-Bold').fontSize(14).fillColor(COLORS.white)
     .text(title, doc.page.width - 250, 35, { width: 200, align: 'right' });

  doc.font('Helvetica').fontSize(9).fillColor(COLORS.cyan)
     .text(`Réf: ${reference}`, doc.page.width - 250, 56, { width: 200, align: 'right' });

  doc.font('Helvetica').fontSize(8).fillColor('rgba(255,255,255,0.4)')
     .text(`Émis le ${new Date().toLocaleDateString('fr-FR')} à ${new Date().toLocaleTimeString('fr-FR')}`,
       doc.page.width - 250, 70, { width: 200, align: 'right' });
}

// ─── Pied de page commun ─────────────────────────────────────
function drawFooter(doc) {
  const y = doc.page.height - 70;
  doc.rect(0, y, doc.page.width, 70).fill(COLORS.light);
  doc.moveTo(0, y).lineTo(doc.page.width, y).stroke(COLORS.border);

  doc.font('Helvetica').fontSize(7).fillColor(COLORS.grey)
     .text('SecureDeal agit comme intermédiaire sécurisé. Ce document est une preuve de transaction officielle.', 50, y + 16, { align: 'center' })
     .text('SecureDeal n\'est pas responsable des accords conclus hors plateforme.', 50, y + 28, { align: 'center' })
     .text('© ' + new Date().getFullYear() + ' SecureDeal SAS — support@securedeal.io — securedeal.io', 50, y + 40, { align: 'center' });
}

// ─── Section info (boîte) ────────────────────────────────────
function drawInfoBox(doc, x, y, width, height, title, rows) {
  // Box
  doc.rect(x, y, width, height).fillAndStroke(COLORS.light, COLORS.border);
  // Titre box
  doc.rect(x, y, width, 22).fill(COLORS.navy);
  doc.font('Helvetica-Bold').fontSize(8).fillColor(COLORS.white)
     .text(title.toUpperCase(), x + 10, y + 7);
  // Lignes
  let rowY = y + 30;
  rows.forEach(([label, value], i) => {
    if (i % 2 === 0) doc.rect(x, rowY, width, 18).fill('#FAFBFC');
    doc.font('Helvetica').fontSize(8).fillColor(COLORS.grey)
       .text(label, x + 10, rowY + 5, { width: width * 0.45 });
    doc.font('Helvetica-Bold').fontSize(8).fillColor(COLORS.navy)
       .text(String(value), x + width * 0.5, rowY + 5, { width: width * 0.45, align: 'right' });
    rowY += 18;
  });
  return rowY;
}

// ─── QUITTANCE ACHETEUR ───────────────────────────────────────
async function generateReceiptPDF(txn) {
  return new Promise(async (resolve, reject) => {
    try {
      const filename = `receipt_${txn.reference}_${uuidv4().slice(0,8)}.pdf`;
      const filepath = path.join(UPLOADS_DIR, filename);
      const doc      = new PDFDocument({ size: 'A4', margin: 50 });
      const stream   = fs.createWriteStream(filepath);
      doc.pipe(stream);

      // ── Header ──
      drawHeader(doc, 'QUITTANCE D\'ACHAT', txn.reference);

      let y = 145;

      // ── ID Transaction + QR ──
      const qrBuffer = await genQR(`https://securedeal.io/verify/${txn.reference}`);
      doc.image(qrBuffer, doc.page.width - 130, y, { width: 90, height: 90 });

      doc.font('Helvetica-Bold').fontSize(22).fillColor(COLORS.navy)
         .text(txn.reference, 50, y, { width: 340 });
      doc.font('Helvetica').fontSize(9).fillColor(COLORS.grey)
         .text('Numéro de transaction officiel SecureDeal', 50, y + 28);

      // Statut badge
      doc.roundedRect(50, y + 45, 120, 20, 10)
         .fill(txn.status === 'delivered' ? '#DCFCE7' : '#DBEAFE');
      doc.font('Helvetica-Bold').fontSize(8)
         .fillColor(txn.status === 'delivered' ? COLORS.success : COLORS.blue)
         .text(txn.status === 'delivered' ? '✓ LIVRÉ ET CONFIRMÉ' : '● EN COURS', 55, y + 50, { width: 110, align: 'center' });

      y += 110;

      // ── Parties ──
      const colW = (doc.page.width - 110) / 2;
      drawInfoBox(doc, 50, y, colW, 110, 'ACHETEUR', [
        ['Nom', txn.buyer_name || '—'],
        ['Email', txn.buyer_email || '—'],
        ['Pays', txn.buyer_country || '—'],
      ]);
      drawInfoBox(doc, 60 + colW, y, colW, 110, 'VENDEUR', [
        ['Nom', txn.vendor_name || '—'],
        ['Email', txn.vendor_email || '—'],
        ['Pays', txn.vendor_country || '—'],
      ]);
      y += 125;

      // ── Produit ──
      drawInfoBox(doc, 50, y, doc.page.width - 100, 80, 'PRODUIT', [
        ['Désignation', txn.product_title || '—'],
        ['Catégorie', txn.category_name || '—'],
        ['État', txn.condition_state || '—'],
        ['N° annonce', txn.product_id?.slice(0,8).toUpperCase() || '—'],
      ]);
      y += 95;

      // ── Montants ──
      drawInfoBox(doc, 50, y, doc.page.width - 100, 110, 'DÉTAIL FINANCIER', [
        ['Prix total', fmt(txn.amount_total)],
        ['Acompte versé (50%)', fmt(txn.acompte_amount)],
        ['Solde à la livraison', fmt(txn.solde_amount)],
        ['Commission SecureDeal (1.2%)', fmt(txn.commission_amount)],
      ]);

      // Montant total encadré
      y += 125;
      doc.rect(50, y, doc.page.width - 100, 50).fillAndStroke(COLORS.navy, COLORS.navy);
      doc.font('Helvetica').fontSize(10).fillColor(COLORS.white)
         .text('MONTANT TOTAL DE LA TRANSACTION', 70, y + 10);
      doc.font('Helvetica-Bold').fontSize(20).fillColor(COLORS.cyan)
         .text(fmt(txn.amount_total), 70, y + 22, { width: doc.page.width - 140, align: 'right' });

      y += 65;

      // ── Avertissement légal ──
      doc.rect(50, y, doc.page.width - 100, 55).fill('#FFF7F7');
      doc.moveTo(50, y).lineTo(50, y + 55).stroke('#EF4444');
      doc.font('Helvetica-Bold').fontSize(8).fillColor('#EF4444').text('MENTIONS LÉGALES', 60, y + 8);
      doc.font('Helvetica').fontSize(7).fillColor(COLORS.grey)
         .text('SecureDeal agit comme intermédiaire entre acheteurs et vendeurs. SecureDeal ne garantit pas les accords conclus en dehors de la plateforme et décline toute responsabilité pour les transactions effectuées hors plateforme. Ce document constitue une preuve de transaction via la plateforme SecureDeal uniquement.', 60, y + 20, { width: doc.page.width - 120, lineGap: 2 });

      // ── Footer ──
      drawFooter(doc);
      doc.end();

      stream.on('finish', () => {
        logger.info(`PDF quittance généré: ${filename}`);
        resolve({ filename, filepath, size: fs.statSync(filepath).size });
      });
      stream.on('error', reject);
    } catch (err) {
      logger.error(`Erreur génération PDF quittance: ${err.message}`);
      reject(err);
    }
  });
}

// ─── RAPPORT VENDEUR ──────────────────────────────────────────
async function generateVendorReportPDF(txn) {
  return new Promise(async (resolve, reject) => {
    try {
      const filename = `vendor_report_${txn.reference}_${uuidv4().slice(0,8)}.pdf`;
      const filepath = path.join(UPLOADS_DIR, filename);
      const doc      = new PDFDocument({ size: 'A4', margin: 50 });
      const stream   = fs.createWriteStream(filepath);
      doc.pipe(stream);

      drawHeader(doc, 'RAPPORT VENDEUR', txn.reference);

      let y = 145;
      const qrBuffer = await genQR(`https://securedeal.io/verify/${txn.reference}`);
      doc.image(qrBuffer, doc.page.width - 130, y, { width: 80, height: 80 });

      doc.font('Helvetica-Bold').fontSize(18).fillColor(COLORS.navy)
         .text('Rapport de Transaction', 50, y);
      doc.font('Helvetica').fontSize(10).fillColor(COLORS.grey)
         .text(`Réf. ${txn.reference} · ${new Date().toLocaleDateString('fr-FR')}`, 50, y + 24);

      y += 100;

      drawInfoBox(doc, 50, y, doc.page.width - 100, 90, 'RÉSUMÉ DE LA VENTE', [
        ['Produit vendu', txn.product_title || '—'],
        ['Acheteur', txn.buyer_name || '—'],
        ['Date de livraison', txn.actual_delivery ? new Date(txn.actual_delivery).toLocaleDateString('fr-FR') : '—'],
        ['Statut', txn.status === 'completed' ? '✓ Complétée' : txn.status],
      ]);
      y += 105;

      // Décompte financier
      doc.rect(50, y, doc.page.width - 100, 120).fill(COLORS.light);
      doc.font('Helvetica-Bold').fontSize(10).fillColor(COLORS.navy).text('DÉCOMPTE FINANCIER', 60, y + 12);
      y += 32;

      const rows = [
        ['Prix de vente annoncé', fmt(txn.amount_total), COLORS.navy],
        ['Commission SecureDeal (1.2%)', `- ${fmt(txn.commission_amount)}`, '#EF4444'],
        ['Net vous revenant', fmt(txn.vendor_net), COLORS.success],
      ];
      rows.forEach(([label, val, color]) => {
        doc.font('Helvetica').fontSize(9).fillColor(COLORS.grey).text(label, 60, y);
        doc.font('Helvetica-Bold').fontSize(11).fillColor(color).text(val, 60, y, { width: doc.page.width - 120, align: 'right' });
        doc.moveTo(60, y + 16).lineTo(doc.page.width - 60, y + 16).stroke(COLORS.border);
        y += 22;
      });

      y += 20;

      drawInfoBox(doc, 50, y, doc.page.width - 100, 70, 'PAIEMENT EFFECTUÉ', [
        ['Référence virement', txn.vendor_bank_ref || 'En cours de traitement'],
        ['Date de virement', txn.vendor_paid_at ? new Date(txn.vendor_paid_at).toLocaleDateString('fr-FR') : 'Sous 48h ouvrées'],
        ['Montant viré', fmt(txn.vendor_net)],
      ]);

      drawFooter(doc);
      doc.end();

      stream.on('finish', () => resolve({ filename, filepath, size: fs.statSync(filepath).size }));
      stream.on('error', reject);
    } catch (err) {
      reject(err);
    }
  });
}

module.exports = { generateReceiptPDF, generateVendorReportPDF };
