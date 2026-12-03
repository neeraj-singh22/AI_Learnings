import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import './style.css';

async function api(url, body) {
  const opts = body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {};
  let res;
  try { res = await fetch(url, opts); } catch { throw new Error('Cannot reach the backend server.'); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (HTTP ${res.status}).`);
  return data;
}

function download(key, text) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/markdown' }));
  a.download = `TestPlan_${key}.md`;
  a.click();
  URL.revokeObjectURL(a.href);
}

function MainPage({ settings }) {
  const [key, setKey] = useState('');
  const [state, setState] = useState({ status: 'empty' });
  const busy = state.status === 'loading';

  async function submit(e) {
    e.preventDefault();
    if (busy || !key.trim()) return;
    setState({ status: 'loading' });
    try { setState({ status: 'done', ...(await api('/api/testplan', { issueKey: key, settings })) }); }
    catch (err) { setState({ status: 'error', error: err.message }); }
  }

  return (
    <>
      <section className="box output">
        <h3>Test Plan</h3>
        {state.status === 'empty' && <p className="muted">Enter a Jira issue ID below to generate a test plan.</p>}
        {busy && <p className="muted">Fetching Jira issue and generating test plan…</p>}
        {state.status === 'error' && <p className="error">{state.error}</p>}
        {state.status === 'done' && (
          <>
            <p className="source">
              Source: <a href={state.issue.url} target="_blank" rel="noreferrer">{state.issue.key}</a> — {state.issue.summary}
              {' '}· via {state.provider}
              <span className="actions">
                <button className="small" onClick={() => navigator.clipboard.writeText(state.plan)}>Copy</button>
                <button className="small" onClick={() => download(state.issue.key, state.plan)}>Download .md</button>
              </span>
            </p>
            <article className="doc"><ReactMarkdown remarkPlugins={[remarkGfm]}>{state.plan}</ReactMarkdown></article>
          </>
        )}
      </section>
      <form className="box prompt" onSubmit={submit}>
        <h3>Prompt (Jira Ticket)</h3>
        <div className="row">
          <input value={key} onChange={(e) => setKey(e.target.value)} placeholder="e.g. QA-123" disabled={busy} />
          <button disabled={busy || !key.trim()}>{busy ? 'Generating…' : 'Generate'}</button>
        </div>
      </form>
    </>
  );
}

function Field({ label, ...props }) {
  return <label>{label}<input {...props} /></label>;
}

function Status({ m }) {
  return m ? <p className={m.ok ? 'ok' : 'error'}>{m.ok || m.err}</p> : null;
}

const ENV_MAP = {
  JIRA_URL: 'jiraUrl', JIRA_EMAIL: 'jiraEmail', JIRA_API_TOKEN: 'jiraToken',
  GROQ_API_KEY: 'groqKey', GROQ_MODEL: 'groqModel', OLLAMA_URL: 'ollamaUrl', OLLAMA_MODEL: 'ollamaModel',
};

// Parses KEY=VALUE lines from a .env file. Runs only in the browser; nothing is uploaded or saved.
function parseEnv(text) {
  const out = {};
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*(?:export\s+)?([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && ENV_MAP[m[1]]) out[ENV_MAP[m[1]]] = m[2].replace(/^([\x27"])(.*)\1$/, "$2");
  }
  return out;
}

function SettingsPage({ s, setS }) {
  const [msg, setMsg] = useState({});
  const [busy, setBusy] = useState('');
  const [envText, setEnvText] = useState('');
  if (!s) return <p className="muted">Loading…</p>;
  const bind = (k, type = 'text') => ({ type, value: s[k], onChange: (e) => setS({ ...s, [k]: e.target.value }) });

  function loadEnv(text) {
    const vals = parseEnv(text);
    const n = Object.keys(vals).length;
    if (!n) return setMsg((m) => ({ ...m, env: { err: 'No recognised keys found (e.g. JIRA_URL, JIRA_EMAIL, JIRA_API_TOKEN, GROQ_API_KEY).' } }));
    setS((cur) => ({ ...cur, ...vals, ...(vals.groqKey ? { provider: 'groq' } : {}) }));
    setEnvText('');
    setMsg((m) => ({ ...m, env: { ok: `Loaded ${n} setting(s): ${Object.keys(vals).join(', ')}.` } }));
  }

  async function test(which) {
    setBusy(which);
    setMsg((m) => ({ ...m, [which]: null }));
    try {
      const r = await api(`/api/test/${which}`, { settings: s });
      setMsg((m) => ({ ...m, [which]: { ok: r.message } }));
    } catch (e) { setMsg((m) => ({ ...m, [which]: { err: e.message } })); }
    setBusy('');
  }
  const secretHint = (flag) => (flag ? 'Set on server (leave blank to use it)' : 'Not set');

  return (
    <>
      <section className="box">
        <h3>Load from .env file</h3>
        <p className="muted small-text">Settings stay in this browser tab only. They are not saved anywhere and are cleared when you refresh.</p>
        <input type="file" accept=".env,.txt,text/plain" onChange={(e) => e.target.files[0]?.text().then(loadEnv)} />
        <textarea rows={4} value={envText} onChange={(e) => setEnvText(e.target.value)}
          placeholder={'Or paste .env contents here, e.g.\nJIRA_URL=https://your-site.atlassian.net\nJIRA_EMAIL=you@example.com\nJIRA_API_TOKEN=...\nGROQ_API_KEY=...'} />
        <button disabled={!envText.trim()} onClick={() => loadEnv(envText)}>Load</button>
        <Status m={msg.env} />
      </section>
      <section className="box">
        <h3>Jira Connection</h3>
        <Field label="URL" {...bind('jiraUrl')} placeholder="https://your-site.atlassian.net" />
        <Field label="Email" {...bind('jiraEmail')} />
        <Field label="API Token" {...bind('jiraToken', 'password')} placeholder={secretHint(s.jiraTokenSet)} />
        <button disabled={!!busy} onClick={() => test('jira')}>{busy === 'jira' ? 'Testing…' : 'Test Connection'}</button>
        <Status m={msg.jira} />
      </section>
      <section className="box">
        <h3>LLM Configuration</h3>
        <div className="radio">
          <label><input type="radio" checked={s.provider === 'ollama'} onChange={() => setS({ ...s, provider: 'ollama' })} /> Ollama (local)</label>
          <label><input type="radio" checked={s.provider === 'groq'} onChange={() => setS({ ...s, provider: 'groq' })} /> Groq.com</label>
        </div>
        {s.provider === 'ollama' ? (
          <>
            <Field label="Ollama URL" {...bind('ollamaUrl')} />
            <Field label="Model" {...bind('ollamaModel')} />
          </>
        ) : (
          <>
            <Field label="Groq API Key" {...bind('groqKey', 'password')} placeholder={secretHint(s.groqKeySet)} />
            <Field label="Model" {...bind('groqModel')} />
          </>
        )}
        <button disabled={!!busy} onClick={() => test('llm')}>
          {busy === 'llm' ? 'Testing…' : s.provider === 'ollama' ? 'Test Local LLM' : 'Test Groq.com'}
        </button>
        <Status m={msg.llm} />
      </section>
    </>
  );
}

function App() {
  const [page, setPage] = useState('main');
  const [settings, setSettings] = useState(null);
  useEffect(() => {
    api('/api/settings').then(setSettings).catch(() => setSettings({
      jiraUrl: '', jiraEmail: '', jiraToken: '', provider: 'groq', groqKey: '',
      groqModel: 'openai/gpt-oss-120b', ollamaUrl: 'http://localhost:11434', ollamaModel: 'llama3.1',
    }));
  }, []);
  return (
    <div className="app">
      <nav>
        <strong>Test Plan Generator</strong>
        <button className={page === 'main' ? 'active' : ''} onClick={() => setPage('main')}>Main</button>
        <button className={page === 'settings' ? 'active' : ''} onClick={() => setPage('settings')}>Settings</button>
      </nav>
      <div style={{ display: page === 'main' ? 'block' : 'none' }}><MainPage settings={settings} /></div>
      {page === 'settings' && <SettingsPage s={settings} setS={setSettings} />}
    </div>
  );
}

createRoot(document.getElementById('root')).render(<App />);
