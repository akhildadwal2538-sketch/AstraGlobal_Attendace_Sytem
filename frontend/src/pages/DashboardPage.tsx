import { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import api from '../utils/api';
import { Attendance, AttendanceStats, User } from '../types';
import { formatTime, minutesToHM, statusBadgeClass, statusLabel, statusLabelFull, formatDate, getDaysInMonth } from '../utils/helpers';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { Clock, LogIn, LogOut, TrendingUp, Calendar, AlertTriangle, ChevronLeft, ChevronRight, Users, X } from 'lucide-react';
import { canEdit } from '../utils/helpers';

export default function DashboardPage() {
  const { user } = useAuth();
  const [attendance, setAttendance] = useState<Attendance[]>([]);
  const [stats, setStats] = useState<AttendanceStats | null>(null);
  const [subordinates, setSubordinates] = useState<User[]>([]);
  const [selectedUser, setSelectedUser] = useState<string>('');
  const [month, setMonth] = useState(new Date().getMonth() + 1);
  const [year, setYear] = useState(new Date().getFullYear());
  const [loading, setLoading] = useState(true);
  const [selectedDay, setSelectedDay] = useState<Attendance | null>(null);

  const targetUserId = selectedUser || user!.id;

  useEffect(() => {
    if (canEdit(user!.role)) {
      api.get('/users/subordinates').then(r => setSubordinates(r.data));
    }
  }, [user]);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      api.get('/attendance', { params: { userId: targetUserId, month, year } }),
      api.get('/attendance/stats', { params: { userId: targetUserId, month, year } }),
    ]).then(([attRes, statRes]) => {
      setAttendance(attRes.data);
      setStats(statRes.data);
    }).finally(() => setLoading(false));
  }, [targetUserId, month, year]);

  const changeMonth = (dir: number) => {
    let m = month + dir;
    let y = year;
    if (m > 12) { m = 1; y++; }
    if (m < 1) { m = 12; y--; }
    setMonth(m);
    setYear(y);
  };

  const today = new Date();
  const todayRecord = attendance.find(a => {
    const d = new Date(a.date);
    return d.toDateString() === today.toDateString();
  });

  // Calendar data
  const calDays = getDaysInMonth(year, month);
  const firstDow = calDays[0].getDay();
  const attMap: Record<string, Attendance> = {};
  attendance.forEach(a => {
    const key = new Date(a.date).toISOString().split('T')[0];
    attMap[key] = a;
  });

  // Chart data
  const chartData = attendance.slice().reverse().slice(-10).map(a => ({
    date: new Date(a.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
    hours: a.totalMinutes ? +(a.totalMinutes / 60).toFixed(1) : 0,
    status: a.status,
  }));

  const barColors: Record<string, string> = {
    PRESENT: '#10b981',
    HALF_DAY: '#f59e0b',
    ABSENT: '#ef4444',
    INCOMPLETE: '#8b5cf6',
  };

  const monthName = new Date(year, month - 1).toLocaleString('en-IN', { month: 'long', year: 'numeric' });

  return (
    <div className="animate-fade-in">
      {/* Page header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 mb-8">
        <div>
          <h1 className="font-display text-2xl font-bold text-surface-900">Dashboard</h1>
          <p className="text-surface-500 dark:text-[#a8b3c1] mt-1">
            {selectedUser && subordinates.find(s => s.id === selectedUser)
              ? `Viewing: ${subordinates.find(s => s.id === selectedUser)?.name}`
              : 'Your attendance overview'
            }
          </p>
        </div>
        {canEdit(user!.role) && subordinates.length > 1 && (
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-surface-400 dark:text-[#8b95a5]" />
            <select
              value={selectedUser}
              onChange={e => setSelectedUser(e.target.value)}
              className="input-field py-2 text-sm w-52"
            >
              <option value="">My Attendance</option>
              {subordinates.filter(s => s.id !== user!.id).map(s => (
                <option key={s.id} value={s.id}>{s.name} ({s.employeeId})</option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Today's summary cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <div className="card p-5">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 flex items-center justify-center">
              <LogIn className="w-4 h-4 text-emerald-600" />
            </div>
            <span className="text-sm text-surface-500 dark:text-[#a8b3c1] font-medium">First In</span>
          </div>
          <p className="text-2xl font-bold text-surface-900 font-mono">{formatTime(todayRecord?.firstIn || null)}</p>
          <p className="text-xs text-surface-400 dark:text-[#8b95a5] mt-1">Today</p>
        </div>

        <div className="card p-5">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-9 h-9 rounded-xl bg-red-50 flex items-center justify-center">
              <LogOut className="w-4 h-4 text-red-500" />
            </div>
            <span className="text-sm text-surface-500 dark:text-[#a8b3c1] font-medium">Last Out</span>
          </div>
          <p className="text-2xl font-bold text-surface-900 font-mono">{formatTime(todayRecord?.lastOut || null)}</p>
          <p className="text-xs text-surface-400 dark:text-[#8b95a5] mt-1">Today</p>
        </div>

        <div className="card p-5">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-9 h-9 rounded-xl bg-brand-50 flex items-center justify-center">
              <Clock className="w-4 h-4 text-brand-600" />
            </div>
            <span className="text-sm text-surface-500 dark:text-[#a8b3c1] font-medium">Total Hours</span>
          </div>
          <p className="text-2xl font-bold text-surface-900 font-mono">{minutesToHM(todayRecord?.totalMinutes ?? null)}</p>
          <p className="text-xs text-surface-400 dark:text-[#8b95a5] mt-1">Today</p>
        </div>

        <div className="card p-5">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-9 h-9 rounded-xl bg-amber-50 flex items-center justify-center">
              <TrendingUp className="w-4 h-4 text-amber-600" />
            </div>
            <span className="text-sm text-surface-500 dark:text-[#a8b3c1] font-medium">Avg Hours</span>
          </div>
          <p className="text-2xl font-bold text-surface-900 font-mono">{stats?.avgHours || '0'}h</p>
          <p className="text-xs text-surface-400 dark:text-[#8b95a5] mt-1">This month</p>
        </div>
      </div>

      {/* Stats row */}
      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-8">
          {[
            { label: 'Present', value: stats.present, cls: 'text-emerald-600' },
            { label: 'Absent', value: stats.absent, cls: 'text-red-500' },
            { label: 'Half Day', value: stats.halfDay, cls: 'text-amber-600' },
            { label: 'Incomplete', value: stats.incomplete, cls: 'text-violet-600' },
          ].map(s => (
            <div key={s.label} className="card px-4 py-3 flex items-center justify-between">
              <span className="text-sm text-surface-500 dark:text-[#a8b3c1]">{s.label}</span>
              <span className={`text-xl font-bold font-mono ${s.cls}`}>{s.value}</span>
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        {/* Calendar */}
        <div className="lg:col-span-3 card p-6">
          <div className="flex items-center justify-between mb-5">
            <h3 className="font-display font-semibold text-surface-900 flex items-center gap-2">
              <Calendar className="w-4 h-4 text-brand-500" /> {monthName}
            </h3>
            <div className="flex items-center gap-1">
              <button onClick={() => changeMonth(-1)} className="p-1.5 rounded-lg hover:bg-surface-100 transition-colors">
                <ChevronLeft className="w-4 h-4 text-surface-500 dark:text-[#8b95a5]" />
              </button>
              <button onClick={() => changeMonth(1)} className="p-1.5 rounded-lg hover:bg-surface-100 transition-colors">
                <ChevronRight className="w-4 h-4 text-surface-500 dark:text-[#8b95a5]" />
              </button>
            </div>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => (
              <div key={d} className="text-[11px] font-medium text-surface-400 dark:text-[#8b95a5] uppercase tracking-wider py-2">{d}</div>
            ))}
            {Array.from({ length: firstDow }).map((_, i) => <div key={`e-${i}`} />)}
            {calDays.map(day => {
              const key = day.toISOString().split('T')[0];
              const rec = attMap[key];
              const isToday = day.toDateString() === today.toDateString();
              const isWeekend = day.getDay() === 0 || day.getDay() === 6;

              let bg = '';
              let dot = '';
              if (rec) {
                switch (rec.status) {
                  case 'PRESENT': bg = 'bg-emerald-50'; dot = 'bg-emerald-500'; break;
                  case 'ABSENT': bg = 'bg-red-50'; dot = 'bg-red-500'; break;
                  case 'HALF_DAY': bg = 'bg-amber-50'; dot = 'bg-amber-500'; break;
                  case 'INCOMPLETE': bg = 'bg-violet-50'; dot = 'bg-violet-500'; break;
                }
              }

              return (
                <div
                  key={key}
                  onClick={() => rec && setSelectedDay(rec)}
                  className={`relative py-2.5 rounded-lg text-sm transition-colors cursor-pointer ${rec ? 'hover:shadow-md hover:scale-105' : ''} ${bg} ${isToday ? 'ring-2 ring-brand-500 ring-offset-1' : ''
                    } ${isWeekend ? 'text-surface-300' : 'text-surface-700'}`}
                  title={rec ? `${statusLabel(rec.status)} · ${minutesToHM(rec.totalMinutes)}` : ''}
                >
                  {day.getDate()}
                  {dot && <span className={`absolute bottom-1 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full ${dot}`} />}
                  {rec?.anomalies?.length ? (
                    <AlertTriangle className="absolute top-0.5 right-0.5 w-3 h-3 text-amber-500" />
                  ) : null}
                </div>
              );
            })}
          </div>

          {/* Legend */}
          <div className="flex flex-wrap gap-4 mt-4 pt-4 border-t border-surface-100">
            {[
              { label: 'Present', cls: 'bg-emerald-500' },
              { label: 'Absent', cls: 'bg-red-500' },
              { label: 'Half Day', cls: 'bg-amber-500' },
              { label: 'Incomplete', cls: 'bg-violet-500' },
            ].map(l => (
              <div key={l.label} className="flex items-center gap-1.5 text-xs text-surface-500 dark:text-[#8b95a5]">
                <span className={`w-2 h-2 rounded-full ${l.cls}`} /> {l.label}
              </div>
            ))}
          </div>
        </div>

        {/* Hours chart */}
        <div className="lg:col-span-2 card p-6">
          <h3 className="font-display font-semibold text-surface-900 mb-5">Daily Hours (Last 10 days)</h3>
          {chartData.length > 0 ? (
            <ResponsiveContainer width="100%" height={260}>
              <BarChart data={chartData} barCategoryGap="20%">
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#9ca3b0' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#9ca3b0' }} axisLine={false} tickLine={false} domain={[0, 12]} />
                <Tooltip
                  contentStyle={{ borderRadius: '12px', border: '1px solid #e4e7f0', fontSize: '13px' }}
                  formatter={(v: number) => [`${v}h`, 'Hours']}
                />
                <Bar dataKey="hours" radius={[6, 6, 0, 0]}>
                  {chartData.map((entry, i) => (
                    <Cell key={i} fill={barColors[entry.status] || '#9ca3b0'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-[260px] flex items-center justify-center text-surface-400 dark:text-[#8b95a5] text-sm">No data</div>
          )}
        </div>
      </div>

      {/* Recent attendance table */}
      <div className="card mt-6 overflow-hidden">
        <div className="px-6 py-4 border-b border-surface-100">
          <h3 className="font-display font-semibold text-surface-900">Attendance Records — {monthName}</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-surface-50">
                <th className="text-left px-6 py-3 font-medium text-surface-500 dark:text-[#a8b3c1]">Date</th>
                <th className="text-left px-6 py-3 font-medium text-surface-500 dark:text-[#a8b3c1]">Status</th>
                <th className="text-left px-6 py-3 font-medium text-surface-500 dark:text-[#a8b3c1]">First In</th>
                <th className="text-left px-6 py-3 font-medium text-surface-500 dark:text-[#a8b3c1]">Last Out</th>
                <th className="text-left px-6 py-3 font-medium text-surface-500 dark:text-[#a8b3c1]">Total</th>
                <th className="text-left px-6 py-3 font-medium text-surface-500 dark:text-[#a8b3c1]">Flags</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-100">
              {loading ? (
                <tr><td colSpan={6} className="px-6 py-12 text-center text-surface-400">Loading...</td></tr>
              ) : attendance.length === 0 ? (
                <tr><td colSpan={6} className="px-6 py-12 text-center text-surface-400">No records found</td></tr>
              ) : (
                attendance.map(a => (
                  <tr key={a.id} className="hover:bg-surface-50/50 transition-colors">
                    <td className="px-6 py-3 font-medium text-surface-800">{formatDate(a.date)}</td>
                    <td className="px-6 py-3"><span className={statusBadgeClass(a.status)}>{statusLabel(a.status)}</span></td>
                    <td className="px-6 py-3 font-mono text-surface-600">{formatTime(a.firstIn)}</td>
                    <td className="px-6 py-3 font-mono text-surface-600">{formatTime(a.lastOut)}</td>
                    <td className="px-6 py-3 font-mono text-surface-600">{minutesToHM(a.totalMinutes)}</td>
                    <td className="px-6 py-3">
                      {a.isManualEdit && <span className="badge bg-blue-50 text-blue-700 border border-blue-200 mr-1">Edited</span>}
                      {a.anomalies?.length > 0 && (
                        <span className="badge bg-amber-50 text-amber-700 border border-amber-200" title={a.anomalies.map(x => x.description).join('; ')}>
                          <AlertTriangle className="w-3 h-3 mr-1" />
                          {a.anomalies.length}
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Day detail modal */}
      {selectedDay && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50 animate-fade-in">
          <div className="bg-white dark:bg-[#0f1419] rounded-2xl shadow-xl max-w-md w-full animate-scale-in">
            <div className="flex items-center justify-between p-6 border-b border-surface-100 dark:border-[#1f2937]">
              <h2 className="font-display font-semibold text-surface-900 dark:text-white">
                {new Date(selectedDay.date).toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
              </h2>
              <button
                onClick={() => setSelectedDay(null)}
                className="p-1 hover:bg-surface-100 dark:hover:bg-[#1f2937] rounded-lg transition-colors"
              >
                <X className="w-5 h-5 text-surface-500 dark:text-[#8b95a5]" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              {/* Status badge */}
              <div className="flex items-center justify-between">
                <span className="text-sm text-surface-500 dark:text-[#a8b3c1]">Status</span>
                <div className="flex flex-col items-end gap-1">
                  <span className={statusBadgeClass(selectedDay.status)}>{statusLabel(selectedDay.status)}</span>
                  <span className="text-xs text-surface-400 dark:text-[#8b95a5]">{statusLabelFull(selectedDay.status)}</span>
                </div>
              </div>

              {/* First In */}
              <div className="flex items-center justify-between p-3 bg-emerald-50 dark:bg-emerald-950/30 rounded-lg">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-900/50 flex items-center justify-center">
                    <LogIn className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  </div>
                  <div>
                    <p className="text-xs text-surface-500 dark:text-[#a8b3c1]">First In</p>
                    <p className="font-semibold text-surface-900 dark:text-white font-mono">{formatTime(selectedDay.firstIn)}</p>
                  </div>
                </div>
              </div>

              {/* Last Out — only show if checkout is done */}
              {selectedDay.lastOut && (
                <div className="flex items-center justify-between p-3 bg-red-50 dark:bg-red-950/30 rounded-lg">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-red-100 dark:bg-red-900/50 flex items-center justify-center">
                      <LogOut className="w-4 h-4 text-red-500 dark:text-red-400" />
                    </div>
                    <div>
                      <p className="text-xs text-surface-500 dark:text-[#a8b3c1]">Last Out</p>
                      <p className="font-semibold text-surface-900 dark:text-white font-mono">{formatTime(selectedDay.lastOut)}</p>
                    </div>
                  </div>
                </div>
              )}

              {/* Total Hours */}
              <div className="flex items-center justify-between p-3 bg-blue-50 dark:bg-blue-950/30 rounded-lg">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-blue-100 dark:bg-blue-900/50 flex items-center justify-center">
                    <Clock className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  </div>
                  <div>
                    <p className="text-xs text-surface-500 dark:text-[#a8b3c1]">Total Hours</p>
                    <p className="font-semibold text-surface-900 dark:text-white font-mono">{minutesToHM(selectedDay.totalMinutes)}</p>
                  </div>
                </div>
              </div>

              {/* Manual edit flag */}
              {selectedDay.isManualEdit && (
                <div className="p-3 bg-blue-50 dark:bg-blue-950/30 rounded-lg">
                  <p className="text-xs text-blue-700 dark:text-blue-400">✎ This record was manually edited</p>
                </div>
              )}

              {/* Anomalies */}
              {selectedDay.anomalies && selectedDay.anomalies.length > 0 && (
                <div className="p-3 bg-amber-50 dark:bg-amber-950/30 rounded-lg">
                  <p className="text-xs font-semibold text-amber-700 dark:text-amber-400 mb-2">⚠ Flags:</p>
                  <ul className="text-xs text-amber-700 dark:text-amber-300 space-y-1">
                    {selectedDay.anomalies.map((a, i) => (
                      <li key={i} className="list-disc list-inside">{a.description}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <div className="flex gap-3 p-6 border-t border-surface-100 dark:border-[#1f2937]">
              <button
                onClick={() => setSelectedDay(null)}
                className="flex-1 px-4 py-2 rounded-lg bg-surface-100 dark:bg-[#1f2937] text-surface-700 dark:text-[#d1d8e0] hover:bg-surface-200 dark:hover:bg-[#374151] transition-colors font-medium"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
