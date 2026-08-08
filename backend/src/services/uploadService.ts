import { v2 as cloudinary } from 'cloudinary';
import fs from 'fs';
import path from 'path';

// Setup local uploads directory
const LOCAL_UPLOAD_DIR = path.join(__dirname, '../../uploads');
if (!fs.existsSync(LOCAL_UPLOAD_DIR)) {
  fs.mkdirSync(LOCAL_UPLOAD_DIR, { recursive: true });
}

// Check Cloudinary configuration
const isCloudinaryConfigured = !!(
  process.env.CLOUDINARY_CLOUD_NAME &&
  process.env.CLOUDINARY_API_KEY &&
  process.env.CLOUDINARY_API_SECRET
);

if (isCloudinaryConfigured) {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
  });
  console.log('Cloudinary Storage Service Configured.');
} else {
  console.log('Cloudinary not configured. Falling back to local disk storage.');
}

interface UploadedFileResponse {
  url: string;
  publicId?: string;
  fileName: string;
  fileSize: string;
}

export const uploadService = {
  /**
   * Upload file to Cloudinary or Local storage based on config
   * @param localFilePath Path to the file temporarily saved by Multer
   * @param originalName Original name of the uploaded file
   * @param size Size in bytes
   */
  uploadFile: async (
    localFilePath: string,
    originalName: string,
    size: number
  ): Promise<UploadedFileResponse> => {
    const formattedSize = formatBytes(size);

    if (isCloudinaryConfigured) {
      try {
        const result = await cloudinary.uploader.upload(localFilePath, {
          folder: 'graduate_outcomes',
          resource_type: 'auto',
        });

        // Delete temp file from local server disk
        if (fs.existsSync(localFilePath)) {
          fs.unlinkSync(localFilePath);
        }

        return {
          url: result.secure_url,
          publicId: result.public_id,
          fileName: originalName,
          fileSize: formattedSize,
        };
      } catch (err) {
        console.error('Cloudinary upload failed, falling back to local saving:', err);
      }
    }

    // Local Disk storage flow:
    // Move the file from temp folder (e.g., uploads/temp) to permanent uploads/ folder
    const uniqueFileName = `${Date.now()}-${Math.round(Math.random() * 1e9)}${path.extname(originalName)}`;
    const destinationPath = path.join(LOCAL_UPLOAD_DIR, uniqueFileName);

    fs.renameSync(localFilePath, destinationPath);

    // Return relative URL that our Express server will serve static
    const url = `/uploads/${uniqueFileName}`;

    return {
      url,
      fileName: originalName,
      fileSize: formattedSize,
    };
  },

  /**
   * Delete file from Cloudinary or local storage
   */
  deleteFile: async (url: string, publicId?: string): Promise<boolean> => {
    if (isCloudinaryConfigured && publicId) {
      try {
        const result = await cloudinary.uploader.destroy(publicId);
        return result.result === 'ok';
      } catch (err) {
        console.error('Cloudinary delete failed:', err);
        return false;
      }
    }

    // Local storage flow
    if (url.startsWith('/uploads/')) {
      const fileName = url.substring('/uploads/'.length);
      const filePath = path.join(LOCAL_UPLOAD_DIR, fileName);
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
        return true;
      }
    }

    return false;
  },
};

function formatBytes(bytes: number, decimals = 2) {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
}
