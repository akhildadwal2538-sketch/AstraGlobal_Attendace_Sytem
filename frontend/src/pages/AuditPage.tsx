import { useState, useEffect } from 'react';
import api from '../utils/api';
import { AuditLog } from '../types';
import { formatDateTime, roleLabel } from '../utils/helpers';
import { ScrollText, Shield } from 'lucide-react';

export default function AuditPage() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/audit', { params: { limit: 100 } })
      .then(r => setLogs(r.data))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="animate-fade-in">
      <div className="mb-8">
        <h1 className="font-display text-2xl font-bold text-surface-900 dark:text-white flex items-center gap-2">
          <ScrollText className="w-6 h-6 text-brand-500" /> Audit Trail
        </h1>
        <p className="text-surface-500 dark:text-[#a8b3c1] mt-1">Complete history of all attendance modifications</p>
      </div>

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-surface-50 dark:bg-[#232d3d]">
                <th className="text-left px-6 py-3 font-medium text-surface-500 dark:text-[#a8b3c1]">When</th>
                <th className="text-left px-6 py-3 font-medium text-surface-500 dark:text-[#a8b3c1]">Who</th>
                <th className="text-left px-6 py-3 font-medium text-surface-500 dark:text-[#a8b3c1]">Action</th>
                <th className="text-left px-6 py-3 font-medium text-surface-500 dark:text-[#a8b3c1]">Target Date</th>
                <th className="text-left px-6 py-3 font-medium text-surface-500 dark:text-[#a8b3c1]">Reason</th>
                <th className="text-left px-6 py-3 font-medium text-surface-500 dark:text-[#a8b3c1]">Changes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-100 dark:divide-[#3a4557]">
              {loading ? (
                <tr><td colSpan={6} className="px-6 py-12 text-center text-surface-400 dark:text-[#8b95a5]">Loading...</td></tr>
              ) : logs.length === 0 ? (
                <tr><td colSpan={6} className="px-6 py-12 text-center text-surface-400 dark:text-[#8b95a5]">
                  <Shield className="w-8 h-8 mx-auto mb-2 text-surface-300 dark:text-[#3a4557]" />
                  No audit entries yet
                </td></tr>
              ) : (
                logs.map((log, i) => (
                  <tr key={log.id} className="hover:bg-surface-50/60 dark:hover:bg-white/5 transition-colors animate-slide-in" style={{ animationDelay: `${i * 20}ms` }}>
                    <td className="px-6 py-3 text-surface-500 dark:text-[#a8b3c1] text-xs font-mono whitespace-nowrap">{formatDateTime(log.createdAt)}</td>
                    <td className="px-6 py-3">
                      <span className="font-medium text-surface-800 dark:text-[#e8ecf1]">{log.user?.name}</span>
                      {log.user?.role && <span className="block text-xs text-surface-400 dark:text-[#8b95a5]">{roleLabel(log.user.role)}</span>}
                    </td>
                    <td className="px-6 py-3">
                      <span className="badge bg-brand-50 dark:bg-brand-950/30 text-brand-700 dark:text-brand-300 border border-brand-200 dark:border-brand-700/50">{log.action.replace(/_/g, ' ')}</span>
                    </td>
                    <td className="px-6 py-3 text-surface-600 dark:text-[#d1d8e0] font-mono text-xs">
                      {log.targetDate ? new Date(log.targetDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'}
                    </td>
                    <td className="px-6 py-3 text-surface-600 dark:text-[#d1d8e0] max-w-[200px] truncate">{log.reason || '—'}</td>
                    <td className="px-6 py-3 text-xs font-mono text-surface-500 dark:text-[#a8b3c1] max-w-[250px]">
                      {log.oldValue && log.newValue ? (
                        <details className="cursor-pointer hover:text-brand-600 dark:hover:text-brand-400">
                          <summary className="text-brand-600 dark:text-brand-400 hover:underline">View diff</summary>
                          <div className="mt-2 space-y-1 bg-surface-50 dark:bg-[#232d3d] p-2 rounded-lg">
                            <p className="text-red-500 dark:text-red-400">- {JSON.stringify(log.oldValue).slice(0, 120)}</p>
                            <p className="text-emerald-600 dark:text-emerald-400">+ {JSON.stringify(log.newValue).slice(0, 120)}</p>
                          </div>
                        </details>
                      ) : '—'}
                    </td>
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
