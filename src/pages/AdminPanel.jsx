import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  getSchools, createSchool, updateSchool, deleteSchool,
  getClassesBySchool, createClass, updateClass, deleteClass
} from '../firebase/db.js';

const ADMIN_SESSION_KEY = 'adminAuthed';

export default function AdminPanel() {
  const nav = useNavigate();
  const [authed, setAuthed] = useState(() => sessionStorage.getItem(ADMIN_SESSION_KEY) === 'true');
  const [pin, setPin] = useState('');
  const [pinError, setPinError] = useState('');
  const [checking, setChecking] = useState(false);
  const [schools, setSchools] = useState([]);
  const [activeSchoolId, setActiveSchoolId] = useState(null);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    if (authed) refreshSchools();
  }, [authed]);

  async function refreshSchools() {
    setSchools(await getSchools());
  }

  function notify(m) { setMsg(m); setTimeout(() => setMsg(''), 3000); }

  async function tryLogin() {
    if (!pin.trim()) return;
    setChecking(true);
    setPinError('');
    try {
      const res = await fetch('/api/admin-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin })
      });
      const data = await res.json();
      if (data.ok) {
        sessionStorage.setItem(ADMIN_SESSION_KEY, 'true');
        setAuthed(true);
      } else {
        setPinError(data.error || 'Wrong PIN.');
      }
    } catch (e) {
      setPinError('Could not reach server. Try again.');
    }
    setChecking(false);
  }

  if (!authed) {
    return (
      <div style={{ minHeight:'100vh', display:'flex', alignItems:'center', justifyContent:'center', padding:'24px' }}>
        <div className="card animate-scale" style={{ width:'100%', maxWidth:'360px' }}>
          <div style={{ textAlign:'center', marginBottom:'24px' }}>
            <div style={{ fontFamily:'var(--font-display)', fontSize:'32px', color:'var(--accent)' }}>ADMIN ACCESS</div>
            <p style={{ color:'var(--text2)', marginTop:'4px', fontSize:'14px' }}>Site administrator only</p>
          </div>
          <label className="label">Admin PIN</label>
          <input className="input" type="password" value={pin} onChange={e => setPin(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && tryLogin()}
            placeholder="••••" autoFocus />
          {pinError && <div className="notice notice-danger">{pinError}</div>}
          <button className="btn btn-primary" style={{ width:'100%', marginTop:'16px' }} onClick={tryLogin} disabled={checking || !pin.trim()}>
            {checking ? 'Checking...' : 'Enter'}
          </button>
          <button className="btn btn-secondary" style={{ width:'100%', marginTop:'8px' }} onClick={() => nav('/teacher')}>← Back</button>
        </div>
      </div>
    );
  }

  const activeSchool = schools.find(s => s.id === activeSchoolId);

  return (
    <div className="page animate-in">
      <div className="nav">
        <div className="nav-logo">MATHLEAGUE <span style={{ fontSize:'16px', color:'var(--text2)' }}>ADMIN</span></div>
        <div style={{ display:'flex', gap:'8px', alignItems:'center' }}>
          {msg && <span className="tag tag-green">{msg}</span>}
          {activeSchool && (
            <button className="btn btn-secondary btn-sm" onClick={() => setActiveSchoolId(null)}>← All Schools</button>
          )}
          <button className="btn btn-secondary btn-sm" onClick={() => nav('/')}>Home</button>
          <button className="btn btn-secondary btn-sm" onClick={() => {
            sessionStorage.removeItem(ADMIN_SESSION_KEY);
            setAuthed(false);
          }}>Log Out</button>
        </div>
      </div>

      {!activeSchool && (
        <SchoolsDashboard
          schools={schools}
          onRefresh={refreshSchools}
          onOpenSchool={id => setActiveSchoolId(id)}
          notify={notify}
        />
      )}

      {activeSchool && (
        <SchoolDetail
          school={activeSchool}
          onRefresh={refreshSchools}
          notify={notify}
        />
      )}
    </div>
  );
}

// ─── Schools Dashboard ───────────────────────────────────────
function SchoolsDashboard({ schools, onRefresh, onOpenSchool, notify }) {
  const [form, setForm] = useState({ name: '', code: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function handleCreate() {
    if (!form.name.trim() || !form.code.trim()) return;
    const id = form.code.toUpperCase().replace(/\s/g, '');
    if (schools.some(s => s.id === id)) {
      setError('A school with that code already exists.');
      return;
    }
    setSaving(true);
    setError('');
    await createSchool({
      id,
      name: form.name.trim(),
      code: id,
      disabled: false,
      createdAt: new Date().toISOString()
    });
    await onRefresh();
    setForm({ name: '', code: '' });
    setSaving(false);
    notify('School created!');
  }

  async function toggleDisabled(school) {
    await updateSchool(school.id, { disabled: !school.disabled });
    await onRefresh();
    notify(school.disabled ? 'School enabled' : 'School disabled');
  }

  async function handleDelete(school) {
    const ok = window.confirm(
      `Delete "${school.name}" completely? This permanently removes every class, student, session and leaderboard record for this school. This cannot be undone.`
    );
    if (!ok) return;
    await deleteSchool(school.id);
    await onRefresh();
    notify('School deleted');
  }

  return (
    <div style={{ display:'grid', gridTemplateColumns:'1fr 1.4fr', gap:'24px' }}>
      <div className="card">
        <div style={{ fontWeight:700, fontSize:'18px', marginBottom:'20px' }}>🏫 Onboard New School</div>
        <div style={{ marginBottom:'12px' }}>
          <label className="label">School Name</label>
          <input className="input" value={form.name} onChange={e => setForm(p => ({...p, name:e.target.value}))}
            placeholder="e.g. Riverside Elementary" />
        </div>
        <div style={{ marginBottom:'20px' }}>
          <label className="label">School Code (students &amp; teachers use this to log in)</label>
          <input className="input" value={form.code} onChange={e => setForm(p => ({...p, code:e.target.value.toUpperCase()}))}
            placeholder="e.g. RVS" style={{ fontFamily:'var(--font-mono)', letterSpacing:'0.1em' }} />
          <p style={{ color:'var(--text2)', fontSize:'12px', marginTop:'4px' }}>Keep it short and unique. No spaces.</p>
        </div>
        {error && <div className="notice notice-danger">{error}</div>}
        <button className="btn btn-primary" style={{ width:'100%' }}
          disabled={saving || !form.name.trim() || !form.code.trim()} onClick={handleCreate}>
          {saving ? 'Creating...' : 'Create School'}
        </button>
      </div>

      <div className="card">
        <div style={{ fontWeight:700, fontSize:'18px', marginBottom:'20px' }}>📋 All Schools ({schools.length})</div>
        {schools.length === 0 && <p style={{ color:'var(--text2)' }}>No schools yet. Onboard one to get started.</p>}
        {schools.map(school => (
          <div key={school.id} style={{ display:'flex', alignItems:'center', justifyContent:'space-between', padding:'12px 0', borderBottom:'1px solid var(--border)', gap:'12px' }}>
            <div>
              <div style={{ fontWeight:700 }}>{school.name}</div>
              <div style={{ display:'flex', gap:'8px', marginTop:'4px', flexWrap:'wrap' }}>
                <span className="tag tag-gold" style={{ fontFamily:'var(--font-mono)' }}>{school.code}</span>
                {school.disabled
                  ? <span className="tag tag-red">Disabled</span>
                  : <span className="tag tag-green">Active</span>}
              </div>
            </div>
            <div style={{ display:'flex', gap:'8px', flexShrink:0 }}>
              <button className="btn btn-secondary btn-sm" onClick={() => onOpenSchool(school.id)}>Manage →</button>
              <button className="btn btn-secondary btn-sm" onClick={() => toggleDisabled(school)}>
                {school.disabled ? 'Enable' : 'Disable'}
              </button>
              <button className="btn btn-secondary btn-sm" style={{ color:'var(--danger)' }} onClick={() => handleDelete(school)}>
                Delete
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Single School Detail (classes / logins) ────────────────
function SchoolDetail({ school, onRefresh, notify }) {
  const nav = useNavigate();
  const [classes, setClasses] = useState([]);
  const [form, setForm] = useState({ name: '', code: '', teacherPin: '' });
  const [saving, setSaving] = useState(false);
  const [editingPinFor, setEditingPinFor] = useState(null);
  const [newPin, setNewPin] = useState('');

  useEffect(() => { refreshClasses(); }, [school.id]);

  async function refreshClasses() {
    const list = await getClassesBySchool(school.id);
    setClasses(list);
  }

  async function handleCreate() {
    if (!form.name.trim() || !form.code.trim() || !form.teacherPin.trim()) return;
    const classCode = form.code.toUpperCase().replace(/\s/g, '');
    const id = `${school.id}_${classCode}`;
    if (classes.some(c => c.id === id)) {
      notify('That class code already exists for this school.');
      return;
    }
    setSaving(true);
    await createClass({
      id,
      schoolId: school.id,
      schoolName: school.name,
      name: form.name.trim(),
      code: classCode,
      teacherPin: form.teacherPin,
      createdAt: new Date().toISOString()
    });
    await refreshClasses();
    setForm({ name: '', code: '', teacherPin: '' });
    setSaving(false);
    notify('Class created!');
  }

  async function handleDeleteClass(cls) {
    const ok = window.confirm(`Delete class "${cls.name}"? This permanently removes its students, sessions and leaderboard data.`);
    if (!ok) return;
    await deleteClass(cls.id);
    await refreshClasses();
    notify('Class deleted');
  }

  async function savePin(cls) {
    if (!newPin.trim()) return;
    await updateClass(cls.id, { teacherPin: newPin.trim() });
    setEditingPinFor(null);
    setNewPin('');
    await refreshClasses();
    notify('Teacher PIN updated');
  }

  function openAsTeacher(cls) {
    sessionStorage.setItem('teacherClassId', cls.id);
    sessionStorage.setItem('teacherClassName', cls.name);
    nav(`/teacher/${cls.id}`);
  }

  return (
    <div>
      <div className="card" style={{ marginBottom:'24px', display:'flex', alignItems:'center', justifyContent:'space-between', flexWrap:'wrap', gap:'12px' }}>
        <div>
          <div style={{ fontWeight:700, fontSize:'20px' }}>{school.name}</div>
          <div style={{ display:'flex', gap:'8px', marginTop:'6px' }}>
            <span className="tag tag-gold" style={{ fontFamily:'var(--font-mono)' }}>{school.code}</span>
            {school.disabled
              ? <span className="tag tag-red">Disabled — logins are blocked</span>
              : <span className="tag tag-green">Active</span>}
          </div>
        </div>
      </div>

      <div style={{ display:'grid', gridTemplateColumns:'1fr 1.4fr', gap:'24px' }}>
        <div className="card">
          <div style={{ fontWeight:700, fontSize:'18px', marginBottom:'20px' }}>➕ Create New Class</div>
          <div style={{ marginBottom:'12px' }}>
            <label className="label">Class Name</label>
            <input className="input" value={form.name} onChange={e => setForm(p => ({...p, name:e.target.value}))}
              placeholder="e.g. Year 5A" />
          </div>
          <div style={{ marginBottom:'12px' }}>
            <label className="label">Class Code (students use this, along with the school code, to join)</label>
            <input className="input" value={form.code} onChange={e => setForm(p => ({...p, code:e.target.value.toUpperCase()}))}
              placeholder="e.g. 5A" style={{ fontFamily:'var(--font-mono)', letterSpacing:'0.1em' }} />
            <p style={{ color:'var(--text2)', fontSize:'12px', marginTop:'4px' }}>Only needs to be unique within this school.</p>
          </div>
          <div style={{ marginBottom:'20px' }}>
            <label className="label">Teacher PIN</label>
            <input className="input" value={form.teacherPin}
              onChange={e => setForm(p => ({...p, teacherPin:e.target.value}))} placeholder="Set a PIN for this class teacher" />
          </div>
          <button className="btn btn-primary" style={{ width:'100%' }}
            disabled={saving || !form.name.trim() || !form.code.trim() || !form.teacherPin.trim()} onClick={handleCreate}>
            {saving ? 'Creating...' : 'Create Class'}
          </button>
        </div>

        <div className="card">
          <div style={{ fontWeight:700, fontSize:'18px', marginBottom:'20px' }}>📚 Classes at {school.name} ({classes.length})</div>
          {classes.length === 0 && <p style={{ color:'var(--text2)' }}>No classes yet. Create one.</p>}
          {classes.map(cls => (
            <div key={cls.id} style={{ padding:'12px 0', borderBottom:'1px solid var(--border)' }}>
              <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', gap:'12px' }}>
                <div>
                  <div style={{ fontWeight:700 }}>{cls.name}</div>
                  <div style={{ display:'flex', gap:'8px', marginTop:'4px', flexWrap:'wrap' }}>
                    <span className="tag tag-gold" style={{ fontFamily:'var(--font-mono)' }}>{cls.code}</span>
                    <span className="tag tag-orange">PIN: {cls.teacherPin}</span>
                  </div>
                </div>
                <div style={{ display:'flex', gap:'8px', flexShrink:0 }}>
                  <button className="btn btn-secondary btn-sm" onClick={() => openAsTeacher(cls)}>Open →</button>
                  <button className="btn btn-secondary btn-sm" onClick={() => { setEditingPinFor(cls.id); setNewPin(''); }}>
                    Reset PIN
                  </button>
                  <button className="btn btn-secondary btn-sm" style={{ color:'var(--danger)' }} onClick={() => handleDeleteClass(cls)}>
                    Delete
                  </button>
                </div>
              </div>
              {editingPinFor === cls.id && (
                <div style={{ display:'flex', gap:'8px', marginTop:'10px' }}>
                  <input className="input" value={newPin} onChange={e => setNewPin(e.target.value)}
                    placeholder="New teacher PIN" onKeyDown={e => e.key === 'Enter' && savePin(cls)} autoFocus />
                  <button className="btn btn-primary btn-sm" onClick={() => savePin(cls)} disabled={!newPin.trim()}>Save</button>
                  <button className="btn btn-secondary btn-sm" onClick={() => setEditingPinFor(null)}>Cancel</button>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="notice notice-warn" style={{ marginTop:'24px' }}>
        ⚠️ This page shows school and class PINs. Only site admins should have access to /admin.
      </div>
    </div>
  );
}
