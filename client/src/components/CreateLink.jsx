import { useState } from 'react';
import { api } from '../api.js';
import useAsyncAction from '../hooks/useAsyncAction.js';
import useCopyFeedback from '../hooks/useCopyFeedback.js';

export default function CreateLink({ onCreated }) {
  const [url, setUrl] = useState('');
  const [alias, setAlias] = useState('');
  const [title, setTitle] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [showUtm, setShowUtm] = useState(false);
  const [utm, setUtm] = useState({ source: '', medium: '', campaign: '', term: '', content: '' });
  const { busy, error, run } = useAsyncAction();
  const [created, setCreated] = useState(null);
  const { copied, copy: copyCreatedLink } = useCopyFeedback(1500);

  async function submit(e) {
    e.preventDefault();
    setCreated(null);
    await run(async () => {
      const link = await api.post('/links', {
        url,
        alias: alias || undefined,
        title: title || undefined,
        expiresAt: expiresAt ? new Date(expiresAt).toISOString() : undefined,
        utm: Object.values(utm).some(Boolean) ? utm : undefined,
      });
      setCreated(link);
      setUrl('');
      setAlias('');
      setTitle('');
      setExpiresAt('');
      setUtm({ source: '', medium: '', campaign: '', term: '', content: '' });
      setShowUtm(false);
      onCreated?.();
    });
  }

  const host = (import.meta.env.VITE_SHORT_HOST || 'localhost:5000') + '/';

  return (
    <form className="composer" onSubmit={submit}>
      <div className="composer-head">
        <div>
          <span className="composer-kicker">New short link</span>
          <h1>Create a link</h1>
        </div>
        <span className="composer-shortcut" aria-hidden="true">URL</span>
      </div>
      <div className="composer-main">
        <input
          className="composer-url"
          type="text"
          inputMode="url"
          placeholder="Paste a long URL, like https://example.com/a-very-long-page"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          aria-label="Long URL"
          required
        />
        <button className="btn btn-primary btn-lg" disabled={busy}>{busy ? 'Shortening…' : 'Shorten link'}</button>
      </div>
      <div className="composer-opts">
        <label className="opt">
          <span>Custom alias</span>
          <div className="prefixed">
            <span className="prefix mono">{host}</span>
            <input value={alias} onChange={(e) => setAlias(e.target.value)} placeholder="optional" maxLength={30} pattern="[A-Za-z0-9_\-]{3,30}" title="3-30 letters, numbers, hyphens or underscores" />
          </div>
        </label>
        <label className="opt">
          <span>Name</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="optional" maxLength={80} />
        </label>
        <label className="opt">
          <span>Expires</span>
          <input type="datetime-local" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} />
        </label>
      </div>
      <button type="button" className="utm-toggle" onClick={() => setShowUtm((value) => !value)}>
        {showUtm ? 'Hide UTM parameters' : 'Add UTM parameters'}
      </button>
      {showUtm && (
        <div className="utm-grid">
          {[
            ['source', 'Campaign source', 'google'],
            ['medium', 'Campaign medium', 'cpc'],
            ['campaign', 'Campaign name', 'summer_sale'],
            ['term', 'Campaign term', 'running shoes'],
            ['content', 'Campaign content', 'banner_a'],
          ].map(([key, label, placeholder]) => (
            <label className="opt" key={key}>
              <span>{label}</span>
              <input
                value={utm[key]}
                onChange={(e) => setUtm({ ...utm, [key]: e.target.value })}
                placeholder={placeholder}
                maxLength={200}
              />
            </label>
          ))}
        </div>
      )}
      {error && <div className="alert" role="alert">{error}</div>}
      {created && (
        <div className="success" role="status">
          <span>Link created</span>
          <a className="mono" href={created.shortUrl} target="_blank" rel="noreferrer">{created.shortUrl.replace(/^https?:\/\//, '')}</a>
          <button type="button" className="btn btn-sm" onClick={() => copyCreatedLink(created.shortUrl)}>{copied ? 'Copied' : 'Copy'}</button>
        </div>
      )}
    </form>
  );
}
