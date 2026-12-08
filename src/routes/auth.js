const bcrypt = require('bcryptjs');
const express = require('express');
const jwt = require('jsonwebtoken');

const { config } = require('../config');
const { ApiError } = require('../errors');
const User = require('../models/User');
const { checkRegistration, checkLogin } = require('../validation');

const router = express.Router();

const emailTaken = () =>
  new ApiError(409, 'EMAIL_TAKEN', 'An account with this email already exists. Try logging in.', {
    field: 'email',
  });
const phoneTaken = () =>
  new ApiError(409, 'PHONE_TAKEN', 'An account with this phone number already exists.', {
    field: 'phone',
  });

function signedIn(user) {
  const token = jwt.sign({}, config.jwtSecret, {
    subject: String(user._id),
    expiresIn: config.tokenLifetime,
  });
  return { token, user };
}

// Create an account. No email verification for now: the account can be used
// straight away.
router.post('/register', async (req, res) => {
  const { name, email, phone, password } = checkRegistration(req.body);

  if (await User.exists({ email })) throw emailTaken();
  if (await User.exists({ phone })) throw phoneTaken();

  let user;
  try {
    user = await User.create({
      name,
      email,
      phone,
      passwordHash: await bcrypt.hash(password, 10),
      acceptedPrivacyPolicyAt: new Date(),
    });
  } catch (err) {
    // Two sign-ups with the same email or phone at the same moment: the
    // unique index lets only one through.
    if (err.code === 11000) throw err.keyPattern && err.keyPattern.phone ? phoneTaken() : emailTaken();
    throw err;
  }
  res.status(201).json(signedIn(user));
});

router.post('/login', async (req, res) => {
  const { email, password } = checkLogin(req.body);
  const user = await User.findOne({ email }).select('+passwordHash');
  const matches = user ? await bcrypt.compare(password, user.passwordHash) : false;
  if (!matches) {
    throw new ApiError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.');
  }
  res.json(signedIn(user));
});

/** Who the `Authorization: Bearer <token>` belongs to (sets req.user). */
async function requireUser(req, res, next) {
  const [scheme, token] = (req.get('Authorization') || '').split(' ');
  if (scheme !== 'Bearer' || !token) {
    throw new ApiError(401, 'NOT_SIGNED_IN', 'Please log in again.');
  }
  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret);
  } catch (err) {
    throw err.name === 'TokenExpiredError'
      ? new ApiError(401, 'TOKEN_EXPIRED', 'Your login has expired. Please log in again.')
      : new ApiError(401, 'INVALID_TOKEN', 'Please log in again.');
  }
  const user = await User.findById(payload.sub).catch(() => null);
  if (!user) throw new ApiError(401, 'INVALID_TOKEN', 'Please log in again.');
  req.user = user;
  next();
}

// The signed-in account (the app checks a remembered login with this).
router.get('/me', requireUser, (req, res) => {
  res.json({ user: req.user });
});

module.exports = { authRouter: router, requireUser };
