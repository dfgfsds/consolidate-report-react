import React, { useState, useRef, useEffect } from 'react';
import { Upload, Package, CheckCircle2, Loader2, Sparkles, FileText, ClipboardList, Download, AlertCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import api, { extractBlobErrorMessage, resolveApiErrorMessage } from '../utils/api';
import { downloadBlob, downloadSampleCSV } from '../utils/download';
import ExcelFormatCard from '../components/ExcelFormatCard';
import { validateFile } from '../utils/fileValidation';

const STOCK_HEADERS = [
  'Brand',
  'Category',
  'Company Name',
  'Item Name',
  'Closing Stock On Qty',
  'Stock Value On Purchase Price',
  'Stock Value On Selling Price'
];

const STOCK_REPORTS = [
  {
    id: 'consolidate',
    label: 'Consolidate',
    endpoint: '/stock/consolidate',
    fileName: 'consolidated_stock.xlsx',
  },
  {
    id: 'summary',
    label: 'Summary',
    endpoint: '/stock/category-summary',
    fileName: 'category_summary.xlsx',
  },
  {
    id: 'essential',
    label: 'Essential Stock',
    endpoint: '/stock/essentails',
    fileName: 'essential_stock_details.xlsx',
  },
];

const StockPage = () => {
  const [files, setFiles] = useState([]);
  const [loadingTarget, setLoadingTarget] = useState(null);
  const [validating, setValidating] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState(0);
  const [downloadStatus, setDownloadStatus] = useState('idle'); // 'idle' | 'downloading' | 'error'
  const [progressLabel, setProgressLabel] = useState('');
  const [completedReportIds, setCompletedReportIds] = useState([]);

  const fileInputRef = useRef(null);
  const isDownloadingRef = useRef(false);
  const progressTimerRef = useRef(null);
  const loading = Boolean(loadingTarget);

  const clearProgressTimer = () => {
    if (progressTimerRef.current) {
      clearInterval(progressTimerRef.current);
      progressTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => clearProgressTimer();
  }, []);

  const resetProgressState = () => {
    clearProgressTimer();
    setDownloadProgress(0);
    setDownloadStatus('idle');
    setProgressLabel('');
    setCompletedReportIds([]);
  };

  const handleFileChange = async (e) => {
    const selectedFiles = Array.from(e.target.files);
    if (selectedFiles.length === 0) return;

    resetProgressState();
    setValidating(true);
    try {
      for (const file of selectedFiles) {
        const result = await validateFile(file, 'stock', STOCK_HEADERS);
        if (!result.isValid) {
          toast.error(result.error);
          if (fileInputRef.current) fileInputRef.current.value = '';
          setFiles([]);
          return;
        }
      }
      setFiles(selectedFiles);
      toast.success(`${selectedFiles.length} files validated and ready`);
    } catch (error) {
      toast.error('Error validating files');
    } finally {
      setValidating(false);
    }
  };

  const downloadSingleReport = async (report, sliceStart, sliceEnd) => {
    const formData = new FormData();
    files.forEach((file) => formData.append('file', file));

    const sliceSpan = sliceEnd - sliceStart;
    const uploadMax = sliceStart + sliceSpan * 0.3;
    const estimatedMax = sliceStart + sliceSpan * 0.9;

    clearProgressTimer();
    setDownloadProgress((prev) => Math.max(prev, Math.round(sliceStart)));

    // Smoothly advance progress within the current report's slice while waiting for server/download
    progressTimerRef.current = setInterval(() => {
      setDownloadProgress((prev) => {
        if (prev >= Math.floor(estimatedMax)) return prev;
        return Math.min(Math.floor(estimatedMax), prev + 1);
      });
    }, 250);

    try {
      const response = await api.post(report.endpoint, formData, {
        responseType: 'blob',
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: (progressEvent) => {
          const ratio = progressEvent.total
            ? progressEvent.loaded / progressEvent.total
            : progressEvent.progress ?? 0;
          if (ratio > 0) {
            const pct = Math.round(sliceStart + Math.min(1, ratio) * (uploadMax - sliceStart));
            setDownloadProgress((prev) => Math.max(prev, pct));
          }
        },
        onDownloadProgress: (progressEvent) => {
          const ratio = progressEvent.total
            ? progressEvent.loaded / progressEvent.total
            : progressEvent.progress ?? 0;
          if (ratio > 0) {
            const pct = Math.round(uploadMax + Math.min(1, ratio) * (sliceEnd - uploadMax));
            setDownloadProgress((prev) => Math.max(prev, pct));
          }
        },
      });

      if (response.data instanceof Blob && response.data.type?.includes('application/json')) {
        const errorMessage = (await extractBlobErrorMessage(response.data)) || 'Something went wrong';
        toast.error(errorMessage);
        const err = new Error(errorMessage);
        err._toastShown = true;
        throw err;
      }

      downloadBlob(response.data, report.fileName);
      setDownloadProgress((prev) => Math.max(prev, Math.round(sliceEnd)));
    } finally {
      clearProgressTimer();
    }
  };

  const allThreeCompleted = completedReportIds.length === STOCK_REPORTS.length;

  const handleProcess = async (report) => {
    if (isDownloadingRef.current || loading || validating || allThreeCompleted || completedReportIds.includes(report.id)) return;

    if (files.length === 0) {
      toast.error('Please select files first');
      return;
    }

    isDownloadingRef.current = true;
    setLoadingTarget(report.endpoint);
    setDownloadStatus('downloading');
    setDownloadProgress(0);
    setProgressLabel(`Downloading ${report.label}...`);

    try {
      await downloadSingleReport(report, 0, 100);

      const nextCompleted = completedReportIds.includes(report.id)
        ? completedReportIds
        : [...completedReportIds, report.id];
      setCompletedReportIds(nextCompleted);

      setDownloadProgress(0);
      setDownloadStatus('idle');
      setProgressLabel('');

      if (nextCompleted.length === STOCK_REPORTS.length) {
        toast.success('All 3 reports downloaded successfully!');
      } else {
        toast.success(`${report.label} downloaded successfully!`);
      }
    } catch (error) {
      console.error(error);
      setDownloadStatus('error');
      setProgressLabel(`${report.label} download failed`);
      if (!error?._toastShown) {
        const errorMessage = await resolveApiErrorMessage(error);
        toast.error(errorMessage);
      }
    } finally {
      clearProgressTimer();
      isDownloadingRef.current = false;
      setLoadingTarget(null);
    }
  };

  const handleDownloadAll = async () => {
    if (isDownloadingRef.current || loading || validating || allThreeCompleted) return;

    if (files.length === 0) {
      toast.error('Please select files first');
      return;
    }

    isDownloadingRef.current = true;
    setLoadingTarget('all');
    setDownloadStatus('downloading');
    setDownloadProgress(0);
    setCompletedReportIds([]);

    try {
      const total = STOCK_REPORTS.length;
      for (let i = 0; i < total; i += 1) {
        const report = STOCK_REPORTS[i];
        const sliceStart = (i / total) * 100;
        const sliceEnd = ((i + 1) / total) * 100;

        setProgressLabel(`Downloading ${report.label} (${i + 1}/${total})...`);
        await downloadSingleReport(report, sliceStart, sliceEnd);
        setCompletedReportIds((prev) => (prev.includes(report.id) ? prev : [...prev, report.id]));
      }

      setDownloadProgress(0);
      setDownloadStatus('idle');
      setProgressLabel('');
      toast.success('All 3 reports downloaded successfully!');
    } catch (error) {
      console.error(error);
      setDownloadStatus('error');
      setProgressLabel('Download failed. Please try again.');
      if (!error?._toastShown) {
        const errorMessage = await resolveApiErrorMessage(error);
        toast.error(errorMessage);
      }
    } finally {
      clearProgressTimer();
      isDownloadingRef.current = false;
      setLoadingTarget(null);
    }
  };

  const triggerFileInput = () => {
    if (loading || validating) return;
    fileInputRef.current.click();
  };

  return (
    <div className="space-y-8">
      <div className="bg-white rounded-3xl p-8 shadow-sm border border-gray-100 flex flex-col md:flex-row items-start gap-10">
        <div className="flex-1 space-y-4">
          <div className="w-16 h-16 bg-blue-50 rounded-2xl flex items-center justify-center text-blue-600 mb-6 transition-all duration-300 transform hover:rotate-6">
            <Package size={32} />
          </div>
          <h2 className="text-3xl font-bold text-gray-900">Stock Inventory Management</h2>
          <p className="text-gray-500 text-lg leading-relaxed">
            Upload multiple stock inventory files to consolidate them into a single report or generate a category-wise summary.
          </p>
        </div>

        <div className="w-full md:w-[480px] space-y-6">
          {/* Hidden File Input */}
          <input
            type="file"
            multiple
            ref={fileInputRef}
            onChange={handleFileChange}
            className="hidden"
          />

          <div
            onClick={triggerFileInput}
            className={`group border-2 border-dashed rounded-3xl p-10 transition-all duration-300 flex flex-col items-center justify-center ${
              validating
                ? 'bg-blue-50/50 border-blue-300 cursor-wait'
                : loading
                ? 'bg-green-50/40 border-green-200 cursor-not-allowed opacity-80'
                : files.length > 0
                ? 'cursor-pointer bg-green-50/50 border-green-200'
                : 'cursor-pointer bg-gray-50 border-gray-200 hover:border-blue-400 hover:bg-white'
            }`}
          >
            {validating ? (
              <>
                <div className="w-14 h-14 bg-blue-100 rounded-2xl shadow-sm flex items-center justify-center text-blue-600 mb-4">
                  <Loader2 className="animate-spin" size={24} />
                </div>
                <p className="text-blue-600 font-semibold">Uploading & validating files...</p>
                <p className="text-sm text-blue-400 mt-2">Please wait</p>
              </>
            ) : files.length > 0 ? (
              <>
                <div className="w-14 h-14 bg-green-500 rounded-full flex items-center justify-center text-white mb-4 animate-bounce">
                  <CheckCircle2 size={24} />
                </div>
                <p className="text-green-600 font-semibold">{files.length} files selected</p>
                <div className="w-full mt-2 text-center">
                  {files.slice(0, 3).map((f, i) => (
                    <p key={i} className="text-xs text-green-500/70 truncate">{f.name}</p>
                  ))}
                  {files.length > 3 && <p className="text-xs text-green-500/70">...and {files.length - 3} more</p>}
                </div>
              </>
            ) : (
              <>
                <div className="w-14 h-14 bg-white rounded-2xl shadow-sm flex items-center justify-center text-gray-400 mb-4 group-hover:text-blue-500 transition-colors">
                  <Upload size={24} />
                </div>
                <p className="text-gray-600 font-medium">Click to select files</p>
                <p className="text-sm text-gray-400 mt-2">XLSX, CSV or ODS files</p>
              </>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <button
              onClick={(e) => { e.stopPropagation(); handleProcess(STOCK_REPORTS[0]); }}
              disabled={loading || validating || files.length === 0 || allThreeCompleted || completedReportIds.includes(STOCK_REPORTS[0].id)}
              className="flex items-center justify-center gap-2 px-3 py-4 bg-gray-900 text-white rounded-2xl text-sm font-semibold hover:bg-gray-800 active:scale-95 transition-all disabled:opacity-50 disabled:pointer-events-none group whitespace-nowrap"
            >
              {loadingTarget === STOCK_REPORTS[0].endpoint ? <Loader2 className="animate-spin shrink-0" size={18} /> : <Sparkles className="text-blue-400 group-hover:animate-pulse shrink-0" size={18} />}
              <span>Consolidate</span>
            </button>
            <button
              onClick={(e) => { e.stopPropagation(); handleProcess(STOCK_REPORTS[1]); }}
              disabled={loading || validating || files.length === 0 || allThreeCompleted || completedReportIds.includes(STOCK_REPORTS[1].id)}
              className="flex items-center justify-center gap-2 px-3 py-4 bg-blue-600 text-white rounded-2xl text-sm font-semibold hover:bg-blue-700 active:scale-95 transition-all disabled:opacity-50 disabled:pointer-events-none group shadow-lg shadow-blue-500/20 whitespace-nowrap"
            >
              {loadingTarget === STOCK_REPORTS[1].endpoint ? <Loader2 className="animate-spin shrink-0" size={18} /> : <FileText className="text-blue-200 shrink-0" size={18} />}
              <span>Summary</span>
            </button>
            <button
              onClick={(e) => { e.stopPropagation(); handleProcess(STOCK_REPORTS[2]); }}
              disabled={loading || validating || files.length === 0 || allThreeCompleted || completedReportIds.includes(STOCK_REPORTS[2].id)}
              className="flex items-center justify-center gap-2 px-3 py-4 bg-emerald-600 text-white rounded-2xl text-sm font-semibold hover:bg-emerald-700 active:scale-95 transition-all disabled:opacity-50 disabled:pointer-events-none group shadow-lg shadow-emerald-500/20 whitespace-nowrap"
            >
              {loadingTarget === STOCK_REPORTS[2].endpoint ? <Loader2 className="animate-spin shrink-0" size={18} /> : <ClipboardList className="text-emerald-200 shrink-0" size={18} />}
              <span>Essential Stock</span>
            </button>
          </div>

          <button
            onClick={(e) => { e.stopPropagation(); handleDownloadAll(); }}
            disabled={loading || validating || files.length === 0 || allThreeCompleted}
            className="w-full flex items-center justify-center gap-2 px-4 py-3.5 bg-gradient-to-r from-blue-600 to-indigo-600 text-white rounded-2xl text-sm font-semibold hover:from-blue-700 hover:to-indigo-700 active:scale-[0.99] transition-all disabled:opacity-50 disabled:pointer-events-none shadow-lg shadow-blue-500/20"
          >
            {loadingTarget === 'all' ? (
              <Loader2 className="animate-spin shrink-0" size={18} />
            ) : (
              <Download className="shrink-0" size={18} />
            )}
            <span>{loadingTarget === 'all' ? `Downloading Reports... ${downloadProgress}%` : 'Download All 3 Reports'}</span>
          </button>

          {downloadStatus !== 'idle' && (
            <div
              className={`rounded-2xl p-4 border transition-all ${
                downloadStatus === 'error'
                  ? 'bg-red-50/80 border-red-200'
                  : 'bg-blue-50/70 border-blue-200'
              }`}
            >
              <div className="flex items-center justify-between gap-3 mb-2">
                <div className="flex items-center gap-2 min-w-0">
                  {downloadStatus === 'downloading' && (
                    <Loader2 className="animate-spin text-blue-600 shrink-0" size={16} />
                  )}
                  {downloadStatus === 'error' && (
                    <AlertCircle className="text-red-600 shrink-0" size={16} />
                  )}
                  <span
                    className={`text-sm font-semibold truncate ${
                      downloadStatus === 'error' ? 'text-red-700' : 'text-blue-700'
                    }`}
                  >
                    {progressLabel}
                  </span>
                </div>
                <span
                  className={`text-sm font-bold tabular-nums shrink-0 ${
                    downloadStatus === 'error' ? 'text-red-700' : 'text-blue-700'
                  }`}
                >
                  {downloadProgress}%
                </span>
              </div>

              <div
                role="progressbar"
                aria-valuenow={downloadProgress}
                aria-valuemin={0}
                aria-valuemax={100}
                className="w-full h-2.5 bg-white/80 rounded-full overflow-hidden border border-black/5"
              >
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    downloadStatus === 'error' ? 'bg-red-500' : 'bg-blue-600'
                  }`}
                  style={{ width: `${downloadProgress}%` }}
                />
              </div>
            </div>
          )}
        </div>

        <div className="w-full lg:w-[400px]">
          <ExcelFormatCard
            headers={STOCK_HEADERS}
            moduleName="Stock"
            onDownloadSample={() => downloadSampleCSV(STOCK_HEADERS, 'stock_inventory_sample')}
          />
        </div>
      </div>

      <div className="grid md:grid-cols-3 gap-6">
        {[
          { title: 'Fast Processing', desc: 'Consolidate thousands of rows in seconds.', color: 'blue' },
          { title: 'Auto-Download', desc: 'Get your processed report instantly.', color: 'green' },
          { title: 'Accurate Results', desc: 'Advanced algorithms for summary generation.', color: 'purple' },
        ].map((item, idx) => (
          <div key={idx} className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm hover:shadow-md transition-shadow">
            <div className={`w-10 h-10 bg-${item.color}-50 text-${item.color}-500 rounded-lg flex items-center justify-center mb-4`}>
              <div className={`w-2 h-2 bg-${item.color}-500 rounded-full`}></div>
            </div>
            <h3 className="font-semibold text-gray-900 mb-1">{item.title}</h3>
            <p className="text-sm text-gray-500">{item.desc}</p>
          </div>
        ))}
      </div>
    </div>
  );
};

export default StockPage;
