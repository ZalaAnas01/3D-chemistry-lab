import React, { useState, useEffect, useCallback } from 'react';
import {
  Atom,
  Search,
  Plus,
  ExternalLink,
  Info,
  Trash2,
  Edit,
  HeartHandshake,
  AlertTriangle,
  X,
  RefreshCw,
  AlertCircle
} from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import Modal from '../components/Modal';
import Toast from '../components/Toast';
import LoadingSpinner from '../components/LoadingSpinner';

const CHEMICAL_CATEGORIES = [
  'All',
  'Acid',
  'Base',
  'Salt',
  'Indicator',
  'Organic Solvent',
  'Inorganic Reagent',
  'Buffer Solution',
  'Oxidizing Agent'
];

const PHYSICAL_STATES = ['Liquid', 'Solid', 'Gas', 'Aqueous Solution', 'Powder', 'Crystalline'];
const HAZARD_LEVELS = ['Low', 'Moderate', 'High', 'Severe'];
const HAZARD_SYMBOLS = ['Corrosive', 'Flammable', 'Toxic', 'Irritant', 'Oxidizer', 'Health Hazard', 'Non-Hazardous'];

const EMPTY_CHEMICAL = {
  name: '',
  formula: '',
  commonName: '',
  description: '',
  casNumber: '',
  category: 'Acid',
  physicalState: 'Liquid',
  color: 'Colorless',
  density: '1.0 g/cm³',
  molecularWeight: '',
  stockQuantity: '500 mL',
  hazardLevel: 'Moderate',
  storageGuidance: 'Store in dedicated cabinet.',
  hazardSymbols: ['Corrosive'],
  sdsLink: '',
  firstAidGuidance: {
    eyes: '',
    skin: '',
    inhalation: '',
    ingestion: ''
  }
};

const getHazardLevelBadgeClass = (level) => {
  if (level === 'Severe' || level === 'High') return 'badge-red';
  if (level === 'Moderate') return 'badge-amber';
  return 'badge-green';
};

const ChemicalsPage = () => {
  const { isTeacher, isAdmin } = useAuth();
  const canManage = isTeacher || isAdmin;

  const [chemicals, setChemicals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState('');
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedHazard, setSelectedHazard] = useState('All');

  // Modals
  const [selectedChemical, setSelectedChemical] = useState(null);
  const [chemicalDetailsModal, setChemicalDetailsModal] = useState(false);
  const [formModal, setFormModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [formChem, setFormChem] = useState(EMPTY_CHEMICAL);
  const [saving, setSaving] = useState(false);
  const [toastMsg, setToastMsg] = useState({ type: 'info', text: '' });

  const fetchChemicals = useCallback(async (searchOverride) => {
    const querySearch = searchOverride !== undefined ? searchOverride : appliedSearch;
    try {
      setLoading(true);
      setFetchError('');
      const res = await api.get('/chemicals', {
        params: {
          category: selectedCategory,
          hazard: selectedHazard,
          search: querySearch,
          limit: 200
        }
      });
      if (res.data?.success) {
        setChemicals(res.data.data || []);
      } else {
        setFetchError(res.data?.message || 'Unable to load chemical inventory.');
      }
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Failed to load chemical records.';
      console.error('Failed to fetch chemicals', err);
      setFetchError(msg);
    } finally {
      setLoading(false);
    }
  }, [selectedCategory, selectedHazard, appliedSearch]);

  useEffect(() => {
    fetchChemicals();
  }, [fetchChemicals]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    const trimmed = search.trim();
    if (trimmed === appliedSearch) {
      fetchChemicals(trimmed);
    } else {
      setAppliedSearch(trimmed);
    }
  };

  const handleClearSearch = () => {
    setSearch('');
    setAppliedSearch('');
  };

  const handleViewChemical = (chem) => {
    setSelectedChemical(chem);
    setChemicalDetailsModal(true);
  };

  const handleOpenCreate = () => {
    setEditingId(null);
    setFormChem(EMPTY_CHEMICAL);
    setFormModal(true);
  };

  const handleOpenEdit = (chem) => {
    setEditingId(chem._id);
    setFormChem({
      name: chem.name || '',
      formula: chem.formula || '',
      commonName: chem.commonName || '',
      description: chem.description || '',
      casNumber: chem.casNumber || '',
      category: chem.category || 'Inorganic Reagent',
      physicalState: chem.physicalState || 'Liquid',
      color: chem.color || '',
      density: chem.density || '',
      molecularWeight: chem.molecularWeight || '',
      stockQuantity: chem.stockQuantity || '500 mL',
      hazardLevel: chem.hazardLevel || 'Low',
      storageGuidance: chem.storageGuidance || '',
      hazardSymbols: Array.isArray(chem.hazardSymbols) ? chem.hazardSymbols : [],
      sdsLink: chem.sdsLink || '',
      firstAidGuidance: {
        eyes: chem.firstAidGuidance?.eyes || '',
        skin: chem.firstAidGuidance?.skin || '',
        inhalation: chem.firstAidGuidance?.inhalation || '',
        ingestion: chem.firstAidGuidance?.ingestion || ''
      }
    });
    setFormModal(true);
  };

  const toggleHazardSymbol = (symbol) => {
    setFormChem((prev) => {
      const exists = prev.hazardSymbols.includes(symbol);
      const next = exists
        ? prev.hazardSymbols.filter((s) => s !== symbol)
        : [...prev.hazardSymbols, symbol];
      return { ...prev, hazardSymbols: next };
    });
  };

  const handleDeleteChemical = async (id, name) => {
    if (!window.confirm(`Are you sure you want to delete "${name}" from the inventory?`)) return;
    try {
      const res = await api.delete(`/chemicals/${id}`);
      if (res.data?.success) {
        setToastMsg({ type: 'success', text: `"${name}" removed from database.` });
        fetchChemicals();
      }
    } catch (err) {
      setToastMsg({ type: 'error', text: err.response?.data?.message || 'Failed to delete chemical record.' });
    }
  };

  const handleSaveChemical = async (e) => {
    e.preventDefault();
    const payload = {
      ...formChem,
      name: formChem.name.trim(),
      formula: formChem.formula.trim(),
      commonName: formChem.commonName.trim(),
      description: formChem.description.trim(),
      casNumber: formChem.casNumber.trim() || 'N/A',
      color: formChem.color.trim(),
      density: formChem.density.trim(),
      molecularWeight: formChem.molecularWeight.trim(),
      stockQuantity: formChem.stockQuantity.trim() || '500 mL',
      storageGuidance: formChem.storageGuidance.trim(),
      sdsLink: formChem.sdsLink.trim()
    };

    try {
      setSaving(true);
      const res = editingId
        ? await api.put(`/chemicals/${editingId}`, payload)
        : await api.post('/chemicals', payload);

      if (res.data?.success) {
        setToastMsg({
          type: 'success',
          text: editingId
            ? `Updated "${res.data.data.name}" in chemical inventory!`
            : `Added "${res.data.data.name}" to chemical inventory!`
        });
        setFormModal(false);
        setEditingId(null);
        setFormChem(EMPTY_CHEMICAL);
        fetchChemicals();
      }
    } catch (err) {
      setToastMsg({
        type: 'error',
        text: err.response?.data?.message || (editingId ? 'Failed to update chemical.' : 'Failed to add chemical.')
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ padding: 'clamp(1rem, 2vw, 2rem) 0', display: 'flex', flexDirection: 'column', gap: '1.5rem', width: '100%', boxSizing: 'border-box' }}>
      <div className="container">
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.5rem' }}>
          <div>
            <span className="badge badge-blue" style={{ marginBottom: '0.4rem' }}>Reference Database</span>
            <h1 style={{ fontSize: '2.25rem', fontWeight: 800, color: 'var(--text-main)', letterSpacing: '-0.02em' }}>
              Chemical Reagents Inventory & SDS
            </h1>
            <p style={{ fontSize: '0.95rem', color: 'var(--text-muted)', maxWidth: '650px', marginTop: '0.25rem' }}>
              Search scientific properties, molecular formulas, stock quantities, GHS hazards, storage regulations, and emergency first aid references.
            </p>
          </div>

          {canManage && (
            <button onClick={handleOpenCreate} className="btn btn-primary">
              <Plus size={16} /> Add Chemical Record
            </button>
          )}
        </div>

        {toastMsg.text && (
          <Toast type={toastMsg.type} message={toastMsg.text} onClose={() => setToastMsg({ type: 'info', text: '' })} />
        )}

        {/* Filter Controls */}
        <div className="chem-card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1rem', marginBottom: '2rem' }}>
          <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <form onSubmit={handleSearchSubmit} style={{ flex: '1 1 280px', display: 'flex', gap: '0.5rem' }}>
              <div style={{ position: 'relative', width: '100%' }}>
                <input
                  type="text"
                  placeholder="Search by chemical name, formula (e.g. HCl), or CAS..."
                  className="form-input"
                  style={{ paddingLeft: '2.5rem', paddingRight: search ? '2.2rem' : undefined }}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                <Search size={18} color="var(--text-muted)" style={{ position: 'absolute', left: '0.85rem', top: '50%', transform: 'translateY(-50%)' }} />
                {search && (
                  <button
                    type="button"
                    onClick={handleClearSearch}
                    aria-label="Clear search"
                    style={{ position: 'absolute', right: '0.6rem', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', display: 'flex' }}
                  >
                    <X size={16} />
                  </button>
                )}
              </div>
              <button type="submit" className="btn btn-secondary">Search</button>
            </form>

            <div style={{ width: '195px' }}>
              <select
                className="form-select"
                aria-label="Filter by hazard symbol"
                value={selectedHazard}
                onChange={(e) => setSelectedHazard(e.target.value)}
              >
                <option value="All">All Hazard Types</option>
                {HAZARD_SYMBOLS.map((sym) => (
                  <option key={sym} value={sym}>{sym}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Category Tabs */}
          <div style={{ display: 'flex', gap: '0.5rem', overflowX: 'auto', paddingBottom: '0.25rem' }}>
            {CHEMICAL_CATEGORIES.map((cat) => (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                style={{
                  padding: '0.45rem 0.95rem',
                  borderRadius: 'var(--radius-full)',
                  border: selectedCategory === cat ? '1px solid var(--primary-600)' : '1px solid var(--border-color)',
                  backgroundColor: selectedCategory === cat ? 'var(--primary-600)' : 'var(--bg-surface)',
                  color: selectedCategory === cat ? '#ffffff' : 'var(--text-main)',
                  fontSize: '0.825rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  transition: 'var(--transition)'
                }}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {/* Chemicals Grid */}
        {loading ? (
          <LoadingSpinner text="Searching chemical database..." />
        ) : fetchError ? (
          <div className="chem-card" style={{ textAlign: 'center', padding: '2.5rem', borderColor: '#fecaca' }}>
            <AlertCircle size={42} color="#ef4444" style={{ margin: '0 auto 0.75rem' }} />
            <h3 style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--text-main)' }}>Failed to load chemical inventory</h3>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginTop: '0.35rem' }}>{fetchError}</p>
            <button onClick={() => fetchChemicals()} className="btn btn-primary btn-sm" style={{ marginTop: '1rem' }}>
              <RefreshCw size={14} /> Retry
            </button>
          </div>
        ) : chemicals.length === 0 ? (
          <div className="chem-card" style={{ textAlign: 'center', padding: '3rem' }}>
            <Atom size={48} color="var(--text-muted)" style={{ margin: '0 auto 1rem' }} />
            <h3 style={{ fontSize: '1.2rem', fontWeight: 700 }}>No chemicals found</h3>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginTop: '0.4rem' }}>
              Try searching with a different formula, category, or hazard filter.
            </p>
          </div>
        ) : (
          <div className="grid-auto-fit-experiments">
            {chemicals.map((chem) => (
              <div key={chem._id} className="chem-card chem-card-interactive" style={{ display: 'flex', flexDirection: 'column' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem', flexWrap: 'wrap', marginBottom: '0.75rem' }}>
                  <span className="badge badge-blue">{chem.category}</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <span className="badge badge-purple">{chem.physicalState}</span>
                    {chem.hazardLevel && (
                      <span className={`badge ${getHazardLevelBadgeClass(chem.hazardLevel)}`}>{chem.hazardLevel}</span>
                    )}
                  </div>
                </div>

                <div style={{ marginBottom: '0.5rem' }}>
                  <h3 style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--text-main)' }}>
                    {chem.name}
                  </h3>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', marginTop: '0.2rem' }}>
                    <div style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--primary-600)', fontFamily: 'var(--font-mono)' }}>
                      {chem.formula}
                    </div>
                    <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)' }}>
                      Stock: {chem.stockQuantity || 'N/A'}
                    </span>
                  </div>
                </div>

                {chem.commonName && (
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '0.4rem' }}>
                    Commonly: {chem.commonName}
                  </div>
                )}

                {chem.description && (
                  <p style={{ fontSize: '0.83rem', color: 'var(--text-muted)', lineHeight: 1.45, marginBottom: '0.6rem' }}>
                    {chem.description}
                  </p>
                )}

                {/* Hazards Badges */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginBottom: '1.25rem', flex: 1 }}>
                  {chem.hazardSymbols?.map((h, i) => (
                    <span key={i} className={`badge ${h === 'Non-Hazardous' ? 'badge-green' : 'badge-red'}`} style={{ fontSize: '0.7rem' }}>
                      {h !== 'Non-Hazardous' && <AlertTriangle size={12} />} {h}
                    </span>
                  ))}
                </div>

                <div style={{ display: 'flex', gap: '0.4rem', borderTop: '1px solid var(--border-color)', paddingTop: '0.75rem' }}>
                  <button onClick={() => handleViewChemical(chem)} className="btn btn-secondary btn-sm" style={{ flex: 1 }}>
                    <Info size={14} /> Full SDS & Safety
                  </button>
                  {canManage && (
                    <>
                      <button onClick={() => handleOpenEdit(chem)} className="btn btn-outline btn-sm" title="Edit Chemical">
                        <Edit size={14} />
                      </button>
                      <button onClick={() => handleDeleteChemical(chem._id, chem.name)} className="btn btn-danger btn-sm" title="Delete Chemical">
                        <Trash2 size={14} />
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Chemical Full Details & SDS Modal */}
      <Modal
        isOpen={chemicalDetailsModal}
        onClose={() => setChemicalDetailsModal(false)}
        title="Chemical Safety Data Sheet (SDS) Reference"
        maxWidth="680px"
      >
        {selectedChemical && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.75rem' }}>
              <div>
                <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                  <span className="badge badge-blue">{selectedChemical.category}</span>
                  {selectedChemical.hazardLevel && (
                    <span className={`badge ${getHazardLevelBadgeClass(selectedChemical.hazardLevel)}`}>
                      Hazard: {selectedChemical.hazardLevel}
                    </span>
                  )}
                </div>
                <h2 style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--text-main)', marginTop: '0.3rem' }}>
                  {selectedChemical.name}
                </h2>
                <div style={{ fontSize: '1.2rem', fontWeight: 700, color: 'var(--primary-600)', fontFamily: 'var(--font-mono)' }}>
                  {selectedChemical.formula}
                </div>
              </div>
              <div style={{ textAlign: 'right', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                CAS: <strong>{selectedChemical.casNumber}</strong>
                <div>MW: {selectedChemical.molecularWeight || 'N/A'}</div>
                <div>Stock: <strong>{selectedChemical.stockQuantity || 'N/A'}</strong></div>
              </div>
            </div>

            {selectedChemical.description && (
              <p style={{ fontSize: '0.9rem', color: 'var(--text-muted)', lineHeight: 1.55 }}>
                {selectedChemical.description}
              </p>
            )}

            {/* Properties Table */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.5rem', background: 'var(--bg-subtle)', padding: '0.75rem', borderRadius: 'var(--radius-lg)' }}>
              <div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Physical State</div>
                <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{selectedChemical.physicalState}</div>
              </div>
              <div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Color / Appearance</div>
                <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{selectedChemical.color || 'Colorless'}</div>
              </div>
              <div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Density</div>
                <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{selectedChemical.density || 'N/A'}</div>
              </div>
            </div>

            {/* Storage Guidance */}
            <div>
              <h4 style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-main)', marginBottom: '0.25rem' }}>
                Safe Storage & Containment Guidelines:
              </h4>
              <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                {selectedChemical.storageGuidance}
              </p>
            </div>

            {/* First Aid Measures */}
            {selectedChemical.firstAidGuidance && (
              selectedChemical.firstAidGuidance.eyes ||
              selectedChemical.firstAidGuidance.skin ||
              selectedChemical.firstAidGuidance.inhalation ||
              selectedChemical.firstAidGuidance.ingestion
            ) && (
              <div style={{ padding: '1rem', background: '#fffbeb', borderRadius: 'var(--radius-lg)', border: '1px solid #fef08a' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: '#b45309', fontWeight: 700, fontSize: '0.95rem', marginBottom: '0.5rem' }}>
                  <HeartHandshake size={18} /> Emergency First Aid Protocols
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', fontSize: '0.825rem', color: '#92400e' }}>
                  {selectedChemical.firstAidGuidance.eyes && (
                    <div><strong>Eye Contact:</strong> {selectedChemical.firstAidGuidance.eyes}</div>
                  )}
                  {selectedChemical.firstAidGuidance.skin && (
                    <div><strong>Skin Contact:</strong> {selectedChemical.firstAidGuidance.skin}</div>
                  )}
                  {selectedChemical.firstAidGuidance.inhalation && (
                    <div><strong>Inhalation:</strong> {selectedChemical.firstAidGuidance.inhalation}</div>
                  )}
                  {selectedChemical.firstAidGuidance.ingestion && (
                    <div><strong>Ingestion:</strong> {selectedChemical.firstAidGuidance.ingestion}</div>
                  )}
                </div>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
              {selectedChemical.sdsLink ? (
                <a
                  href={selectedChemical.sdsLink}
                  target="_blank"
                  rel="noreferrer"
                  className="btn btn-outline btn-sm"
                >
                  <ExternalLink size={14} /> View Official PubChem / SDS Record
                </a>
              ) : <span />}

              <div style={{ display: 'flex', gap: '0.5rem' }}>
                {canManage && (
                  <button
                    onClick={() => {
                      setChemicalDetailsModal(false);
                      handleOpenEdit(selectedChemical);
                    }}
                    className="btn btn-secondary btn-sm"
                  >
                    <Edit size={14} /> Edit Chemical
                  </button>
                )}
                <button onClick={() => setChemicalDetailsModal(false)} className="btn btn-outline btn-sm">
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Add / Edit Chemical Modal */}
      <Modal
        isOpen={formModal}
        onClose={() => {
          if (!saving) setFormModal(false);
        }}
        title={editingId ? 'Edit Chemical Reagent Record' : 'Add Chemical Reagent to Inventory'}
        maxWidth="680px"
      >
        <form onSubmit={handleSaveChemical} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.75rem' }}>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" htmlFor="chem-name">Chemical Name</label>
              <input
                id="chem-name"
                type="text"
                className="form-input"
                placeholder="e.g. Potassium Iodide"
                value={formChem.name}
                onChange={(e) => setFormChem({ ...formChem, name: e.target.value })}
                required
              />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" htmlFor="chem-formula">Chemical Formula</label>
              <input
                id="chem-formula"
                type="text"
                className="form-input"
                placeholder="e.g. KI"
                value={formChem.formula}
                onChange={(e) => setFormChem({ ...formChem, formula: e.target.value })}
                required
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem' }}>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" htmlFor="chem-common">Common Name</label>
              <input
                id="chem-common"
                type="text"
                className="form-input"
                placeholder="e.g. Muriatic Acid"
                value={formChem.commonName}
                onChange={(e) => setFormChem({ ...formChem, commonName: e.target.value })}
              />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" htmlFor="chem-cas">CAS Number</label>
              <input
                id="chem-cas"
                type="text"
                className="form-input"
                placeholder="e.g. 7681-11-0"
                value={formChem.casNumber}
                onChange={(e) => setFormChem({ ...formChem, casNumber: e.target.value })}
              />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" htmlFor="chem-qty">Quantity & Unit</label>
              <input
                id="chem-qty"
                type="text"
                className="form-input"
                placeholder="e.g. 500 mL or 250 g"
                value={formChem.stockQuantity}
                onChange={(e) => setFormChem({ ...formChem, stockQuantity: e.target.value })}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '0.75rem' }}>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" htmlFor="chem-cat">Category</label>
              <select
                id="chem-cat"
                className="form-select"
                value={formChem.category}
                onChange={(e) => setFormChem({ ...formChem, category: e.target.value })}
              >
                {CHEMICAL_CATEGORIES.filter((c) => c !== 'All').map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" htmlFor="chem-state">Physical State</label>
              <select
                id="chem-state"
                className="form-select"
                value={formChem.physicalState}
                onChange={(e) => setFormChem({ ...formChem, physicalState: e.target.value })}
              >
                {PHYSICAL_STATES.map((st) => (
                  <option key={st} value={st}>{st}</option>
                ))}
              </select>
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" htmlFor="chem-level">Hazard Level</label>
              <select
                id="chem-level"
                className="form-select"
                value={formChem.hazardLevel}
                onChange={(e) => setFormChem({ ...formChem, hazardLevel: e.target.value })}
              >
                {HAZARD_LEVELS.map((lvl) => (
                  <option key={lvl} value={lvl}>{lvl}</option>
                ))}
              </select>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '0.75rem' }}>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" htmlFor="chem-color">Color / Appearance</label>
              <input
                id="chem-color"
                type="text"
                className="form-input"
                placeholder="e.g. Colorless"
                value={formChem.color}
                onChange={(e) => setFormChem({ ...formChem, color: e.target.value })}
              />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" htmlFor="chem-density">Density</label>
              <input
                id="chem-density"
                type="text"
                className="form-input"
                placeholder="e.g. 1.18 g/cm³"
                value={formChem.density}
                onChange={(e) => setFormChem({ ...formChem, density: e.target.value })}
              />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" htmlFor="chem-mw">Molecular Weight</label>
              <input
                id="chem-mw"
                type="text"
                className="form-input"
                placeholder="e.g. 166.0 g/mol"
                value={formChem.molecularWeight}
                onChange={(e) => setFormChem({ ...formChem, molecularWeight: e.target.value })}
              />
            </div>
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label" htmlFor="chem-desc">Description / Notes</label>
            <textarea
              id="chem-desc"
              rows="2"
              className="form-textarea"
              placeholder="Brief chemical description, usage notes, or purity grade..."
              value={formChem.description}
              onChange={(e) => setFormChem({ ...formChem, description: e.target.value })}
            />
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <span className="form-label">GHS Hazard Symbols</span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
              {HAZARD_SYMBOLS.map((sym) => {
                const active = formChem.hazardSymbols.includes(sym);
                return (
                  <button
                    key={sym}
                    type="button"
                    onClick={() => toggleHazardSymbol(sym)}
                    style={{
                      padding: '0.32rem 0.7rem',
                      borderRadius: 'var(--radius-full)',
                      border: active ? '1px solid var(--primary-600)' : '1px solid var(--border-color)',
                      backgroundColor: active ? 'var(--primary-600)' : 'var(--bg-surface)',
                      color: active ? '#ffffff' : 'var(--text-main)',
                      fontSize: '0.78rem',
                      fontWeight: 600,
                      cursor: 'pointer'
                    }}
                  >
                    {sym}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label" htmlFor="chem-storage">Storage Instructions</label>
            <input
              id="chem-storage"
              type="text"
              className="form-input"
              placeholder="e.g. Keep tightly sealed away from light and oxidizers."
              value={formChem.storageGuidance}
              onChange={(e) => setFormChem({ ...formChem, storageGuidance: e.target.value })}
              required
            />
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label" htmlFor="chem-sds">Official SDS / PubChem URL (Optional)</label>
            <input
              id="chem-sds"
              type="url"
              className="form-input"
              placeholder="https://pubchem.ncbi.nlm.nih.gov/compound/..."
              value={formChem.sdsLink}
              onChange={(e) => setFormChem({ ...formChem, sdsLink: e.target.value })}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.75rem' }}>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" htmlFor="chem-fa-eyes">First Aid (Eyes)</label>
              <input
                id="chem-fa-eyes"
                type="text"
                className="form-input"
                placeholder="Flush with water for 15 minutes..."
                value={formChem.firstAidGuidance.eyes}
                onChange={(e) => setFormChem({
                  ...formChem,
                  firstAidGuidance: { ...formChem.firstAidGuidance, eyes: e.target.value }
                })}
              />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" htmlFor="chem-fa-skin">First Aid (Skin)</label>
              <input
                id="chem-fa-skin"
                type="text"
                className="form-input"
                placeholder="Wash thoroughly with soap and water..."
                value={formChem.firstAidGuidance.skin}
                onChange={(e) => setFormChem({
                  ...formChem,
                  firstAidGuidance: { ...formChem.firstAidGuidance, skin: e.target.value }
                })}
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
            <button type="button" onClick={() => setFormModal(false)} className="btn btn-outline" disabled={saving}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving...' : editingId ? 'Update Chemical Record' : 'Save to Chemical Inventory'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default ChemicalsPage;
