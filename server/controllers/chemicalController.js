const Chemical = require('../models/Chemical');
const AuditLog = require('../models/AuditLog');
const escapeRegex = require('../utils/escapeRegex');
const { isSafeUrl, parsePagination } = require('../config/env');

const CHEMICAL_CATEGORIES = [
  'Acid',
  'Base',
  'Salt',
  'Indicator',
  'Organic Solvent',
  'Inorganic Reagent',
  'Buffer Solution',
  'Oxidizing Agent'
];

const PHYSICAL_STATES = ['Solid', 'Liquid', 'Gas', 'Aqueous Solution', 'Powder', 'Crystalline'];
const HAZARD_SYMBOLS = ['Corrosive', 'Flammable', 'Toxic', 'Irritant', 'Oxidizer', 'Health Hazard', 'Non-Hazardous'];
const HAZARD_LEVELS = ['Low', 'Moderate', 'High', 'Severe'];

const buildChemicalPayload = (body = {}, { isUpdate = false } = {}) => {
  const payload = {};

  if (!isUpdate || body.name !== undefined) {
    payload.name = typeof body.name === 'string' ? body.name.trim() : body.name;
  }
  if (!isUpdate || body.formula !== undefined) {
    payload.formula = typeof body.formula === 'string' ? body.formula.trim() : body.formula;
  }
  if (body.commonName !== undefined) {
    payload.commonName = typeof body.commonName === 'string' ? body.commonName.trim() : '';
  }
  if (body.description !== undefined) {
    payload.description = typeof body.description === 'string' ? body.description.trim() : '';
  }
  if (body.casNumber !== undefined) {
    payload.casNumber = typeof body.casNumber === 'string' && body.casNumber.trim() ? body.casNumber.trim() : 'N/A';
  }
  if (!isUpdate || body.category !== undefined) {
    if (body.category !== undefined && !CHEMICAL_CATEGORIES.includes(body.category)) {
      const err = new Error(`Invalid chemical category. Must be one of: ${CHEMICAL_CATEGORIES.join(', ')}`);
      err.statusCode = 400;
      err.expose = true;
      throw err;
    }
    payload.category = body.category;
  }
  if (body.physicalState !== undefined) {
    if (!PHYSICAL_STATES.includes(body.physicalState)) {
      const err = new Error(`Invalid physical state. Must be one of: ${PHYSICAL_STATES.join(', ')}`);
      err.statusCode = 400;
      err.expose = true;
      throw err;
    }
    payload.physicalState = body.physicalState;
  }
  if (body.color !== undefined) {
    payload.color = typeof body.color === 'string' ? body.color.trim() : '';
  }
  if (body.density !== undefined) {
    payload.density = typeof body.density === 'string' ? body.density.trim() : '';
  }
  if (body.molecularWeight !== undefined) {
    payload.molecularWeight = typeof body.molecularWeight === 'string' ? body.molecularWeight.trim() : '';
  }
  if (body.hazardSymbols !== undefined) {
    const rawSymbols = Array.isArray(body.hazardSymbols)
      ? body.hazardSymbols
      : typeof body.hazardSymbols === 'string'
        ? body.hazardSymbols.split(',').map((s) => s.trim()).filter(Boolean)
        : [];
    const invalid = rawSymbols.filter((s) => !HAZARD_SYMBOLS.includes(s));
    if (invalid.length > 0) {
      const err = new Error(`Invalid hazard symbol(s): ${invalid.join(', ')}`);
      err.statusCode = 400;
      err.expose = true;
      throw err;
    }
    payload.hazardSymbols = Array.from(new Set(rawSymbols));
  }
  if (body.hazardLevel !== undefined) {
    if (!HAZARD_LEVELS.includes(body.hazardLevel)) {
      const err = new Error(`Invalid hazard level. Must be one of: ${HAZARD_LEVELS.join(', ')}`);
      err.statusCode = 400;
      err.expose = true;
      throw err;
    }
    payload.hazardLevel = body.hazardLevel;
  }
  if (!isUpdate || body.storageGuidance !== undefined) {
    payload.storageGuidance = typeof body.storageGuidance === 'string' ? body.storageGuidance.trim() : body.storageGuidance;
  }
  if (body.firstAidGuidance !== undefined && typeof body.firstAidGuidance === 'object' && body.firstAidGuidance !== null) {
    payload.firstAidGuidance = {
      eyes: typeof body.firstAidGuidance.eyes === 'string' ? body.firstAidGuidance.eyes.trim() : '',
      skin: typeof body.firstAidGuidance.skin === 'string' ? body.firstAidGuidance.skin.trim() : '',
      inhalation: typeof body.firstAidGuidance.inhalation === 'string' ? body.firstAidGuidance.inhalation.trim() : '',
      ingestion: typeof body.firstAidGuidance.ingestion === 'string' ? body.firstAidGuidance.ingestion.trim() : ''
    };
  }
  if (body.sdsLink !== undefined) {
    const sdsUrl = typeof body.sdsLink === 'string' ? body.sdsLink.trim() : '';
    if (!isSafeUrl(sdsUrl)) {
      const err = new Error('SDS link must be a valid http(s) URL.');
      err.statusCode = 400;
      err.expose = true;
      throw err;
    }
    payload.sdsLink = sdsUrl;
  }
  if (body.associatedExperiments !== undefined) {
    payload.associatedExperiments = Array.isArray(body.associatedExperiments)
      ? body.associatedExperiments.map((v) => String(v).trim()).filter(Boolean)
      : typeof body.associatedExperiments === 'string'
        ? body.associatedExperiments.split(',').map((v) => v.trim()).filter(Boolean)
        : [];
  }
  if (body.stockQuantity !== undefined) {
    payload.stockQuantity = typeof body.stockQuantity === 'string' && body.stockQuantity.trim()
      ? body.stockQuantity.trim()
      : '500 mL';
  }

  return payload;
};

// @desc    Get all chemicals with search, category filter, hazard filter & pagination
// @route   GET /api/chemicals
exports.getChemicals = async (req, res, next) => {
  try {
    const { search, category, hazard } = req.query;
    const { page, limit, skip } = parsePagination(req.query, { defaultLimit: 100, maxLimit: 200 });
    const query = {};

    if (category && category !== 'All') {
      query.category = category;
    }

    if (hazard && hazard !== 'All') {
      query.hazardSymbols = hazard;
    }

    if (search && search.trim()) {
      const safeSearch = escapeRegex(search.trim());
      query.$or = [
        { name: { $regex: safeSearch, $options: 'i' } },
        { formula: { $regex: safeSearch, $options: 'i' } },
        { commonName: { $regex: safeSearch, $options: 'i' } },
        { description: { $regex: safeSearch, $options: 'i' } },
        { casNumber: { $regex: safeSearch, $options: 'i' } }
      ];
    }

    const [total, chemicals] = await Promise.all([
      Chemical.countDocuments(query),
      Chemical.find(query)
        .sort({ name: 1 })
        .skip(skip)
        .limit(limit)
    ]);

    res.status(200).json({
      success: true,
      count: chemicals.length,
      total,
      totalPages: Math.ceil(total / limit),
      currentPage: page,
      data: chemicals
    });
  } catch (err) {
    next(err);
  }
};

// @desc    Get single chemical
// @route   GET /api/chemicals/:id
exports.getChemicalById = async (req, res, next) => {
  try {
    const chemical = await Chemical.findById(req.params.id);
    if (!chemical) {
      return res.status(404).json({ success: false, message: 'Chemical record not found' });
    }
    res.status(200).json({ success: true, data: chemical });
  } catch (err) {
    next(err);
  }
};

// @desc    Create chemical record (Teacher / Admin)
// @route   POST /api/chemicals
exports.createChemical = async (req, res, next) => {
  try {
    const payload = buildChemicalPayload(req.body, { isUpdate: false });
    const chemical = await Chemical.create(payload);

    await AuditLog.create({
      userId: req.user.id,
      userEmail: req.user.email,
      action: 'CREATE_CHEMICAL',
      entityType: 'CHEMICAL',
      details: `Added chemical: ${chemical.name} (${chemical.formula})`
    }).catch((err) => console.error('Audit log failed:', err.message));

    res.status(201).json({ success: true, data: chemical });
  } catch (err) {
    next(err);
  }
};

// @desc    Update chemical record (Teacher / Admin)
// @route   PUT /api/chemicals/:id
exports.updateChemical = async (req, res, next) => {
  try {
    const payload = buildChemicalPayload(req.body, { isUpdate: true });
    if (Object.keys(payload).length === 0) {
      return res.status(400).json({ success: false, message: 'No valid chemical fields provided to update.' });
    }

    const chemical = await Chemical.findByIdAndUpdate(req.params.id, payload, {
      new: true,
      runValidators: true
    });
    if (!chemical) {
      return res.status(404).json({ success: false, message: 'Chemical record not found' });
    }

    await AuditLog.create({
      userId: req.user.id,
      userEmail: req.user.email,
      action: 'UPDATE_CHEMICAL',
      entityType: 'CHEMICAL',
      details: `Updated chemical: ${chemical.name} (${chemical.formula})`
    }).catch((err) => console.error('Audit log failed:', err.message));

    res.status(200).json({ success: true, data: chemical });
  } catch (err) {
    next(err);
  }
};

// @desc    Delete chemical (Teacher / Admin)
// @route   DELETE /api/chemicals/:id
exports.deleteChemical = async (req, res, next) => {
  try {
    const chemical = await Chemical.findById(req.params.id);
    if (!chemical) {
      return res.status(404).json({ success: false, message: 'Chemical record not found' });
    }

    await chemical.deleteOne();

    await AuditLog.create({
      userId: req.user.id,
      userEmail: req.user.email,
      action: 'DELETE_CHEMICAL',
      entityType: 'CHEMICAL',
      details: `Deleted chemical: ${chemical.name}`
    }).catch((err) => console.error('Audit log failed:', err.message));

    res.status(200).json({ success: true, message: 'Chemical deleted successfully' });
  } catch (err) {
    next(err);
  }
};
