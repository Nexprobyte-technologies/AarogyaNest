import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Info, MessageCircle, RefreshCw, RotateCcw, Save, Send } from 'lucide-react';
import { api } from '../api.js';
import { useToast } from '../components/Toast.jsx';
import { EmptyState, ErrorBox, Loading } from '../components/ui.jsx';
import { fmtDateTime } from '../lib/format.js';

const TEMPLATE_META = {
  booking: {
    icon: '📅',
    blurb: 'Sent to the customer as soon as a booking is confirmed and paid.',
    tokens: ['name', 'service', 'code', 'date', 'time', 'amount'],
  },
  assign: {
    icon: '🧑‍⚕️',
    blurb: 'Sent when a vendor or admin assigns a staff member to the booking.',
    tokens: ['name', 'staff', 'service', 'code', 'date', 'time'],
  },
  reminder: {
    icon: '⏰',
    blurb: 'Sent before the scheduled visit so the customer keeps the area ready.',
    tokens: ['name', 'service', 'code', 'date', 'time'],
  },
  payment: {
    icon: '💳',
    blurb: 'Receipt message sent after a successful payment for a booking.',
    tokens: ['name', 'amount', 'code', 'service', 'method', 'paymentId'],
  },
};

const SAMPLE_VALUES = {
  name: 'Kavitha S',
  service: 'Injection at Home',
  code: 'AN-2847',
  date: '18 Dec 2026',
  time: '10:30 AM',
  amount: '499',
  staff: 'Divya S',
  method: 'UPI',
  paymentId: 'PAY-284712',
};

const renderPreview = (text) =>
  String(text || '').replace(/\{(\w+)\}/g, (match, key) => (key in SAMPLE_VALUES ? SAMPLE_VALUES[key] : match));

const tokensIn = (text) => {
  const found = new Set();
  const re = /\{(\w+)\}/g;
  let m = re.exec(String(text || ''));
  while (m) {
    found.add(m[1]);
    m = re.exec(String(text || ''));
  }
  return found;
};

export default function Whatsapp() {
  const { push } = useToast();
  const [templates, setTemplates] = useState([]);
  const [drafts, setDrafts] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [savingKey, setSavingKey] = useState('');
  const textareas = useRef({});

  const seedDrafts = (list) => {
    const next = {};
    for (const t of list) next[t.key] = { title: t.title || '', body: t.body || '' };
    setDrafts(next);
  };

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api('/admin/whatsapp-templates');
      const list = Array.isArray(data) ? data : [];
      setTemplates(list);
      seedDrafts(list);
    } catch (err) {
      setError(err.message || 'Unable to load WhatsApp templates.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const isDirty = useCallback(
    (tpl) => {
      const d = drafts[tpl.key];
      if (!d) return false;
      return d.body !== (tpl.body || '') || d.title !== (tpl.title || '');
    },
    [drafts],
  );

  const dirtyKeys = useMemo(() => templates.filter((t) => isDirty(t)).map((t) => t.key), [templates, isDirty]);

  const updateDraft = (key, patch) => {
    setDrafts((prev) => ({ ...prev, [key]: { ...(prev[key] || { title: '', body: '' }), ...patch } }));
  };

  const insertToken = (key, token) => {
    const el = textareas.current[key];
    const current = drafts[key]?.body || '';
    const snippet = `{${token}}`;
    if (!el) {
      updateDraft(key, { body: `${current}${snippet}` });
      return;
    }
    const start = el.selectionStart ?? current.length;
    const end = el.selectionEnd ?? current.length;
    const next = `${current.slice(0, start)}${snippet}${current.slice(end)}`;
    updateDraft(key, { body: next });
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + snippet.length;
      try {
        el.setSelectionRange(pos, pos);
      } catch {
        /* ignore */
      }
    });
  };

  const resetOne = (tpl) => {
    updateDraft(tpl.key, { title: tpl.title || '', body: tpl.body || '' });
  };

  const saveOne = async (tpl) => {
    const d = drafts[tpl.key];
    if (!d) return;
    const body = (d.body || '').trim();
    const title = (d.title || '').trim();
    if (body.length < 3) {
      push('Template message is too short.', 'error');
      return;
    }
    setSavingKey(tpl.key);
    try {
      const updated = await api(`/admin/whatsapp-templates/${tpl.key}`, {
        method: 'PUT',
        body: title ? { body, title } : { body },
      });
      setTemplates((list) => list.map((t) => (t.key === tpl.key ? { ...t, ...updated } : t)));
      setDrafts((prev) => ({ ...prev, [tpl.key]: { title: updated.title || '', body: updated.body || '' } }));
      push(`"${updated.title || tpl.key}" template saved.`);
    } catch (err) {
      push(err.message || 'Unable to save the template.', 'error');
    } finally {
      setSavingKey('');
    }
  };

  if (loading && templates.length === 0) return <Loading label="Loading WhatsApp templates…" />;
  if (error && templates.length === 0) return <ErrorBox message={error} onRetry={load} />;

  return (
    <div className="page-stack">
      {error && <ErrorBox message={error} onRetry={load} />}

      <div className="card">
        <div className="card-head">
          <div className="grow">
            <div className="card-title row" style={{ gap: 8 }}>
              <MessageCircle size={17} /> Message templates
            </div>
            <div className="card-sub">
              Editable WhatsApp notifications used for booking updates. Placeholders like <span className="tpl-token">{'{name}'}</span> are
              filled in automatically when a message is sent. Click a token chip to insert it at the cursor.
            </div>
          </div>
          <div className="row wrap" style={{ justifyContent: 'flex-end' }}>
            {dirtyKeys.length > 0 && (
              <span className="badge amber" dot>
                {dirtyKeys.length} unsaved change{dirtyKeys.length > 1 ? 's' : ''}
              </span>
            )}
            <button type="button" className="btn btn-sm btn-outline" onClick={load} disabled={loading}>
              {loading ? <span className="spinner sm" /> : <RefreshCw size={14} />} Refresh
            </button>
          </div>
        </div>
      </div>

      {templates.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<MessageCircle size={22} />}
            title="No templates yet"
            text="Run the database seed to create the default booking, assignment, reminder and payment templates."
          />
        </div>
      ) : (
        <div className="grid-2 even">
          {templates.map((tpl) => {
            const meta = TEMPLATE_META[tpl.key] || { icon: '💬', blurb: '', tokens: [] };
            const draft = drafts[tpl.key] || { title: tpl.title || '', body: tpl.body || '' };
            const dirty = isDirty(tpl);
            const saving = savingKey === tpl.key;
            const used = tokensIn(draft.body);
            const known = new Set(meta.tokens);
            const extraTokens = [...used].filter((t) => !known.has(t));
            const tokens = [...meta.tokens, ...extraTokens];
            const truncated = (draft.body || '').length > 0 && !(draft.body || '').trim().length;

            return (
              <div className="card tpl-card" key={tpl.key}>
                <div className="card-head">
                  <div className="grow">
                    <div className="card-title row" style={{ gap: 8 }}>
                      <span aria-hidden="true">{meta.icon}</span> {tpl.title || tpl.key}
                      {dirty && (
                        <span className="badge amber" dot>
                          Unsaved
                        </span>
                      )}
                    </div>
                    <div className="card-sub">{meta.blurb}</div>
                  </div>
                  <span className="tpl-token">{tpl.key}</span>
                </div>
                <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div className="field">
                    <label htmlFor={`wa-title-${tpl.key}`}>Template name</label>
                    <input
                      id={`wa-title-${tpl.key}`}
                      className="input"
                      value={draft.title}
                      onChange={(e) => updateDraft(tpl.key, { title: e.target.value })}
                      placeholder="Template name"
                    />
                  </div>

                  <div className="field">
                    <label htmlFor={`wa-body-${tpl.key}`}>Message</label>
                    <textarea
                      id={`wa-body-${tpl.key}`}
                      ref={(el) => {
                        textareas.current[tpl.key] = el;
                      }}
                      className="textarea"
                      value={draft.body}
                      onChange={(e) => updateDraft(tpl.key, { body: e.target.value })}
                      placeholder="Write the WhatsApp message…"
                      rows={5}
                    />
                    <span className="hint">
                      {draft.body.length} characters{truncated ? ' · message cannot be empty' : ''}
                    </span>
                  </div>

                  <div>
                    <div className="field-label" style={{ fontSize: 11.5, marginBottom: 2 }}>
                      Available tokens — click to insert
                    </div>
                    <div className="tpl-tokens" style={{ marginTop: 4 }}>
                      {tokens.map((token) => (
                        <button
                          type="button"
                          key={token}
                          className="tpl-token"
                          style={{ border: '1px solid var(--border)', cursor: 'pointer', color: known.has(token) ? 'var(--text)' : 'var(--danger)' }}
                          onClick={() => insertToken(tpl.key, token)}
                          title={known.has(token) ? `Insert {${token}}` : `Unknown placeholder {${token}}`}
                        >
                          {`{${token}}`}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div
                    style={{
                      border: '1px dashed var(--border-strong)',
                      borderRadius: 12,
                      padding: '11px 13px',
                      background: 'var(--surface-2)',
                    }}
                  >
                    <div className="row" style={{ gap: 6, fontSize: 11.5, fontWeight: 700, color: 'var(--muted)', marginBottom: 6 }}>
                      <Send size={12} /> PREVIEW WITH SAMPLE DATA
                    </div>
                    <div style={{ fontSize: 13.2, lineHeight: 1.55, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                      {renderPreview(draft.body).trim() || <span className="muted">Nothing to preview yet.</span>}
                    </div>
                  </div>

                  <div className="row between wrap" style={{ gap: 8 }}>
                    <span className="muted small row" style={{ gap: 5 }}>
                      {dirty ? (
                        <>
                          <Info size={13} /> Not saved yet
                        </>
                      ) : (
                        <>
                          <CheckCircle2 size={13} /> Last updated {tpl.updatedAt ? fmtDateTime(tpl.updatedAt) : '—'}
                        </>
                      )}
                    </span>
                    <div className="row" style={{ gap: 8 }}>
                      <button type="button" className="btn btn-sm btn-outline" onClick={() => resetOne(tpl)} disabled={!dirty || saving}>
                        <RotateCcw size={13} /> Reset
                      </button>
                      <button type="button" className="btn btn-sm btn-primary" onClick={() => saveOne(tpl)} disabled={!dirty || saving}>
                        {saving ? <span className="spinner sm" /> : <Save size={13} />} Save template
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
