import React, { useState, useEffect, useRef, useCallback } from 'react';
import { X } from 'lucide-react';
import apiClient from '../api/apiClient';

// ─── Tab Button (extracted to reduce repetition) ─────────────────────────────

const TAB_IDS = { nlp: 'tab-nlp', ocr: 'tab-ocr', manual: 'tab-manual' };
const PANEL_IDS = { nlp: 'panel-nlp', ocr: 'panel-ocr', manual: 'panel-manual' };

const TabButton = ({ id, activeTab, onClick, children }) => {
  const isActive = activeTab === id;
  return (
    <button
      type="button"
      role="tab"
      id={TAB_IDS[id]}
      aria-selected={isActive}
      aria-controls={PANEL_IDS[id]}
      tabIndex={isActive ? 0 : -1}
      className={`flex-1 py-4 font-semibold text-sm transition-colors ${isActive ? 'text-brand-green border-b-2 border-brand-green bg-green-50/50' : 'text-gray-500 hover:bg-gray-50'}`}
      onClick={() => onClick(id)}
    >
      {children}
    </button>
  );
};

// ─── Modal Component ─────────────────────────────────────────────────────────

const LogActivityModal = ({ isOpen, onClose, onActivityLogged, defaultCategory = 'grocery' }) => {
  const [activeTab, setActiveTab] = useState('nlp');
  const [factors, setFactors] = useState([]);
  
  // NLP State
  const [rawInput, setRawInput] = useState('');

  // OCR State
  const [receiptFile, setReceiptFile] = useState(null);
  
  // Manual State
  const [manualCategory, setManualCategory] = useState(defaultCategory);
  const [manualItemKey, setManualItemKey] = useState('');
  const [manualQuantity, setManualQuantity] = useState(1);
  const [manualUnit, setManualUnit] = useState('kg');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const dialogRef = useRef(null);
  const previousFocusRef = useRef(null);

  // ── Focus trap + Escape key ────────────────────────────────────────────────

  const handleKeyDown = useCallback((e) => {
    if (e.key === 'Escape') {
      onClose();
      return;
    }

    // Trap focus within the modal
    if (e.key === 'Tab' && dialogRef.current) {
      const focusable = dialogRef.current.querySelectorAll(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      );
      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (e.shiftKey) {
        if (document.activeElement === first) {
          e.preventDefault();
          last.focus();
        }
      } else {
        if (document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    }
  }, [onClose]);

  useEffect(() => {
    if (isOpen) {
      previousFocusRef.current = document.activeElement;
      document.addEventListener('keydown', handleKeyDown);
      // Focus the dialog on open
      requestAnimationFrame(() => {
        dialogRef.current?.focus();
      });
    }

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      // Restore focus on close
      if (!isOpen && previousFocusRef.current) {
        previousFocusRef.current.focus();
      }
    };
  }, [isOpen, handleKeyDown]);

  // ── Data fetching & reset ──────────────────────────────────────────────────

  useEffect(() => {
    if (isOpen) {
      setManualCategory(defaultCategory);
      setRawInput('');
      setReceiptFile(null);
      setManualQuantity(1);
      setError('');
      
      const fetchFactors = async () => {
        try {
          const res = await apiClient.get('/emission-factors');
          setFactors(res.data.data.factors || []);
          if (res.data.data.factors && res.data.data.factors.length > 0) {
             const defaultItems = res.data.data.factors.filter(f => f.category === defaultCategory);
             if (defaultItems.length > 0) {
               setManualItemKey(defaultItems[0].item_key);
               setManualUnit(defaultItems[0].unit);
             }
          }
        } catch (err) {
          console.error("Failed to load factors", err);
        }
      };
      if (factors.length === 0) fetchFactors();
    }
  }, [isOpen, defaultCategory]);

  // ── Handlers ───────────────────────────────────────────────────────────────

  const handleCategoryChange = (e) => {
    const newCat = e.target.value;
    setManualCategory(newCat);
    const catItems = factors.filter(f => f.category === newCat);
    if (catItems.length > 0) {
      setManualItemKey(catItems[0].item_key);
      setManualUnit(catItems[0].unit);
    } else {
      setManualItemKey('');
    }
  };

  const handleItemChange = (e) => {
    const key = e.target.value;
    setManualItemKey(key);
    const item = factors.find(f => f.item_key === key);
    if (item) setManualUnit(item.unit);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    let payload = {};
    let isMultipart = false;

    if (activeTab === 'nlp') {
      if (!rawInput.trim()) {
        setError('Please enter what you bought.');
        setLoading(false);
        return;
      }
      payload = {
        input_method: 'natural_language',
        raw_input: rawInput
      };
    } else if (activeTab === 'ocr') {
      if (!receiptFile) {
        setError('Please select an image file to upload.');
        setLoading(false);
        return;
      }
      payload = new FormData();
      payload.append('receipt', receiptFile);
      isMultipart = true;
    } else {
      if (!manualItemKey || !manualQuantity) {
        setError('Please fill all fields.');
        setLoading(false);
        return;
      }
      const itemFactor = factors.find(f => f.item_key === manualItemKey);
      payload = {
        input_method: 'structured',
        category: manualCategory,
        line_items: [
          {
            item_key: manualItemKey,
            quantity: Number(manualQuantity),
            unit: manualUnit,
            display_name: itemFactor?.display_name || manualItemKey
          }
        ]
      };
    }

    try {
      const config = isMultipart ? { headers: { 'Content-Type': 'multipart/form-data' } } : {};
      const endpoint = isMultipart ? '/activities/upload-receipt' : '/activities';
      
      const res = await apiClient.post(endpoint, payload, config);
      onActivityLogged(res.data.data);
      onClose();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to log activity. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="log-activity-title"
      ref={dialogRef}
      tabIndex={-1}
    >
      <div className="bg-white rounded-3xl w-full max-w-lg shadow-2xl overflow-hidden">
        
        {/* Header */}
        <div className="flex justify-between items-center p-6 border-b border-gray-100">
          <h2 id="log-activity-title" className="text-xl font-bold text-brand-text">Log Activity</h2>
          <button onClick={onClose} aria-label="Close dialog" className="p-2 hover:bg-gray-100 rounded-full transition text-gray-500">
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-gray-100" role="tablist" aria-label="Input method">
          <TabButton id="nlp" activeTab={activeTab} onClick={setActiveTab}>Quick Type</TabButton>
          <TabButton id="ocr" activeTab={activeTab} onClick={setActiveTab}>Scan Receipt</TabButton>
          <TabButton id="manual" activeTab={activeTab} onClick={setActiveTab}>Detailed Form</TabButton>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6" aria-busy={loading}>
          {error && (
            <div className="bg-red-50 text-brand-red p-3 rounded-lg mb-4 text-sm border border-red-100" role="alert" aria-live="assertive">
              {error}
            </div>
          )}

          {/* NLP Tab Panel */}
          {activeTab === 'nlp' && (
            <div role="tabpanel" id={PANEL_IDS.nlp} aria-labelledby={TAB_IDS.nlp}>
              <label htmlFor="nlp-input" className="block text-sm font-medium text-gray-700 mb-2">What did you buy or use?</label>
              <textarea
                id="nlp-input"
                autoFocus
                className="w-full px-4 py-3 rounded-xl border border-gray-300 focus:border-brand-green focus:ring-1 focus:ring-brand-green outline-none transition resize-none h-32"
                placeholder="e.g. 'I bought 2 kg of rice and filled 3 litres of petrol'"
                value={rawInput}
                onChange={(e) => setRawInput(e.target.value)}
              />
              <p className="text-xs text-gray-400 mt-2" id="nlp-hint">
                Our smart parser will automatically extract items and quantities.
              </p>
            </div>
          )}

          {/* OCR Tab Panel */}
          {activeTab === 'ocr' && (
            <div role="tabpanel" id={PANEL_IDS.ocr} aria-labelledby={TAB_IDS.ocr} className="flex flex-col items-center justify-center p-6 border-2 border-dashed border-gray-300 rounded-xl bg-gray-50 hover:bg-gray-100 transition">
              <label htmlFor="receipt-upload" className="cursor-pointer flex flex-col items-center w-full">
                <div className="w-12 h-12 bg-white rounded-full shadow-sm flex items-center justify-center mb-3" aria-hidden="true">
                  <span className="text-xl">📸</span>
                </div>
                <span className="text-sm font-semibold text-gray-700">Take Photo or Upload Receipt</span>
                <span className="text-xs text-gray-400 mt-1 mb-4">Camera, JPEG, PNG, WEBP (Max 5MB)</span>
                <input 
                  id="receipt-upload"
                  type="file" 
                  accept="image/*" 
                  className="hidden" 
                  onChange={(e) => setReceiptFile(e.target.files[0])}
                />
                {receiptFile && (
                  <span className="text-xs font-medium text-brand-green bg-green-50 px-3 py-1 rounded-full text-center truncate max-w-xs" aria-live="polite">
                    Selected: {receiptFile.name}
                  </span>
                )}
              </label>
              <p className="text-xs text-gray-400 mt-4 text-center">
                Gemini Vision AI will scan your receipt and extract line items automatically.
              </p>
            </div>
          )}

          {/* Manual Tab Panel */}
          {activeTab === 'manual' && (
            <div role="tabpanel" id={PANEL_IDS.manual} aria-labelledby={TAB_IDS.manual} className="space-y-4">
              <div>
                <label htmlFor="manual-category" className="block text-sm font-medium text-gray-700 mb-1">Category</label>
                <select
                  id="manual-category"
                  className="w-full px-4 py-2 rounded-xl border border-gray-300 focus:border-brand-green outline-none"
                  value={manualCategory}
                  onChange={handleCategoryChange}
                >
                  <option value="grocery">Grocery</option>
                  <option value="fuel">Fuel</option>
                  <option value="other">Other</option>
                </select>
              </div>

              <div>
                <label htmlFor="manual-item" className="block text-sm font-medium text-gray-700 mb-1">Item</label>
                <select
                  id="manual-item"
                  className="w-full px-4 py-2 rounded-xl border border-gray-300 focus:border-brand-green outline-none"
                  value={manualItemKey}
                  onChange={handleItemChange}
                >
                  {factors.filter(f => f.category === manualCategory).map(f => (
                    <option key={f.item_key} value={f.item_key}>{f.display_name}</option>
                  ))}
                </select>
              </div>

              <div className="flex gap-4">
                <div className="flex-1">
                  <label htmlFor="manual-quantity" className="block text-sm font-medium text-gray-700 mb-1">Quantity</label>
                  <input
                    id="manual-quantity"
                    type="number"
                    step="0.1"
                    min="0.1"
                    className="w-full px-4 py-2 rounded-xl border border-gray-300 focus:border-brand-green outline-none"
                    value={manualQuantity}
                    onChange={(e) => setManualQuantity(e.target.value)}
                  />
                </div>
                <div className="w-1/3">
                  <label htmlFor="manual-unit" className="block text-sm font-medium text-gray-700 mb-1">Unit</label>
                  <input
                    id="manual-unit"
                    type="text"
                    readOnly
                    aria-readonly="true"
                    className="w-full px-4 py-2 rounded-xl border border-gray-200 bg-gray-50 text-gray-500 outline-none"
                    value={manualUnit}
                  />
                </div>
              </div>
            </div>
          )}

          <div className="mt-8 pt-4 border-t border-gray-100 flex justify-end gap-3">
            <button 
              type="button" 
              onClick={onClose}
              className="px-6 py-2 rounded-xl font-medium text-gray-500 hover:bg-gray-100 transition"
            >
              Cancel
            </button>
            <button 
              type="submit"
              disabled={loading}
              className="px-6 py-2 rounded-xl bg-brand-green text-white font-bold hover:bg-green-700 shadow-md disabled:opacity-70 transition"
            >
              {loading ? 'Saving...' : 'Add Activity'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default LogActivityModal;
