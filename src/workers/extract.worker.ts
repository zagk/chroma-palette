import type { ExtractRequest, ExtractResponse } from '../lib/extract.types';
import { ExtractionError, quantizeImageData } from '../lib/kmeans';

interface WorkerScope {
  onmessage: ((event: MessageEvent<ExtractRequest>) => void) | null;
  postMessage: (message: ExtractResponse) => void;
}

const scope = self as unknown as WorkerScope;
const MAX_ANALYSIS_SIDE = 256;

scope.onmessage = (event) => {
  const { id, bitmap, k, boost } = event.data;

  try {
    const scale = Math.min(1, MAX_ANALYSIS_SIDE / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new ExtractionError('이미지를 분석할 캔버스를 만들지 못했어요.');

    context.drawImage(bitmap, 0, 0, width, height);
    const imageData = context.getImageData(0, 0, width, height);
    const colors = quantizeImageData(imageData, { k, boost });

    scope.postMessage({ id, ok: true, colors, width: bitmap.width, height: bitmap.height });
  } catch (error) {
    const message =
      error instanceof ExtractionError
        ? error.message
        : '색을 추출하는 중 문제가 생겼어요. 다른 이미지로 다시 시도해 주세요.';
    scope.postMessage({ id, ok: false, error: message });
  } finally {
    bitmap.close();
  }
};
