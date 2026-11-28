import QrScanner from 'qr-scanner';
import type { QrCameraSession, QrDecoder } from '../application/qr-decoder';

const maxImageBytes = 5 * 1024 * 1024;
const maxImagePixels = 20_000_000;

function traceOfflineShell(event: string, details: Record<string, unknown> = {}): void {
  console.info(`[offline-shell] ${event}`, details);
}

function withinTimeout<T>(promise: Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timeout = window.setTimeout(() => {
      traceOfflineShell('timeout', { timeoutMs: 5000 });
      reject(new Error('OFFLINE_SHELL_UNAVAILABLE'));
    }, 5000);
    promise.then(value => { window.clearTimeout(timeout); resolve(value); }, error => { window.clearTimeout(timeout); reject(error); });
  });
}

async function ensureOfflineShellControl(): Promise<void> {
  if (!('serviceWorker' in navigator)) {
    traceOfflineShell('unsupported');
    throw new Error('OFFLINE_SHELL_UNAVAILABLE');
  }
  traceOfflineShell('registration.waiting');
  const registration = await withinTimeout(navigator.serviceWorker.ready);
  traceOfflineShell('registration.ready', { hasActiveWorker: Boolean(registration.active), hasController: Boolean(navigator.serviceWorker.controller) });
  if (!registration.active) throw new Error('OFFLINE_SHELL_UNAVAILABLE');
  if (navigator.serviceWorker.controller) {
    traceOfflineShell('controller.available');
    return;
  }
  traceOfflineShell('controller.waiting');
  await new Promise<void>((resolve, reject) => {
    function finish(error?: Error) {
      window.clearTimeout(timeout);
      navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
      if (error) {
        traceOfflineShell('controller.unavailable', { code: error.message });
        reject(error);
      } else {
        traceOfflineShell('controller.available');
        resolve();
      }
    }
    function onControllerChange() { if (navigator.serviceWorker.controller) finish(); }
    const timeout = window.setTimeout(() => finish(new Error('OFFLINE_SHELL_UNAVAILABLE')), 5000);
    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);
  });
}

export function createQrScannerAdapter(): QrDecoder {
  return {
    async preload() {
      traceOfflineShell('preload.started', { production: import.meta.env.PROD });
      if (import.meta.env.PROD) await ensureOfflineShellControl();
      // Do not instantiate the QR worker while preparing offline access. On some
      // mobile Chromium variants this speculative worker can fail even though the
      // service worker and IndexedDB are available. That must not discard an
      // otherwise valid offline credential; the scanner is initialized lazily
      // when the user actually starts a QR capture.
      traceOfflineShell('preload.ready');
    },
    async openCamera(video, onResult, onError): Promise<QrCameraSession> {
      const scanner = new QrScanner(video, result => onResult(result.data), {
        returnDetailedScanResult: true,
        preferredCamera: 'environment',
        maxScansPerSecond: 8,
        highlightScanRegion: true,
        highlightCodeOutline: true,
      });
      try {
        await scanner.start();
      } catch (error) {
        scanner.destroy();
        onError(error);
        throw error;
      }
      return { stop: () => scanner.stop(), destroy: () => { scanner.stop(); scanner.destroy(); } };
    },

    async decodeImage(file, signal) {
      if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
      if (!['image/jpeg', 'image/png'].includes(file.type) || file.size > maxImageBytes) throw new Error('QR_IMAGE_UNSUPPORTED');
      let bitmap: ImageBitmap;
      try { bitmap = await createImageBitmap(file); } catch { throw new Error('QR_IMAGE_INVALID'); }
      try {
        if (bitmap.width * bitmap.height > maxImagePixels) throw new Error('QR_IMAGE_TOO_LARGE');
      } finally { bitmap.close(); }
      if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
      try {
        const result = await QrScanner.scanImage(file, { returnDetailedScanResult: true });
        if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
        return result.data;
      } catch (error) {
        if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
        if (error instanceof Error && error.message.startsWith('QR_IMAGE_')) throw error;
        throw new Error('QR_NOT_FOUND', { cause: error });
      }
    },
  };
}
