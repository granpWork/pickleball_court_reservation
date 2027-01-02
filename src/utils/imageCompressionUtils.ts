export interface CompressImageOptions {
  /** Maximum width or height in pixels (default 900). */
  maxDimension?: number;
  /** Initial JPEG quality between 0 and 1 (default 0.75). */
  initialQuality?: number;
  /** Maximum allowed data URL byte/character length (default 800,000, safely under Firestore's 1,048,487-byte limit). */
  maxBytes?: number;
}

/**
 * Compresses an uploaded image File into a JPEG data URL that fits within Firestore's field size limit.
 */
export function compressImageFileToDataUrl(
  file: File,
  options: CompressImageOptions = {}
): Promise<string> {
  const {
    maxDimension = 900,
    initialQuality = 0.75,
    maxBytes = 800_000,
  } = options;

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read the selected image file.'));
    reader.onloadend = () => {
      if (typeof reader.result !== 'string') {
        reject(new Error('Invalid image file format.'));
        return;
      }

      const img = new Image();
      img.onerror = () => reject(new Error('Unable to decode image. Please upload a valid PNG, JPG, or WEBP screenshot.'));
      img.onload = () => {
        const dimensionSteps = [maxDimension, Math.min(maxDimension, 700), 540];
        const qualitySteps = [initialQuality, 0.6, 0.45, 0.35];

        for (const dim of dimensionSteps) {
          const scale = Math.min(1, dim / Math.max(img.width || 1, img.height || 1));
          const targetW = Math.max(1, Math.round(img.width * scale));
          const targetH = Math.max(1, Math.round(img.height * scale));

          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Image compression is not supported in this browser.'));
            return;
          }

          // Fill white background in case source PNG has transparent pixels
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, targetW, targetH);
          ctx.drawImage(img, 0, 0, targetW, targetH);

          for (const q of qualitySteps) {
            const compressed = canvas.toDataURL('image/jpeg', q);
            if (compressed.length <= maxBytes) {
              resolve(compressed);
              return;
            }
          }
        }

        reject(
          new Error(
            'Receipt image is still too large after compression. Please upload a smaller or cropped screenshot.'
          )
        );
      };

      img.src = reader.result;
    };

    reader.readAsDataURL(file);
  });
}
