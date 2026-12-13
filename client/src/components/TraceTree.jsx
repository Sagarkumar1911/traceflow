import { Link } from 'react-router-dom';
import { StatusBadge, TypeBadge } from './StatusBadge';
import { formatQty } from '../utils/format';

function TraceNode({ node, direction, parentUnit, isRoot }) {
  return (
    <li className="relative">
      <div className="flex flex-wrap items-center gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm">
        {isRoot ? (
          <span className="font-mono font-semibold">{node.lotCode}</span>
        ) : (
          <Link to={`/lots/${node.lotCode}`} className="link font-mono">
            {node.lotCode}
          </Link>
        )}
        <TypeBadge type={node.type} />
        <span className="text-slate-600">{node.item?.name}</span>
        <StatusBadge status={node.status} />
        {node.supplier && <span className="text-xs text-slate-500">from {node.supplier}</span>}
        {node.qtyUsed !== null && (
          <span className="ml-auto text-xs text-slate-500">
            {direction === 'backward'
              ? `${formatQty(node.qtyUsed, node.item?.unit)} used`
              : `used ${formatQty(node.qtyUsed, parentUnit)}`}
          </span>
        )}
      </div>
      {node.children.length > 0 && (
        <ul className="mt-2 ml-5 space-y-2 border-l-2 border-slate-200 pl-4">
          {node.children.map((child, index) => (
            <TraceNode
              key={`${child.id}-${index}`}
              node={child}
              direction={direction}
              parentUnit={node.item?.unit}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

/**
 * Renders a trace tree from the API.
 * backward: children are the lots that went INTO the node.
 * forward:  children are the lots MADE FROM the node.
 */
export default function TraceTree({ root, direction }) {
  return (
    <ul className="space-y-2">
      <TraceNode node={root} direction={direction} isRoot />
    </ul>
  );
}
