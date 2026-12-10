import { useState, useEffect } from 'react';
import axios from 'axios';
import { FiAward, FiCheckCircle } from 'react-icons/fi';

const cfg = { withCredentials: true, headers: { 'ngrok-skip-browser-warning': 'true' } };

const BAND_COLORS = {
  'Outstanding':       'text-green-700 bg-green-50 border-green-200',
  'Satisfactory':      'text-blue-700 bg-blue-50 border-blue-200',
  'Needs Improvement': 'text-orange-700 bg-orange-50 border-orange-200',
};

const APPRAISALS = `${process.env.REACT_APP_API_URL}/api/v2/performance/appraisals`;

export default function PerformanceModal({ perf, onClose, cycleId }) {
  const [tasks, setTasks]     = useState([]);
  const [loading, setLoading] = useState(true);
  const [appraisals, setAppraisals] = useState([]);
  const [ackingId, setAckingId]     = useState(null);
  const [ackError, setAckError]     = useState('');

  useEffect(() => {
    const params = cycleId ? `?cycle=${cycleId}` : '';
    axios.get(`${APPRAISALS}/mine${params}`, cfg)
      .then(r => setAppraisals(r.data.data || []))
      .catch(() => {});
  }, [cycleId]);

  const acknowledge = async (id) => {
    setAckingId(id);
    setAckError('');
    try {
      const r = await axios.patch(`${APPRAISALS}/${id}/acknowledge`, {}, cfg);
      // Keep the populated cycle; the acknowledge response only has its id
      setAppraisals(list => list.map(a => (a._id === id ? { ...a, ...r.data.data, cycle: a.cycle } : a)));
    } catch (err) {
      setAckError(err.response?.data?.message || 'Could not acknowledge the appraisal.');
    } finally {
      setAckingId(null);
    }
  };

  useEffect(() => {
    const params = new URLSearchParams({ status: 'Accepted', scope: 'mine' });
    if (cycleId) params.set('cycle', cycleId);
    const url = `${process.env.REACT_APP_API_URL}/api/v2/tasks?${params}`;
    axios.get(url, cfg)
      .then(r => setTasks(r.data.data || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [cycleId]);

  const hasScore = perf && perf.taskComponent !== null && Number.isFinite(perf.scorecard);

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-lg max-h-[85vh] flex flex-col">
        <div className="flex justify-between items-center p-5 border-b">
          <div className="flex items-center gap-2">
            <FiAward className="text-blue-600" />
            <h2 className="text-lg font-bold text-gray-800">My Performance</h2>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-xl">&times;</button>
        </div>

        <div className="p-5 border-b bg-gray-50">
          {!hasScore ? (
            <p className="text-sm text-gray-500">
              {perf?.tasks ?? 0} accepted task{perf?.tasks !== 1 ? 's' : ''} — need at least 3 to compute a score.
            </p>
          ) : (
            <div className="flex items-center gap-6">
              <div className="text-center">
                <p className="text-4xl font-bold text-gray-800">{Math.round(perf.scorecard)}</p>
                <p className="text-xs text-gray-500">Overall score</p>
              </div>
              <div>
                <span className={`text-sm px-3 py-1 rounded-full border font-semibold ${BAND_COLORS[perf.band] || 'text-gray-600 bg-gray-50 border-gray-200'}`}>
                  {perf.band}
                </span>
                <p className="text-xs text-gray-500 mt-2">{perf.tasks} accepted tasks scored</p>
              </div>
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {appraisals.length > 0 && (
            <div className="mb-5">
              <h3 className="text-sm font-semibold text-gray-700 mb-3">Appraisals</h3>
              {ackError && <p className="text-xs text-red-600 mb-2">{ackError}</p>}
              <div className="space-y-2">
                {appraisals.map(a => (
                  <div key={a._id} className="p-3 bg-white border border-gray-200 rounded-lg">
                    <div className="flex justify-between items-start gap-2">
                      <div>
                        <p className="text-sm font-medium text-gray-800">{a.cycle?.name || 'Review cycle'}</p>
                        <div className="flex items-center gap-2 mt-1">
                          <span className="text-xs text-gray-500">
                            Score: {a.scores?.overall != null ? Math.round(a.scores.overall) : '—'}
                          </span>
                          {a.band && (
                            <span className={`text-xs px-2 py-0.5 rounded-full border font-medium ${BAND_COLORS[a.band] || 'text-gray-600 bg-gray-50 border-gray-200'}`}>
                              {a.band}
                            </span>
                          )}
                        </div>
                      </div>
                      {a.status === 'submitted' ? (
                        <button onClick={() => acknowledge(a._id)} disabled={ackingId === a._id}
                          className="text-xs bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white px-3 py-1.5 rounded flex-shrink-0">
                          {ackingId === a._id ? 'Acknowledging…' : 'Acknowledge'}
                        </button>
                      ) : (
                        <span className="text-xs text-green-600 flex items-center gap-1 flex-shrink-0">
                          <FiCheckCircle size={12} /> Acknowledged
                        </span>
                      )}
                    </div>
                    {a.notes && (
                      <p className="text-xs text-gray-600 mt-2 whitespace-pre-line">
                        <span className="font-medium">HR notes:</span> {a.notes}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          <h3 className="text-sm font-semibold text-gray-700 mb-3">Accepted Tasks</h3>
          {loading ? (
            <div className="space-y-2">
              {[1,2,3].map(i => <div key={i} className="h-14 bg-gray-100 rounded animate-pulse" />)}
            </div>
          ) : tasks.length === 0 ? (
            <p className="text-sm text-gray-400 italic">No accepted tasks yet.</p>
          ) : (
            <div className="space-y-2">
              {tasks.map(task => (
                <div key={task._id} className="p-3 bg-white border border-gray-200 rounded-lg">
                  <div className="flex justify-between items-start">
                    <div className="flex items-center gap-2">
                      <FiCheckCircle size={14} className="text-green-500 flex-shrink-0 mt-0.5" />
                      <p className="text-sm font-medium text-gray-800">{task.title}</p>
                    </div>
                    {task.score && (
                      <span className="text-sm font-bold text-gray-700 ml-2 flex-shrink-0">
                        {Math.round(task.score.total)}
                      </span>
                    )}
                  </div>
                  {task.score ? (
                    <div className="flex gap-3 mt-1 ml-5 text-xs text-gray-500">
                      <span>Quality: {task.score.quality}</span>
                      <span>Timeliness: {task.score.timeliness}</span>
                      {task.score.lateDays > 0 && <span className="text-orange-600">{task.score.lateDays}d late</span>}
                    </div>
                  ) : (
                    <p className="text-xs text-gray-400 ml-5 mt-1">No score recorded</p>
                  )}
                  <p className="text-xs text-gray-400 ml-5 mt-0.5">
                    Accepted: {task.acceptedAt ? new Date(task.acceptedAt).toLocaleDateString() : '—'}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="p-4 border-t flex justify-end">
          <button onClick={onClose} className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-sm">
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
