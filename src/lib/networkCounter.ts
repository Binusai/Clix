let networkRequests = 0;
let framesProcessed = 0;
let framesUploaded = 0;
let cameraStreamsActive = 0;
let installed = false;

function containsUploadPayload(body: unknown): boolean {
  if (!body) return false;
  if (typeof Blob !== 'undefined' && body instanceof Blob) return true;
  if (typeof FormData !== 'undefined' && body instanceof FormData) return true;
  if (body instanceof ArrayBuffer || ArrayBuffer.isView(body)) return true;
  return false;
}

export function installNetworkInstrumentation(): void {
  if (installed || typeof window === 'undefined') return;
  installed = true;

  const originalFetch = window.fetch.bind(window);
  window.fetch = function instrumentedFetch(
    input: RequestInfo | URL,
    init?: RequestInit,
  ): Promise<Response> {
    networkRequests += 1;
    if (containsUploadPayload(init?.body)) {
      framesUploaded += 1;
    }
    return originalFetch(input, init);
  };

  const originalXhrOpen = XMLHttpRequest.prototype.open;
  const originalXhrSend = XMLHttpRequest.prototype.send;

  XMLHttpRequest.prototype.open = function instrumentedOpen(
    method: string,
    url: string | URL,
    async?: boolean,
    username?: string | null,
    password?: string | null,
  ): void {
    networkRequests += 1;
    originalXhrOpen.call(this, method, url, async ?? true, username ?? null, password ?? null);
  };

  XMLHttpRequest.prototype.send = function instrumentedSend(
    body?: Document | XMLHttpRequestBodyInit | null,
  ): void {
    if (containsUploadPayload(body)) {
      framesUploaded += 1;
    }
    originalXhrSend.call(this, body);
  };

  if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
    const originalBeacon = navigator.sendBeacon.bind(navigator);
    navigator.sendBeacon = function instrumentedBeacon(
      url: string | URL,
      data?: BodyInit | null,
    ): boolean {
      networkRequests += 1;
      if (containsUploadPayload(data)) {
        framesUploaded += 1;
      }
      return originalBeacon(url, data);
    };
  }
}

export function bumpFramesProcessed(): void {
  framesProcessed += 1;
}

export function setCameraStreamsActive(count: number): void {
  cameraStreamsActive = count;
}

export interface PrivacyStats {
  networkRequests: number;
  framesProcessed: number;
  framesUploaded: number;
  cameraStreamsActive: number;
}

export function getPrivacyStats(): PrivacyStats {
  return {
    networkRequests,
    framesProcessed,
    framesUploaded,
    cameraStreamsActive,
  };
}
