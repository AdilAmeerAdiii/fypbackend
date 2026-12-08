// Same rules as the app's form (my_app/lib/utils/validators.dart and the
// sign-up screen), so what the app accepts, the server accepts.
const { ApiError } = require('./errors');

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const PHONE_SEPARATORS = /[\s\-()+]/g;
const MIN_PASSWORD = 8;

function invalid(message, field) {
  return new ApiError(400, 'VALIDATION_ERROR', message, { field });
}

const text = (value) => (typeof value === 'string' ? value.trim() : '');

function normalizeEmail(value) {
  return text(value).toLowerCase();
}

/** Digits only, keeping a leading + (as the app's stand-in server did). */
function normalizePhone(value) {
  const trimmed = text(value);
  const digits = trimmed.replace(/\D/g, '');
  return trimmed.startsWith('+') ? `+${digits}` : digits;
}

function checkRegistration(body = {}) {
  const name = text(body.name);
  const email = normalizeEmail(body.email);
  const phoneInput = text(body.phone);
  const { password } = body;

  if (name.length < 2 || name.length > 100) {
    throw invalid('Enter your full name.', 'name');
  }
  if (!EMAIL.test(email) || email.length > 254) {
    throw invalid('Enter a valid email address.', 'email');
  }
  if (!/^\d{7,15}$/.test(phoneInput.replace(PHONE_SEPARATORS, ''))) {
    throw invalid('Enter a valid phone number.', 'phone');
  }
  if (typeof password !== 'string' || password.length < MIN_PASSWORD) {
    throw invalid(`Use at least ${MIN_PASSWORD} characters for the password.`, 'password');
  }
  if (password.length > 128) {
    throw invalid('Use at most 128 characters for the password.', 'password');
  }
  if (body.acceptedPrivacyPolicy !== true) {
    throw invalid('Please agree to the privacy terms first.', 'acceptedPrivacyPolicy');
  }
  return { name, email, phone: normalizePhone(phoneInput), password };
}

function checkLogin(body = {}) {
  const email = normalizeEmail(body.email);
  const { password } = body;
  if (!email || typeof password !== 'string' || !password) {
    throw invalid('Enter your email and password.', email ? 'password' : 'email');
  }
  return { email, password };
}

module.exports = { checkRegistration, checkLogin, normalizeEmail, normalizePhone };
