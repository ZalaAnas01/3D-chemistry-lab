const Equipment = require('../models/Equipment');
const AuditLog = require('../models/AuditLog');
const escapeRegex = require('../utils/escapeRegex');
const { isSafeUrl, parsePagination } = require('../config/env');

const EQUIPMENT_CATEGORIES = [
  'Glassware',
  'Heating & Support',
  'Measurement & Sensors',
  'Handling & Transfer',
  'Safety & Protection',
  'General Laboratory'
];

const EQUIPMENT_STATUSES = ['Available', 'In Use', 'Maintenance', 'Out of Stock'];

const buildEquipmentPayload = (body = {}, { isUpdate = false } = {}) => {
  const payload = {};

  if (!isUpdate || body.name !== undefined) {
    payload.name = typeof body.name === 'string' ? body.name.trim() : body.name;
  }
  if (!isUpdate || body.category !== undefined) {
    payload.category = body.category;
  }
  if (!isUpdate || body.purpose !== undefined) {
    payload.purpose = typeof body.purpose === 'string' ? body.purpose.trim() : body.purpose;
  }
  if (!isUpdate || body.howUsed !== undefined) {
    payload.howUsed = typeof body.howUsed === 'string' ? body.howUsed.trim() : body.howUsed;
  }
  if (!isUpdate || body.precautions !== undefined) {
    payload.precautions = typeof body.precautions === 'string' ? body.precautions.trim() : body.precautions;
  }
  if (body.model3DType !== undefined) {
    payload.model3DType = typeof body.model3DType === 'string' ? body.model3DType.trim() : body.model3DType;
  }
  if (body.capacityOrSize !== undefined) {
    payload.capacityOrSize = typeof body.capacityOrSize === 'string' ? body.capacityOrSize.trim() : body.capacityOrSize;
  }
  if (body.material !== undefined) {
    payload.material = typeof body.material === 'string' ? body.material.trim() : body.material;
  }
  if (body.relatedExperiments !== undefined) {
    payload.relatedExperiments = Array.isArray(body.relatedExperiments)
      ? body.relatedExperiments.map((v) => String(v).trim()).filter(Boolean)
      : typeof body.relatedExperiments === 'string'
        ? body.relatedExperiments.split(',').map((v) => v.trim()).filter(Boolean)
        : [];
  }
  if (body.availableQuantity !== undefined) {
    const qty = Number(body.availableQuantity);
    if (!Number.isFinite(qty) || qty < 0) {
      const err = new Error('Available quantity must be a non-negative number.');
      err.statusCode = 400;
      err.expose = true;
      throw err;
    }
    payload.availableQuantity = Math.floor(qty);
  }
  if (body.status !== undefined) {
    if (!EQUIPMENT_STATUSES.includes(body.status)) {
      const err = new Error(`Invalid equipment status. Must be one of: ${EQUIPMENT_STATUSES.join(', ')}`);
      err.statusCode = 400;
      err.expose = true;
      throw err;
    }
    payload.status = body.status;
  }
  if (body.imageUrl !== undefined) {
    const imgUrl = typeof body.imageUrl === 'string' ? body.imageUrl.trim() : '';
    if (!isSafeUrl(imgUrl)) {
      const err = new Error('Equipment image URL must be a valid http(s) URL or /uploads/ path.');
      err.statusCode = 400;
      err.expose = true;
      throw err;
    }
    payload.imageUrl = imgUrl;
  }

  // Keep status consistent when quantity hits 0 and no explicit Maintenance/In Use override is given
  if (payload.availableQuantity === 0 && !payload.status) {
    payload.status = 'Out of Stock';
  }

  if (payload.category !== undefined && !EQUIPMENT_CATEGORIES.includes(payload.category)) {
    const err = new Error(`Invalid equipment category. Must be one of: ${EQUIPMENT_CATEGORIES.join(', ')}`);
    err.statusCode = 400;
    err.expose = true;
    throw err;
  }

  return payload;
};

// @desc    Get all equipment items
// @route   GET /api/equipment
exports.getEquipment = async (req, res, next) => {
  try {
    const { category, status, search } = req.query;
    const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 100, maxLimit: 200 });
    const query = {};

    if (category && category !== 'All') {
      query.category = category;
    }

    if (status && status !== 'All') {
      if (status === 'Available') {
        query.$and = [
          ...(query.$and || []),
          { $or: [{ status: 'Available' }, { status: { $exists: false } }] }
        ];
      } else {
        query.status = status;
      }
    }

    if (search && search.trim()) {
      const safeSearch = escapeRegex(search.trim());
      query.$or = [
        { name: { $regex: safeSearch, $options: 'i' } },
        { category: { $regex: safeSearch, $options: 'i' } },
        { purpose: { $regex: safeSearch, $options: 'i' } },
        { material: { $regex: safeSearch, $options: 'i' } },
        { precautions: { $regex: safeSearch, $options: 'i' } }
      ];
    }

    const [total, items] = await Promise.all([
      Equipment.countDocuments(query),
      Equipment.find(query)
        .sort({ category: 1, name: 1 })
        .skip(skip)
        .limit(limit)
    ]);

    res.status(200).json({
      success: true,
      count: items.length,
      total,
      totalPages: Math.ceil(total / limit),
      currentPage: page,
      data: items
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get single equipment item
// @route   GET /api/equipment/:id
exports.getEquipmentById = async (req, res, next) => {
  try {
    const item = await Equipment.findById(req.params.id);
    if (!item) {
      return res.status(404).json({ success: false, message: 'Equipment item not found' });
    }
    res.status(200).json({ success: true, data: item });
  } catch (err) {
    next(err);
  }
};

// @desc    Create equipment item (Teacher / Admin)
// @route   POST /api/equipment
exports.createEquipment = async (req, res, next) => {
  try {
    const payload = buildEquipmentPayload(req.body, { isUpdate: false });
    const item = await Equipment.create(payload);

    await AuditLog.create({
      userId: req.user.id,
      userEmail: req.user.email,
      action: 'CREATE_EQUIPMENT',
      entityType: 'EQUIPMENT',
      details: `Added equipment: ${item.name}`
    }).catch((err) => console.error('Audit log failed:', err.message));

    res.status(201).json({ success: true, data: item });
  } catch (err) {
    next(err);
  }
};

// @desc    Update equipment item (Teacher / Admin)
// @route   PUT /api/equipment/:id
exports.updateEquipment = async (req, res, next) => {
  try {
    const payload = buildEquipmentPayload(req.body, { isUpdate: true });
    if (Object.keys(payload).length === 0) {
      return res.status(400).json({ success: false, message: 'No valid equipment fields provided to update.' });
    }

    const item = await Equipment.findByIdAndUpdate(req.params.id, payload, {
      new: true,
      runValidators: true
    });
    if (!item) {
      return res.status(404).json({ success: false, message: 'Equipment item not found' });
    }

    await AuditLog.create({
      userId: req.user.id,
      userEmail: req.user.email,
      action: 'UPDATE_EQUIPMENT',
      entityType: 'EQUIPMENT',
      details: `Updated equipment: ${item.name}`
    }).catch((err) => console.error('Audit log failed:', err.message));

    res.status(200).json({ success: true, data: item });
  } catch (err) {
    next(err);
  }
};

// @desc    Delete equipment item (Teacher / Admin)
// @route   DELETE /api/equipment/:id
exports.deleteEquipment = async (req, res, next) => {
  try {
    const item = await Equipment.findById(req.params.id);
    if (!item) {
      return res.status(404).json({ success: false, message: 'Equipment item not found' });
    }

    await item.deleteOne();

    await AuditLog.create({
      userId: req.user.id,
      userEmail: req.user.email,
      action: 'DELETE_EQUIPMENT',
      entityType: 'EQUIPMENT',
      details: `Deleted equipment: ${item.name}`
    }).catch((err) => console.error('Audit log failed:', err.message));

    res.status(200).json({ success: true, message: 'Equipment item deleted' });
  } catch (err) {
    next(err);
  }
};
