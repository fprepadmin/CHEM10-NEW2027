/**
 * Cloudinary Image Upload Service
 * Configured via VITE_CLOUDINARY_CLOUD_NAME and VITE_CLOUDINARY_UPLOAD_PRESET in .env.local / Vercel
 */

export interface CloudinaryUploadResult {
  url: string;
  secureUrl: string;
  publicId: string;
  width?: number;
  height?: number;
  format?: string;
  bytes?: number;
}

const cloudName = (import.meta.env.VITE_CLOUDINARY_CLOUD_NAME || '').trim();
const uploadPreset = (import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET || '').trim();

export const CLOUDINARY_CONFIG = {
  cloudName,
  uploadPreset,
  uploadUrl: cloudName ? `https://api.cloudinary.com/v1_1/${cloudName}/image/upload` : ''
};

/**
 * Upload an image file to Cloudinary using unsigned upload preset
 */
export async function uploadImageToCloudinary(file: File): Promise<CloudinaryUploadResult> {
  if (!CLOUDINARY_CONFIG.cloudName || !CLOUDINARY_CONFIG.uploadPreset) {
    throw new Error('Chưa cấu hình biến môi trường Cloudinary (VITE_CLOUDINARY_CLOUD_NAME / VITE_CLOUDINARY_UPLOAD_PRESET).');
  }
  if (!file) {
    throw new Error('Vui lòng chọn file hình ảnh hợp lệ.');
  }

  // Validate file type
  const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml'];
  if (!allowedTypes.includes(file.type)) {
    throw new Error('Định dạng ảnh không được hỗ trợ. Vui lòng chọn file JPEG, PNG, WEBP, GIF hoặc SVG.');
  }

  // Validate size (max 10MB)
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('Dung lượng ảnh vượt quá giới hạn 10MB. Vui lòng giảm kích thước ảnh.');
  }

  const formData = new FormData();
  formData.append('file', file);
  formData.append('upload_preset', CLOUDINARY_CONFIG.uploadPreset);

  try {
    const response = await fetch(CLOUDINARY_CONFIG.uploadUrl, {
      method: 'POST',
      body: formData
    });

    if (!response.ok) {
      const errJson = await response.json().catch(() => null);
      const errMsg = errJson?.error?.message || `Lỗi tải ảnh lên Cloudinary (Mã lỗi: ${response.status})`;
      throw new Error(errMsg);
    }

    const data = await response.json();
    return {
      url: data.url,
      secureUrl: data.secure_url,
      publicId: data.public_id,
      width: data.width,
      height: data.height,
      format: data.format,
      bytes: data.bytes
    };
  } catch (error: any) {
    console.error('[Cloudinary] Upload failed:', error);
    throw new Error(error.message || 'Không thể kết nối đến máy chủ Cloudinary để tải ảnh lên.');
  }
}
