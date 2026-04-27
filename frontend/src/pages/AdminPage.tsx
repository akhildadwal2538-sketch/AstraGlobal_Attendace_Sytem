import { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import api from '../utils/api';

interface Employee {
    id: string;
    employeeId: string;
    name: string;
    email: string;
    role: string;
    supervisorId?: string;
    supervisor?: { name: string };
    createdAt: string;
}

interface UploadRequest {
    id: string;
    fileName: string;
    uploadDate: string;
    status: 'PENDING' | 'APPROVED' | 'REJECTED';
    recordsCount: number;
    requestor: { name: string; employeeId: string; role: string };
    approver?: { name: string };
    createdAt: string;
    approvedAt?: string;
    reviewNote?: string;
}

interface EditRequest {
    id: string;
    date: string;
    reason: string;
    status: 'PENDING' | 'APPROVED' | 'REJECTED';
    requestor: { name: string; employeeId: string; role: string };
    approver?: { name: string };
    createdAt: string;
}

interface AuditLog {
    id: string;
    action: string;
    reason?: string;
    user: { name: string; role: string; employeeId: string };
    targetUserId?: string;
    targetDate?: string;
    createdAt: string;
    newValue?: any;
}

export default function AdminPage() {
    const { user } = useAuth();
    const [activeTab, setActiveTab] = useState<'employees' | 'uploads' | 'actions'>('employees');

    // Employees state
    const [employees, setEmployees] = useState<Employee[]>([]);
    const [newEmployee, setNewEmployee] = useState({
        employeeId: '',
        name: '',
        email: '',
        password: '',
        role: 'AGENT',
        supervisorId: '',
    });

    // Upload state
    const [uploadFile, setUploadFile] = useState<File | null>(null);
    const [uploadDate, setUploadDate] = useState(new Date().toISOString().split('T')[0]);
    const [uploadRequests, setUploadRequests] = useState<UploadRequest[]>([]);
    const [selectedUploadForReview, setSelectedUploadForReview] = useState<string | null>(null);
    const [reviewNote, setReviewNote] = useState('');

    // Actions state
    const [editRequestsByJuniors, setEditRequestsByJuniors] = useState<EditRequest[]>([]);
    const [uploadRequestsByJuniors, setUploadRequestsByJuniors] = useState<UploadRequest[]>([]);
    const [auditLogsFromJuniors, setAuditLogsFromJuniors] = useState<AuditLog[]>([]);

    // Loading & error states
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');

    // Fetch employees
    const fetchEmployees = async () => {
        try {
            setError('');
            const { data } = await api.get('/admin/employees');
            setEmployees(data);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Error fetching employees');
        }
    };

    // Fetch upload requests
    const fetchUploadRequests = async () => {
        try {
            setError('');
            const { data } = await api.get('/admin/attendance-uploads');
            setUploadRequests(data);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Error fetching uploads');
        }
    };

    // Fetch junior actions
    const fetchJuniorActions = async () => {
        try {
            setError('');
            const { data } = await api.get('/admin/actions-by-juniors');
            setEditRequestsByJuniors(data.editRequests || []);
            setUploadRequestsByJuniors(data.attendanceUploads || []);
            setAuditLogsFromJuniors(data.auditLogs || []);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Error fetching actions');
        }
    };

    // Load data on mount
    useEffect(() => {
        if (user?.role === 'DIRECTOR') {
            fetchEmployees();
            fetchUploadRequests();
            fetchJuniorActions();
        }
    }, [user]);

    // Add employee
    const handleAddEmployee = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setError('');
        setSuccess('');

        try {
            await api.post('/admin/employees', newEmployee);

            setSuccess('Employee created successfully');
            setNewEmployee({
                employeeId: '',
                name: '',
                email: '',
                password: '',
                role: 'AGENT',
                supervisorId: '',
            });
            fetchEmployees();
        } catch (err: any) {
            const errorMsg = err.response?.data?.error || err.message || 'Error creating employee';
            const details = err.response?.data?.details;
            setError(details ? `${errorMsg}: ${details}` : errorMsg);
        } finally {
            setLoading(false);
        }
    };

    // Delete employee
    const handleDeleteEmployee = async (id: string) => {
        if (!confirm('Are you sure you want to delete this employee?')) return;

        setLoading(true);
        setError('');

        try {
            await api.delete(`/admin/employees/${id}`);

            setSuccess('Employee deleted successfully');
            fetchEmployees();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Error deleting employee');
        } finally {
            setLoading(false);
        }
    };

    // Upload attendance file — now directly processes attendance
    const handleUploadAttendance = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!uploadFile) {
            setError('Please select a file');
            return;
        }

        setLoading(true);
        setError('');
        setSuccess('');

        try {
            const formData = new FormData();
            formData.append('file', uploadFile);
            formData.append('uploadDate', uploadDate);

            const { data } = await api.post('/admin/attendance-upload', formData, {
                headers: { 'Content-Type': 'multipart/form-data' }
            });

            const summary = data.summary;
            let msg = data.message || 'Attendance processed successfully!';
            if (summary) {
                msg += ` | ${summary.rawLogsStored} logs stored, ${summary.attendanceRecordsProcessed} attendance records updated`;
                if (summary.supervisorRecordsProcessed > 0) {
                    msg += `, ${summary.supervisorRecordsProcessed} supervisor records updated`;
                }
                if (summary.unmatchedEmployees?.length > 0) {
                    msg += ` | Unmatched Employee IDs: ${summary.unmatchedEmployees.join(', ')}`;
                }
                if (summary.datesProcessed?.length > 0) {
                    msg += ` | Dates: ${summary.datesProcessed.join(', ')}`;
                }
            }
            setSuccess(msg);
            setUploadFile(null);
            // Reset file input
            const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
            if (fileInput) fileInput.value = '';
            fetchUploadRequests();
        } catch (err: any) {
            setError(err.response?.data?.error || err.message || 'Error uploading file');
        } finally {
            setLoading(false);
        }
    };

    // Approve upload
    const handleApproveUpload = async (id: string) => {
        setLoading(true);
        setError('');
        setSuccess('');

        try {
            await api.put(`/admin/attendance-uploads/${id}/approve`, { reviewNote });

            setSuccess('Upload approved and attendance processed');
            setSelectedUploadForReview(null);
            setReviewNote('');
            fetchUploadRequests();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Error approving upload');
        } finally {
            setLoading(false);
        }
    };

    // Reject upload
    const handleRejectUpload = async (id: string) => {
        if (!reviewNote.trim()) {
            setError('Please provide a reason for rejection');
            return;
        }

        setLoading(true);
        setError('');
        setSuccess('');

        try {
            await api.put(`/admin/attendance-uploads/${id}/reject`, { reviewNote });

            setSuccess('Upload rejected');
            setSelectedUploadForReview(null);
            setReviewNote('');
            fetchUploadRequests();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Error rejecting upload');
        } finally {
            setLoading(false);
        }
    };

    if (user?.role !== 'DIRECTOR') {
        return (
            <div className="min-h-screen flex items-center justify-center">
                <div className="text-center">
                    <h1 className="text-2xl font-bold text-gray-900 dark:text-white mb-4">Access Denied</h1>
                    <p className="text-gray-600 dark:text-gray-400">Only Directors can access the admin page</p>
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <h1 className="text-3xl font-bold text-gray-900 dark:text-white">Admin Dashboard</h1>
            </div>

            {/* Alerts */}
            {error && (
                <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-400 px-4 py-3 rounded">
                    {error}
                </div>
            )}
            {success && (
                <div className="bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 text-green-700 dark:text-green-400 px-4 py-3 rounded">
                    {success}
                </div>
            )}

            {/* Tabs */}
            <div className="border-b border-gray-200 dark:border-gray-700">
                <nav className="flex space-x-8">
                    {['employees', 'uploads', 'actions'].map(tab => (
                        <button
                            key={tab}
                            onClick={() => setActiveTab(tab as any)}
                            className={`py-4 px-1 border-b-2 font-medium text-sm ${activeTab === tab
                                ? 'border-blue-500 text-blue-600 dark:text-blue-400'
                                : 'border-transparent text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300 hover:border-gray-300 dark:hover:border-gray-600'
                                }`}
                        >
                            {tab.charAt(0).toUpperCase() + tab.slice(1)}
                        </button>
                    ))}
                </nav>
            </div>

            {/* Employees Tab */}
            {activeTab === 'employees' && (
                <div className="space-y-6">
                    {/* Add Employee Form */}
                    <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-6">
                        <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-4">Add New Employee</h2>
                        <form onSubmit={handleAddEmployee} className="space-y-4">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <input
                                    type="text"
                                    placeholder="Employee ID"
                                    value={newEmployee.employeeId}
                                    onChange={e => setNewEmployee({ ...newEmployee, employeeId: e.target.value })}
                                    required
                                    className="px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700 dark:text-white"
                                />
                                <input
                                    type="text"
                                    placeholder="Full Name"
                                    value={newEmployee.name}
                                    onChange={e => setNewEmployee({ ...newEmployee, name: e.target.value })}
                                    required
                                    className="px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700 dark:text-white"
                                />
                                <input
                                    type="email"
                                    placeholder="Email"
                                    value={newEmployee.email}
                                    onChange={e => setNewEmployee({ ...newEmployee, email: e.target.value })}
                                    required
                                    className="px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700 dark:text-white"
                                />
                                <input
                                    type="password"
                                    placeholder="Password"
                                    value={newEmployee.password}
                                    onChange={e => setNewEmployee({ ...newEmployee, password: e.target.value })}
                                    required
                                    className="px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700 dark:text-white"
                                />
                                <select
                                    value={newEmployee.role}
                                    onChange={e => setNewEmployee({ ...newEmployee, role: e.target.value })}
                                    className="px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700 dark:text-white"
                                >
                                    <option value="AGENT">Agent</option>
                                    <option value="SUPERVISOR">Supervisor</option>
                                    <option value="MANAGER">Manager</option>
                                    <option value="DIRECTOR">Director</option>
                                </select>
                                <select
                                    value={newEmployee.supervisorId}
                                    onChange={e => setNewEmployee({ ...newEmployee, supervisorId: e.target.value })}
                                    className="px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700 dark:text-white"
                                >
                                    <option value="">Select Supervisor (Optional)</option>
                                    {employees
                                        .filter(emp => ['SUPERVISOR', 'MANAGER', 'DIRECTOR'].includes(emp.role))
                                        .map(emp => (
                                            <option key={emp.id} value={emp.id}>
                                                {emp.name} ({emp.role})
                                            </option>
                                        ))}
                                </select>
                            </div>
                            <button
                                type="submit"
                                disabled={loading}
                                className="w-full bg-blue-600 hover:bg-blue-700 text-white font-medium py-2 px-4 rounded-lg disabled:opacity-50"
                            >
                                {loading ? 'Adding...' : 'Add Employee'}
                            </button>
                        </form>
                    </div>

                    {/* Employees List */}
                    <div className="bg-white dark:bg-gray-800 rounded-lg shadow overflow-hidden">
                        <h2 className="text-xl font-semibold text-gray-900 dark:text-white p-6 border-b border-gray-200 dark:border-gray-700">
                            All Employees ({employees.length})
                        </h2>
                        <div className="overflow-x-auto">
                            <table className="w-full">
                                <thead className="bg-gray-50 dark:bg-gray-700">
                                    <tr>
                                        <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900 dark:text-white">Emp ID</th>
                                        <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900 dark:text-white">Name</th>
                                        <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900 dark:text-white">Email</th>
                                        <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900 dark:text-white">Role</th>
                                        <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900 dark:text-white">Supervisor</th>
                                        <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900 dark:text-white">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                                    {employees.map(emp => (
                                        <tr key={emp.id} className="hover:bg-gray-50 dark:hover:bg-gray-700">
                                            <td className="px-6 py-4 text-sm text-gray-900 dark:text-gray-300">{emp.employeeId}</td>
                                            <td className="px-6 py-4 text-sm font-medium text-gray-900 dark:text-white">{emp.name}</td>
                                            <td className="px-6 py-4 text-sm text-gray-600 dark:text-gray-400">{emp.email}</td>
                                            <td className="px-6 py-4 text-sm">
                                                <span className={`px-2 py-1 rounded-full text-xs font-medium ${emp.role === 'DIRECTOR' ? 'bg-red-100 dark:bg-red-900 text-red-800 dark:text-red-200' :
                                                    emp.role === 'MANAGER' ? 'bg-orange-100 dark:bg-orange-900 text-orange-800 dark:text-orange-200' :
                                                        emp.role === 'SUPERVISOR' ? 'bg-yellow-100 dark:bg-yellow-900 text-yellow-800 dark:text-yellow-200' :
                                                            'bg-green-100 dark:bg-green-900 text-green-800 dark:text-green-200'
                                                    }`}>
                                                    {emp.role}
                                                </span>
                                            </td>
                                            <td className="px-6 py-4 text-sm text-gray-600 dark:text-gray-400">
                                                {emp.supervisor?.name || '-'}
                                            </td>
                                            <td className="px-6 py-4 text-sm">
                                                <button
                                                    onClick={() => handleDeleteEmployee(emp.id)}
                                                    disabled={loading}
                                                    className="text-red-600 hover:text-red-900 dark:text-red-400 dark:hover:text-red-300 font-medium disabled:opacity-50"
                                                >
                                                    Delete
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            )}

            {/* Uploads Tab */}
            {activeTab === 'uploads' && (
                <div className="space-y-6">
                    {/* Upload Form */}
                    <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-6">
                        <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-4">Upload & Process Attendance File</h2>
                        <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">Upload an Excel file with Employee ID, Timestamp, and Direction columns. Attendance will be processed immediately for all employees and dates in the file.</p>
                        <form onSubmit={handleUploadAttendance} className="space-y-4">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                                        Attendance Date
                                    </label>
                                    <input
                                        type="date"
                                        value={uploadDate}
                                        onChange={e => setUploadDate(e.target.value)}
                                        className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700 dark:text-white"
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                                        Select Excel File
                                    </label>
                                    <input
                                        type="file"
                                        accept=".xlsx,.xls,.csv"
                                        onChange={e => setUploadFile(e.target.files?.[0] || null)}
                                        className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700 dark:text-white"
                                    />
                                </div>
                            </div>
                            <button
                                type="submit"
                                disabled={loading || !uploadFile}
                                className="w-full bg-blue-600 hover:bg-blue-700 text-white font-medium py-2 px-4 rounded-lg disabled:opacity-50"
                            >
                                {loading ? 'Processing...' : 'Upload & Process Attendance'}
                            </button>
                        </form>
                    </div>

                    {/* Pending Uploads */}
                    <div className="bg-white dark:bg-gray-800 rounded-lg shadow overflow-hidden">
                        <h2 className="text-xl font-semibold text-gray-900 dark:text-white p-6 border-b border-gray-200 dark:border-gray-700">
                            Upload Requests
                        </h2>
                        <div className="overflow-x-auto">
                            <table className="w-full">
                                <thead className="bg-gray-50 dark:bg-gray-700">
                                    <tr>
                                        <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900 dark:text-white">File</th>
                                        <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900 dark:text-white">Date</th>
                                        <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900 dark:text-white">Records</th>
                                        <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900 dark:text-white">Status</th>
                                        <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900 dark:text-white">Uploaded By</th>
                                        <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900 dark:text-white">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                                    {uploadRequests.map(upload => (
                                        <tr key={upload.id} className="hover:bg-gray-50 dark:hover:bg-gray-700">
                                            <td className="px-6 py-4 text-sm text-gray-900 dark:text-gray-300">{upload.fileName}</td>
                                            <td className="px-6 py-4 text-sm text-gray-600 dark:text-gray-400">
                                                {new Date(upload.uploadDate).toLocaleDateString()}
                                            </td>
                                            <td className="px-6 py-4 text-sm text-gray-900 dark:text-gray-300">{upload.recordsCount}</td>
                                            <td className="px-6 py-4 text-sm">
                                                <span className={`px-2 py-1 rounded-full text-xs font-medium ${upload.status === 'PENDING' ? 'bg-yellow-100 dark:bg-yellow-900 text-yellow-800 dark:text-yellow-200' :
                                                    upload.status === 'APPROVED' ? 'bg-green-100 dark:bg-green-900 text-green-800 dark:text-green-200' :
                                                        'bg-red-100 dark:bg-red-900 text-red-800 dark:text-red-200'
                                                    }`}>
                                                    {upload.status}
                                                </span>
                                            </td>
                                            <td className="px-6 py-4 text-sm text-gray-600 dark:text-gray-400">
                                                {upload.requestor.name}
                                            </td>
                                            <td className="px-6 py-4 text-sm">
                                                {upload.status === 'PENDING' && (
                                                    <button
                                                        onClick={() => setSelectedUploadForReview(upload.id)}
                                                        className="text-blue-600 hover:text-blue-900 dark:text-blue-400 dark:hover:text-blue-300 font-medium"
                                                    >
                                                        Review
                                                    </button>
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    {/* Review Modal */}
                    {selectedUploadForReview && (
                        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
                            <div className="bg-white dark:bg-gray-800 rounded-lg max-w-md w-full p-6">
                                <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
                                    Review Upload Request
                                </h3>
                                <textarea
                                    placeholder="Add review note..."
                                    value={reviewNote}
                                    onChange={e => setReviewNote(e.target.value)}
                                    className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700 dark:text-white mb-4 min-h-24"
                                ></textarea>
                                <div className="flex gap-3">
                                    <button
                                        onClick={() => {
                                            setSelectedUploadForReview(null);
                                            setReviewNote('');
                                        }}
                                        className="flex-1 px-4 py-2 border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700"
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        onClick={() => handleRejectUpload(selectedUploadForReview)}
                                        disabled={loading}
                                        className="flex-1 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50"
                                    >
                                        Reject
                                    </button>
                                    <button
                                        onClick={() => handleApproveUpload(selectedUploadForReview)}
                                        disabled={loading}
                                        className="flex-1 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50"
                                    >
                                        Approve
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* Actions Tab */}
            {activeTab === 'actions' && (
                <div className="space-y-6">
                    {/* Edit Requests by Juniors */}
                    <div className="bg-white dark:bg-gray-800 rounded-lg shadow overflow-hidden">
                        <h2 className="text-lg font-semibold text-gray-900 dark:text-white p-6 border-b border-gray-200 dark:border-gray-700">
                            Edit Requests Submitted by Team ({editRequestsByJuniors.length})
                        </h2>
                        <div className="overflow-x-auto">
                            <table className="w-full">
                                <thead className="bg-gray-50 dark:bg-gray-700">
                                    <tr>
                                        <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900 dark:text-white">Date</th>
                                        <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900 dark:text-white">Reason</th>
                                        <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900 dark:text-white">Submitted By</th>
                                        <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900 dark:text-white">Status</th>
                                        <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900 dark:text-white">Approved By</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                                    {editRequestsByJuniors.map(req => (
                                        <tr key={req.id} className="hover:bg-gray-50 dark:hover:bg-gray-700">
                                            <td className="px-6 py-4 text-sm text-gray-900 dark:text-gray-300">
                                                {new Date(req.date).toLocaleDateString()}
                                            </td>
                                            <td className="px-6 py-4 text-sm text-gray-600 dark:text-gray-400">{req.reason}</td>
                                            <td className="px-6 py-4 text-sm text-gray-900 dark:text-gray-300">{req.requestor.name}</td>
                                            <td className="px-6 py-4 text-sm">
                                                <span className={`px-2 py-1 rounded-full text-xs font-medium ${req.status === 'PENDING' ? 'bg-yellow-100 dark:bg-yellow-900 text-yellow-800 dark:text-yellow-200' :
                                                    req.status === 'APPROVED' ? 'bg-green-100 dark:bg-green-900 text-green-800 dark:text-green-200' :
                                                        'bg-red-100 dark:bg-red-900 text-red-800 dark:text-red-200'
                                                    }`}>
                                                    {req.status}
                                                </span>
                                            </td>
                                            <td className="px-6 py-4 text-sm text-gray-600 dark:text-gray-400">
                                                {req.approver?.name || '-'}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    {/* Upload Requests by Juniors */}
                    <div className="bg-white dark:bg-gray-800 rounded-lg shadow overflow-hidden">
                        <h2 className="text-lg font-semibold text-gray-900 dark:text-white p-6 border-b border-gray-200 dark:border-gray-700">
                            Attendance Uploads by Team ({uploadRequestsByJuniors.length})
                        </h2>
                        <div className="overflow-x-auto">
                            <table className="w-full">
                                <thead className="bg-gray-50 dark:bg-gray-700">
                                    <tr>
                                        <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900 dark:text-white">File</th>
                                        <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900 dark:text-white">Upload Date</th>
                                        <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900 dark:text-white">Records</th>
                                        <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900 dark:text-white">Status</th>
                                        <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900 dark:text-white">Uploaded By</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                                    {uploadRequestsByJuniors.map(upload => (
                                        <tr key={upload.id} className="hover:bg-gray-50 dark:hover:bg-gray-700">
                                            <td className="px-6 py-4 text-sm text-gray-900 dark:text-gray-300">{upload.fileName}</td>
                                            <td className="px-6 py-4 text-sm text-gray-600 dark:text-gray-400">
                                                {new Date(upload.uploadDate).toLocaleDateString()}
                                            </td>
                                            <td className="px-6 py-4 text-sm text-gray-900 dark:text-gray-300">{upload.recordsCount}</td>
                                            <td className="px-6 py-4 text-sm">
                                                <span className={`px-2 py-1 rounded-full text-xs font-medium ${upload.status === 'PENDING' ? 'bg-yellow-100 dark:bg-yellow-900 text-yellow-800 dark:text-yellow-200' :
                                                    upload.status === 'APPROVED' ? 'bg-green-100 dark:bg-green-900 text-green-800 dark:text-green-200' :
                                                        'bg-red-100 dark:bg-red-900 text-red-800 dark:text-red-200'
                                                    }`}>
                                                    {upload.status}
                                                </span>
                                            </td>
                                            <td className="px-6 py-4 text-sm text-gray-600 dark:text-gray-400">
                                                {upload.requestor.name}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    {/* Audit Logs from Juniors */}
                    <div className="bg-white dark:bg-gray-800 rounded-lg shadow overflow-hidden">
                        <h2 className="text-lg font-semibold text-gray-900 dark:text-white p-6 border-b border-gray-200 dark:border-gray-700">
                            Audit Trail - Actions by Team ({auditLogsFromJuniors.length})
                        </h2>
                        <div className="overflow-x-auto">
                            <table className="w-full">
                                <thead className="bg-gray-50 dark:bg-gray-700">
                                    <tr>
                                        <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900 dark:text-white">Timestamp</th>
                                        <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900 dark:text-white">Person</th>
                                        <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900 dark:text-white">Action</th>
                                        <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900 dark:text-white">Details</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                                    {auditLogsFromJuniors.map(log => (
                                        <tr key={log.id} className="hover:bg-gray-50 dark:hover:bg-gray-700">
                                            <td className="px-6 py-4 text-sm text-gray-600 dark:text-gray-400">
                                                {new Date(log.createdAt).toLocaleString()}
                                            </td>
                                            <td className="px-6 py-4 text-sm text-gray-900 dark:text-gray-300">{log.user.name}</td>
                                            <td className="px-6 py-4 text-sm">
                                                <span className="px-2 py-1 rounded-full text-xs font-medium bg-blue-100 dark:bg-blue-900 text-blue-800 dark:text-blue-200">
                                                    {log.action}
                                                </span>
                                            </td>
                                            <td className="px-6 py-4 text-sm text-gray-600 dark:text-gray-400">
                                                {log.reason || '-'}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
