/**
 * Image compression utility to reduce file sizes before API upload.
 * Helps prevent "Request body is too large" errors.
 */

export interface CompressionOptions {
  maxWidth?: number;
  maxHeight?: number;
  quality?: number;
  maxSizeKB?: number;
}

const DEFAULT_OPTIONS: CompressionOptions = {
  maxWidth: 1920,
  maxHeight: 1920,
  quality: 0.8,
  maxSizeKB: 1024, // Target max 1MB per image
};

/**
 * Compresses an image file to reduce its size.
 * Returns a new File object with the compressed image.
 */
export async function compressImage(
  file: File,
  options: CompressionOptions = {}
): Promise<File> {
  const opts = { ...DEFAULT_OPTIONS, ...options };

  // Only compress images
  if (!file.type.startsWith('image/')) {
    return file;
  }

  // Skip compression for small files (< 500KB)
  if (file.size < 500 * 1024) {
    return file;
  }

  // Skip SVGs and GIFs (can't be effectively compressed this way)
  if (file.type === 'image/svg+xml' || file.type === 'image/gif') {
    return file;
  }

  return new Promise((resolve, reject) => {
    const img = new Image();
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');

    if (!ctx) {
      resolve(file); // Fallback to original if canvas not supported
      return;
    }

    img.onload = () => {
      URL.revokeObjectURL(img.src);

      let { width, height } = img;

      // Calculate new dimensions maintaining aspect ratio
      if (width > opts.maxWidth! || height > opts.maxHeight!) {
        const ratio = Math.min(
          opts.maxWidth! / width,
          opts.maxHeight! / height
        );
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);
      }

      canvas.width = width;
      canvas.height = height;

      // Use white background for JPEGs (transparency becomes black otherwise)
      if (file.type === 'image/jpeg' || file.type === 'image/jpg') {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
      }

      ctx.drawImage(img, 0, 0, width, height);

      // Try to compress to target size with decreasing quality
      let quality = opts.quality!;
      const outputType = file.type === 'image/png' ? 'image/png' : 'image/jpeg';

      const tryCompress = (q: number): void => {
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              resolve(file);
              return;
            }

            // If still too large and quality can be reduced, try again
            if (blob.size > opts.maxSizeKB! * 1024 && q > 0.3) {
              tryCompress(q - 0.1);
              return;
            }

            // Create new file with compressed data
            const compressedFile = new File(
              [blob],
              file.name.replace(/\.[^/.]+$/, outputType === 'image/png' ? '.png' : '.jpg'),
              { type: outputType, lastModified: Date.now() }
            );

            console.log(
              `Image compressed: ${(file.size / 1024).toFixed(1)}KB → ${(compressedFile.size / 1024).toFixed(1)}KB (${Math.round((1 - compressedFile.size / file.size) * 100)}% reduction)`
            );

            resolve(compressedFile);
          },
          outputType,
          q
        );
      };

      tryCompress(quality);
    };

    img.onerror = () => {
      URL.revokeObjectURL(img.src);
      resolve(file); // Fallback to original on error
    };

    img.src = URL.createObjectURL(file);
  });
}

/**
 * Compresses multiple image files.
 * Returns a FileList-like object with compressed files.
 */
export async function compressImages(
  files: FileList,
  options: CompressionOptions = {}
): Promise<File[]> {
  const compressedFiles: File[] = [];

  for (const file of Array.from(files)) {
    const compressed = await compressImage(file, options);
    compressedFiles.push(compressed);
  }

  return compressedFiles;
}

/**
 * Creates a FileList-like object from an array of Files.
 * Useful since sendMessage expects FileList.
 */
export function createFileList(files: File[]): FileList {
  const dataTransfer = new DataTransfer();
  files.forEach((file) => dataTransfer.items.add(file));
  return dataTransfer.files;
}
