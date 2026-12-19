import React, { useState, useRef } from 'react';
import { BarChart2, CheckCircle2, Loader2, CreditCard, CalendarClock, Receipt } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../utils/api';
import { downloadBlob, downloadSampleCSV } from '../utils/download';
import ExcelFormatCard from '../components/ExcelFormatCard';
import { validateFile } from '../utils/fileValidation';

const PURCHASE_HEADERS = [
  'Company Name',
  'Invoice Amount',
  'Invoice Date',
  'Distributor Code',
  'Purchase Date'
];

const PURCHASE_ORDER_HEADERS = [
  'Invoice Date',
  'Invoice No',
  'Distributor Name',
  'Invoice Amount'
];

const ALL_PURCHASE_HEADERS = [
  ...PURCHASE_HEADERS,
  ...PURCHASE_ORDER_HEADERS.filter((header) => !PURCHASE_HEADERS.includes(header))
];

const PurchasePage = () => {
  const [file, setFile] = useState(null);
  const [activeAction, setActiveAction] = useState(null);
  const [validating, setValidating] = useState(false);
  const fileInputRef = useRef(null);
  const isSubmitting = activeAction !== null;

  const handleFileChange = async (e) => {
    const selectedFile = e.target.files[0];
    if (!selectedFile) return;

    setValidating(true);
    try {
      const result = await validateFile(selectedFile, 'purchase', [
        PURCHASE_HEADERS,
        PURCHASE_ORDER_HEADERS,
      ]);
      if (!result.isValid) {
        toast.error(result.error);
        if (fileInputRef.current) fileInputRef.current.value = '';
        setFile(null);
        return;
      }
      setFile(selectedFile);
      toast.success('File validated successfully');
    } catch (error) {
      toast.error('Error validating file');
    } finally {
      setValidating(false);
    }
  };

  const submitPurchaseFile = async ({ endpoint, fileName, successMessage, actionKey, resetFile = false }) => {
    if (!file) {
      toast.error('Please select a file first');
      return;
    }

    setActiveAction(actionKey);
    const formData = new FormData();
    formData.append('file', file);

    try {
      const response = await api.post(endpoint, formData, {
        responseType: 'blob',
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      downloadBlob(response.data, fileName);
      toast.success(successMessage);
      if (resetFile) {
        setFile(null);
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    } catch (error) {
      console.error(error);
    } finally {
      setActiveAction(null);
    }
  };

  const handleUpload = () =>
    submitPurchaseFile({
      endpoint: '/purchase',
      fileName: `processed_purchase_${Date.now()}.xlsx`,
      successMessage: 'Purchase data processed successfully!',
      actionKey: 'purchase',
    });

  const handlePostDatedCheque = () =>
    submitPurchaseFile({
      endpoint: '/purchase/order',
      fileName: 'purchase_post_dated_cheque.xlsx',
      successMessage: 'Post Dated Cheque processed successfully!',
      actionKey: 'pdc',
    });

  const handleSupplierOutstanding = () =>
    submitPurchaseFile({
      endpoint: '/purchase/supplier-outstanding',
      fileName: 'purchase_supplier_outstanding.xlsx',
      successMessage: 'Supplier Outstanding processed successfully!',
      actionKey: 'supplierOutstanding',
      resetFile: true,
    });

  const triggerFileInput = () => {
    fileInputRef.current.click();
  };

  return (
    <div className="max-w-6xl mx-auto">
      <div className="bg-white rounded-[2rem] p-10 shadow-sm border border-gray-100 overflow-hidden relative">
        <div className="absolute bottom-0 right-0 w-64 h-64 bg-emerald-50/50 rounded-full blur-3xl -mr-32 -mt-32 z-0"></div>

        <div className="relative z-10 flex flex-col lg:flex-row gap-10">
          <div className="flex-1">
            <div className="flex items-center gap-4 mb-8">
              <div className="w-14 h-14 bg-gradient-to-br from-emerald-500 to-teal-600 rounded-2xl flex items-center justify-center text-white shadow-lg shadow-emerald-500/30">
                <BarChart2 size={28} />
              </div>
              <div>
                <h2 className="text-2xl font-bold text-gray-900">Purchase Orders</h2>
                <p className="text-gray-500">Processing procurement and vendor invoices.</p>
              </div>
            </div>

            <div className="space-y-8">
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileChange}
                className="hidden"
                id="purchaseFile"
              />

              <div
                onClick={triggerFileInput}
                className={`cursor-pointer border-2 border-dashed rounded-3xl p-12 transition-all flex flex-col items-center justify-center min-h-[300px] ${file ? 'bg-emerald-50/50 border-emerald-200' : 'bg-gray-50/50 border-gray-200 hover:border-emerald-400 hover:bg-white'
                  }`}
              >
                {file ? (
                  <>
                    <div className="w-20 h-20 bg-emerald-100 text-emerald-600 rounded-3xl flex items-center justify-center mb-6 shadow-sm">
                      <CheckCircle2 size={40} />
                    </div>
                    <h3 className="text-xl font-bold text-gray-900 mb-2">{file.name}</h3>
                    <p className="text-gray-500 mb-8">{(file.size / 1024).toFixed(2)} KB • Ready to upload</p>
                    <button
                      onClick={(e) => { e.stopPropagation(); setFile(null); if (fileInputRef.current) fileInputRef.current.value = ''; }}
                      className="text-sm font-semibold text-red-500 hover:text-red-600"
                    >
                      Cancel selection
                    </button>
                  </>
                ) : (
                  <>
                    <div className="w-20 h-20 bg-white rounded-3xl shadow-md flex items-center justify-center text-gray-400 mb-6 font-thin">
                      <CreditCard size={36} />
                    </div>
                    <h3 className="text-xl font-bold text-gray-900 mb-2">Select Purchase File</h3>
                    <p className="text-gray-500">XLSX formats supported</p>
                  </>
                )}
              </div>

              <div className="space-y-4">
                <button
                  onClick={(e) => { e.stopPropagation(); handleUpload(); }}
                  disabled={isSubmitting || validating || !file}
                  className="w-full py-5 bg-emerald-600 text-white rounded-2xl font-bold text-lg hover:bg-emerald-700 active:scale-[0.98] transition-all disabled:opacity-50 disabled:pointer-events-none shadow-xl shadow-emerald-500/20 flex items-center justify-center gap-3"
                >
                  {activeAction === 'purchase' || validating ? (
                    <>
                      <Loader2 className="animate-spin" size={24} />
                      <span>{validating ? 'Validating...' : 'Uploading...'}</span>
                    </>
                  ) : (
                    <span>Upload Purchase</span>
                  )}
                </button>

                <button
                  onClick={(e) => { e.stopPropagation(); handlePostDatedCheque(); }}
                  disabled={isSubmitting || validating || !file}
                  className="w-full py-4 bg-white border-2 border-emerald-600 text-emerald-700 rounded-2xl font-bold text-lg hover:bg-emerald-50 active:scale-[0.98] transition-all disabled:opacity-50 disabled:pointer-events-none shadow-sm flex items-center justify-center gap-3"
                >
                  {activeAction === 'pdc' ? (
                    <>
                      <Loader2 className="animate-spin" size={22} />
                      <span>Processing Post Dated Cheque...</span>
                    </>
                  ) : (
                    <>
                      <CalendarClock size={22} />
                      <span>Post Dated Cheque</span>
                    </>
                  )}
                </button>

                <button
                  onClick={(e) => { e.stopPropagation(); handleSupplierOutstanding(); }}
                  disabled={isSubmitting || validating || !file}
                  className="w-full py-4 bg-white border-2 border-emerald-600 text-emerald-700 rounded-2xl font-bold text-lg hover:bg-emerald-50 active:scale-[0.98] transition-all disabled:opacity-50 disabled:pointer-events-none shadow-sm flex items-center justify-center gap-3"
                >
                  {activeAction === 'supplierOutstanding' ? (
                    <>
                      <Loader2 className="animate-spin" size={22} />
                      <span>Processing Supplier Outstanding...</span>
                    </>
                  ) : (
                    <>
                      <Receipt size={22} />
                      <span>Supplier Outstanding</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          <div className="w-full lg:w-[350px] shrink-0">
            <ExcelFormatCard
              headers={ALL_PURCHASE_HEADERS}
              moduleName="Purchase"
              onDownloadSample={() => downloadSampleCSV(ALL_PURCHASE_HEADERS, 'purchase_data_sample')}
            />
          </div>
        </div>
      </div>
    </div>
  );
};

export default PurchasePage;
