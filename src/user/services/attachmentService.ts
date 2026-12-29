import { apiRequest, getApiBaseUrl } from '../api/apiClient';
import { getInMemoryAccessToken, refreshSession } from '../api/authApi';

export interface AttachmentFile {
  id: number;
  name: string;
  type: string;
  sizeBytes: number;
  uploadedAt: string;
}

export const MAX_FILES = 5;
export const ACCEPTED = '.pdf,.png,.jpg,.jpeg,.txt,.csv,.docx,.xlsx';
const MAX_BYTES = 10 * 1024 * 1024;

export function validateFile(file: File): string | null {
  const ext = file.name.slice(file.name.lastIndexOf('.')).toLowerCase();
  if (!ACCEPTED.split(',').includes(ext)) return `${file.name}: file type is not allowed.`;
  if (file.size > MAX_BYTES) return `${file.name}: file must be 10 MB or smaller.`;
  return null;
}

const base = (entityId: string | number, basePath?: string) =>
  basePath ?? `/api/auth/idea/${encodeURIComponent(String(entityId))}/attachments`;

function toForm(file: File) {
  const form = new FormData();
  form.append('file', file);
  return form;
}

export async function listFiles(
  entityId: string | number,
  basePath?: string,
): Promise<AttachmentFile[]> {
  const res = await apiRequest<{ data?: AttachmentFile[] } | AttachmentFile[]>(
    base(entityId, basePath),
  );
  if (Array.isArray(res)) return res;
  return Array.isArray(res?.data) ? res.data : [];
}

export const uploadFile = (entityId: string | number, file: File, basePath?: string) =>
  apiRequest(base(entityId, basePath), { method: 'POST', body: toForm(file) });

export const replaceFile = (
  entityId: string | number,
  id: number | string,
  file: File,
  basePath?: string,
) =>
  apiRequest(`${base(entityId, basePath)}/${encodeURIComponent(String(id))}`, {
    method: 'PUT',
    body: toForm(file),
  });

export const renameFile = (
  entityId: string | number,
  id: number | string,
  name: string,
  basePath?: string,
) =>
  apiRequest(`${base(entityId, basePath)}/${encodeURIComponent(String(id))}`, {
    method: 'PUT',
    body: { name },
  });

export const deleteFile = (
  entityId: string | number,
  id: number | string,
  basePath?: string,
) =>
  apiRequest(`${base(entityId, basePath)}/${encodeURIComponent(String(id))}`, {
    method: 'DELETE',
  });

export async function fetchAttachmentBlob(
  entityId: string | number,
  fileId: number,
  signal?: AbortSignal,
  basePath?: string,
): Promise<Blob> {
  const request = () =>
    fetch(`${getApiBaseUrl()}${base(entityId, basePath)}/${fileId}/download`, {
      headers: { Authorization: `Bearer ${getInMemoryAccessToken()}` },
      credentials: 'include',
      signal,
    });

  let res = await request();
  if (res.status === 401) {
    await refreshSession();
    res = await request();
  }
  if (!res.ok) throw new Error('Unable to load the file.');

  return res.blob();
}

export async function downloadFile(
  entityId: string | number,
  file: AttachmentFile,
  basePath?: string,
) {
  const blob = await fetchAttachmentBlob(entityId, file.id, undefined, basePath);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
