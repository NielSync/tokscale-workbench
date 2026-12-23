import type { TokenBreakdown } from '../types';
import { TOKEN_PARTS } from '../lib/palette';
import { formatPercent, totalOf } from '../lib/format';

export function MixBar({
  tokens,
  total,
  className = '',
}: {
  tokens: TokenBreakdown;
  total?: number;
  className?: string;
}) {
  const sum = total ?? totalOf(tokens);
  const label = TOKEN_PARTS.map((part) => `${part.label} ${formatPercent(tokens[part.key], sum, 0)}`).join(', ');
  return (
    <div className={`mix-bar ${className}`.trim()} role="img" aria-label={`Token mix: ${label}`}>
      {sum > 0 ? (
        TOKEN_PARTS.filter((part) => tokens[part.key] > 0).map((part) => (
          <span
            key={part.key}
            style={{ width: `${(tokens[part.key] / sum) * 100}%`, backgroundColor: part.color }}
            title={`${part.label}: ${formatPercent(tokens[part.key], sum, 1)}`}
          />
        ))
      ) : (
        <span className="mix-bar-empty" />
      )}
    </div>
  );
}
