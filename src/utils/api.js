import axios from 'axios';
import toast from 'react-hot-toast';

const api = axios.create({
  baseURL: 'https://consolidate-report-api.ftdigitalsolutions.org/api',
  // baseURL: 'http://localhost:2021/api',
});

/**
 * Extracts a human-readable error message from a Blob payload (JSON or plain text).
 */
export const extractBlobErrorMessage = async (blob) => {
  if (!(blob instanceof Blob)) return null;
  try {
    const text = (await blob.text()).trim();
    if (!text) return null;

    try {
      const parsed = JSON.parse(text);
      if (typeof parsed === 'string') return parsed.trim() || null;
      return parsed?.message || parsed?.error || parsed?.detail || null;
    } catch {
      return text.startsWith('<') ? null : text;
    }
  } catch {
    return null;
  }
};

/**
 * Resolves a meaningful error message from an Axios error, including Blob payloads.
 */
export const resolveApiErrorMessage = async (error) => {
  if (error?.resolvedMessage) return error.resolvedMessage;

  const data = error?.response?.data;
  if (data instanceof Blob) {
    const blobMessage = await extractBlobErrorMessage(data);
    if (blobMessage) return blobMessage;
  } else if (data && typeof data === 'object') {
    const objectMessage = data.message || data.error || data.detail;
    if (objectMessage) return objectMessage;
  } else if (typeof data === 'string' && data.trim() && !data.trim().startsWith('<')) {
    return data.trim();
  }

  return error?.message || 'Something went wrong';
};

// Interceptor for errors
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const message = await resolveApiErrorMessage(error);
    error.resolvedMessage = message;

    if (!error.config?.skipErrorToast) {
      toast.error(message);
      error._toastShown = true;
    }

    return Promise.reject(error);
  }
);

export default api;
