import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Wrench,
  Search,
  Plus,
  Play,
  ShieldAlert,
  Info,
  Trash2,
  Edit,
  FlaskConical,
  Upload,
  X,
  RefreshCw,
  AlertCircle
} from 'lucide-react';
import api, { getAssetUrl } from '../services/api';
import { useAuth } from '../context/AuthContext';
import Modal from '../components/Modal';
import Toast from '../components/Toast';
import LoadingSpinner from '../components/LoadingSpinner';

const EMPTY_EQUIPMENT = {
  name: '',
  category: 'Glassware',
  status: 'Available',
  purpose: '',
  howUsed: '',
  precautions: '',
  capacityOrSize: '250 mL',
  material: 'Borosilicate Glass 3.3',
  availableQuantity: 20,
  relatedExperiments: '',
  imageUrl: ''
};

const EQUIPMENT_CATEGORIES = [
  'All',
  'Glassware',
  'Heating & Support',
  'Measurement & Sensors',
  'Handling & Transfer',
  'Safety & Protection',
  'General Laboratory'
];

const EQUIPMENT_STATUSES = ['Available', 'In Use', 'Maintenance', 'Out of Stock'];

const getStatusBadgeClass = (item) => {
  const effectiveStatus = item.status || (item.availableQuantity > 0 ? 'Available' : 'Out of Stock');
  if (effectiveStatus === 'Out of Stock') return 'badge-red';
  if (effectiveStatus === 'Maintenance') return 'badge-amber';
  if (effectiveStatus === 'In Use') return 'badge-blue';
  return 'badge-green';
};

const getEffectiveStatus = (item) =>
  item.status || (item.availableQuantity > 0 ? 'Available' : 'Out of Stock');

const EquipmentPage = () => {
  const { isTeacher, isAdmin } = useAuth();
  const canManage = isTeacher || isAdmin;

  const [equipmentList, setEquipmentList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState('');
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedStatus, setSelectedStatus] = useState('All');

  // Modals
  const [inspectItem, setInspectItem] = useState(null);
  const [inspectModal, setInspectModal] = useState(false);
  const [formModal, setFormModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [formItem, setFormItem] = useState(EMPTY_EQUIPMENT);
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [toastMsg, setToastMsg] = useState({ type: 'info', text: '' });

  const fetchEquipment = useCallback(async (searchOverride) => {
    const querySearch = searchOverride !== undefined ? searchOverride : appliedSearch;
    try {
      setLoading(true);
      setFetchError('');
      const res = await api.get('/equipment', {
        params: {
          category: selectedCategory,
          status: selectedStatus,
          search: querySearch,
          limit: 200
        }
      });
      if (res.data?.success) {
        setEquipmentList(res.data.data || []);
      } else {
        setFetchError(res.data?.message || 'Unable to load equipment records.');
      }
    } catch (err) {
      const msg = err.response?.data?.message || err.message || 'Failed to load equipment inventory.';
      console.error('Failed to load equipment', err);
      setFetchError(msg);
    } finally {
      setLoading(false);
    }
  }, [selectedCategory, selectedStatus, appliedSearch]);

  useEffect(() => {
    fetchEquipment();
  }, [fetchEquipment]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    const trimmed = search.trim();
    if (trimmed === appliedSearch) {
      fetchEquipment(trimmed);
    } else {
      setAppliedSearch(trimmed);
    }
  };

  const handleClearSearch = () => {
    setSearch('');
    setAppliedSearch('');
  };

  const handleOpenInspect = (item) => {
    setInspectItem(item);
    setInspectModal(true);
  };

  const handleOpenCreate = () => {
    setEditingId(null);
    setFormItem(EMPTY_EQUIPMENT);
    setFormModal(true);
  };

  const handleOpenEdit = (item) => {
    setEditingId(item._id);
    setFormItem({
      name: item.name || '',
      category: item.category || 'Glassware',
      status: getEffectiveStatus(item),
      purpose: item.purpose || '',
      howUsed: item.howUsed || '',
      precautions: item.precautions || '',
      capacityOrSize: item.capacityOrSize || '',
      material: item.material || '',
      availableQuantity: item.availableQuantity ?? 0,
      relatedExperiments: Array.isArray(item.relatedExperiments)
        ? item.relatedExperiments.join(', ')
        : '',
      imageUrl: item.imageUrl || ''
    });
    setFormModal(true);
  };

  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (file.size > 4 * 1024 * 1024) {
      setToastMsg({ type: 'error', text: 'Image must be smaller than 4 MB.' });
      return;
    }

    const fd = new FormData();
    fd.append('file', file);

    try {
      setUploadingImage(true);
      const res = await api.post('/upload', fd);
      if (res.data?.success && res.data.fileUrl) {
        setFormItem((prev) => ({ ...prev, imageUrl: res.data.fileUrl }));
        setToastMsg({ type: 'success', text: 'Image uploaded and ready to save.' });
      }
    } catch (err) {
      setToastMsg({
        type: 'error',
        text: err.response?.data?.message || 'Image upload failed. Please try a smaller JPG/PNG/WEBP image.'
      });
    } finally {
      setUploadingImage(false);
    }
  };

  const handleDeleteEquipment = async (id, name) => {
    if (!window.confirm(`Delete "${name}" from apparatus inventory?`)) return;
    try {
      const res = await api.delete(`/equipment/${id}`);
      if (res.data?.success) {
        setToastMsg({ type: 'success', text: `"${name}" removed from inventory.` });
        fetchEquipment();
      }
    } catch (err) {
      setToastMsg({ type: 'error', text: err.response?.data?.message || 'Failed to delete apparatus.' });
    }
  };

  const handleSaveEquipment = async (e) => {
    e.preventDefault();
    const qty = Number(formItem.availableQuantity);
    if (!Number.isFinite(qty) || qty < 0) {
      setToastMsg({ type: 'error', text: 'Available stock must be 0 or greater.' });
      return;
    }

    const payload = {
      name: formItem.name.trim(),
      category: formItem.category,
      status: formItem.status,
      purpose: formItem.purpose.trim(),
      howUsed: formItem.howUsed.trim(),
      precautions: formItem.precautions.trim(),
      capacityOrSize: formItem.capacityOrSize.trim(),
      material: formItem.material.trim(),
      availableQuantity: Math.floor(qty),
      relatedExperiments: formItem.relatedExperiments
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      imageUrl: formItem.imageUrl.trim()
    };

    try {
      setSaving(true);
      const res = editingId
        ? await api.put(`/equipment/${editingId}`, payload)
        : await api.post('/equipment', payload);

      if (res.data?.success) {
        setToastMsg({
          type: 'success',
          text: editingId
            ? `Updated "${res.data.data.name}" successfully!`
            : `Added "${res.data.data.name}" to equipment library!`
        });
        setFormModal(false);
        setEditingId(null);
        setFormItem(EMPTY_EQUIPMENT);
        fetchEquipment();
      }
    } catch (err) {
      setToastMsg({
        type: 'error',
        text: err.response?.data?.message || (editingId ? 'Failed to update equipment.' : 'Failed to add equipment.')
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
            <span className="badge badge-cyan" style={{ marginBottom: '0.4rem' }}>Apparatus & Tools</span>
            <h1 style={{ fontSize: '2.25rem', fontWeight: 800, color: 'var(--text-main)', letterSpacing: '-0.02em' }}>
              Laboratory Equipment & 3D Apparatus
            </h1>
            <p style={{ fontSize: '0.95rem', color: 'var(--text-muted)', maxWidth: '650px', marginTop: '0.25rem' }}>
              Inspect physical apparatus, operational procedures, safety precautions, availability status, and interactive 3D virtual representations.
            </p>
          </div>

          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
            <Link to="/virtual-lab" className="btn btn-secondary">
              <Play size={16} /> Open 3D Workbench
            </Link>
            {canManage && (
              <button onClick={handleOpenCreate} className="btn btn-primary">
                <Plus size={16} /> Add Apparatus
              </button>
            )}
          </div>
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
                  placeholder="Search apparatus by name, material, or purpose..."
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

            <div style={{ width: '185px' }}>
              <select
                className="form-select"
                aria-label="Filter by availability status"
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value)}
              >
                <option value="All">All Statuses</option>
                {EQUIPMENT_STATUSES.map((st) => (
                  <option key={st} value={st}>{st}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Category Tabs */}
          <div style={{ display: 'flex', gap: '0.5rem', overflowX: 'auto', paddingBottom: '0.25rem' }}>
            {EQUIPMENT_CATEGORIES.map((cat) => (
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

        {/* Equipment Grid */}
        {loading ? (
          <LoadingSpinner text="Loading laboratory apparatus inventory..." />
        ) : fetchError ? (
          <div className="chem-card" style={{ textAlign: 'center', padding: '2.5rem', borderColor: '#fecaca' }}>
            <AlertCircle size={42} color="#ef4444" style={{ margin: '0 auto 0.75rem' }} />
            <h3 style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--text-main)' }}>Failed to load equipment inventory</h3>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginTop: '0.35rem' }}>{fetchError}</p>
            <button onClick={() => fetchEquipment()} className="btn btn-primary btn-sm" style={{ marginTop: '1rem' }}>
              <RefreshCw size={14} /> Retry
            </button>
          </div>
        ) : equipmentList.length === 0 ? (
          <div className="chem-card" style={{ textAlign: 'center', padding: '3rem' }}>
            <Wrench size={48} color="var(--text-muted)" style={{ margin: '0 auto 1rem' }} />
            <h3 style={{ fontSize: '1.2rem', fontWeight: 700 }}>No apparatus found</h3>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginTop: '0.4rem' }}>
              Try searching with another keyword or selecting a different category or status.
            </p>
          </div>
        ) : (
          <div className="grid-auto-fit-experiments">
            {equipmentList.map((item) => {
              const statusLabel = getEffectiveStatus(item);
              const resolvedImg = getAssetUrl(item.imageUrl);
              return (
                <div key={item._id} className="chem-card chem-card-interactive" style={{ display: 'flex', flexDirection: 'column' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem', flexWrap: 'wrap', marginBottom: '0.75rem' }}>
                    <span className="badge badge-cyan">{item.category}</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                      <span className={`badge ${getStatusBadgeClass(item)}`}>{statusLabel}</span>
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                        Qty: {item.availableQuantity}
                      </span>
                    </div>
                  </div>

                  {resolvedImg && (
                    <div style={{ height: '140px', borderRadius: 'var(--radius-lg)', overflow: 'hidden', background: 'var(--bg-subtle)', marginBottom: '0.75rem' }}>
                      <img
                        src={resolvedImg}
                        alt={item.name}
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        onError={(e) => { e.currentTarget.style.display = 'none'; }}
                      />
                    </div>
                  )}

                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.5rem' }}>
                    <div style={{ width: '40px', height: '40px', borderRadius: 'var(--radius-md)', background: 'var(--primary-100)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <FlaskConical size={20} color="var(--primary-600)" />
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <h3 style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-main)' }}>
                        {item.name}
                      </h3>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                        {item.material} • {item.capacityOrSize}
                      </div>
                    </div>
                  </div>

                  <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', lineHeight: 1.5, flex: 1, margin: '0.5rem 0 1rem' }}>
                    {item.purpose}
                  </p>

                  <div style={{ display: 'flex', gap: '0.4rem', borderTop: '1px solid var(--border-color)', paddingTop: '0.75rem', flexWrap: 'wrap' }}>
                    <button onClick={() => handleOpenInspect(item)} className="btn btn-secondary btn-sm" style={{ flex: 1 }}>
                      <Info size={14} /> Details
                    </button>
                    <Link to="/virtual-lab" className="btn btn-primary btn-sm" style={{ flex: 1 }}>
                      3D View
                    </Link>
                    {canManage && (
                      <>
                        <button onClick={() => handleOpenEdit(item)} className="btn btn-outline btn-sm" title="Edit Apparatus">
                          <Edit size={14} />
                        </button>
                        <button onClick={() => handleDeleteEquipment(item._id, item.name)} className="btn btn-danger btn-sm" title="Delete Apparatus">
                          <Trash2 size={14} />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Equipment Inspect Modal */}
      <Modal
        isOpen={inspectModal}
        onClose={() => setInspectModal(false)}
        title="Apparatus Operational & Safety Reference"
        maxWidth="640px"
      >
        {inspectItem && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            {inspectItem.imageUrl && (
              <div style={{ maxHeight: '220px', overflow: 'hidden', borderRadius: 'var(--radius-lg)', background: 'var(--bg-subtle)' }}>
                <img
                  src={getAssetUrl(inspectItem.imageUrl)}
                  alt={inspectItem.name}
                  style={{ width: '100%', maxHeight: '220px', objectFit: 'contain' }}
                  onError={(e) => { e.currentTarget.style.display = 'none'; }}
                />
              </div>
            )}

            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                <span className="badge badge-cyan">{inspectItem.category}</span>
                <span className={`badge ${getStatusBadgeClass(inspectItem)}`}>{getEffectiveStatus(inspectItem)}</span>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                  {inspectItem.availableQuantity} in stock
                </span>
              </div>
              <h2 style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--text-main)', marginTop: '0.35rem' }}>
                {inspectItem.name}
              </h2>
              <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
                Material: {inspectItem.material} • Specification: {inspectItem.capacityOrSize}
              </div>
            </div>

            <div>
              <h4 style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-main)' }}>Primary Purpose:</h4>
              <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', lineHeight: 1.5, marginTop: '0.2rem' }}>
                {inspectItem.purpose}
              </p>
            </div>

            <div>
              <h4 style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-main)' }}>Standard Operating Technique:</h4>
              <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', lineHeight: 1.5, marginTop: '0.2rem' }}>
                {inspectItem.howUsed}
              </p>
            </div>

            {inspectItem.relatedExperiments?.length > 0 && (
              <div>
                <h4 style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-main)', marginBottom: '0.35rem' }}>Related Experiments:</h4>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                  {inspectItem.relatedExperiments.map((expName, idx) => (
                    <span key={idx} className="badge badge-blue">{expName}</span>
                  ))}
                </div>
              </div>
            )}

            <div style={{ padding: '0.85rem', background: '#fffbeb', borderRadius: 'var(--radius-lg)', border: '1px solid #fef08a' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: '#b45309', fontWeight: 700, fontSize: '0.9rem' }}>
                <ShieldAlert size={16} /> Important Handling Precautions:
              </div>
              <p style={{ fontSize: '0.85rem', color: '#92400e', marginTop: '0.3rem', lineHeight: 1.4 }}>
                {inspectItem.precautions}
              </p>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.5rem', flexWrap: 'wrap' }}>
              {canManage && (
                <button
                  onClick={() => {
                    setInspectModal(false);
                    handleOpenEdit(inspectItem);
                  }}
                  className="btn btn-secondary btn-sm"
                >
                  <Edit size={14} /> Edit Apparatus
                </button>
              )}
              <Link to="/virtual-lab" className="btn btn-primary btn-sm">
                Open in 3D Simulator
              </Link>
              <button onClick={() => setInspectModal(false)} className="btn btn-outline btn-sm">
                Close
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Add / Edit Equipment Modal */}
      <Modal
        isOpen={formModal}
        onClose={() => {
          if (!saving) setFormModal(false);
        }}
        title={editingId ? 'Edit Laboratory Apparatus' : 'Register New Laboratory Apparatus'}
        maxWidth="620px"
      >
        <form onSubmit={handleSaveEquipment} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label" htmlFor="eq-name">Equipment Name</label>
            <input
              id="eq-name"
              type="text"
              className="form-input"
              placeholder="e.g. Volumetric Flask 500 mL"
              value={formItem.name}
              onChange={(e) => setFormItem({ ...formItem, name: e.target.value })}
              required
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '0.75rem' }}>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" htmlFor="eq-cat">Category</label>
              <select
                id="eq-cat"
                className="form-select"
                value={formItem.category}
                onChange={(e) => setFormItem({ ...formItem, category: e.target.value })}
              >
                {EQUIPMENT_CATEGORIES.filter((c) => c !== 'All').map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>

            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" htmlFor="eq-status">Availability Status</label>
              <select
                id="eq-status"
                className="form-select"
                value={formItem.status}
                onChange={(e) => setFormItem({ ...formItem, status: e.target.value })}
              >
                {EQUIPMENT_STATUSES.map((st) => (
                  <option key={st} value={st}>{st}</option>
                ))}
              </select>
            </div>

            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" htmlFor="eq-qty">Available Stock</label>
              <input
                id="eq-qty"
                type="number"
                min="0"
                className="form-input"
                value={formItem.availableQuantity}
                onChange={(e) => setFormItem({ ...formItem, availableQuantity: e.target.value })}
                required
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem' }}>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" htmlFor="eq-mat">Material</label>
              <input
                id="eq-mat"
                type="text"
                className="form-input"
                placeholder="e.g. Borosilicate Glass 3.3"
                value={formItem.material}
                onChange={(e) => setFormItem({ ...formItem, material: e.target.value })}
              />
            </div>

            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" htmlFor="eq-size">Capacity / Size</label>
              <input
                id="eq-size"
                type="text"
                className="form-input"
                placeholder="e.g. 250 mL"
                value={formItem.capacityOrSize}
                onChange={(e) => setFormItem({ ...formItem, capacityOrSize: e.target.value })}
              />
            </div>
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label" htmlFor="eq-img">Equipment Image (URL or Persistent Upload, max 4 MB)</label>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <input
                id="eq-img"
                type="text"
                className="form-input"
                style={{ flex: '1 1 220px' }}
                placeholder="https://... or upload an image file"
                value={formItem.imageUrl}
                onChange={(e) => setFormItem({ ...formItem, imageUrl: e.target.value })}
              />
              <label className="btn btn-secondary btn-sm" style={{ cursor: uploadingImage ? 'wait' : 'pointer', padding: '0.55rem 0.9rem' }}>
                <Upload size={14} /> {uploadingImage ? 'Uploading...' : 'Upload'}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  style={{ display: 'none' }}
                  disabled={uploadingImage}
                  onChange={handleImageUpload}
                />
              </label>
            </div>
            {formItem.imageUrl && (
              <div style={{ marginTop: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <img
                  src={getAssetUrl(formItem.imageUrl)}
                  alt="Preview"
                  style={{ width: '56px', height: '56px', objectFit: 'cover', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)' }}
                  onError={(e) => { e.currentTarget.style.display = 'none'; }}
                />
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => setFormItem((prev) => ({ ...prev, imageUrl: '' }))}
                >
                  Remove Image
                </button>
              </div>
            )}
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label" htmlFor="eq-purp">Purpose / Description</label>
            <textarea
              id="eq-purp"
              rows="2"
              className="form-textarea"
              placeholder="Describe its role in chemistry practicals..."
              value={formItem.purpose}
              onChange={(e) => setFormItem({ ...formItem, purpose: e.target.value })}
              required
            />
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label" htmlFor="eq-how">Standard Operating Technique</label>
            <textarea
              id="eq-how"
              rows="2"
              className="form-textarea"
              placeholder="Explain how students properly operate this apparatus..."
              value={formItem.howUsed}
              onChange={(e) => setFormItem({ ...formItem, howUsed: e.target.value })}
              required
            />
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label" htmlFor="eq-prec">Precautions</label>
            <textarea
              id="eq-prec"
              rows="2"
              className="form-textarea"
              placeholder="Safety measures when handling..."
              value={formItem.precautions}
              onChange={(e) => setFormItem({ ...formItem, precautions: e.target.value })}
              required
            />
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label" htmlFor="eq-rel">Related Experiments (comma separated)</label>
            <input
              id="eq-rel"
              type="text"
              className="form-input"
              placeholder="e.g. Acid-Base Titration, Qualitative Analysis"
              value={formItem.relatedExperiments}
              onChange={(e) => setFormItem({ ...formItem, relatedExperiments: e.target.value })}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
            <button type="button" onClick={() => setFormModal(false)} className="btn btn-outline" disabled={saving}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={saving || uploadingImage}>
              {saving ? 'Saving...' : editingId ? 'Update Apparatus' : 'Save Apparatus'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default EquipmentPage;
