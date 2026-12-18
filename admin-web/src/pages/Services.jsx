import { useCallback, useEffect, useMemo, useState } from 'react';
import { Languages, ListPlus, Pencil, Plus, Power, RefreshCw, Star, Trash2 } from 'lucide-react';
import { api } from '../api.js';
import { useToast } from '../components/Toast.jsx';
import { ConfirmDialog, EmptyState, ErrorBox, Loading, Modal, Pagination, SearchInput } from '../components/ui.jsx';
import { LANGUAGES, inr } from '../lib/format.js';
import { usePagination } from '../lib/usePagination.js';

const blankVoice = () => Object.fromEntries(LANGUAGES.map((l) => [l.code, '']));

const emptyForm = (groupId = '') => ({
  name: '',
  groupId,
  price: '',
  duration: '60 min',
  rating: '4.8',
  description: '',
  active: true,
  voice: blankVoice(),
});

export default function Services() {
  const { push } = useToast();
  const [services, setServices] = useState([]);
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [categorySlug, setCategorySlug] = useState('');
  const [groupFilter, setGroupFilter] = useState('');
  const [activeFilter, setActiveFilter] = useState('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm());
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(null);
  const [busyId, setBusyId] = useState('');
  const [deleteBusy, setDeleteBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [svc, grp] = await Promise.all([api('/admin/services'), api('/admin/groups')]);
      setServices(svc);
      setGroups(grp);
    } catch (err) {
      setError(err.message || 'Unable to load services.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const categories = useMemo(() => {
    const map = new Map();
    for (const g of groups) {
      if (!map.has(g.category_id)) map.set(g.category_id, { id: g.category_id, slug: g.category_slug, label: g.category_label, name: g.category_name });
    }
    return [...map.values()];
  }, [groups]);

  const visibleGroups = useMemo(() => groups.filter((g) => !categorySlug || g.category_slug === categorySlug), [groups, categorySlug]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return services.filter((s) => {
      if (categorySlug && s.categorySlug !== categorySlug) return false;
      if (groupFilter && s.groupId !== groupFilter) return false;
      if (activeFilter === 'visible' && !s.active) return false;
      if (activeFilter === 'hidden' && s.active) return false;
      if (!q) return true;
      return [s.name, s.description, s.groupName, s.categoryLabel].filter(Boolean).some((v) => String(v).toLowerCase().includes(q));
    });
  }, [services, search, categorySlug, groupFilter, activeFilter]);

  // Keep the catalogue order (category → group → service) before paginating,
  // so newly added services never jump pages out of order.
  const ordered = useMemo(() => {
    const byGroup = new Map();
    for (const s of filtered) {
      if (!byGroup.has(s.groupId)) byGroup.set(s.groupId, []);
      byGroup.get(s.groupId).push(s);
    }
    const list = [];
    for (const g of groups) {
      if (groupFilter && g.id !== groupFilter) continue;
      if (categorySlug && g.category_slug !== categorySlug) continue;
      const items = byGroup.get(g.id);
      if (!items) continue;
      list.push(...items);
      byGroup.delete(g.id);
    }
    for (const items of byGroup.values()) list.push(...items);
    return list;
  }, [filtered, groups, categorySlug, groupFilter]);

  const pg = usePagination(ordered, {
    pageSize: 8,
    resetKey: `${search.trim()}|${categorySlug}|${groupFilter}|${activeFilter}`,
  });

  const openCreate = () => {
    setEditing(null);
    const defaultGroup = groupFilter || visibleGroups[0]?.id || groups[0]?.id || '';
    setForm(emptyForm(defaultGroup));
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (svc) => {
    setEditing(svc);
    setForm({
      name: svc.name,
      groupId: svc.groupId,
      price: String(svc.price),
      duration: svc.duration,
      rating: String(svc.rating),
      description: svc.description || '',
      active: svc.active,
      voice: { ...blankVoice(), ...(svc.voice || {}) },
    });
    setFormError('');
    setModalOpen(true);
  };

  const save = async () => {
    if (saving) return;
    const name = form.name.trim();
    const price = Number(form.price);
    if (name.length < 2) {
      setFormError('Enter a service name (at least 2 characters).');
      return;
    }
    if (!Number.isFinite(price) || price < 0 || form.price === '') {
      setFormError('Enter a valid price (0 or more).');
      return;
    }
    if (!form.groupId) {
      setFormError('Choose a service group.');
      return;
    }
    setSaving(true);
    setFormError('');
    const voice = {};
    for (const l of LANGUAGES) {
      const text = (form.voice[l.code] || '').trim();
      if (text) voice[l.code] = text;
    }
    const payload = {
      name,
      groupId: form.groupId,
      price,
      duration: form.duration.trim() || '60 min',
      rating: Number(form.rating) || 4.8,
      description: form.description.trim(),
      active: form.active,
      voice,
    };
    try {
      if (editing) {
        const updated = await api(`/admin/services/${editing.id}`, { method: 'PATCH', body: payload });
        setServices((list) => list.map((s) => (s.id === updated.id ? updated : s)));
        push(`${updated.name} updated`);
      } else {
        const created = await api('/admin/services', { method: 'POST', body: payload });
        setServices((list) => [created, ...list]);
        push(`${created.name} added to the catalogue`);
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(err.message || 'Unable to save the service.');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (svc) => {
    setBusyId(svc.id);
    try {
      const updated = await api(`/admin/services/${svc.id}`, { method: 'PATCH', body: { active: !svc.active } });
      setServices((list) => list.map((s) => (s.id === updated.id ? updated : s)));
      push(`${updated.name} is now ${updated.active ? 'visible' : 'hidden'} in the app`);
    } catch (err) {
      push(err.message || 'Unable to update service.', 'error');
    } finally {
      setBusyId('');
    }
  };

  const confirmDelete = async () => {
    if (!deleting || deleteBusy) return;
    setDeleteBusy(true);
    try {
      await api(`/admin/services/${deleting.id}`, { method: 'DELETE' });
      setServices((list) => list.filter((s) => s.id !== deleting.id));
      push(`${deleting.name} deleted`);
      setDeleting(null);
    } catch (err) {
      push(err.message || 'Unable to delete service.', 'error');
      setDeleting(null);
    } finally {
      setDeleteBusy(false);
    }
  };

  if (loading && services.length === 0) return <Loading label="Loading services…" />;
  if (error && services.length === 0) return <ErrorBox message={error} onRetry={load} />;

  return (
    <div className="page-stack">
      {error && <ErrorBox message={error} onRetry={load} />}

      <div className="card">
        <div className="card-head">
          <div className="grow">
            <div className="card-title">Services</div>
            <div className="card-sub">
              {services.length} services · {services.filter((s) => s.active).length} visible · each service carries voice narration in 6 languages
            </div>
          </div>
          <button type="button" className="btn btn-sm btn-outline" onClick={load} disabled={loading}>
            {loading ? <span className="spinner sm" /> : <RefreshCw size={14} />} Refresh
          </button>
          <button type="button" className="btn btn-sm btn-primary" onClick={openCreate}>
            <Plus size={15} /> Add service
          </button>
        </div>
        <div className="card-body" style={{ paddingBottom: 8 }}>
          <div className="toolbar">
            <SearchInput value={search} onChange={setSearch} placeholder="Search services…" />
            <div className="seg">
              <button type="button" className={categorySlug === '' ? 'active' : ''} onClick={() => { setCategorySlug(''); setGroupFilter(''); }}>
                All categories
              </button>
              {categories.map((c) => (
                <button type="button" key={c.id} className={categorySlug === c.slug ? 'active' : ''} onClick={() => { setCategorySlug(c.slug); setGroupFilter(''); }}>
                  {c.label}
                </button>
              ))}
            </div>
            <select className="select" value={groupFilter} onChange={(e) => setGroupFilter(e.target.value)} aria-label="Filter by group">
              <option value="">All groups</option>
              {visibleGroups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
            <select className="select" value={activeFilter} onChange={(e) => setActiveFilter(e.target.value)} aria-label="Filter by visibility">
              <option value="all">All visibility</option>
              <option value="visible">Visible in app</option>
              <option value="hidden">Hidden from app</option>
            </select>
            <span className="spacer" />
            <span className="muted small">
              Showing {filtered.length} of {services.length}
            </span>
          </div>
        </div>

        {ordered.length === 0 ? (
          <EmptyState
            icon={<ListPlus size={22} />}
            title="No services match"
            text="Clear the filters or add a new service to the catalogue."
            action={
              <div className="row">
                <button type="button" className="btn btn-sm btn-outline" onClick={() => { setSearch(''); setCategorySlug(''); setGroupFilter(''); setActiveFilter('all'); }}>
                  Clear filters
                </button>
                <button type="button" className="btn btn-sm btn-primary" onClick={openCreate}>
                  <Plus size={15} /> Add service
                </button>
              </div>
            }
          />
        ) : (
          <div className="table-wrap">
            <table className="data" style={{ minWidth: 1080 }}>
              <thead>
                <tr>
                  <th>Service</th>
                  <th>Group</th>
                  <th>Category</th>
                  <th className="right">Price</th>
                  <th>Duration</th>
                  <th>Rating</th>
                  <th>Voice</th>
                  <th>Visibility</th>
                  <th className="right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pg.pageItems.map((s) => {
                  const voiceCount = Object.values(s.voice || {}).filter((t) => typeof t === 'string' && t.trim()).length;
                  return (
                    <tr key={s.id}>
                      <td style={{ maxWidth: 300 }}>
                        <span className="cell-title">{s.name}</span>
                        <span className="sub">{s.description}</span>
                      </td>
                      <td>{s.groupName || '—'}</td>
                      <td>
                        {s.categoryLabel ? <span className="badge gray">{s.categoryLabel}</span> : '—'}
                      </td>
                      <td className="right strong">{inr(s.price)}</td>
                      <td className="nowrap">{s.duration}</td>
                      <td>
                        <span className="badge amber">
                          <Star size={11} /> {s.rating}
                        </span>
                      </td>
                      <td>
                        <span className="row" style={{ gap: 4 }}>
                          <Languages size={13} /> {voiceCount} languages
                        </span>
                      </td>
                      <td>
                        {s.active ? <span className="badge green">Visible</span> : <span className="badge gray">Hidden</span>}
                      </td>
                      <td className="right">
                        <div className="table-actions">
                          <button type="button" className="icon-btn sm" title={s.active ? 'Hide from app' : 'Show in app'} aria-label={s.active ? `Hide ${s.name} from app` : `Show ${s.name} in app`} onClick={() => toggleActive(s)} disabled={busyId === s.id}>
                            {busyId === s.id ? <span className="spinner sm" /> : <Power size={14} />}
                          </button>
                          <button type="button" className="icon-btn sm" title="Edit service" aria-label={`Edit service ${s.name}`} onClick={() => openEdit(s)}>
                            <Pencil size={14} />
                          </button>
                          <button type="button" className="icon-btn sm danger" title="Delete service" aria-label={`Delete service ${s.name}`} onClick={() => setDeleting(s)}>
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <Pagination
          page={pg.page}
          pageCount={pg.pageCount}
          total={pg.total}
          start={pg.start}
          end={pg.end}
          pageSize={pg.pageSize}
          pageSizeOptions={[8, 15, 25, 50]}
          onPageChange={pg.setPage}
          onPageSizeChange={pg.setPageSize}
          label="services"
        />
      </div>

      <Modal
        open={modalOpen}
        onClose={saving ? undefined : () => setModalOpen(false)}
        title={editing ? `Edit ${editing.name}` : 'Add a new service'}
        subtitle={editing ? 'Changes appear in the customer app immediately.' : 'The service will be available in the app right after saving.'}
        wide
        footer={
          <>
            <button type="button" className="btn btn-outline" onClick={() => setModalOpen(false)} disabled={saving}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary" onClick={save} disabled={saving}>
              {saving && <span className="spinner sm" />} {editing ? 'Save changes' : 'Create service'}
            </button>
          </>
        }
      >
        {formError && (
          <div className="login-error" role="alert">
            {formError}
          </div>
        )}
        <div className="form-grid cols-3">
          <div className="field span-2">
            <label htmlFor="svc-name">Service name</label>
            <input id="svc-name" className="input" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="e.g. Elderly Care Attendant (8 hrs)" maxLength={80} />
          </div>
          <div className="field">
            <label htmlFor="svc-group">Service group</label>
            <select id="svc-group" className="select" value={form.groupId} onChange={(e) => setForm((f) => ({ ...f, groupId: e.target.value }))}>
              <option value="">Choose group…</option>
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.category_label} — {g.name}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="svc-price">Price (₹)</label>
            <input id="svc-price" className="input" type="number" min="0" step="1" value={form.price} onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))} placeholder="499" />
          </div>
          <div className="field">
            <label htmlFor="svc-duration">Duration</label>
            <input id="svc-duration" className="input" value={form.duration} onChange={(e) => setForm((f) => ({ ...f, duration: e.target.value }))} placeholder="45 min / 2 hrs" maxLength={20} />
          </div>
          <div className="field">
            <label htmlFor="svc-rating">Rating (1 – 5)</label>
            <input id="svc-rating" className="input" type="number" min="1" max="5" step="0.1" value={form.rating} onChange={(e) => setForm((f) => ({ ...f, rating: e.target.value }))} />
          </div>
          <div className="field span-3">
            <label htmlFor="svc-desc">Description</label>
            <textarea id="svc-desc" className="textarea" value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} placeholder="What the customer gets, in one or two clear sentences." maxLength={400} />
          </div>
          <div className="span-3">
            <label className="checkbox-row">
              <input type="checkbox" checked={form.active} onChange={(e) => setForm((f) => ({ ...f, active: e.target.checked }))} />
              Visible in the customer app
            </label>
          </div>
        </div>

        <div className="mt-16">
          <div className="row between wrap mb-8">
            <div>
              <div className="card-title" style={{ fontSize: 14.5 }}>
                <Languages size={15} style={{ verticalAlign: -2, marginRight: 6 }} />
                Voice narration
              </div>
              <div className="card-sub">
                {editing
                  ? 'Leave a language blank to keep its current narration. Clear a field and save to keep it unchanged.'
                  : 'Leave any language blank and the server fills it from a template automatically.'}
              </div>
            </div>
          </div>
          <div className="voice-langs">
            {LANGUAGES.map((l) => (
              <div className="voice-field" key={l.code}>
                <label htmlFor={`svc-voice-${l.code}`}>
                  {l.label} <span className="mono faint">{l.code}</span>
                </label>
                <textarea
                  id={`svc-voice-${l.code}`}
                  className="textarea"
                  value={form.voice[l.code] || ''}
                  onChange={(e) => setForm((f) => ({ ...f, voice: { ...f.voice, [l.code]: e.target.value } }))}
                  placeholder={l.code === 'en' ? 'Spoken description for customers…' : 'Optional translation — blank uses the auto template'}
                  maxLength={500}
                />
              </div>
            ))}
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => (deleteBusy ? null : setDeleting(null))}
        onConfirm={confirmDelete}
        busy={deleteBusy}
        title={`Delete ${deleting?.name || 'service'}?`}
        message="This removes the service and its voice narrations permanently. Services that already have bookings cannot be deleted — hide them instead."
        confirmLabel="Delete service"
      />
    </div>
  );
}
