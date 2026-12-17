/** Limits for images uploaded into content. The backend checks them again. */
export const IMAGE_UPLOAD_TYPES = [
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
];
export const IMAGE_UPLOAD_ACCEPT = '.jpg,.jpeg,.png,.gif,.webp';
export const MAX_IMAGE_UPLOAD_BYTES = 5 * 1024 * 1024;
export const IMAGE_UPLOAD_HINT = 'JPG, PNG, GIF or WEBP. Max 5MB.';

/** Uploads an image and resolves to its public URL, or rejects with a message to show. */
export type UploadImage = (file: File) => Promise<string>;
