/* ==========================================================================
   CERTIFICATE.JS
   Builds the "Stand With Sonam" certificate as real HTML/CSS (see the
   .certificate rules in css/support.css), then rasterizes it for PDF / PNG
   export via html2canvas + jsPDF.

   ------------------------------------------------------------------------
   WHY EXPORTS USED TO COME OUT BROKEN (root cause)
   ------------------------------------------------------------------------
   The certificate preview is scaled responsively with a CSS
   `transform: scale(...)` (applied to its wrapper) so a fixed 1600x1131px
   layout can fit any card width, phone included. The old code called
   html2canvas directly on the *live preview node* — a descendant of that
   scaled wrapper.

   html2canvas measures a node with getBoundingClientRect(), which DOES
   include inherited ancestor transforms, but it then lays out its internal
   clone using the element's raw computed box-model values, which do NOT
   account for that transform. Those two numbers disagree, so html2canvas's
   layout pass mis-measures the flex column's height and collapses every
   child to the same corner — which is exactly the "everything stacked on
   top of each other" symptom. It's not a generic "flexbox is unsupported"
   bug; it's specifically capturing a node whose ancestor carries a live
   transform.

   ------------------------------------------------------------------------
   THE FIX
   ------------------------------------------------------------------------
   Exporting is now completely decoupled from the responsive preview:

   1. A dedicated, always-native-size (1600x1131px) export root is created
      once and kept permanently off-screen via `position: fixed; left:
      -99999px` — NOT `display: none`. display:none gives an element zero
      layout, which is its own classic html2canvas trap ("Hidden container
      rendering" bug); off-screen positioning keeps real, measurable layout
      while staying invisible to the user.
   2. That export root NEVER has a CSS transform applied to it or any
      ancestor, so there is no scale mismatch for html2canvas to get wrong.
   3. The same `buildCertificateMarkup()` function renders into both the
      visible (scaled) preview and the invisible (native-size) export root,
      so what's on screen and what's exported are built from identical
      markup — guaranteeing the "looks IDENTICAL to what's on screen"
      requirement, just at two different physical sizes.
   4. Before capturing, we explicitly wait on `document.fonts.ready` and two
      animation frames, so we never rasterize mid-font-swap or mid-layout.
   5. The PNG/PDF background color is passed explicitly (never `null`),
      which avoids html2canvas's well-known "transparent regions render as
      solid black" bug.
   ========================================================================== */

const CERT_WIDTH = 1600;
const CERT_HEIGHT = 1131; // ~ A4 landscape aspect ratio (297:210)
const CERT_BG = '#FFF7EC';

let exportRoot = null;
let latestCertificateData = null;

/**
 * Generates a UUID for a new supporter row, so the id is known immediately
 * on the client (needed to link the certificates row to it) without having
 * to read the row back after inserting — the anon role has no SELECT
 * policy, so that round trip wouldn't return anything anyway.
 *
 * The certificate NUMBER itself (SWS-2026-000001) is no longer generated
 * here — it now comes from the database's next_certificate_id() sequence
 * (see js/supabase-client.js), which is what actually guarantees no two
 * supporters can ever end up with the same certificate ID.
 */
export function generateSupporterId() {
  if (window.crypto?.randomUUID) return window.crypto.randomUUID();
  // Fallback UUID v4 for older browsers without crypto.randomUUID().
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function formatDate(date) {
  return date.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

/** Builds a verification URL to encode in the QR code. Swap this for a
 *  real /verify/:id route once that page exists — the QR content lives in
 *  one place so that's a one-line change later. */
function buildVerificationUrl(certificateId) {
  const base = window.location.href.replace(/support\.html.*$/, '');
  return `${base}index.html?verify=${encodeURIComponent(certificateId)}`;
}

/**
 * Returns the certificate's inner markup (no outer positioning/scale
 * concerns — those are handled by whichever root it's rendered into).
 */
function buildCertificateMarkup({ fullName, state, district, certificateId, date }) {
  const location = [district, state].filter(Boolean).map(escapeHtml).join(', ');

  return `
    <div class="certificate">
      <div class="cert-texture"></div>
      <div class="cert-strip"></div>
      <div class="cert-watermark"></div>
      <span class="cert-corner cert-corner-tl"></span>
      <span class="cert-corner cert-corner-tr"></span>
      <span class="cert-corner cert-corner-bl"></span>
      <span class="cert-corner cert-corner-br"></span>

      <div class="cert-body">
        <div class="cert-brand">
          <span class="cert-brand-mark">SWS</span>
          <span class="cert-brand-text">STAND WITH <strong>SONAM</strong></span>
        </div>
        <div class="cert-kicker">Certificate of Support</div>

        <div class="cert-name-row">
          <svg class="cert-laurel cert-laurel-left" viewBox="0 0 60 120" aria-hidden="true"><path d="M50 4C30 20 20 45 24 70c2 14 10 28 22 38-16-2-30-12-38-28C0 62 2 34 20 14 28 6 39 2 50 4z" fill="currentColor"/></svg>
          <div class="cert-name-wrap">
            <div class="cert-heading">This certificate is proudly presented to</div>
            <div class="cert-name">${escapeHtml(fullName)}</div>
            ${location ? `<div class="cert-location">${location}</div>` : ''}
          </div>
          <svg class="cert-laurel cert-laurel-right" viewBox="0 0 60 120" aria-hidden="true"><path d="M10 4C30 20 40 45 36 70c-2 14-10 28-22 38 16-2 30-12 38-28C60 62 58 34 40 14 32 6 21 2 10 4z" fill="currentColor"/></svg>
        </div>

        <p class="cert-statement">
          This certificate recognizes your support for peaceful democratic participation
          and civic awareness through the Stand With Sonam initiative.
        </p>

        <div class="cert-meta">
          ${district ? `<div><strong>${escapeHtml(district)}</strong><span>District</span></div>` : ''}
          ${state ? `<div><strong>${escapeHtml(state)}</strong><span>State</span></div>` : ''}
          <div><strong>${escapeHtml(certificateId)}</strong><span>Certificate ID</span></div>
          <div><strong>${formatDate(date)}</strong><span>Date Issued</span></div>
        </div>

        <div class="cert-seal-row">
          <div class="cert-qr-block">
            <div class="cert-qr"></div>
            <span class="cert-qr-label">Scan to verify</span>
          </div>
          <div class="cert-badge">
            <svg viewBox="0 0 100 100" aria-hidden="true">
              <circle cx="50" cy="50" r="46" fill="none" stroke="currentColor" stroke-width="2.5"/>
              <circle cx="50" cy="50" r="38" fill="none" stroke="currentColor" stroke-width="1" stroke-dasharray="2 3"/>
              <path d="M32 51l12 12 24-26" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
            <span class="cert-badge-label">Digitally<br>Verified</span>
          </div>
        </div>
      </div>

      <div class="cert-footer">
        This is a digital certificate of participation issued by the Stand With Sonam
        citizen-led campaign. It does not represent official government or organizational
        endorsement.
      </div>
    </div>
  `;
}

/**
 * Draws the QR code into every `.cert-qr` element inside the given root.
 * QRCode.js draws synchronously to canvas (no network round-trip once the
 * library script itself has loaded), so there's nothing async to await here.
 */
function renderQrCodes(root, certificateId) {
  if (!window.QRCode) return; // library failed to load — cert still works, just no QR
  root.querySelectorAll('.cert-qr').forEach((el) => {
    el.innerHTML = '';
    new window.QRCode(el, {
      text: buildVerificationUrl(certificateId),
      width: 168,
      height: 168,
      colorDark: '#0F2147',
      colorLight: '#FFF7EC',
      correctLevel: window.QRCode.CorrectLevel.M,
    });
  });
}

/** Lazily creates the permanent, native-size, never-transformed export root. */
function getExportRoot() {
  if (exportRoot) return exportRoot;
  exportRoot = document.createElement('div');
  exportRoot.setAttribute('aria-hidden', 'true');
  Object.assign(exportRoot.style, {
    position: 'fixed',
    top: '0',
    left: '-99999px', // off-screen, but still fully laid out — NOT display:none
    width: `${CERT_WIDTH}px`,
    height: `${CERT_HEIGHT}px`,
    pointerEvents: 'none',
  });
  document.body.appendChild(exportRoot);
  return exportRoot;
}

/**
 * Renders the certificate into the given (responsive) preview container,
 * and simultaneously into the hidden export root that downloads capture
 * from. Both are built from the same markup/data, so the export always
 * matches what's on screen.
 * @param {HTMLElement} container
 * @param {{fullName: string, state?: string, district?: string, certificateId: string, date?: Date}} data
 */
export function renderCertificate(container, data) {
  const full = { date: new Date(), ...data };
  latestCertificateData = full;

  container.innerHTML = buildCertificateMarkup(full);
  scaleCertificateToFit(container);
  renderQrCodes(container, full.certificateId);

  const root = getExportRoot();
  root.innerHTML = buildCertificateMarkup(full);
  renderQrCodes(root, full.certificateId);
}

/**
 * The certificate is always rendered at a fixed 1600×1131 px so exports
 * look identical every time. For on-page preview we scale it down (via CSS
 * transform) to fit whatever width its wrapper card has.
 */
function scaleCertificateToFit(container) {
  const wrapper = container.parentElement; // .cert-preview-wrap
  if (!wrapper) return;
  const apply = () => {
    // If the wrapper isn't laid out yet (e.g. still display:none for one
    // frame), clientWidth is 0 — skip rather than scaling to zero, and let
    // the ResizeObserver/next call correct it once real dimensions exist.
    if (wrapper.clientWidth > 0) {
      const scale = wrapper.clientWidth / CERT_WIDTH;
      container.style.transform = `scale(${scale})`;
    }
  };
  apply();
  if (window.ResizeObserver) {
    new ResizeObserver(apply).observe(wrapper);
  } else {
    window.addEventListener('resize', apply);
  }
}

/**
 * Resolves once web fonts have finished loading and a couple of animation
 * frames have passed, so we never rasterize mid-font-swap or mid-layout.
 */
async function waitUntilReadyToCapture() {
  if (document.fonts?.ready) {
    try { await document.fonts.ready; } catch { /* ignore, best effort */ }
  }
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
}

/** Returns the always-native-size certificate node used for export, making
 *  sure it reflects the latest data (covers the case where a download
 *  button is clicked before renderCertificate has run for this session). */
function getCaptureNode() {
  const root = getExportRoot();
  if (!root.querySelector('.certificate') && latestCertificateData) {
    root.innerHTML = buildCertificateMarkup(latestCertificateData);
    renderQrCodes(root, latestCertificateData.certificateId);
  }
  return root.querySelector('.certificate');
}

const html2canvasOptions = {
  backgroundColor: CERT_BG, // explicit, never null — avoids the transparent-renders-as-black bug
  useCORS: true,
  logging: false,
  windowWidth: CERT_WIDTH,
  windowHeight: CERT_HEIGHT,
};

/**
 * Rasterizes the certificate with html2canvas and triggers a PNG download.
 */
export async function downloadCertificatePNG(filename = 'stand-with-sonam-certificate.png') {
  const node = getCaptureNode();
  if (!node || !window.html2canvas) return;
  await waitUntilReadyToCapture();

  const canvas = await window.html2canvas(node, { ...html2canvasOptions, scale: 2 });
  const link = document.createElement('a');
  link.download = filename;
  link.href = canvas.toDataURL('image/png');
  link.click();
}

/**
 * Rasterizes the certificate and drops it into a print-ready A4-landscape
 * PDF via jsPDF. scale: 2.2 puts the captured canvas at roughly 3520px
 * wide, which is ~300 DPI once placed on an A4-landscape (297mm) page.
 */
export async function downloadCertificatePDF(filename = 'stand-with-sonam-certificate.pdf') {
  const node = getCaptureNode();
  if (!node || !window.html2canvas || !window.jspdf) return;
  await waitUntilReadyToCapture();

  const canvas = await window.html2canvas(node, { ...html2canvasOptions, scale: 2.2 });
  const imgData = canvas.toDataURL('image/png');

  const { jsPDF } = window.jspdf;
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4', compress: true });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const ratio = Math.min(pageWidth / canvas.width, pageHeight / canvas.height);
  const imgWidth = canvas.width * ratio;
  const imgHeight = canvas.height * ratio;
  const x = (pageWidth - imgWidth) / 2;
  const y = (pageHeight - imgHeight) / 2;

  pdf.addImage(imgData, 'PNG', x, y, imgWidth, imgHeight, undefined, 'FAST');
  pdf.save(filename);
}
