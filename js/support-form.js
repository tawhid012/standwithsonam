import { insertSupporter, insertCertificate, getNextCertificateId } from './supabase-client.js?v=2';
import { generateSupporterId, renderCertificate, downloadCertificatePNG, downloadCertificatePDF } from './certificate.js?v=2';

document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('supportForm');
  if (!form) return;

  const submitBtn = form.querySelector('.submit-btn');
  const formCard = document.getElementById('formCard');
  const successScreen = document.getElementById('successScreen');
  const certRoot = document.getElementById('certificateRoot');

  const fields = {
    fullName: { el: document.getElementById('fullName'), validate: v => v.trim().length >= 2 || 'Please enter your full name.' },
    email: { el: document.getElementById('email'), validate: v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) || 'Enter a valid email address.' },
    phone: { el: document.getElementById('phone'), optional: true, validate: v => !v || /^[\d+()\s-]{6,20}$/.test(v) || 'Enter a valid phone number.' },
    city: { el: document.getElementById('city'), validate: v => v.trim().length >= 2 || 'Please enter your city.' },
    district: { el: document.getElementById('district'), validate: v => v.trim().length >= 2 || 'Please enter your district.' },
    state: { el: document.getElementById('state'), validate: v => v.trim().length >= 2 || 'Please enter your state.' },
    country: { el: document.getElementById('country'), validate: v => v.trim().length >= 2 || 'Please enter your country.' },
    age: { el: document.getElementById('age'), optional: true, validate: v => !v || (Number(v) >= 13 && Number(v) <= 120) || 'Enter a valid age.' },
    message: { el: document.getElementById('message'), validate: v => v.trim().length >= 5 || 'Tell us a little about why you support this.' },
  };

  // Live-validate on blur for a responsive, modern feel
  Object.values(fields).forEach(({ el }) => {
    if (!el) return;
    el.addEventListener('blur', () => validateField(el));
    el.addEventListener('input', () => {
      const group = el.closest('.form-group');
      if (group && group.classList.contains('invalid')) validateField(el);
    });
  });

  function validateField(el) {
    const entry = Object.values(fields).find(f => f.el === el);
    if (!entry) return true;
    const group = el.closest('.form-group');
    const errorEl = group.querySelector('.field-error');
    const result = entry.validate(el.value);
    if (result === true) {
      group.classList.remove('invalid');
      if (errorEl) errorEl.textContent = '';
      return true;
    } else {
      group.classList.add('invalid');
      if (errorEl) errorEl.textContent = result;
      return false;
    }
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();

    let allValid = true;
    Object.values(fields).forEach(({ el }) => {
      if (el && !validateField(el)) allValid = false;
    });

    const checkbox = document.getElementById('supportCheck');
    const checkboxError = document.getElementById('checkboxError');
    if (!checkbox.checked) {
      allValid = false;
      if (checkboxError) checkboxError.textContent = 'Please confirm to continue.';
    } else if (checkboxError) {
      checkboxError.textContent = '';
    }

    if (!allValid) {
      form.querySelector('.form-group.invalid input, .form-group.invalid textarea')?.focus();
      return;
    }

    submitBtn.classList.add('loading');
    submitBtn.disabled = true;

    const supporterId = generateSupporterId();
    const supporter = {
      id: supporterId,
      full_name: fields.fullName.el.value.trim(),
      email: fields.email.el.value.trim(),
      phone: fields.phone.el.value.trim() || null,
      city: fields.city.el.value.trim(),
      district: fields.district.el.value.trim(),
      state: fields.state.el.value.trim(),
      country: fields.country.el.value.trim(),
      age: fields.age.el.value ? Number(fields.age.el.value) : null,
      message: fields.message.el.value.trim(),
      user_agent: navigator.userAgent,
    };

    try {
      // 1. Ask the database for the next certificate number — this comes
      //    from a Postgres sequence, so it can never collide between two
      //    different visitors (unlike the old client-side counter).
      const { certificateId, error: certIdError } = await getNextCertificateId();
      if (certIdError) {
        throw Object.assign(new Error(certIdError.message || 'Could not get a certificate number.'), { cause: certIdError });
      }

      // 2. Save the supporter.
      const { error: supporterError } = await insertSupporter(supporter);
      if (supporterError) {
        throw Object.assign(new Error(supporterError.message || 'Could not save your support.'), { cause: supporterError });
      }

      // 3. Save the certificate row linking back to the supporter.
      const { error: certError } = await insertCertificate({
        supporter_id: supporterId,
        certificate_id: certificateId,
      });
      if (certError) {
        throw Object.assign(new Error(certError.message || 'Could not issue your certificate.'), { cause: certError });
      }

      // Reveal the success screen first, THEN render/scale the certificate.
      // Rendering it while the success screen was still `display: none` meant
      // its wrapper had zero width, so the scale-to-fit math divided by zero
      // and the certificate came out invisible — this order fixes that.
      formCard.style.display = 'none';
      successScreen.classList.add('active');

      requestAnimationFrame(() => {
        renderCertificate(certRoot, {
          fullName: supporter.full_name,
          state: supporter.state,
          district: supporter.district,
          certificateId,
        });
      });

      successScreen.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (err) {
      // Covers every failure mode: a rejected RPC/insert (thrown above), a
      // network drop, or a totally unexpected bug — the button always comes
      // back and the person always sees a message, never a silent stall.
      console.error('[Support Form] Submission failed:', err, err?.cause);
      alert(
        'Something went wrong submitting your support' +
        (err?.message ? `: ${err.message}` : '.') +
        ' Please try again in a moment.'
      );
    } finally {
      submitBtn.classList.remove('loading');
      submitBtn.disabled = false;
    }
  });

  document.getElementById('downloadPdfBtn')?.addEventListener('click', () => downloadCertificatePDF());
  document.getElementById('downloadPngBtn')?.addEventListener('click', () => downloadCertificatePNG());
});
