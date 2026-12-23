import { useMemo, useState } from 'react';
import { ArrowDown, Boxes, Info, Search, SearchX, X } from 'lucide-react';
import type { DerivedData, ModelRow, WorkbenchMode } from '../types';
import { formatCost, formatNumber, formatPercent, formatRate, formatTokens, shortModelName, titleCase } from '../lib/format';
import { ClientBadge, Card, CardHeader, EmptyState, Segmented } from '../components/ui';
import { MixBar } from '../components/MixBar';

type SortKey = 'cost' | 'tokens' | 'messages' | 'name';
type ChartMetric = 'cost' | 'tokens';

interface ModelsViewProps {
  derived: DerivedData;
  onImport: () => void;
  mode: WorkbenchMode;
  scanning: boolean;
  onRescan: () => void;
}

function sortValue(row: ModelRow, key: SortKey): number | string {
  if (key === 'tokens') return row.totalTokens;
  if (key === 'messages') return row.messages;
  if (key === 'name') return row.model.toLowerCase();
  return row.cost;
}

export function ModelsView({ derived, onImport, mode, scanning, onRescan }: ModelsViewProps) {
  const [search, setSearch] = useState('');
  const [client, setClient] = useState('all');
  const [sort, setSort] = useState<SortKey>('cost');
  const [chartMetric, setChartMetric] = useState<ChartMetric>('cost');

  const isLive = mode === 'live';
  const emptyAction = isLive
    ? { actionLabel: scanning ? 'Scanning…' : 'Rescan this PC', onAction: onRescan }
    : { actionLabel: 'Import data', onAction: onImport };
  const models = derived.models;
  const clients = useMemo(
    () => [...new Set(models.flatMap((row) => row.clients))].sort((a, b) => a.localeCompare(b)),
    [models],
  );

  const totalModelSpend = models.reduce((sum, row) => sum + row.cost, 0) || derived.totalCost;
  const totalModelTokens = models.reduce((sum, row) => sum + row.totalTokens, 0);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return models
      .filter((row) => {
        const matchesClient = client === 'all' || row.clients.includes(client);
        const haystack = `${row.model} ${row.provider} ${row.clients.join(' ')}`.toLowerCase();
        return matchesClient && (!query || haystack.includes(query));
      })
      .sort((a, b) => {
        if (sort === 'name') return a.model.localeCompare(b.model);
        return Number(sortValue(b, sort)) - Number(sortValue(a, sort));
      });
  }, [models, search, client, sort]);

  const ranked = useMemo(
    () => [...filtered].sort((a, b) => Number(sortValue(b, chartMetric)) - Number(sortValue(a, chartMetric))).slice(0, 8),
    [filtered, chartMetric],
  );
  const rankedMax = Math.max(1, ...ranked.map((row) => Number(sortValue(row, chartMetric))));

  const header = (
    <header className="page-heading compact-heading">
      <div className="heading-copy">
        <p className="eyebrow">MODEL LEDGER</p>
        <h1>
          Models, <em>ranked.</em>
        </h1>
        <p className="lede">Compare spend, volume and token composition across every model in your reports.</p>
      </div>
      <div className="heading-meta">
        <div className="heading-stats">
          <span>
            <strong>{models.length}</strong> models
          </span>
          <span>
            <strong>{clients.length}</strong> agents
          </span>
          <span>
            <strong>{formatTokens(totalModelTokens)}</strong> tokens
          </span>
        </div>
      </div>
    </header>
  );

  if (models.length === 0) {
    return (
      <div className="view-stack">
        {header}
        <Card>
          <EmptyState
            icon={Boxes}
            title="No model breakdown yet"
            text={
              isLive
                ? 'Rescan this PC after using an AI coding agent. You can also import a models or graph export.'
                : 'Import a models export, or a graph export that contains per-model client rows.'
            }
            command={isLive ? undefined : 'tokscale models --json > models.json'}
            actionLabel={emptyAction.actionLabel}
            onAction={emptyAction.onAction}
          />
        </Card>
      </div>
    );
  }

  const sortButton = (key: SortKey, label: string) => (
    <button
      type="button"
      className={`sort-button ${sort === key ? 'is-active' : ''}`.trim()}
      onClick={() => setSort(key)}
    >
      {label}
      {sort === key ? <ArrowDown size={13} className={key === 'name' ? 'sort-arrow is-asc' : 'sort-arrow'} aria-hidden="true" /> : null}
    </button>
  );

  const clearFilters = () => {
    setSearch('');
    setClient('all');
  };

  return (
    <div className="view-stack">
      {header}

      <Card className="model-rank-card">
        <CardHeader
          eyebrow="AT A GLANCE"
          title={chartMetric === 'cost' ? 'Most expensive models' : 'Most used models'}
          subtitle={
            filtered.length === models.length
              ? `Top ${ranked.length} ${chartMetric === 'cost' ? 'by estimated spend' : 'by token volume'}.`
              : 'Top matches for the current filters.'
          }
          action={
            <Segmented<ChartMetric>
              ariaLabel="Choose model ranking metric"
              value={chartMetric}
              onChange={setChartMetric}
              options={[
                { value: 'cost', label: 'Cost' },
                { value: 'tokens', label: 'Tokens' },
              ]}
              size="sm"
            />
          }
        />
        {ranked.length === 0 ? (
          <EmptyState icon={SearchX} title="No models match" text="Try a different search or agent filter." />
        ) : (
          <div className="model-rank-chart">
            {ranked.map((row, index) => {
              const value = Number(sortValue(row, chartMetric));
              return (
                <div className="model-rank-row" key={row.key}>
                  <span className="model-rank-index">{String(index + 1).padStart(2, '0')}</span>
                  <span className="model-rank-name">
                    <strong title={row.model}>{shortModelName(row.model)}</strong>
                    <small>{titleCase(row.provider)}</small>
                  </span>
                  <span className="model-rank-track" aria-hidden="true">
                    <span
                      className={`model-rank-fill ${chartMetric === 'tokens' ? 'is-tokens' : ''}`.trim()}
                      style={{ width: `${Math.max(2, (value / rankedMax) * 100)}%` }}
                    />
                  </span>
                  <span className="model-rank-value">{chartMetric === 'cost' ? formatCost(value) : formatTokens(value)}</span>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <Card className="table-card">
        <div className="table-toolbar">
          <label className="search-field">
            <Search size={16} aria-hidden="true" />
            <span className="sr-only">Search models</span>
            <input
              type="search"
              placeholder="Search model, provider or agent"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            {search ? (
              <button type="button" className="search-clear" onClick={() => setSearch('')} aria-label="Clear model search">
                <X size={14} />
              </button>
            ) : null}
          </label>
          <div className="filter-chips" role="group" aria-label="Filter by agent">
            <button
              type="button"
              className={`filter-chip ${client === 'all' ? 'is-active' : ''}`.trim()}
              aria-pressed={client === 'all'}
              onClick={() => setClient('all')}
            >
              All agents
            </button>
            {clients.map((item) => (
              <button
                key={item}
                type="button"
                className={`filter-chip ${client === item ? 'is-active' : ''}`.trim()}
                aria-pressed={client === item}
                onClick={() => setClient(item)}
              >
                {titleCase(item)}
              </button>
            ))}
          </div>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={SearchX}
            title="No models match"
            text="Try a different search, or reset the agent filter."
            actionLabel="Clear filters"
            onAction={clearFilters}
          />
        ) : (
          <div className="table-scroll">
            <table className="data-table models-table">
              <thead>
                <tr>
                  <th className="col-rank col-mobile-hide">#</th>
                  <th aria-sort={sort === 'name' ? 'ascending' : 'none'}>{sortButton('name', 'Model')}</th>
                  <th className="col-mobile-hide">Agents</th>
                  <th className="col-mix col-mobile-hide">Token mix</th>
                  <th className="num" aria-sort={sort === 'tokens' ? 'descending' : 'none'}>
                    {sortButton('tokens', 'Tokens')}
                  </th>
                  <th className="num col-optional" aria-sort={sort === 'messages' ? 'descending' : 'none'}>
                    {sortButton('messages', 'Messages')}
                  </th>
                  <th className="num" aria-sort={sort === 'cost' ? 'descending' : 'none'}>
                    {sortButton('cost', 'Cost')}
                  </th>
                  <th className="num col-mobile-hide">$/1M</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((row, index) => (
                  <tr key={row.key}>
                    <td className="col-rank col-mobile-hide">{String(index + 1).padStart(2, '0')}</td>
                    <td>
                      <div className="model-cell">
                        <strong title={row.model}>{shortModelName(row.model)}</strong>
                        <span>
                          {titleCase(row.provider)} · {formatPercent(row.cost, totalModelSpend, 1)} of spend
                        </span>
                      </div>
                    </td>
                    <td className="col-mobile-hide">
                      <div className="badge-wrap">
                        {row.clients.map((item) => (
                          <ClientBadge key={item} client={item} muted />
                        ))}
                      </div>
                    </td>
                    <td className="col-mix col-mobile-hide">
                      <MixBar tokens={row.tokens} total={row.totalTokens} />
                    </td>
                    <td className="num strong">{formatTokens(row.totalTokens)}</td>
                    <td className="num col-optional">{formatNumber(row.messages)}</td>
                    <td className="num strong">{formatCost(row.cost)}</td>
                    <td className="num muted col-mobile-hide">{formatRate(row.cost, row.totalTokens)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <p className="table-note">
          <Info size={14} aria-hidden="true" />
          {derived.modelOrigin === 'graph'
            ? 'Built from the per-model client rows in your graph export. Import tokscale models --json for a direct model report.'
            : 'Grouped by model and provider. Costs and token counts come from your models export.'}
        </p>
      </Card>
    </div>
  );
}
