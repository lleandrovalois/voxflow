export interface LoadedImage {
  dataUrl: string;
  width: number;
  height: number;
  suggestedTitle: string;
}

export function generateId(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function cleanFileNameToTitle(fileName: string): string {
  const withoutExt = fileName.replace(/\.[^/.]+$/, '');
  const cleaned = withoutExt.replace(/[-_]+/g, ' ').trim();
  if (!cleaned) return 'Nova Tela';
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

/**
 * Reads an image file and returns its dataUrl and intrinsic dimensions.
 * If the image is huge (> 2400px), scales it cleanly to keep exports/IndexedDB snappy
 * while keeping crisp screenshot legibility.
 */
export function readImageFile(file: File): Promise<LoadedImage> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Falha ao ler arquivo de imagem.'));
    reader.onload = () => {
      const rawDataUrl = reader.result as string;
      const img = new Image();
      img.onerror = () => reject(new Error('Arquivo não é uma imagem válida.'));
      img.onload = () => {
        const maxDim = 2200;
        let width = img.naturalWidth || 1280;
        let height = img.naturalHeight || 720;

        if (width <= maxDim && height <= maxDim) {
          resolve({
            dataUrl: rawDataUrl,
            width,
            height,
            suggestedTitle: cleanFileNameToTitle(file.name),
          });
          return;
        }

        const ratio = Math.min(maxDim / width, maxDim / height);
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({
            dataUrl: rawDataUrl,
            width: img.naturalWidth,
            height: img.naturalHeight,
            suggestedTitle: cleanFileNameToTitle(file.name),
          });
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const compressed = canvas.toDataURL('image/webp', 0.92);
        resolve({
          dataUrl: compressed,
          width,
          height,
          suggestedTitle: cleanFileNameToTitle(file.name),
        });
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  });
}
