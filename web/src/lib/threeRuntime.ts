const THREE_SCRIPT = 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r134/three.min.js';
// ถ้าไฟล์บน CDN ถูกแก้ เบราว์เซอร์จะไม่รัน (หน้าเว็บยังใช้ได้ แค่ไม่มีภาพ 3D)
const THREE_INTEGRITY = 'sha512-334uBDwY0iZ2TklV1OtDtBW9vp7jjP7SWRzT7Ehu1fdtPIjTpCwTSFb8HI/YBau9L1/kRBEOALrS229Kry4yFQ==';
let loadingThree: Promise<typeof import('three')> | null = null;

declare global {
  interface Window {
    THREE?: typeof import('three');
  }
}

/** Share the Three.js runtime already used by Vanta instead of loading a second copy. */
export function loadThree(): Promise<typeof import('three')> {
  if (window.THREE) return Promise.resolve(window.THREE);
  if (loadingThree) return loadingThree;

  loadingThree = new Promise<typeof import('three')>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = THREE_SCRIPT;
    script.integrity = THREE_INTEGRITY;
    script.crossOrigin = 'anonymous';
    script.async = true;
    script.onload = () => window.THREE ? resolve(window.THREE) : reject(new Error('Three.js loaded without a global runtime.'));
    script.onerror = () => reject(new Error('Could not load Three.js.'));
    document.head.appendChild(script);
  }).catch((error: unknown) => {
    loadingThree = null;
    throw error;
  });

  return loadingThree!;
}
