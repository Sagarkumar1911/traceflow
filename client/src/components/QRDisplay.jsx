import { lotsApi } from '../api/resources';
import { useAsync } from '../hooks/useAsync';
import { Spinner, ErrorState } from './States';

function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

/** Opens a small print window with just the QR label. */
function printLabel(dataUrl, lotCode, caption) {
  const win = window.open('', '_blank', 'width=420,height=520');
  if (!win) return;
  win.document.write(`<!doctype html><html><head><title>${escapeHtml(lotCode)}</title>
    <style>body{font-family:system-ui,sans-serif;text-align:center;padding:24px}
    img{width:260px;height:260px}h1{font-size:20px;margin:8px 0 4px;font-family:monospace}
    p{margin:0;color:#475569;font-size:14px}</style></head>
    <body><img src="${dataUrl}" alt="QR code"/><h1>${escapeHtml(lotCode)}</h1>
    <p>${escapeHtml(caption || '')}</p>
    <script>window.onload=function(){window.print();}</script></body></html>`);
  win.document.close();
}

/** Shows a lot's QR code (fetched from the API) with a print button. */
export default function QRDisplay({ lotId, caption }) {
  const { data, loading, error, reload } = useAsync(() => lotsApi.qr(lotId), [lotId]);

  if (error) return <ErrorState error={error} onRetry={reload} />;
  if (loading || !data) {
    return (
      <div className="flex h-56 w-56 items-center justify-center rounded-md bg-slate-100">
        <Spinner />
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-2">
      <img
        src={data.dataUrl}
        alt={`QR code for lot ${data.lotCode}`}
        className="h-56 w-56 rounded-md border border-slate-200 bg-white p-2"
      />
      <p className="font-mono text-sm font-semibold text-slate-800">{data.lotCode}</p>
      <button
        type="button"
        className="btn-secondary btn-sm no-print"
        onClick={() => printLabel(data.dataUrl, data.lotCode, caption)}
      >
        Print label
      </button>
    </div>
  );
}
