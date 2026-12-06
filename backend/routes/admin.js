const express = require('express');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const User = require('../models/User');
const WaterData = require('../models/WaterData');
const { authenticate, authorize } = require('../middleware/auth');
const { computeWQI } = require('../utils/thresholds');

const router = express.Router();
router.use(authenticate, authorize('admin'));

// List operator accounts (never return password hashes).
router.get('/operators', async (req, res) => {
  try {
    const operators = await User.find({ role: 'operator' })
      .select('username role createdAt')
      .sort({ createdAt: -1 })
      .lean();
    res.json({ operators });
  } catch (error) {
    res.status(500).json({ message: 'Unable to load operators' });
  }
});

// Admin creates an operator account. Role is fixed server-side.
router.post('/operators', async (req, res) => {
  try {
    const username = String(req.body?.username || '').trim();
    const password = String(req.body?.password || '');

    if (!username || !password) {
      return res.status(400).json({ message: 'Username and password are required' });
    }
    if (username.length < 3 || username.length > 80) {
      return res.status(400).json({ message: 'Username must be between 3 and 80 characters' });
    }
    if (password.length < 8) {
      return res.status(400).json({ message: 'Password must be at least 8 characters' });
    }

    const existing = await User.findOne({ username }).select('_id');
    if (existing) {
      return res.status(409).json({ message: 'This username already exists' });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const operator = await User.create({
      username,
      password: passwordHash,
      role: 'operator'
    });

    res.status(201).json({
      message: 'Operator account created successfully',
      operator: {
        id: operator._id,
        username: operator.username,
        role: operator.role,
        createdAt: operator.createdAt
      }
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: 'This username already exists' });
    }
    res.status(500).json({ message: 'Unable to create operator account' });
  }
});

// Delete only operator accounts; admin accounts cannot be deleted here.
router.delete('/operators/:id', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid operator ID' });
    }
    const operator = await User.findOneAndDelete({
      _id: req.params.id,
      role: 'operator'
    });
    if (!operator) {
      return res.status(404).json({ message: 'Operator account not found' });
    }
    res.json({ message: 'Operator account deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: 'Unable to delete operator account' });
  }
});

router.post('/data', async (req, res) => {
  try {
    const b = req.body || {};
    if (!b.location || b.latitude == null || b.longitude == null || !b.timestamp) {
      return res.status(400).json({ message: 'timestamp, location, latitude, longitude are required' });
    }
    const wqi = b.wqi != null ? b.wqi : computeWQI(b);
    const doc = await WaterData.create({ ...b, wqi });
    res.json(doc);
  } catch (error) {
    res.status(500).json({ message: error.message || 'Unable to add water record' });
  }
});

router.put('/data/:id', async (req, res) => {
  try {
    const updated = await WaterData.findByIdAndUpdate(req.params.id, req.body, { new: true });
    if (!updated) return res.status(404).json({ message: 'Record not found' });
    res.json(updated);
  } catch (error) {
    res.status(500).json({ message: error.message || 'Unable to update record' });
  }
});

router.delete('/data/:id', async (req, res) => {
  try {
    const deleted = await WaterData.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ message: 'Record not found' });
    res.json({ message: 'deleted' });
  } catch (error) {
    res.status(500).json({ message: error.message || 'Unable to delete record' });
  }
});

router.post('/reset', async (req, res) => {
  await WaterData.deleteMany({});
  res.json({ message: 'all records deleted' });
});

module.exports = router;
