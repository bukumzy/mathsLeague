import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { getSchoolByCode, getClassByCode, getStudents, updateStudentNickname, updateStudentOnline } from '../firebase/db.js';

export default function StudentJoin() {
  const nav = useNavigate();
  const [step, setStep] = useState('code'); // code | name
  const [schoolCode, setSchoolCode] = useState('');
  const [code, setCode] = useState('');
  const [classData, setClassData] = useState(null);
  const [students, setStudents] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [nickname, setNickname] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [joining, setJoining] = useState(false);

  async function handleCodeSubmit() {
    if (!schoolCode.trim() || !code.trim()) return;
    setLoading(true);
    setError('');
    const school = await getSchoolByCode(schoolCode.trim());
    if (!school) {
      setError('School not found. Check your school code and try again.');
      setLoading(false);
      return;
    }
    if (school.disabled) {
      setError('This school is currently disabled. Contact your admin.');
      setLoading(false);
      return;
    }
    const cls = await getClassByCode(schoolCode.trim(), code.trim());
    if (!cls) {
      setError('Class not found. Check your class code and try again.');
      setLoading(false);
      return;
    }
    const list = await getStudents(cls.id);
    setClassData(cls);
    setStudents(list.sort((a, b) => a.name.localeCompare(b.name)));
    setStep('name');
    setLoading(false);
  }

  async function handleJoin() {
    if (!selectedId) return;
    setJoining(true);
    const nick = nickname.trim() || students.find(s => s.id === selectedId)?.name || '';
    await updateStudentNickname(classData.id, selectedId, nick);
    await updateStudentOnline(classData.id, selectedId, true);
    sessionStorage.setItem('studentId', selectedId);
    sessionStorage.setItem('studentNick', nick || students.find(s => s.id === selectedId)?.name);
    sessionStorage.setItem('classId', classData.id);
    sessionStorage.setItem('className', classData.name);
    nav('/play');
  }

  const selected = students.find(s => s.id === selectedId);

  return (
    <div style={{ minHeight:'100vh', display:'flex', alignItems:'center', justifyContent:'center', padding:'24px' }}>
      <div style={{ width:'100%', maxWidth:'480px' }}>
        <div style={{ textAlign:'center', marginBottom:'32px' }}>
          <div style={{ fontFamily:'var(--font-display)', fontSize:'40px', color:'var(--accent)' }}>JOIN THE GAME</div>
          <p style={{ color:'var(--text2)', marginTop:'4px' }}>
            {step === 'code' ? 'Enter your class code to continue' : `Welcome to ${classData?.name}!`}
          </p>
        </div>

        <div className="card animate-scale">
          {step === 'code' && (
            <div>
              <label className="label">School Code</label>
              <input className="input" value={schoolCode} onChange={e => setSchoolCode(e.target.value.toUpperCase())}
                onKeyDown={e => e.key === 'Enter' && handleCodeSubmit()}
                placeholder="e.g. RVS" autoFocus
                style={{ fontSize:'20px', textAlign:'center', letterSpacing:'0.2em', fontFamily:'var(--font-mono)', marginBottom:'16px' }} />
              <label className="label">Class Code</label>
              <input className="input" value={code} onChange={e => setCode(e.target.value.toUpperCase())}
                onKeyDown={e => e.key === 'Enter' && handleCodeSubmit()}
                placeholder="e.g. 5A"
                style={{ fontSize:'24px', textAlign:'center', letterSpacing:'0.2em', fontFamily:'var(--font-mono)' }} />
              {error && <div className="notice notice-danger">{error}</div>}
              <button className="btn btn-primary w-full btn-lg" style={{ marginTop:'16px', width:'100%' }}
                onClick={handleCodeSubmit} disabled={loading || !schoolCode.trim() || !code.trim()}>
                {loading ? 'Finding class...' : 'Continue →'}
              </button>
            </div>
          )}

          {step === 'name' && (
            <div className="animate-in">
              <div style={{ marginBottom:'20px' }}>
                <label className="label">Select Your Name</label>
                <select className="input" value={selectedId} onChange={e => setSelectedId(e.target.value)}>
                  <option value="">-- Choose your name --</option>
                  {students.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>

              {selectedId && (
                <div className="animate-in">
                  <div style={{ marginBottom:'20px' }}>
                    <label className="label">Battle Nickname (optional)</label>
                    <input className="input" value={nickname} onChange={e => setNickname(e.target.value)}
                      placeholder={selected?.name || 'Enter nickname...'}
                      onKeyDown={e => e.key === 'Enter' && handleJoin()} />
                    <p style={{ color:'var(--text2)', fontSize:'13px', marginTop:'4px' }}>Leave blank to use your real name</p>
                  </div>
                  {selected?.has50 && (
                    <div className="notice notice-warn" style={{ marginBottom:'16px' }}>⚡ You have the 50/50 lifeline this session!</div>
                  )}
                  <button className="btn btn-primary btn-lg" style={{ width:'100%' }}
                    onClick={handleJoin} disabled={joining}>
                    {joining ? 'Entering...' : '⚡ Enter the Arena'}
                  </button>
                </div>
              )}

              <button className="btn btn-secondary btn-sm" style={{ width:'100%', marginTop:'12px' }}
                onClick={() => { setStep('code'); setClassData(null); setStudents([]); setSelectedId(''); setCode(''); }}>
                ← Change Class
              </button>
            </div>
          )}
        </div>

        <div style={{ textAlign:'center', marginTop:'16px' }}>
          <button className="btn btn-secondary btn-sm" onClick={() => nav('/')}>← Back to Home</button>
        </div>
      </div>
    </div>
  );
}
