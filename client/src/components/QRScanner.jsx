import { useEffect, useId, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';

/**
 * Camera QR scanner. The camera starts only when the user clicks "Start camera"
 * (browsers need a user action and HTTPS or localhost). Calls onScan(text) once per scan.
 */
export default function QRScanner({ onScan }) {
  const regionId = `qr-region-${useId().replace(/:/g, '')}`;
  const scannerRef = useRef(null);
  const [active, setActive] = useState(false);
  const [error, setError] = useState('');

  async function stop() {
    const scanner = scannerRef.current;
    scannerRef.current = null;
    setActive(false);
    if (scanner?.isScanning) {
      await scanner.stop().catch(() => {});
    }
    scanner?.clear();
  }

  async function start() {
    setError('');
    const scanner = new Html5Qrcode(regionId);
    scannerRef.current = scanner;
    try {
      await scanner.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        (text) => {
          stop();
          onScan(text.trim());
        },
        () => {}, // "no QR in this frame" fires constantly; ignore it
      );
      setActive(true);
    } catch (err) {
      scannerRef.current = null;
      setError(
        `Could not start the camera (${err?.message || err}). Allow camera access, use HTTPS or localhost, or type the code below.`,
      );
    }
  }

  // Release the camera when the page is left.
  useEffect(
    () => () => {
      const scanner = scannerRef.current;
      if (scanner?.isScanning) scanner.stop().catch(() => {});
    },
    [],
  );

  return (
    <div className="space-y-3">
      <div
        id={regionId}
        className="mx-auto w-full max-w-sm overflow-hidden rounded-md bg-slate-900/5"
      />
      <div className="flex justify-center">
        {active ? (
          <button type="button" className="btn-secondary" onClick={stop}>
            Stop camera
          </button>
        ) : (
          <button type="button" className="btn-primary" onClick={start}>
            Start camera
          </button>
        )}
      </div>
      {error && <p className="text-center text-sm text-red-600">{error}</p>}
    </div>
  );
}
