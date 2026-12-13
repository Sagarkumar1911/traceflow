import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import PageHeader from '../components/PageHeader';
import QRScanner from '../components/QRScanner';
import { useToast } from '../hooks/useToast';

// Same format the API accepts, e.g. RAW-20261211-0001.
const LOT_CODE = /^(RAW|SEMI|FIN)-\d{8}-\d{4,}$/;

export default function Scan() {
  const navigate = useNavigate();
  const toast = useToast();
  const [code, setCode] = useState('');
  const [error, setError] = useState('');

  function open(value) {
    const lotCode = value.trim().toUpperCase();
    if (!LOT_CODE.test(lotCode)) {
      setError(
        `"${value}" is not a TraceFlow lot code (expected something like RAW-20261211-0001).`,
      );
      toast.error('That code is not a TraceFlow lot code');
      return;
    }
    navigate(`/lots/${lotCode}`);
  }

  return (
    <>
      <PageHeader
        title="Scan a lot"
        subtitle="Point the camera at a lot's QR label, or type the code."
      />
      <div className="grid gap-6 md:grid-cols-2">
        <section className="card">
          <h2 className="mb-4 font-semibold text-slate-800">Camera</h2>
          <QRScanner onScan={open} />
        </section>
        <section className="card">
          <h2 className="mb-4 font-semibold text-slate-800">Type the code</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              open(code);
            }}
            className="space-y-3"
          >
            <input
              className="input font-mono uppercase"
              placeholder="RAW-20261211-0001"
              value={code}
              onChange={(e) => {
                setCode(e.target.value);
                setError('');
              }}
              aria-label="Lot code"
              required
            />
            {error && <p className="text-sm text-red-600">{error}</p>}
            <button type="submit" className="btn-primary">
              Open lot
            </button>
          </form>
        </section>
      </div>
    </>
  );
}
