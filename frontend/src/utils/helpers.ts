import { AttendanceStatus, Role } from '../types';

export function formatTime(dateStr: string | null): string {
  if (!dateStr) return '—';
  return new Date(dateStr).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
}

export function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatDateTime(dateStr: string): string {
  return new Date(dateStr).toLocaleString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true,
  });
}

export function minutesToHM(mins: number | null): string {
  if (mins === null || mins === undefined) return '—';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h}h ${m}m`;
}

export function statusBadgeClass(status: AttendanceStatus): string {
  const map: Record<AttendanceStatus, string> = {
    PRESENT: 'badge-present',
    ABSENT: 'badge-absent',
    HALF_DAY: 'badge-halfday',
    INCOMPLETE: 'badge-incomplete',
  };
  return map[status] || 'badge';
}

export function statusLabel(status: AttendanceStatus): string {
  const map: Record<AttendanceStatus, string> = {
    PRESENT: 'P',
    ABSENT: 'A',
    HALF_DAY: 'P/2',
    INCOMPLETE: '—',
  };
  return map[status] || status;
}

export function statusLabelFull(status: AttendanceStatus): string {
  const map: Record<AttendanceStatus, string> = {
    PRESENT: 'Present',
    ABSENT: 'Absent',
    HALF_DAY: 'Half Day',
    INCOMPLETE: 'Incomplete',
  };
  return map[status] || status;
}

export function roleLabel(role: Role): string {
  return role.charAt(0) + role.slice(1).toLowerCase();
}

export function roleColor(role: Role): string {
  const map: Record<Role, string> = {
    DIRECTOR: 'text-brand-700 bg-brand-50',
    MANAGER: 'text-indigo-700 bg-indigo-50',
    SUPERVISOR: 'text-teal-700 bg-teal-50',
    AGENT: 'text-surface-600 bg-surface-100',
  };
  return map[role] || '';
}

export function canEdit(userRole: Role): boolean {
  return ['DIRECTOR', 'MANAGER', 'SUPERVISOR'].includes(userRole);
}

export function getDaysInMonth(year: number, month: number): Date[] {
  const days: Date[] = [];
  const d = new Date(year, month - 1, 1);
  while (d.getMonth() === month - 1) {
    days.push(new Date(d));
    d.setDate(d.getDate() + 1);
  }
  return days;
}
