import { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { FiRefreshCw, FiCheckCircle, FiClock, FiAward, FiPlus, FiX } from 'react-icons/fi';

const BASE = `${process.env.REACT_APP_API_URL}/api/v2/performance`;
const cfg  = { withCredentials: true, headers: { 'ngrok-skip-browser-warning': 'true' } };

const BAND_COLORS = {
  'Outstanding':       'bg-green-100 text-green-800',
  'Satisfactory':      'bg-blue-100 text-blue-800',
  'Needs Improvement': 'bg-orange-100 text-orange-800',
};

const STATUS_COLORS = {
  draft:        'bg-gray-100 text-gray-600',
  submitted:    'bg-purple-100 text-purple-800',
  acknowledged: 'bg-green-100 text-green-800',
};

export default function HRPerformanceDashboard() {
  const [cycles, setCycles]             = useState([]);
  const [selectedCycle, setSelectedCycle] = useState('');
  const [appraisals, setAppraisals]     = useState([]);
  const [loading, setLoading]           = useState(true);
  const [generating, setGenerating]     = useState(false);
  const [pageError, setPageError]       = useState('');
  const [showNewCycle, setShowNewCycle] = useState(false);
  const [cycleForm, setCycleForm]       = useState({ name: '', startDate: '', endDate: '' });
  const [submitTarget, setSubmitTarget] = useState(null); // appraisal being submitted
  const [submitNotes, setSubmitNotes]   = useState('');
  const [submitting, setSubmitting]     = useState(false);

  const fetchCycles = useCallback(async () => {
    try {
      const r = await axios.get(`${BASE}/cycles`, cfg);
      const list = r.data.data || [];
      setCycles(list);
      if (!selectedCycle && list.length > 0) {
        setSelectedCycle(String(list[0]._id));
      }
    } catch { setPageError('Failed to load cycles.'); }
  }, [selectedCycle]);

  const fetchAppraisals = useCallback(async () => {
    if (!selectedCycle) { setAppraisals([]); setLoading(false); return; }
    setLoading(true);
    try {
      const r = await axios.get(`${BASE}/appraisals?cycle=${selectedCycle}`, cfg);
      setAppraisals(r.data.data || []);
    } catch { setPageError('Failed to load appraisals.'); }
    finally { setLoading(false); }
  }, [selectedCycle]);

  useEffect(() => { fetchCycles(); }, [fetchCycles]);
  useEffect(() => { fetchAppraisals(); }, [fetchAppraisals]);

  const generateAppraisals = async () => {
    if (!selectedCycle) return;
    setGenerating(true);
    setPageError('');
    try {
      const r = await axios.post(`${BASE}/cycles/${selectedCycle}/generate-appraisals`, {}, cfg);
      await fetchAppraisals();
      alert(`Generated ${r.data.data.generated} appraisal(s).`);
    } catch (err) {
      setPageError(err.response?.data?.message || 'Generation failed.');
    } finally { setGenerating(false); }
  };

  const submitAppraisal = async () => {
    if (!submitTarget) return;
    setSubmitting(true);
    try {
      await axios.patch(`${BASE}/appraisals/${submitTarget._id}/submit`, { notes: submitNotes.trim() }, cfg);
      setSubmitTarget(null);
      setSubmitNotes('');
      fetchAppraisals();
    } catch (err) {
      setSubmitTarget(null);
      setPageError(err.response?.data?.message || 'Submit failed.');
    } finally { setSubmitting(false); }
  };

  const closeCycle = async () => {
    if (!selectedCycle) return;
    if (!window.confirm('Close this cycle? This cannot be undone.')) return;
    try {
      await axios.patch(`${BASE}/cycles/${selectedCycle}/close`, {}, cfg);
      fetchCycles();
    } catch (err) { setPageError(err.response?.data?.message || 'Close failed.'); }
  };

  const createCycle = async () => {
    const { name, startDate, endDate } = cycleForm;
    if (!name || !startDate || !endDate) return;
    try {
      await axios.post(`${BASE}/cycles`, { name, startDate, endDate }, cfg);
      setShowNewCycle(false);
      setCycleForm({ name: '', startDate: '', endDate: '' });
      fetchCycles();
    } catch (err) { setPageError(err.response?.data?.message || 'Could not create cycle.'); }
  };

  const currentCycle = cycles.find(c => String(c._id) === selectedCycle);
  const isClosed     = currentCycle?.status === 'closed';

  const stats = {
    total:        appraisals.length,
    submitted:    appraisals.filter(a => a.status === 'submitted').length,
    acknowledged: appraisals.filter(a => a.status === 'acknowledged').length,
    outstanding:  appraisals.filter(a => a.band === 'Outstanding').length,
  };

  return (
    <div className="max-w-6xl mx-auto p-6 mt-10">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-6 gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Performance Dashboard</h1>
          <p className="text-gray-500 text-sm mt-1">Review cycle appraisals and team scores</p>
        </div>
        <button onClick={() => setShowNewCycle(true)}
          className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm">
          <FiPlus /> New Cycle
        </button>
      </div>

      {pageError && (
        <div className="mb-4 bg-red-50 border border-red-200 text-red-700 text-sm px-4 py-3 rounded-lg flex justify-between">
          <span>{pageError}</span>
          <button onClick={() => setPageError('')}><FiX size={14} /></button>
        </div>
      )}

      {/* Cycle selector */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 mb-6">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex-1 min-w-48">
            <label className="block text-xs font-medium text-gray-500 mb-1">Review Cycle</label>
            <select className="w-full p-2 border border-gray-300 rounded-lg text-sm"
              value={selectedCycle} onChange={e => setSelectedCycle(e.target.value)}>
              {cycles.map(c => (
                <option key={c._id} value={c._id}>
                  {c.name} ({c.status}) — {new Date(c.startDate).toLocaleDateString()} to {new Date(c.endDate).toLocaleDateString()}
                </option>
              ))}
            </select>
          </div>
          <div className="flex gap-2 mt-4 sm:mt-0">
            <button onClick={generateAppraisals} disabled={generating || isClosed || !selectedCycle}
              className="flex items-center gap-2 bg-green-600 hover:bg-green-700 disabled:opacity-50 text-white px-3 py-2 rounded-lg text-sm">
              {generating ? <FiRefreshCw className="animate-spin" size={14} /> : <FiRefreshCw size={14} />}
              Generate
            </button>
            {!isClosed && selectedCycle && (
              <button onClick={closeCycle}
                className="flex items-center gap-2 bg-gray-600 hover:bg-gray-700 text-white px-3 py-2 rounded-lg text-sm">
                Close Cycle
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-6">
        {[
          { label: 'Total',        value: stats.total,        icon: <FiAward /> },
          { label: 'Submitted',    value: stats.submitted,    icon: <FiClock /> },
          { label: 'Acknowledged', value: stats.acknowledged, icon: <FiCheckCircle /> },
          { label: 'Outstanding',  value: stats.outstanding,  icon: <FiAward className="text-green-600" /> },
        ].map(s => (
          <div key={s.label} className="bg-white rounded-lg border border-gray-200 p-4 shadow-sm">
            <div className="flex items-center gap-2 text-gray-500 mb-1">
              {s.icon}
              <span className="text-xs">{s.label}</span>
            </div>
            <p className="text-2xl font-bold text-gray-800">{s.value}</p>
          </div>
        ))}
      </div>

      {/* Appraisals table */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
        <div className="px-4 py-3 border-b bg-gray-50">
          <h2 className="font-semibold text-gray-700 text-sm">Appraisals</h2>
        </div>
        {loading ? (
          <div className="p-8 flex justify-center">
            <div className="animate-spin rounded-full h-8 w-8 border-4 border-blue-200 border-t-transparent" />
          </div>
        ) : appraisals.length === 0 ? (
          <div className="p-8 text-center text-gray-400 text-sm">
            No appraisals yet. Select a cycle and click Generate.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-xs text-gray-500 uppercase">
                <tr>
                  <th className="px-4 py-3 text-left">Staff</th>
                  <th className="px-4 py-3 text-left">Department</th>
                  <th className="px-4 py-3 text-right">Task Score</th>
                  <th className="px-4 py-3 text-right">Overall</th>
                  <th className="px-4 py-3 text-left">Band</th>
                  <th className="px-4 py-3 text-left">Status</th>
                  <th className="px-4 py-3 text-left">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {appraisals.map(a => (
                  <tr key={a._id} className="hover:bg-gray-50">
                    <td className="px-4 py-3">
                      <p className="font-medium text-gray-800">{a.user?.name || '—'}</p>
                      <p className="text-xs text-gray-400">{a.user?.role || ''}</p>
                    </td>
                    <td className="px-4 py-3 text-gray-600">{a.department?.name || '—'}</td>
                    <td className="px-4 py-3 text-right font-medium">
                      {a.scores?.task !== null && a.scores?.task !== undefined ? Math.round(a.scores.task) : '—'}
                    </td>
                    <td className="px-4 py-3 text-right font-bold">
                      {a.scores?.overall !== null && a.scores?.overall !== undefined ? Math.round(a.scores.overall) : '—'}
                    </td>
                    <td className="px-4 py-3">
                      {a.band ? (
                        <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${BAND_COLORS[a.band] || 'bg-gray-100 text-gray-600'}`}>
                          {a.band}
                        </span>
                      ) : '—'}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${STATUS_COLORS[a.status] || 'bg-gray-100'}`}>
                        {a.status}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {a.status === 'draft' && (
                        <button onClick={() => { setSubmitTarget(a); setSubmitNotes(a.notes || ''); }}
                          className="text-xs bg-purple-100 hover:bg-purple-200 text-purple-800 px-2 py-1 rounded">
                          Submit
                        </button>
                      )}
                      {a.status === 'submitted' && (
                        <span className="text-xs text-gray-400">Awaiting acknowledgement</span>
                      )}
                      {a.status === 'acknowledged' && (
                        <span className="text-xs text-green-600 flex items-center gap-1">
                          <FiCheckCircle size={12} /> Done
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Submit appraisal modal */}
      {submitTarget && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg shadow-xl p-6 w-full max-w-md">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-bold">Submit appraisal — {submitTarget.user?.name || 'staff member'}</h2>
              <button onClick={() => setSubmitTarget(null)} className="text-gray-400 hover:text-gray-600 text-xl">&times;</button>
            </div>
            <p className="text-sm text-gray-600 mb-3">
              Overall score {submitTarget.scores?.overall != null ? Math.round(submitTarget.scores.overall) : '—'}
              {submitTarget.band ? ` · ${submitTarget.band}` : ''}. The staff member will see these notes and be asked to acknowledge.
            </p>
            <label className="block text-sm font-medium text-gray-700 mb-1">Notes (optional)</label>
            <textarea rows={4} className="w-full p-3 border border-gray-300 rounded-lg text-sm"
              placeholder="Feedback for the staff member"
              value={submitNotes} onChange={e => setSubmitNotes(e.target.value)} />
            <div className="flex justify-end gap-3 mt-5">
              <button onClick={() => setSubmitTarget(null)}
                className="px-4 py-2 border border-gray-300 rounded-lg text-sm hover:bg-gray-100">Cancel</button>
              <button onClick={submitAppraisal} disabled={submitting}
                className="px-4 py-2 bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white text-sm rounded-lg">
                {submitting ? 'Submitting…' : 'Submit'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* New Cycle modal */}
      {showNewCycle && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg shadow-xl p-6 w-full max-w-md">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-bold">New Review Cycle</h2>
              <button onClick={() => setShowNewCycle(false)} className="text-gray-400 hover:text-gray-600 text-xl">&times;</button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Name *</label>
                <input className="w-full p-3 border border-gray-300 rounded-lg text-sm"
                  placeholder="e.g. Q4 2026" value={cycleForm.name}
                  onChange={e => setCycleForm(f => ({ ...f, name: e.target.value }))} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Start date *</label>
                  <input type="date" className="w-full p-3 border border-gray-300 rounded-lg text-sm"
                    value={cycleForm.startDate}
                    onChange={e => setCycleForm(f => ({ ...f, startDate: e.target.value }))} />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">End date *</label>
                  <input type="date" className="w-full p-3 border border-gray-300 rounded-lg text-sm"
                    value={cycleForm.endDate}
                    onChange={e => setCycleForm(f => ({ ...f, endDate: e.target.value }))} />
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-3 mt-5">
              <button onClick={() => setShowNewCycle(false)}
                className="px-4 py-2 border border-gray-300 rounded-lg text-sm hover:bg-gray-100">Cancel</button>
              <button onClick={createCycle}
                disabled={!cycleForm.name || !cycleForm.startDate || !cycleForm.endDate}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm rounded-lg">
                Create Cycle
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
