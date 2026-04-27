import { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import api from '../utils/api';
import { Attendance } from '../types';
import { formatTime, minutesToHM, statusBadgeClass, statusLabel, roleLabel, roleColor } from '../utils/helpers';
import { Users, AlertTriangle, Edit3 } from 'lucide-react';

export default function TeamPage() {
  const { user } = useAuth();
  const [records, setRecords] = useState<Attendance[]>([]);
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [loading, setLoading] = useState(false);
  const [editModal, setEditModal] = useState<Attendance | null>(null);
  const [editForm, setEditForm] = useState({ firstIn: '', lastOut: '', status: '', reason: '' });
  const [saving, setSaving] = useState(false);

  const fetchTeam = () => {
    setLoading(true);
    api.get('/attendance/team', { params: { date } })
      .then(r => setRecords(r.data))
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetchTeam(); }, [date]);

  const openEdit = (rec: Attendance) => {
    setEditModal(rec);
    setEditForm({
      firstIn: rec.firstIn ? new Date(rec.firstIn).toISOString().slice(0, 16) : '',
      lastOut: rec.lastOut ? new Date(rec.lastOut).toISOString().slice(0, 16) : '',
      status: rec.status,
      reason: '',
    });
  };

  const submitEdit = async () => {
    if (!editForm.reason.trim()) return;
    setSaving(true);
    try {
      await api.put('/attendance/edit', {
        attendanceId: editModal!.id,
        firstIn: editForm.firstIn || undefined,
        lastOut: editForm.lastOut || undefined,
        status: editForm.status || undefined,
        reason: editForm.reason,
      });
      setEditModal(null);
      fetchTeam();
    } catch (err: any) {
      alert(err.response?.data?.error || 'Edit failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 mb-8">
        <div>
          <h1 className="font-display text-2xl font-bold text-surface-900 flex items-center gap-2">
            <Users className="w-6 h-6 text-brand-500" /> Team Attendance
          </h1>
          <p className="text-surface-500 mt-1">View and edit your subordinates' attendance</p>
        </div>
        <input type="date" value={date} onChange={e => setDate(e.target.value)} className="input-field py-2 text-sm w-44" />
      </div>

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-surface-50">
                <th className="text-left px-6 py-3 font-medium text-surface-500">Employee</th>
                <th className="text-left px-6 py-3 font-medium text-surface-500">Role</th>
                <th className="text-left px-6 py-3 font-medium text-surface-500">Status</th>
                <th className="text-left px-6 py-3 font-medium text-surface-500">First In</th>
                <th className="text-left px-6 py-3 font-medium text-surface-500">Last Out</th>
                <th className="text-left px-6 py-3 font-medium text-surface-500">Total</th>
                <th className="text-left px-6 py-3 font-medium text-surface-500">Flags</th>
                <th className="text-left px-6 py-3 font-medium text-surface-500">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-100">
              {loading ? (
                <tr><td colSpan={8} className="px-6 py-12 text-center text-surface-400">Loading...</td></tr>
              ) : records.length === 0 ? (
                <tr><td colSpan={8} className="px-6 py-12 text-center text-surface-400">No records</td></tr>
              ) : (
                records.map(r => (
                  <tr key={r.id} className="hover:bg-surface-50/50 transition-colors">
                    <td className="px-6 py-3">
                      <div>
                        <span className="font-medium text-surface-800">{r.user?.name}</span>
                        <span className="block text-xs text-surface-400 font-mono">{r.user?.employeeId}</span>
                      </div>
                    </td>
                    <td className="px-6 py-3">
                      <span className={`badge ${roleColor(r.user?.role || 'AGENT')}`}>{roleLabel(r.user?.role || 'AGENT')}</span>
                    </td>
                    <td className="px-6 py-3"><span className={statusBadgeClass(r.status)}>{statusLabel(r.status)}</span></td>
                    <td className="px-6 py-3 font-mono text-surface-600">{formatTime(r.firstIn)}</td>
                    <td className="px-6 py-3 font-mono text-surface-600">{formatTime(r.lastOut)}</td>
                    <td className="px-6 py-3 font-mono text-surface-600">{minutesToHM(r.totalMinutes)}</td>
                    <td className="px-6 py-3">
                      {r.anomalies?.length > 0 && (
                        <span className="badge bg-amber-50 text-amber-700 border border-amber-200" title={r.anomalies.map(a => a.description).join('; ')}>
                          <AlertTriangle className="w-3 h-3 mr-1" />{r.anomalies.length}
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-3">
                      {r.user?.id !== user!.id && (
                        <button onClick={() => openEdit(r)} className="p-1.5 rounded-lg hover:bg-brand-50 text-brand-600 transition-colors" title="Edit">
                          <Edit3 className="w-4 h-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Edit Modal */}
      {editModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
          <div className="card w-full max-w-md p-6 m-4 animate-fade-in">
            <h3 className="font-display font-bold text-lg text-surface-900 mb-1">Edit Attendance</h3>
            <p className="text-sm text-surface-500 mb-5">
              {editModal.user?.name} — {new Date(editModal.date).toLocaleDateString()}
            </p>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-surface-700 mb-1">First In</label>
                <input type="datetime-local" value={editForm.firstIn} onChange={e => setEditForm(f => ({ ...f, firstIn: e.target.value }))} className="input-field" />
              </div>
              <div>
                <label className="block text-sm font-medium text-surface-700 mb-1">Last Out</label>
                <input type="datetime-local" value={editForm.lastOut} onChange={e => setEditForm(f => ({ ...f, lastOut: e.target.value }))} className="input-field" />
              </div>
              <div>
                <label className="block text-sm font-medium text-surface-700 mb-1">Status</label>
                <select value={editForm.status} onChange={e => setEditForm(f => ({ ...f, status: e.target.value }))} className="input-field">
                  <option value="PRESENT">Present</option>
                  <option value="ABSENT">Absent</option>
                  <option value="HALF_DAY">Half Day</option>
                  <option value="INCOMPLETE">Incomplete</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-surface-700 mb-1">Reason *</label>
                <textarea value={editForm.reason} onChange={e => setEditForm(f => ({ ...f, reason: e.target.value }))} className="input-field" rows={2} placeholder="Reason for this edit..." required />
              </div>
            </div>
            <div className="flex justify-end gap-3 mt-6">
              <button onClick={() => setEditModal(null)} className="btn-secondary">Cancel</button>
              <button onClick={submitEdit} disabled={saving || !editForm.reason.trim()} className="btn-primary">
                {saving ? 'Saving...' : 'Save Edit'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
