/* eslint-disable react-hooks/exhaustive-deps */
import { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { FiUsers, FiPlay, FiSend, FiAlertTriangle, FiClock, FiCheckCircle, FiXCircle } from 'react-icons/fi';
import * as Sentry from '@sentry/react';
import { isProd } from '../components/env';

const API = `${process.env.REACT_APP_API_URL}/api/v2/tasks`;
const cfg = { withCredentials: true, headers: { 'ngrok-skip-browser-warning': 'true' } };

const STATUS_COLORS = {
  Pending:       'bg-yellow-50 text-yellow-700 border-yellow-200',
  'In Progress': 'bg-blue-50 text-blue-700 border-blue-200',
  Submitted:     'bg-purple-50 text-purple-700 border-purple-200',
  Returned:      'bg-orange-50 text-orange-700 border-orange-200',
  Accepted:      'bg-green-50 text-green-700 border-green-200',
  Completed:     'bg-green-50 text-green-700 border-green-200',
  Cancelled:     'bg-gray-50 text-gray-500 border-gray-200',
};

const UserTasks = () => {
  const [tasks, setTasks]         = useState([]);
  const [loading, setLoading]     = useState(true);
  const [actionErr, setActionErr] = useState({});
  const [modal, setModal]         = useState(null);

  const fetchTasks = useCallback(async () => {
    try {
      const res = await axios.get(`${API}?scope=mine`, cfg);
      setTasks(res.data.data || []);
    } catch (err) {
      if (isProd) { Sentry.captureMessage('Failed to fetch tasks'); Sentry.captureException(err); }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchTasks(); }, [fetchTasks]);

  const setErr = (taskId, msg) => setActionErr(prev => ({ ...prev, [taskId]: msg }));

  const doAction = async (taskId, path, body = {}) => {
    setErr(taskId, '');
    try {
      await axios.post(`${API}/${taskId}/${path}`, body, cfg);
      fetchTasks();
    } catch (err) {
      setErr(taskId, err.response?.data?.message || 'Action failed');
    }
  };

  const openModal = (type, task) => setModal({ type, task });
  const closeModal = () => setModal(null);

  const submitWithNote = async (note) => { await doAction(modal.task._id, 'submit', { note }); closeModal(); };
  const flagBlocker    = async (reason, waitingOn) => { await doAction(modal.task._id, 'blockers', { reason, waitingOn }); closeModal(); };
  const reqExtension   = async (requestedDue, reason) => { await doAction(modal.task._id, 'extension', { requestedDue, reason }); closeModal(); };

  if (loading) {
    return (
      <div className="flex justify-center items-center h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-4 border-blue-200 border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto p-6 mt-9">
      <h1 className="text-2xl font-bold mb-6">Your Assigned Tasks</h1>

      {tasks.length === 0 ? (
        <p className="text-gray-500 text-center py-8">No tasks currently assigned to you</p>
      ) : (
        <div className="space-y-4">
          {tasks.map(task => {
            const isOverdue   = ['Pending', 'In Progress'].includes(task.status) && task.dueDate && new Date(task.dueDate) < new Date();
            const openBlocker = (task.blockers || []).find(b => !b.resolvedAt && ['pending', 'approved'].includes(b.status));
            return (
              <div key={task._id} className="bg-white p-4 rounded-lg shadow-md border border-gray-100">
                {/* Header */}
                <div className="flex justify-between items-start mb-3">
                  <div className="flex-1 mr-3">
                    <h3 className="font-bold text-lg text-gray-800">{task.title}</h3>
                    {task.description && <p className="text-gray-600 mt-1 text-sm">{task.description}</p>}
                  </div>
                  <span className={`text-xs px-2 py-1 rounded-full border font-medium whitespace-nowrap ${STATUS_COLORS[task.status] || 'bg-gray-50 text-gray-600'}`}>
                    {task.status}
                  </span>
                </div>

                {/* Returned reason */}
                {task.status === 'Returned' && task.returns?.length > 0 && (
                  <div className="mb-3 p-2 bg-orange-50 border border-orange-200 rounded text-sm text-orange-800">
                    <strong>Returned:</strong> {task.returns[task.returns.length - 1].reason}
                  </div>
                )}

                {/* Score on accepted */}
                {task.status === 'Accepted' && task.score && (
                  <div className="mb-3 flex flex-wrap gap-2 text-sm">
                    <span className="bg-green-50 text-green-700 px-2 py-1 rounded">Quality: {task.score.quality}</span>
                    <span className="bg-green-50 text-green-700 px-2 py-1 rounded">Timeliness: {task.score.timeliness}</span>
                    <span className="bg-green-50 text-green-700 font-semibold px-2 py-1 rounded">Score: {Math.round(task.score.total)}</span>
                  </div>
                )}

                {/* Open blocker badge */}
                {openBlocker && (
                  <div className="mb-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded px-2 py-1">
                    Blocker open — waiting on: {openBlocker.waitingOn || 'head decision'}
                  </div>
                )}

                {/* Pending extension badge */}
                {task.extension?.status === 'pending' && (
                  <div className="mb-3 text-xs text-purple-700 bg-purple-50 border border-purple-200 rounded px-2 py-1">
                    Extension requested — awaiting approval
                  </div>
                )}

                {/* Meta */}
                <div className="mt-3 pt-3 border-t border-gray-100">
                  <div className="flex items-center text-sm text-gray-600 mb-2">
                    <FiUsers className="mr-2 text-gray-400" />
                    <span className="font-medium mr-1">Department:</span>
                    <span className="text-gray-700">{task.department?.name || '—'}</span>
                  </div>
                  <div className="flex justify-between text-sm text-gray-500">
                    <span className={isOverdue ? 'text-red-600 font-semibold' : ''}>
                      Due: {new Date(task.dueDate).toLocaleDateString()}{isOverdue && ' · Overdue'}
                    </span>
                    <span>Assigned by: {task.createdBy?.name || 'Admin'}</span>
                  </div>
                </div>

                {actionErr[task._id] && (
                  <p className="mt-2 text-xs text-red-600">{actionErr[task._id]}</p>
                )}

                {/* Action buttons */}
                <div className="mt-3 flex flex-wrap gap-2">
                  {(task.status === 'Pending' || task.status === 'Returned') && (
                    <button onClick={() => doAction(task._id, 'start')}
                      className="flex items-center gap-1 text-sm bg-blue-600 hover:bg-blue-700 text-white px-3 py-1.5 rounded">
                      <FiPlay size={12} /> Start
                    </button>
                  )}
                  {task.status === 'In Progress' && (
                    <>
                      <button onClick={() => openModal('submit', task)}
                        className="flex items-center gap-1 text-sm bg-green-600 hover:bg-green-700 text-white px-3 py-1.5 rounded">
                        <FiSend size={12} /> Submit
                      </button>
                      {!openBlocker && (
                        <button onClick={() => openModal('blocker', task)}
                          className="flex items-center gap-1 text-sm bg-orange-100 hover:bg-orange-200 text-orange-800 px-3 py-1.5 rounded">
                          <FiAlertTriangle size={12} /> Flag Blocker
                        </button>
                      )}
                      {openBlocker?.status === 'approved' && (
                        <button onClick={() => doAction(task._id, `blockers/${openBlocker._id}/resolve`)}
                          className="flex items-center gap-1 text-sm bg-blue-100 hover:bg-blue-200 text-blue-800 px-3 py-1.5 rounded">
                          Resolve Blocker
                        </button>
                      )}
                      {!task.extension && (
                        <button onClick={() => openModal('extension', task)}
                          className="flex items-center gap-1 text-sm bg-purple-100 hover:bg-purple-200 text-purple-800 px-3 py-1.5 rounded">
                          <FiClock size={12} /> Request Extension
                        </button>
                      )}
                    </>
                  )}
                  {task.status === 'Submitted' && (
                    <span className="flex items-center gap-1 text-sm text-purple-600 px-3 py-1.5">
                      <FiClock size={12} /> Awaiting review…
                    </span>
                  )}
                  {task.status === 'Accepted' && (
                    <span className="flex items-center gap-1 text-sm text-green-700 px-3 py-1.5">
                      <FiCheckCircle size={12} /> Accepted
                    </span>
                  )}
                  {task.status === 'Cancelled' && (
                    <span className="flex items-center gap-1 text-sm text-gray-500 px-3 py-1.5">
                      <FiXCircle size={12} /> Cancelled
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {modal?.type === 'submit'    && <SubmitModal    task={modal.task} onConfirm={submitWithNote} onClose={closeModal} />}
      {modal?.type === 'blocker'   && <BlockerModal   task={modal.task} onConfirm={flagBlocker}    onClose={closeModal} />}
      {modal?.type === 'extension' && <ExtensionModal task={modal.task} onConfirm={reqExtension}   onClose={closeModal} />}
    </div>
  );
};

// ── Modals ────────────────────────────────────────────────────────────────────

function SubmitModal({ task, onConfirm, onClose }) {
  const [note, setNote] = useState('');
  return (
    <Modal title={`Submit "${task.title}"`} onClose={onClose}>
      <label className="block text-sm font-medium text-gray-700 mb-1">Completion note (optional)</label>
      <textarea className="w-full p-3 border border-gray-300 rounded-lg text-sm" rows={3}
        placeholder="Describe what was done…" value={note} onChange={e => setNote(e.target.value)} />
      <ModalActions onCancel={onClose} onConfirm={() => onConfirm(note)} confirmLabel="Submit Task" />
    </Modal>
  );
}

function BlockerModal({ task, onConfirm, onClose }) {
  const [reason, setReason]       = useState('');
  const [waitingOn, setWaitingOn] = useState('');
  return (
    <Modal title={`Flag Blocker — "${task.title}"`} onClose={onClose}>
      <label className="block text-sm font-medium text-gray-700 mb-1">Reason *</label>
      <input className="w-full p-3 border border-gray-300 rounded-lg text-sm mb-3"
        placeholder="Describe the blocker…" value={reason} onChange={e => setReason(e.target.value)} />
      <label className="block text-sm font-medium text-gray-700 mb-1">Waiting on (optional)</label>
      <input className="w-full p-3 border border-gray-300 rounded-lg text-sm"
        placeholder="e.g. supplier name, approval from…" value={waitingOn} onChange={e => setWaitingOn(e.target.value)} />
      <ModalActions onCancel={onClose} onConfirm={() => onConfirm(reason, waitingOn)}
        confirmLabel="Flag Blocker" disabled={!reason.trim()} />
    </Modal>
  );
}

function ExtensionModal({ task, onConfirm, onClose }) {
  const minDate = new Date(task.dueDate);
  minDate.setDate(minDate.getDate() + 1);
  const [requestedDue, setRequestedDue] = useState('');
  const [reason, setReason]             = useState('');
  return (
    <Modal title={`Request Extension — "${task.title}"`} onClose={onClose}>
      <label className="block text-sm font-medium text-gray-700 mb-1">New due date *</label>
      <input type="date" className="w-full p-3 border border-gray-300 rounded-lg text-sm mb-3"
        min={minDate.toISOString().split('T')[0]} value={requestedDue} onChange={e => setRequestedDue(e.target.value)} />
      <label className="block text-sm font-medium text-gray-700 mb-1">Reason *</label>
      <textarea className="w-full p-3 border border-gray-300 rounded-lg text-sm" rows={3}
        placeholder="Why do you need more time?" value={reason} onChange={e => setReason(e.target.value)} />
      <ModalActions onCancel={onClose} onConfirm={() => onConfirm(requestedDue, reason)}
        confirmLabel="Request Extension" disabled={!requestedDue || !reason.trim()} />
    </Modal>
  );
}

function Modal({ title, onClose, children }) {
  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-lg shadow-xl p-6 w-full max-w-md">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-lg font-bold">{title}</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-xl leading-none">&times;</button>
        </div>
        {children}
      </div>
    </div>
  );
}

function ModalActions({ onCancel, onConfirm, confirmLabel = 'Confirm', disabled = false }) {
  return (
    <div className="flex justify-end gap-3 mt-5">
      <button onClick={onCancel} className="px-4 py-2 border border-gray-300 rounded-lg text-sm hover:bg-gray-100">Cancel</button>
      <button onClick={onConfirm} disabled={disabled}
        className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm rounded-lg">
        {confirmLabel}
      </button>
    </div>
  );
}

export default UserTasks;
