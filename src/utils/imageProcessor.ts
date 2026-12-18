import { VALIDATION_LIMITS } from '../firebase';

export interface CompressedImageResult {
  blob: Blob;
  dataUrl: string;
  mimeType: 'image/jpeg';
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('사진을 불러올 수 없습니다. 다른 이미지를 선택해 주세요.'));
    img.src = src;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error('사진 압축 처리에 실패했습니다.'));
        }
      },
      'image/jpeg',
      quality,
    );
  });
}

export async function compressImageFile(file: File): Promise<CompressedImageResult> {
  if (!file.type.startsWith('image/')) {
    throw new Error('이미지 파일(JPG, PNG, HEIC 등)만 첨부할 수 있습니다.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);
    const maxDimension = 960;
    let targetW = img.naturalWidth || img.width;
    let targetH = img.naturalHeight || img.height;

    if (targetW > maxDimension || targetH > maxDimension) {
      if (targetW >= targetH) {
        targetH = Math.round((targetH * maxDimension) / targetW);
        targetW = maxDimension;
      } else {
        targetW = Math.round((targetW * maxDimension) / targetH);
        targetH = maxDimension;
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, targetW);
    canvas.height = Math.max(1, targetH);

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('이미지 처리 컨텍스트를 생성할 수 없습니다.');
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    const qualities = [0.8, 0.68, 0.56, 0.44];
    for (const quality of qualities) {
      const dataUrl = canvas.toDataURL('image/jpeg', quality);
      if (dataUrl.length <= VALIDATION_LIMITS.MEDIA_DATAURL_MAX - 20000) {
        const blob = await canvasToBlob(canvas, quality);
        return { blob, dataUrl, mimeType: 'image/jpeg' };
      }
    }

    // Fallback downscale if the image is exceptionally dense
    canvas.width = Math.max(1, Math.round(canvas.width * 0.7));
    canvas.height = Math.max(1, Math.round(canvas.height * 0.7));
    const smallCtx = canvas.getContext('2d');
    if (smallCtx) {
      smallCtx.fillStyle = '#FFFFFF';
      smallCtx.fillRect(0, 0, canvas.width, canvas.height);
      smallCtx.drawImage(img, 0, 0, canvas.width, canvas.height);
    }

    const finalDataUrl = canvas.toDataURL('image/jpeg', 0.55);
    if (finalDataUrl.length > VALIDATION_LIMITS.MEDIA_DATAURL_MAX) {
      throw new Error('사진 용량이 너무 큽니다. 더 작은 이미지를 선택해 주세요.');
    }
    const finalBlob = await canvasToBlob(canvas, 0.55);
    return { blob: finalBlob, dataUrl: finalDataUrl, mimeType: 'image/jpeg' };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
