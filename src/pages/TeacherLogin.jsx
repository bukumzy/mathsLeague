import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getSchoolByCode, getClassByCode } from '../firebase/db.js';

export default function TeacherLogin() {
  const nav = useNavigate();
  const [schoolCode, setSchoolCode] = useState('');
  const [code, setCode] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleLogin() {
    if (!schoolCode.trim() || !code.trim() || !pin.trim()) return;
    setLoading(true);
    setError('');
    const school = await getSchoolByCode(schoolCode.trim());
    if (!school) { setError('School not found.'); setLoading(false); return; }
    if (school.disabled) { setError('This school is currently disabled. Contact your admin.'); setLoading(false); return; }
    const cls = await getClassByCode(schoolCode.trim(), code.trim());
    if (!cls) { setError('Class not found.'); setLoading(false); return; }
    if (cls.teacherPin !== pin) { setError('Wrong PIN.'); setLoading(false); return; }
    sessionStorage.setItem('teacherClassId', cls.id);
    sessionStorage.setItem('teacherClassName', cls.name);
    nav(`/teacher/${cls.id}`);
  }

  return (
    <div style={{ minHeight:'100vh', display:'flex', alignItems:'center', justifyContent:'center', padding:'24px' }}>
      <div style={{ width:'100%', maxWidth:'400px' }}>
        <div style={{ textAlign:'center', marginBottom:'32px' }}>
          <div style={{ fontFamily:'var(--font-display)', fontSize:'40px', color:'var(--accent)' }}>TEACHER PORTAL</div>
          <p style={{ color:'var(--text2)', marginTop:'4px' }}>Enter your class code and PIN</p>
        </div>
        <div className="card animate-scale">
          <div style={{ marginBottom:'16px' }}>
            <label className="label">School Code</label>
            <input className="input" value={schoolCode} onChange={e => setSchoolCode(e.target.value.toUpperCase())}
              placeholder="e.g. RVS" autoFocus style={{ fontFamily:'var(--font-mono)', letterSpacing:'0.2em', fontSize:'18px', textAlign:'center' }} />
          </div>
          <div style={{ marginBottom:'16px' }}>
            <label className="label">Class Code</label>
            <input className="input" value={code} onChange={e => setCode(e.target.value.toUpperCase())}
              placeholder="e.g. 5A" style={{ fontFamily:'var(--font-mono)', letterSpacing:'0.2em', fontSize:'20px', textAlign:'center' }} />
          </div>
          <div style={{ marginBottom:'16px' }}>
            <label className="label">Teacher PIN</label>
            <input className="input" type="password" value={pin} onChange={e => setPin(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleLogin()} placeholder="••••" />
          </div>
          {error && <div className="notice notice-danger">{error}</div>}
          <button className="btn btn-primary" style={{ width:'100%', marginTop:'16px' }}
            onClick={handleLogin} disabled={loading || !schoolCode.trim() || !code.trim() || !pin.trim()}>
            {loading ? 'Checking...' : 'Enter →'}
          </button>
          <button className="btn btn-secondary" style={{ width:'100%', marginTop:'8px' }} onClick={() => nav('/')}>← Back</button>
        </div>
        <div style={{ textAlign:'center', marginTop:'16px' }}>
          <button className="btn btn-secondary btn-sm" onClick={() => nav('/admin')}>⚙️ Admin — Manage Schools</button>
        </div>
      </div>
    </div>
  );
}
