import { API_HOST } from '@/services/api';

export type AttachmentKind = 'pdf' | 'image' | 'other';

export interface AttachmentDescriptor {
  fileName: string;
  filePath: string;
  fileSize?: number;
  fileType?: string;
}

export function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function isPdfFile(fileName: string = '', fileType: string = ''): boolean {
  return fileName.toLowerCase().endsWith('.pdf') || fileType.toLowerCase().includes('pdf');
}

export function isImageFile(fileName: string = '', fileType: string = ''): boolean {
  return /\.(png|jpe?g|webp|gif|svg)$/i.test(fileName) || fileType.toLowerCase().startsWith('image/');
}

export function classifyAttachment(fileName: string = '', fileType: string = ''): AttachmentKind {
  if (isPdfFile(fileName, fileType)) return 'pdf';
  if (isImageFile(fileName, fileType)) return 'image';
  return 'other';
}

export function resolveAttachmentUrl(filePath: string): string {
  if (/^https?:\/\//i.test(filePath)) return filePath;
  return `${API_HOST}${filePath}`;
}
