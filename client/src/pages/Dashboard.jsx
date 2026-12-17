import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import CreateLink from '../components/CreateLink.jsx';
import QRModal from '../components/QRModal.jsx';
import { ClicksChart } from '../components/Charts.jsx';
import useCopyFeedback from '../hooks/useCopyFeedback.js';
import { fmtDate, fmtNumber, stripProtocol, timeAgo } from '../utils.js';

function Stat({ label, value, note, icon }) {
  return (
    <div className="stat">
      <div className="stat-icon" aria-hidden="true">{icon}</div>
      <div>
        <div className="stat-value">{value}</div>
        <div className="stat-label">{label}</div>
        {note && <div className="stat-note">{note}</div>}
      </div>
    </div>
  );
}

function StatusChip({ status }) {
  return <span className={`chip chip-${status}`}>{status}</span>;
}

export default function Dashboard() {
  const [overview, setOverview] = useState(null);
  const [data, setData] = useState({ links: [], total: 0, page: 1, pages: 1 });
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('all');
  const [sort, setSort] = useState('recent');
  const [page, setPage] = useState(1);
  const [qr, setQr] = useState(null);
  const { copied, copy } = useCopyFeedback();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const [o, l] = await Promise.all([
        api.get('/links/overview?days=30'),
        api.get(`/links?page=${page}&limit=8&q=${encodeURIComponent(q)}&status=${status}&sort=${sort}`),
      ]);
      setOverview(o);
      setData(l);
      setError('');
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [page, q, status, sort]);

  useEffect(() => {
    const t = setTimeout(load, q ? 250 : 0);
    return () => clearTimeout(t);
  }, [load, q]);

  async function toggle(link) {
    try {
      await api.patch(`/links/${link.id}`, { isActive: !link.isActive });
      load();
    } catch (e) {
      setError(e.message);
    }
  }

  async function remove(link) {
    if (!window.confirm(`Delete ${link.shortUrl}? Its click history will be removed too.`)) return;
    try {
      await api.del(`/links/${link.id}`);
      load();
    } catch (e) {
      setError(e.message);
    }
  }

  const a = overview?.analytics;

  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">Dashboard</span>
          <h1>Link overview</h1>
        </div>
        <span className="period-badge">Last 30 days</span>
      </div>

      <CreateLink onCreated={() => { setPage(1); load(); }} />

      {error && <div className="alert" role="alert">{error}</div>}

      <section className="panel dashboard-summary">
        <div className="stats">
          <Stat
            label="Total links"
            value={fmtNumber(overview?.totals.links)}
            note={`${fmtNumber(overview?.totals.activeLinks)} active`}
            icon={<svg viewBox="0 0 24 24"><path d="M10.6 13.4a2 2 0 0 0 2.8 0l3.2-3.2a4 4 0 0 0-5.7-5.7l-1.5 1.5M13.4 10.6a2 2 0 0 0-2.8 0l-3.2 3.2a4 4 0 0 0 5.7 5.7l1.5-1.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>}
          />
          <Stat
            label="Clicks in 30 days"
            value={fmtNumber(a?.total)}
            icon={<svg viewBox="0 0 24 24"><path d="M4 18V9m5 9V5m5 13v-6m5 6V3" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>}
          />
          <Stat
            label="Unique visitors"
            value={fmtNumber(a?.unique)}
            icon={<svg viewBox="0 0 24 24"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm13 10v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>}
          />
          <Stat
            label="All-time clicks"
            value={fmtNumber(overview?.totals.allTimeClicks)}
            icon={<svg viewBox="0 0 24 24"><path d="M3 12h4l2-6 4 12 2-6h6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>}
          />
        </div>
        <div className="chart-section">
          <div className="chart-head">
            <div>
              <span className="chart-label">Activity</span>
              <h2>Clicks over time</h2>
            </div>
            <span className="chart-total">{fmtNumber(a?.total)} clicks</span>
          </div>
          <ClicksChart data={a?.byDay || []} />
        </div>
      </section>

      <section className="panel">
        <div className="panel-head">
          <h2>Your links</h2>
          <div className="link-tools">
            <div className="search-wrap">
              <input
                className="search"
                type="search"
                placeholder="Search links"
                value={q}
                onChange={(e) => { setQ(e.target.value); setPage(1); }}
                aria-label="Search links"
              />
              {q && <button className="search-clear" type="button" onClick={() => setQ('')} aria-label="Clear search">×</button>}
            </div>
            <select className="sort-select" value={sort} onChange={(e) => { setSort(e.target.value); setPage(1); }} aria-label="Sort links">
              <option value="recent">Newest</option>
              <option value="oldest">Oldest</option>
              <option value="clicks">Most clicks</option>
            </select>
          </div>
        </div>

        <div className="status-tabs" role="group" aria-label="Filter links by status">
          {['all', 'active', 'disabled', 'expired'].map((value) => (
            <button
              key={value}
              type="button"
              className={status === value ? 'on' : ''}
              onClick={() => { setStatus(value); setPage(1); }}
            >
              {value[0].toUpperCase() + value.slice(1)}
            </button>
          ))}
        </div>

        {loading ? (
          <p className="empty-note">Loading links…</p>
        ) : data.links.length === 0 ? (
          <div className="empty">
            <strong>{q || status !== 'all' ? 'No links match these filters' : 'No links yet'}</strong>
            <span>{q || status !== 'all' ? 'Try another status or clear the search.' : 'Paste a URL above to create your first short link.'}</span>
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Link</th>
                  <th className="num">Clicks</th>
                  <th>Status</th>
                  <th>Last click</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {data.links.map((l) => (
                  <tr key={l.id}>
                    <td className="link-cell">
                      <div className="short-row">
                        <Link to={`/links/${l.id}`} className="short mono">{stripProtocol(l.shortUrl)}</Link>
                        <button className="btn btn-sm" onClick={() => copy(l.shortUrl, l.id)}>{copied === l.id ? 'Copied' : 'Copy'}</button>
                      </div>
                      <div className="orig" title={l.originalUrl}>{l.title ? <strong>{l.title}</strong> : null} {stripProtocol(l.originalUrl)}</div>
                    </td>
                    <td className="num" data-label="Clicks">{fmtNumber(l.clicks)}</td>
                    <td data-label="Status">
                      <StatusChip status={l.status} />
                      {l.expiresAt && <div className="sub">{l.status === 'expired' ? 'Expired' : 'Expires'} {fmtDate(l.expiresAt)}</div>}
                    </td>
                    <td className="sub-cell" data-label="Last click">{timeAgo(l.lastClickedAt)}</td>
                    <td className="actions" data-label="Actions">
                      <button className="btn btn-sm" onClick={() => setQr(l)}>QR</button>
                      <Link className="btn btn-sm" to={`/links/${l.id}`}>Analytics</Link>
                      <button className="btn btn-sm" onClick={() => toggle(l)}>{l.isActive ? 'Disable' : 'Enable'}</button>
                      <button className="btn btn-sm btn-danger" onClick={() => remove(l)}>Delete</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {data.pages > 1 && (
          <div className="pager">
            <button className="btn btn-sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
            <span>Page {data.page} of {data.pages}</span>
            <button className="btn btn-sm" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>Next</button>
          </div>
        )}
      </section>

      {qr && <QRModal link={qr} onClose={() => setQr(null)} />}
    </>
  );
}
