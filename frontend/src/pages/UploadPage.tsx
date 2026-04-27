import { useState, useRef } from 'react';
import api from '../utils/api';
import { Upload, FileSpreadsheet, CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

export default function UploadPage() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const [results, setResults] = useState<any[]>([]);
  const [errors, setErrors] = useState<any[]>([]);

  const handleFileSelect = (newFiles: File[]) => {
    setFiles(prev => [...prev, ...newFiles]);
  };

  const handleUpload = async () => {
    if (files.length === 0) return;
    setUploading(true);
    setErrors([]);
    setResults([]);

    const newResults = [];
    const newErrors = [];

    for (const file of files) {
      try {
        const formData = new FormData();
        formData.append('file', file);

        const { data } = await api.post('/upload', formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        newResults.push({ fileName: file.name, ...data });
      } catch (err: any) {
        newErrors.push({
          fileName: file.name,
          error: err.response?.data?.error || 'Upload failed',
        });
      }
    }

    setResults(newResults);
    setErrors(newErrors);
    setFiles([]);
    setUploading(false);
  };

  const removeFile = (index: number) => {
    setFiles(prev => prev.filter((_, i) => i !== index));
  };

  return (
    <div className="animate-fade-in">
      <div className="mb-8">
        <h1 className="font-display text-2xl font-bold text-surface-900 dark:text-white flex items-center gap-2">
          <Upload className="w-6 h-6 text-brand-500" /> Upload Access Logs
        </h1>
        <p className="text-surface-500 dark:text-[#a8b3c1] mt-1">Upload one or more Excel (.xlsx) or CSV files from biometric/card machines in bulk</p>
      </div>

      {/* Format guide */}
      <div className="card p-5 mb-6 border-l-4 border-brand-500">
        <div className="flex items-start gap-3">
          <Info className="w-5 h-5 text-brand-500 shrink-0 mt-0.5" />
          <div className="text-sm text-surface-600 dark:text-[#d1d8e0]">
            <p className="font-medium text-surface-800 dark:text-white mb-1">Expected columns:</p>
            <p><code className="bg-surface-100 dark:bg-[#232d3d] px-1.5 py-0.5 rounded text-xs font-mono text-surface-900 dark:text-[#e8ecf1]">Employee ID</code> · <code className="bg-surface-100 dark:bg-[#232d3d] px-1.5 py-0.5 rounded text-xs font-mono text-surface-900 dark:text-[#e8ecf1]">Timestamp</code> · <code className="bg-surface-100 dark:bg-[#232d3d] px-1.5 py-0.5 rounded text-xs font-mono text-surface-900 dark:text-[#e8ecf1]">Direction</code> (IN/OUT) · <code className="bg-surface-100 dark:bg-[#232d3d] px-1.5 py-0.5 rounded text-xs font-mono text-surface-900 dark:text-[#e8ecf1]">Location</code></p>
            <p className="mt-1 text-surface-400 dark:text-[#8b95a5]">Column headers are flexible (e.g. "EmpID", "DateTime", "In/Out", "Gate")</p>
          </div>
        </div>
      </div>

      {/* Upload zone */}
      <div className="card p-8 mb-6">
        <div
          className={`border-2 border-dashed rounded-2xl p-12 text-center transition-all duration-200 cursor-pointer ${files.length > 0
            ? 'border-brand-400 bg-brand-50/30 dark:bg-brand-950/20'
            : 'border-surface-300 dark:border-[#3a4557] hover:border-brand-400 dark:hover:border-brand-500 hover:bg-surface-50/50 dark:hover:bg-white/2.5'
            }`}
          onClick={() => fileRef.current?.click()}
        >
          <input
            ref={fileRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            multiple
            className="hidden"
            onChange={e => {
              const newFiles = Array.from(e.target.files || []);
              handleFileSelect(newFiles);
              if (fileRef.current) fileRef.current.value = '';
            }}
          />
          <div className="flex flex-col items-center gap-3">
            <Upload className="w-12 h-12 text-surface-300 dark:text-[#3a4557]" />
            <p className="text-surface-500 dark:text-[#a8b3c1]">Click or drag to upload Excel/CSV files</p>
            <p className="text-xs text-surface-400 dark:text-[#8b95a5]">Max 10MB per file • .xlsx, .xls, .csv • Multiple files supported</p>
          </div>
        </div>

        {/* File list */}
        {files.length > 0 && (
          <div className="mt-6">
            <h3 className="font-semibold text-surface-800 dark:text-white mb-3">Selected Files ({files.length})</h3>
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {files.map((file, idx) => (
                <div key={idx} className="flex items-center justify-between p-3 bg-surface-50 dark:bg-[#1f2937] rounded-lg border border-surface-200 dark:border-[#374151]">
                  <div className="flex items-center gap-3">
                    <FileSpreadsheet className="w-4 h-4 text-brand-500" />
                    <div className="text-sm">
                      <p className="font-medium text-surface-800 dark:text-white">{file.name}</p>
                      <p className="text-xs text-surface-400 dark:text-[#8b95a5]">{(file.size / 1024).toFixed(1)} KB</p>
                    </div>
                  </div>
                  <button
                    onClick={() => removeFile(idx)}
                    className="text-surface-400 hover:text-surface-600 dark:text-[#8b95a5] dark:hover:text-[#d1d8e0] transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex justify-between items-center mt-6">
          <button
            onClick={() => setFiles([])}
            disabled={files.length === 0 || uploading}
            className="px-4 py-2 text-surface-700 dark:text-[#d1d8e0] hover:bg-surface-100 dark:hover:bg-[#1f2937] rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Clear All
          </button>
          <button onClick={handleUpload} disabled={files.length === 0 || uploading} className="btn-primary flex items-center gap-2">
            {uploading ? (
              <><div className="animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full" /> Processing...</>
            ) : (
              <><Upload className="w-4 h-4" /> Upload {files.length} File{files.length !== 1 ? 's' : ''}</>
            )}
          </button>
        </div>
      </div>

      {/* Results */}
      {results.length > 0 && (
        <div className="card p-6 mb-6 animate-scale-in border-l-4 border-emerald-500">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
            <div className="flex-1">
              <h3 className="font-semibold text-surface-900 dark:text-white mb-1">Successfully Uploaded {results.length} File{results.length !== 1 ? 's' : ''}</h3>
              <div className="mt-3 space-y-4">
                {results.map((result, idx) => (
                  <div key={idx} className="p-3 bg-surface-50 dark:bg-[#1f2937] rounded border border-surface-200 dark:border-[#374151]">
                    <p className="font-medium text-surface-800 dark:text-white text-sm">{result.fileName}</p>
                    <div className="mt-2 text-xs text-surface-600 dark:text-[#d1d8e0] space-y-1">
                      <p>Raw logs stored: <strong>{result.rawLogsStored}</strong></p>
                      <p>Attendance records processed: <strong>{result.attendanceProcessed}</strong></p>
                      <p>Anomalies detected: <strong>{result.anomaliesDetected}</strong></p>
                      {result.unmatchedEmployees?.length > 0 && (
                        <p className="text-amber-600 dark:text-amber-400">Unmatched IDs: {result.unmatchedEmployees.join(', ')}</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Errors */}
      {errors.length > 0 && (
        <div className="card p-6 animate-scale-in border-l-4 border-red-500">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
            <div className="flex-1">
              <h3 className="font-semibold text-red-700 dark:text-red-400 mb-1">Upload Errors ({errors.length})</h3>
              <div className="mt-3 space-y-2">
                {errors.map((error, idx) => (
                  <div key={idx} className="p-2 bg-red-50 dark:bg-red-950/30 rounded text-xs text-red-700 dark:text-red-300">
                    <p className="font-medium">{error.fileName}</p>
                    <p className="mt-1">{error.error}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
