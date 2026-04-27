import { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import api from '../utils/api';
import { RawLog, User } from '../types';
import { formatDateTime, canEdit } from '../utils/helpers';
import { FileText, MapPin, ArrowDownUp, Users } from 'lucide-react';

export default function RawLogsPage() {
  const { user } = useAuth();
  const [logs, setLogs] = useState<RawLog[]>([]);
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [selectedUser, setSelectedUser] = useState('');
  const [subordinates, setSubordinates] = useState<User[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (canEdit(user!.role)) {
      api.get('/users/subordinates').then(r => setSubordinates(r.data));
    }
  }, [user]);

  useEffect(() => {
    setLoading(true);
    const userId = selectedUser || user!.id;
    api.get(`/logs/${date}`, { params: { userId } })
      .then(r => setLogs(r.data))
      .catch(() => setLogs([]))
      .finally(() => setLoading(false));
  }, [date, selectedUser, user]);

  return (
    <div className="animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 mb-8">
        <div>
          <h1 className="font-display text-2xl font-bold text-surface-900 dark:text-white">Raw Logs</h1>
          <p className="text-surface-500 dark:text-[#a8b3c1] mt-1">Every biometric/card punch for the selected day</p>
        </div>
        <div className="flex items-center gap-3">
          {canEdit(user!.role) && subordinates.length > 1 && (
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-surface-400 dark:text-[#8b95a5]" />
              <select value={selectedUser} onChange={e => setSelectedUser(e.target.value)} className="input-field py-2 text-sm w-48">
                <option value="">My Logs</option>
                {subordinates.filter(s => s.id !== user!.id).map(s => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
          )}
          <input type="date" value={date} onChange={e => setDate(e.target.value)} className="input-field py-2 text-sm w-44" />
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-surface-50 dark:bg-[#232d3d]">
                <th className="text-left px-6 py-3 font-medium text-surface-500 dark:text-[#a8b3c1]">#</th>
                <th className="text-left px-6 py-3 font-medium text-surface-500 dark:text-[#a8b3c1]">Timestamp</th>
                <th className="text-left px-6 py-3 font-medium text-surface-500 dark:text-[#a8b3c1]">Direction</th>
                <th className="text-left px-6 py-3 font-medium text-surface-500 dark:text-[#a8b3c1]">Location</th>
                <th className="text-left px-6 py-3 font-medium text-surface-500 dark:text-[#a8b3c1]">Employee</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-100 dark:divide-[#3a4557]">
              {loading ? (
                <tr><td colSpan={5} className="px-6 py-12 text-center text-surface-400 dark:text-[#8b95a5]">Loading...</td></tr>
              ) : logs.length === 0 ? (
                <tr><td colSpan={5} className="px-6 py-12 text-center text-surface-400 dark:text-[#8b95a5]">
                  <FileText className="w-8 h-8 mx-auto mb-2 text-surface-300 dark:text-[#3a4557]" />
                  No logs found for this date
                </td></tr>
              ) : (
                logs.map((log, i) => (
                  <tr key={log.id} className="hover:bg-surface-50/60 dark:hover:bg-white/5 transition-colors animate-slide-in" style={{ animationDelay: `${i * 30}ms` }}>
                    <td className="px-6 py-3 text-surface-400 dark:text-[#8b95a5] font-mono">{i + 1}</td>
                    <td className="px-6 py-3 font-mono text-surface-800 dark:text-[#e8ecf1]">{formatDateTime(log.timestamp)}</td>
                    <td className="px-6 py-3">
                      <span className={`inline-flex items-center gap-1.5 font-semibold ${log.direction === 'IN' ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500 dark:text-red-400'}`}>
                        <ArrowDownUp className="w-3.5 h-3.5" />
                        {log.direction}
                      </span>
                    </td>
                    <td className="px-6 py-3">
                      <span className="flex items-center gap-1.5 text-surface-600 dark:text-[#d1d8e0]">
                        <MapPin className="w-3.5 h-3.5 text-surface-400 dark:text-[#8b95a5]" />
                        {log.location}
                      </span>
                    </td>
                    <td className="px-6 py-3 text-surface-500 dark:text-[#a8b3c1]">{log.user?.name || log.employeeId}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
