type NativeBridge = { postMessage: (message: unknown) => void }

/**
 * The iOS app shows this page in its own browser and listens on the
 * `clippingkk` message handler. Returns true when the app took the request,
 * so the page does not also navigate.
 */
export function closeInApp(): boolean {
  const bridge = (
    window as unknown as {
      webkit?: { messageHandlers?: { clippingkk?: NativeBridge } }
    }
  ).webkit?.messageHandlers?.clippingkk
  if (!bridge) return false
  bridge.postMessage({ type: 'close' })
  return true
}
