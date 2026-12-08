const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    // Stored in lower case, so Asha@Example.com and asha@example.com are the
    // same account.
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    // Stored normalised (see normalizePhone), so "+91 98765-43210" and
    // "+919876543210" are the same number.
    phone: { type: String, required: true, unique: true },
    passwordHash: { type: String, required: true, select: false },
    acceptedPrivacyPolicyAt: { type: Date, required: true },
  },
  {
    timestamps: true,
    // Indexes (which make email and phone unique) are built by
    // connectDatabase() once connected, not as a side effect of loading.
    autoIndex: false,
    autoCreate: false,
  },
);

userSchema.set('toJSON', {
  transform(doc, ret) {
    return {
      id: String(ret._id),
      name: ret.name,
      email: ret.email,
      phone: ret.phone,
      createdAt: ret.createdAt,
    };
  },
});

module.exports = mongoose.model('User', userSchema);
