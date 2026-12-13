import { Link } from 'react-router-dom';
import QRDisplay from './QRDisplay';
import { formatQty, itemLabel } from '../utils/format';

/** Shown after receiving or producing: the new lot, its QR code and next steps. */
export default function NewLotCard({ lot, title, onAnother, anotherLabel }) {
  return (
    <div className="card flex flex-col items-center gap-4 text-center sm:flex-row sm:items-start sm:text-left">
      <QRDisplay
        lotId={lot._id}
        caption={`${itemLabel(lot.item)} · ${formatQty(lot.quantity, lot.item?.unit)}`}
      />
      <div className="space-y-3">
        <p className="text-sm font-medium text-emerald-700">{title}</p>
        <p className="font-mono text-2xl font-semibold">{lot.lotCode}</p>
        <p className="text-slate-600">
          {itemLabel(lot.item)} · {formatQty(lot.quantity, lot.item?.unit)}
        </p>
        <p className="text-sm text-slate-500">Print the label and attach it to the material.</p>
        <div className="no-print flex flex-wrap gap-2">
          <Link to={`/lots/${lot.lotCode}`} className="btn-secondary">
            Open lot
          </Link>
          <button type="button" className="btn-primary" onClick={onAnother}>
            {anotherLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
