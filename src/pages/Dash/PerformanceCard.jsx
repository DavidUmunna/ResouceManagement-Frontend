import { useState, useEffect } from 'react';
import axios from 'axios';
import { FiTrendingUp, FiAward, FiInfo } from 'react-icons/fi';
import PerformanceModal from './PerformanceModal';

const BASE = `${process.env.REACT_APP_API_URL}/api/v2/performance`;
const cfg = { withCredentials: true, headers: { 'ngrok-skip-browser-warning': 'true' } };

const BAND_COLORS = {
  'Outstanding':       'text-green-700 bg-green-50 border-green-200',
  'Satisfactory':      'text-blue-700 bg-blue-50 border-blue-200',
  'Needs Improvement': 'text-orange-700 bg-orange-50 border-orange-200',
};

// The cycle running today, else the most recent one (the API sorts by endDate, newest first).
function defaultCycleId(cycles) {
  const now = new Date();
  const current = cycles.find(c => new Date(c.startDate) <= now && now <= new Date(c.endDate));
  const pick = current || cycles[0];
  return pick ? String(pick._id) : '';
}

export default function PerformanceCard({ cycleId: initialCycleId }) {
  const [cycles, setCycles]       = useState([]);
  // '' means "All time"; null means the default cycle has not been chosen yet.
  const [cycleId, setCycleId]     = useState(initialCycleId ?? null);
  const [perf, setPerf]           = useState(null);
  const [loading, setLoading]     = useState(true);
  const [showModal, setShowModal] = useState(false);

  useEffect(() => {
    axios.get(`${BASE}/cycles`, cfg)
      .then(r => {
        const list = r.data.data || [];
        setCycles(list);
        setCycleId(prev => (prev === null ? defaultCycleId(list) : prev));
      })
      .catch(() => setCycleId(prev => (prev === null ? '' : prev)));
  }, []);

  useEffect(() => {
    if (cycleId === null) return;
    setLoading(true);
    const params = cycleId ? `?cycle=${cycleId}` : '';
    axios.get(`${BASE}/me${params}`, cfg)
      .then(r => setPerf(r.data.data))
      .catch(() => setPerf(null))
      .finally(() => setLoading(false));
  }, [cycleId]);

  const hasScore = perf && perf.taskComponent !== null && Number.isFinite(perf.scorecard);

  return (
    <>
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <FiTrendingUp className="text-blue-600" />
            <h3 className="font-semibold text-gray-800 text-sm">My Performance</h3>
          </div>
          <button onClick={() => setShowModal(true)} className="text-gray-400 hover:text-gray-600" title="View details">
            <FiInfo size={16} />
          </button>
        </div>

        <select
          aria-label="Review cycle"
          className="w-full mb-3 p-1.5 border border-gray-300 rounded text-xs text-gray-700"
          value={cycleId ?? ''}
          onChange={e => setCycleId(e.target.value)}
          disabled={cycleId === null}
        >
          <option value="">All time</option>
          {cycles.map(c => (
            <option key={c._id} value={c._id}>
              {c.name}{c.status === 'closed' ? ' (closed)' : ''}
            </option>
          ))}
        </select>

        {loading ? (
          <div className="animate-pulse">
            <div className="h-8 bg-gray-200 rounded w-20" />
          </div>
        ) : !perf || perf.tasks === 0 ? (
          <p className="text-sm text-gray-500 italic">No accepted tasks yet.</p>
        ) : !hasScore ? (
          <div>
            <p className="text-2xl font-bold text-gray-800">{perf.tasks}</p>
            <p className="text-xs text-gray-500 mt-1">accepted tasks — need 3 to compute score</p>
          </div>
        ) : (
          <div>
            <div className="flex items-end gap-3 mb-2">
              <span className="text-3xl font-bold text-gray-800">{Math.round(perf.scorecard)}</span>
              <span className="text-sm text-gray-500 mb-1">/ 100</span>
            </div>
            <div className="flex items-center gap-2">
              <FiAward size={14} className="text-gray-400" />
              <span className={`text-xs px-2 py-0.5 rounded-full border font-medium ${BAND_COLORS[perf.band] || 'text-gray-600 bg-gray-50 border-gray-200'}`}>
                {perf.band}
              </span>
              <span className="text-xs text-gray-400">{perf.tasks} tasks</span>
            </div>
          </div>
        )}

        <button onClick={() => setShowModal(true)} className="mt-3 text-xs text-blue-600 hover:text-blue-800 font-medium">
          View details →
        </button>
      </div>

      {showModal && (
        <PerformanceModal perf={perf} onClose={() => setShowModal(false)} cycleId={cycleId || undefined} />
      )}
    </>
  );
}
