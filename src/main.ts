declare global {
  interface Window {
    __xcloudAimHudMounted?: boolean;
  }
}

if (!window.__xcloudAimHudMounted) {
  window.__xcloudAimHudMounted = true;
  console.info('[xCloud AimHUD] v0.1.0 bootstrap');
}

export {};
