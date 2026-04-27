import { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import api from '../utils/api';
import { EditRequest } from '../types';
import { formatDate, formatTime, canEdit } from '../utils/helpers';
import { ClipboardEdit, Check, X, Clock, Plus } from 'lucide-react';

export default function EditRequestsPage() {
  const { user } = useAuth();
  const [requests, setRequests] = useState<EditRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [showNew, setShowNew] = useState(false);
  const [newReq, setNewReq] = useState({ date: '', reason: '', newFirstIn: '', newLastOut: '' });
  const [submitting, setSubmitting] = useState(false);
  const [reviewModal, setReviewModal] = useState<EditRequest | null>(null);
  const [reviewNote, setReviewNote] = useState('');

  const isManager = canEdit(user!.role);

  const fetchRequests = () => {
    setLoading(true);
    api.get('/edit-request').then(r => setRequests(r.data)).finally(() => setLoading(false));
  };

  useEffect(() => { fetchRequests(); }, []);

  const submitRequest = async () => {
    if (!newReq.date || !newReq.reason) return;
    setSubmitting(true);
    try {
      await api.post('/edit-request', {
        date: newReq.date,
        reason: newReq.reason,
        newFirstIn: newReq.newFirstIn || undefined,
        newLastOut: newReq.newLastOut || undefined,
      });
      setShowNew(false);
      setNewReq({ date: '', reason: '', newFirstIn: '', newLastOut: '' });
      fetchRequests();
    } catch (err: any) {
      alert(err.response?.data?.error || 'Failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReview = async (status: 'APPROVED' | 'REJECTED') => {
    if (!reviewModal) return;
    try {
      await api.put(`/edit-request/${reviewModal.id}`, { status, reviewNote });
      setReviewModal(null);
      setReviewNote('');
      fetchRequests();
    } catch (err: any) {
      alert(err.response?.data?.error || 'Failed');
    }
  };

  const statusStyles: Record<string, string> = {
    PENDING: 'badge bg-amber-50 dark:bg-amber-950 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-700',
    APPROVED: 'badge bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-700',
    REJECTED: 'badge bg-red-50 dark:bg-red-950 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-700',
  };

  return (
    <div className="animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 mb-8">
        <div>
          <h1 className="font-display text-2xl font-bold text-surface-900 dark:text-white flex items-center gap-2">
            <ClipboardEdit className="w-6 h-6 text-brand-500" /> Edit Requests
          </h1>
          <p className="text-surface-500 dark:text-[#a8b3c1] mt-1">{isManager ? 'Review subordinate requests' : 'Submit and track your edit requests'}</p>
        </div>
        {user?.role !== 'DIRECTOR' && (
          <button onClick={() => setShowNew(true)} className="btn-primary flex items-center gap-2">
            <Plus className="w-4 h-4" /> New Request
          </button>
        )}
      </div>

      {/* New request form */}
      {showNew && (
        <div className="card p-6 mb-6 animate-scale-in border-l-4 border-brand-500">
          <h3 className="font-display font-semibold text-surface-900 dark:text-white mb-4">Submit Edit Request</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-surface-700 dark:text-[#d1d8e0] mb-1.5">Date *</label>
              <input type="date" value={newReq.date} onChange={e => setNewReq(r => ({ ...r, date: e.target.value }))} className="input-field" />
            </div>
            <div>
              <label className="block text-sm font-medium text-surface-700 dark:text-[#d1d8e0] mb-1.5">Reason *</label>
              <input value={newReq.reason} onChange={e => setNewReq(r => ({ ...r, reason: e.target.value }))} className="input-field" placeholder="e.g. Forgot to punch out" />
            </div>
            <div>
              <label className="block text-sm font-medium text-surface-700 dark:text-[#d1d8e0] mb-1.5">Corrected First In</label>
              <input type="datetime-local" value={newReq.newFirstIn} onChange={e => setNewReq(r => ({ ...r, newFirstIn: e.target.value }))} className="input-field" />
            </div>
            <div>
              <label className="block text-sm font-medium text-surface-700 dark:text-[#d1d8e0] mb-1.5">Corrected Last Out</label>
              <input type="datetime-local" value={newReq.newLastOut} onChange={e => setNewReq(r => ({ ...r, newLastOut: e.target.value }))} className="input-field" />
            </div>
          </div>
          <div className="flex justify-end gap-3 mt-5">
            <button onClick={() => setShowNew(false)} className="btn-secondary">Cancel</button>
            <button onClick={submitRequest} disabled={submitting || !newReq.date || !newReq.reason} className="btn-primary">
              {submitting ? 'Submitting...' : 'Submit'}
            </button>
          </div>
        </div>
      )}

      {/* Requests table */}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-surface-50">
                {isManager && <th className="text-left px-6 py-3 font-medium text-surface-500">Employee</th>}
                <th className="text-left px-6 py-3 font-medium text-surface-500">Date</th>
                <th className="text-left px-6 py-3 font-medium text-surface-500">Reason</th>
                <th className="text-left px-6 py-3 font-medium text-surface-500">Corrections</th>
                <th className="text-left px-6 py-3 font-medium text-surface-500">Status</th>
                <th className="text-left px-6 py-3 font-medium text-surface-500">Submitted</th>
                {isManager && <th className="text-left px-6 py-3 font-medium text-surface-500">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-100">
              {loading ? (
                <tr><td colSpan={7} className="px-6 py-12 text-center text-surface-400">Loading...</td></tr>
              ) : requests.length === 0 ? (
                <tr><td colSpan={7} className="px-6 py-12 text-center text-surface-400">No edit requests</td></tr>
              ) : (
                requests.map(r => (
                  <tr key={r.id} className="hover:bg-surface-50/50 transition-colors">
                    {isManager && (
                      <td className="px-6 py-3">
                        <span className="font-medium text-surface-800">{r.requestor?.name}</span>
                        <span className="block text-xs text-surface-400 font-mono">{r.requestor?.employeeId}</span>
                      </td>
                    )}
                    <td className="px-6 py-3 text-surface-800">{formatDate(r.date)}</td>
                    <td className="px-6 py-3 text-surface-600 max-w-[200px] truncate">{r.reason}</td>
                    <td className="px-6 py-3 text-xs text-surface-500 font-mono">
                      {r.newFirstIn && <span>In: {formatTime(r.newFirstIn)}</span>}
                      {r.newFirstIn && r.newLastOut && <span> · </span>}
                      {r.newLastOut && <span>Out: {formatTime(r.newLastOut)}</span>}
                      {!r.newFirstIn && !r.newLastOut && '—'}
                    </td>
                    <td className="px-6 py-3"><span className={statusStyles[r.status]}>{r.status}</span></td>
                    <td className="px-6 py-3 text-surface-500 text-xs">{formatDate(r.createdAt)}</td>
                    {isManager && (
                      <td className="px-6 py-3">
                        {r.status === 'PENDING' && (
                          <button onClick={() => setReviewModal(r)} className="btn-secondary text-xs py-1 px-3">Review</button>
                        )}
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Review Modal */}
      {reviewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
          <div className="card w-full max-w-md p-6 m-4 animate-scale-in">
            <h3 className="font-display font-bold text-lg text-surface-900 dark:text-white mb-1">Review Request</h3>
            <p className="text-sm text-surface-500 dark:text-[#a8b3c1] mb-4">
              {reviewModal.requestor?.name} - {formatDate(reviewModal.date)}
            </p>
            <div className="bg-surface-50 dark:bg-[#232d3d] rounded-xl p-4 mb-4 text-sm border border-surface-200 dark:border-[#3a4557]">
              <p className="font-medium text-surface-700 dark:text-[#d1d8e0]">Reason: {reviewModal.reason}</p>
              {reviewModal.newFirstIn && <p className="text-surface-500 dark:text-[#a8b3c1] mt-1">New In: {formatTime(reviewModal.newFirstIn)}</p>}
              {reviewModal.newLastOut && <p className="text-surface-500 dark:text-[#a8b3c1]">New Out: {formatTime(reviewModal.newLastOut)}</p>}
            </div>
            <div>
              <label className="block text-sm font-medium text-surface-700 dark:text-[#d1d8e0] mb-1.5">Review Note</label>
              <textarea value={reviewNote} onChange={e => setReviewNote(e.target.value)} className="input-field" rows={2} placeholder="Optional note..." />
            </div>
            <div className="flex justify-end gap-3 mt-5">
              <button onClick={() => setReviewModal(null)} className="btn-secondary">Cancel</button>
              <button onClick={() => handleReview('REJECTED')} className="btn-danger flex items-center gap-1.5">
                <X className="w-4 h-4" /> Reject
              </button>
              <button onClick={() => handleReview('APPROVED')} className="btn-primary flex items-center gap-1.5">
                <Check className="w-4 h-4" /> Approve
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
