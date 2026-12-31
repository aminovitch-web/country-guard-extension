import type { CameraState } from './types';
import { findLocalVideo } from './dom';

// Do not start a second camera stream. The website owns getUserMedia;
// asking for an extra stream could interrupt the user's camera session.
export async function inspectCamera(): Promise<CameraState> {
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
    return 'insecure';
  }
  if (findLocalVideo()) return 'active';

  try {
    if (!navigator.permissions?.query) return 'unknown';
    const permission = await navigator.permissions.query({
      name: 'camera' as PermissionName,
    });
    if (permission.state === 'denied') return 'denied';
    if (permission.state === 'granted') return 'granted';
    if (permission.state === 'prompt') return 'prompt';
  } catch {
    // Camera permission queries can be unavailable in some Firefox builds.
  }
  return 'unknown';
}
