const express = require('express');
const WaterData = require('../models/WaterData');
const { authenticate } = require('../middleware/auth');
const { classifyWQI, computeWQI } = require('../utils/thresholds');

const router = express.Router();
router.use(authenticate);

// Admins can view all readings. Operators can view only samples they submitted.
function visibilityFilter(user) {
  return user?.role === 'admin' ? {} : { recordedBy: user.username };
}


router.get('/', async (req, res) => {
  const { location, parameter, from, to, limit = 100, skip = 0 } = req.query;
  const q = { ...visibilityFilter(req.user) };
  if (location) q.location = location;
  if (from || to) q.timestamp = {};
  if (from) q.timestamp.$gte = new Date(from);
  if (to)   q.timestamp.$lte = new Date(to);
  const total = await WaterData.countDocuments(q);
  const data = await WaterData.find(q).sort({ timestamp: 1 })
    .skip(parseInt(skip)).limit(Math.min(parseInt(limit), 1000)).lean();
  res.json({ total, data });
});

router.get('/locations', async (req, res) => {
  const locations = await WaterData.aggregate([
    { $match: visibilityFilter(req.user) },
    { $group: { _id: '$location',
                lat: { $first: '$latitude' },
                lng: { $first: '$longitude' },
                count: { $sum: 1 } } },
    { $sort: { _id: 1 } }
  ]);
  res.json(locations.map(l => ({ name: l._id, lat: l.lat, lng: l.lng, count: l.count })));
});


router.get('/latest', async (req, res) => {
  const latest = await WaterData.aggregate([
    { $match: visibilityFilter(req.user) },
    { $sort: { timestamp: -1 } },
    { $group: {
        _id: '$location',
        doc: { $first: '$$ROOT' }
    } },
    { $replaceRoot: { newRoot: '$doc' } }
  ]);
  res.json(latest.map(d => ({ ...d, category: classifyWQI(d.wqi) })));
});

router.get('/timeseries', async (req, res) => {
  const { location, parameter = 'wqi', limit = 200 } = req.query;
  if (!location) return res.status(400).json({ message: 'location required' });
  const docs = await WaterData.find({ ...visibilityFilter(req.user), location }).sort({ timestamp: 1 }).limit(parseInt(limit)).lean();
  res.json(docs.map(d => ({ t: d.timestamp, v: d[parameter] })));
});


router.get('/summary', async (req, res) => {
  const scope = visibilityFilter(req.user);
  const total = await WaterData.countDocuments(scope);
  const locCount = (await WaterData.distinct('location', scope)).length;
  const avgWqi = await WaterData.aggregate([
    { $match: scope },
    { $group: { _id: null, avg: { $avg: '$wqi' } } }
  ]);
  res.json({
    total,
    locations: locCount,
    avgWqi: avgWqi[0] ? +avgWqi[0].avg.toFixed(2) : 0
  });
});


// Operator/admin can submit a manually tested water sample with an optional phone photo.
router.post('/sample', async (req, res, next) => {
  let savedPhotoPath = null;
  try {
    const b = req.body || {};
    if (!b.location || b.latitude == null || b.longitude == null) {
      return res.status(400).json({ message: 'Location, latitude and longitude are required' });
    }

    const latitude = Number(b.latitude);
    const longitude = Number(b.longitude);
    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
        !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
      return res.status(400).json({ message: 'Enter valid latitude and longitude values' });
    }

    const numericFields = [
      'ph', 'hardness', 'solids', 'chloramines', 'sulfate',
      'conductivity', 'organic_carbon', 'trihalomethanes', 'turbidity'
    ];
    const record = {
      timestamp: b.timestamp ? new Date(b.timestamp) : new Date(),
      location: String(b.location).trim(),
      latitude,
      longitude,
      sampleNotes: String(b.sampleNotes || '').trim(),
      recordedBy: req.user.username
    };

    if (!record.location) return res.status(400).json({ message: 'Location is required' });
    if (Number.isNaN(record.timestamp.getTime())) {
      return res.status(400).json({ message: 'Invalid sample date and time' });
    }

    for (const key of numericFields) {
      if (b[key] !== undefined && b[key] !== '') {
        const value = Number(b[key]);
        if (!Number.isFinite(value) || value < 0) {
          return res.status(400).json({ message: `${key} must be a valid non-negative number` });
        }
        record[key] = value;
      }
    }

    if (b.photoData) {
      const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(b.photoData);
      if (!match) return res.status(400).json({ message: 'Photo must be JPG, PNG or WEBP' });

      const buffer = Buffer.from(match[2], 'base64');
      if (!buffer.length || buffer.length > 5 * 1024 * 1024) {
        return res.status(400).json({ message: 'Photo size must be 5 MB or less' });
      }

      const fs = require('fs');
      const path = require('path');
      const crypto = require('crypto');
      const uploadDir = path.join(__dirname, '..', 'uploads');
      await fs.promises.mkdir(uploadDir, { recursive: true });
      const extension = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' }[match[1]];
      const filename = `${crypto.randomUUID()}${extension}`;
      await fs.promises.writeFile(path.join(uploadDir, filename), buffer, { flag: 'wx' });
      savedPhotoPath = `/uploads/${filename}`;
      record.samplePhoto = savedPhotoPath;
    }

    record.wqi = computeWQI(record);
    const doc = await WaterData.create(record);
    return res.status(201).json({ message: 'Water sample saved successfully', data: doc });
  } catch (error) {
    if (savedPhotoPath) {
      const fs = require('fs');
      const path = require('path');
      fs.promises.unlink(path.join(__dirname, '..', savedPhotoPath.replace(/^\/uploads\//, 'uploads/'))).catch(() => {});
    }
    return next(error);
  }
});

module.exports = router;
