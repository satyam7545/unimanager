import { describe, expect, it } from 'vitest';
import { classifyAttachment, formatFileSize, resolveAttachmentUrl } from './attachments';

describe('attachments utils', () => {
  it('formats byte sizes cleanly', () => {
    expect(formatFileSize(0)).toBe('');
    expect(formatFileSize(512)).toBe('512 B');
    expect(formatFileSize(2048)).toBe('2.0 KB');
    expect(formatFileSize(1024 * 1024 * 2.5)).toBe('2.5 MB');
  });

  it('classifies pdf, image, and other attachments', () => {
    expect(classifyAttachment('syllabus.pdf', '')).toBe('pdf');
    expect(classifyAttachment('doc', 'application/pdf')).toBe('pdf');
    expect(classifyAttachment('diagram.png', '')).toBe('image');
    expect(classifyAttachment('photo', 'image/jpeg')).toBe('image');
    expect(classifyAttachment('archive.zip', 'application/zip')).toBe('other');
  });

  it('resolves relative upload paths against API_HOST and preserves absolute URLs', () => {
    expect(resolveAttachmentUrl('https://example.com/a.pdf')).toBe('https://example.com/a.pdf');
    expect(resolveAttachmentUrl('/uploads/file.pdf')).toMatch(/\/uploads\/file\.pdf$/);
  });
});
