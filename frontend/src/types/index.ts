export type Role = 'DIRECTOR' | 'MANAGER' | 'SUPERVISOR' | 'AGENT';
export type AttendanceStatus = 'PRESENT' | 'ABSENT' | 'HALF_DAY' | 'INCOMPLETE';
export type PunchDirection = 'IN' | 'OUT';
export type EditRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface User {
  id: string;
  employeeId: string;
  name: string;
  email: string;
  role: Role;
}

export interface RawLog {
  id: string;
  userId: string;
  employeeId: string;
  timestamp: string;
  direction: PunchDirection;
  location: string;
  user?: { name: string; employeeId: string };
}

export interface Anomaly {
  id: string;
  type: string;
  description: string;
  resolved: boolean;
}

export interface Attendance {
  id: string;
  userId: string;
  date: string;
  firstIn: string | null;
  lastOut: string | null;
  totalMinutes: number | null;
  status: AttendanceStatus;
  isManualEdit: boolean;
  anomalies: Anomaly[];
  user?: { name: string; employeeId: string; id?: string; role?: Role };
}

export interface AttendanceStats {
  totalDays: number;
  present: number;
  absent: number;
  halfDay: number;
  incomplete: number;
  avgHours: string;
}

export interface EditRequest {
  id: string;
  requestorId: string;
  date: string;
  reason: string;
  newFirstIn: string | null;
  newLastOut: string | null;
  status: EditRequestStatus;
  approverId: string | null;
  reviewNote: string | null;
  createdAt: string;
  requestor?: { name: string; employeeId: string; role: Role };
  approver?: { name: string };
}

export interface AuditLog {
  id: string;
  userId: string;
  action: string;
  targetUserId: string | null;
  targetDate: string | null;
  oldValue: any;
  newValue: any;
  reason: string | null;
  createdAt: string;
  user?: { name: string; role: Role };
}

export interface AuthResponse {
  token: string;
  user: User;
}
