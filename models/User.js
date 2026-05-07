// models/User.js
// A "model" in Mongoose is a class that maps to a MongoDB collection.
// This schema defines what a user document looks like in the database.

const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,        // removes accidental spaces
      maxlength: [100, 'Name cannot exceed 100 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,      // MongoDB will error if two users share an email
      lowercase: true,   // stored as lowercase so "User@Gmail.com" == "user@gmail.com"
      trim: true,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,     // IMPORTANT: never return password in query results by default
    },
    role: {
      type: String,
      enum: ['USER', 'ASHA', 'ADMIN'],  // only these three values are allowed
      default: 'USER',
    },
    phone: {
      type: String,
      trim: true,
    },
    // village or district — used to scope alerts and reports geographically
    location: {
      type: String,
      trim: true,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    // Track when this user last logged in (useful for admin panel)
    lastLogin: {
      type: Date,
    },
  },
  {
    // timestamps: true automatically adds createdAt and updatedAt fields
    timestamps: true,
  }
);

// ─── INSTANCE METHOD: comparePassword ───────────────────────────────────────
// Called during login: userFromDB.comparePassword(plainTextPassword)
// bcrypt.compare() hashes the plain password and checks it against the stored hash
userSchema.methods.comparePassword = async function (plainPassword) {
  return bcrypt.compare(plainPassword, this.passwordHash);
};

// ─── STATIC METHOD: hashPassword ────────────────────────────────────────────
// Called during registration: User.hashPassword(plainTextPassword)
userSchema.statics.hashPassword = async function (plainPassword) {
  const salt = await bcrypt.genSalt(12);  // 12 rounds = secure and not too slow
  return bcrypt.hash(plainPassword, salt);
};

module.exports = mongoose.model('User', userSchema);
