import { create } from 'zustand';
import { AttachmentDescriptor, resolveAttachmentUrl } from '@/utils/attachments';

export interface DocumentViewerState {
  isOpen: boolean;
  fileUrl: string | null;
  fileName: string;
  fileSize?: number;
  fileType?: string;
  openPdf: (payload: { url: string; title: string; size?: number; type?: string }) => void;
  openAttachment: (attachment: AttachmentDescriptor) => void;
  closePdf: () => void;
}

export const usePdfViewerStore = create<DocumentViewerState>((set) => ({
  isOpen: false,
  fileUrl: null,
  fileName: '',
  fileSize: undefined,
  fileType: undefined,
  openPdf: ({ url, title, size, type }) =>
    set({
      isOpen: true,
      fileUrl: url,
      fileName: title,
      fileSize: size,
      fileType: type,
    }),
  openAttachment: (attachment) =>
    set({
      isOpen: true,
      fileUrl: resolveAttachmentUrl(attachment.filePath),
      fileName: attachment.fileName,
      fileSize: attachment.fileSize,
      fileType: attachment.fileType,
    }),
  closePdf: () =>
    set({
      isOpen: false,
      fileUrl: null,
      fileName: '',
      fileSize: undefined,
      fileType: undefined,
    }),
}));
