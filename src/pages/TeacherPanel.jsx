import 'katex/dist/katex.min.css';
import { InlineMath } from 'react-katex';
import { useState, useEffect, useRef } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  getStudents, saveStudents, getSessions, createSession, updateSession,
  deleteSession, onSessionChange, onAnswersChange, saveLeaderboardEntry,
  uploadQuestionImage, deleteQuestionImage, resetSession
} from '../firebase/db.js';

const TABS = ['Roster', 'Sessions', 'Live'];

function generateRoundRobin(students, playedPairs = []) {
  const ids = students.map(s => s.id);
  const list = [...ids];
  if (list.length % 2 !== 0) list.push('BYE');
  const numRounds = list.length - 1;
  const allRounds = [];
  const l = [...list];
  for (let r = 0; r < numRounds; r++) {
    const pairs = [];
    for (let i = 0; i < l.length / 2; i++) {
      if (l[i] !== 'BYE' && l[l.length - 1 - i] !== 'BYE')
        pairs.push([l[i], l[l.length - 1 - i]]);
    }
    allRounds.push(pairs);
    l.splice(1, 0, l.pop());
  }
  const played = new Set(playedPairs.map(([a,b]) => [a,b].sort().join('|')));
  const fresh = allRounds.filter(round => round.some(([a,b]) => !played.has([a,b].sort().join('|'))));
  return fresh.length > 0 ? fresh : allRounds;
}

function defaultQuestions(n = 5) {
  return Array.from({ length: n }, (_, i) => ({
    id: Date.now() + i, type: 'mcq', question: '', answer: '',
    options: ['', '', '', '', ''], points: 2, timeLimit: 60, imageUrl: ''
  }));
}

function MathText({ text }) {
  if (!text) return null;
  const parts = text.split(/(\$[^$]+\$)/g);
  return (
    <span>
      {parts.map((part, i) => {
        if (part.startsWith('$') && part.endsWith('$')) {
          try { return <InlineMath key={i} math={part.slice(1, -1)} />; }
          catch { return <span key={i}>{part}</span>; }
        }
        return <span key={i}>{part}</span>;
      })}
    </span>
  );
}

function sanitizeAIJson(raw) {
  let clean = raw.replace(/```json|```/g, '').trim();
  const PLACEHOLDER = '\u0000DBLBKSLASH\u0000';
  clean = clean.replace(/\\\\/g, PLACEHOLDER);
  clean = clean.replace(/\\/g, '\\\\');
  clean = clean.split(PLACEHOLDER).join('\\\\');
  return clean;
}

function QuestionEditor({ questions, setQuestions, onSave, saving, sessionStatus }) {
  const [uploadingImg, setUploadingImg] = useState(null);
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const locked = sessionStatus === 'ended';
  const isActive = sessionStatus === 'active' || sessionStatus === 'paused';

  function updateQ(idx, field, val) {
    setQuestions(p => p.map((q, i) => i === idx ? { ...q, [field]: val } : q));
  }
  function updateOption(qIdx, oIdx, val) {
    setQuestions(p => p.map((q, i) => {
      if (i !== qIdx) return q;
      const opts = [...q.options]; opts[oIdx] = val;
      return { ...q, options: opts };
    }));
  }
  async function handleImageUpload(qIdx, file) {
    if (!file) return;
    setUploadingImg(qIdx);
    try {
      const url = await uploadQuestionImage(file, questions[qIdx].id);
      updateQ(qIdx, 'imageUrl', url);
    } catch (e) { alert(e.message); }
    setUploadingImg(null);
  }
  async function handleRemoveImage(qIdx) {
    await deleteQuestionImage(questions[qIdx].id);
    updateQ(qIdx, 'imageUrl', '');
  }
  async function generateWithAI() {
    if (!aiPrompt.trim()) return;
    setAiLoading(true); setAiError('');
    try {
      const response = await fetch('/api/generate-questions', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: aiPrompt })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'API error');
      const clean = sanitizeAIJson(data.text || '');
      const generated = JSON.parse(clean);
      if (!Array.isArray(generated)) throw new Error('Invalid response');
      setQuestions(generated.map((q, i) => ({
        id: Date.now() + i, type: q.type || 'mcq',
        question: q.question || '', options: q.options || ['', '', '', '', ''],
        answer: q.answer || '', points: q.points || 2,
        timeLimit: q.timeLimit || 60, imageUrl: ''
      })));
    } catch (e) { setAiError('Generation failed: ' + e.message); }
    setAiLoading(false);
  }

  return (
    <div>
      {locked && (
        <div className="notice notice-warn" style={{ marginBottom:'16px' }}>
          ⚠️ Session has ended — questions are read-only. Reset the session to edit again.
        </div>
      )}
      {isActive && (
        <div className="notice notice-info" style={{ marginBottom:'16px' }}>
          ℹ️ Session is active — changes will apply to students who have not started yet.
        </div>
      )}
      {!locked && (
        <div className="card" style={{ marginBottom:'20px', borderColor:'rgba(245,197,24,0.2)', background:'rgba(245,197,24,0.03)' }}>
          <div style={{ display:'flex', alignItems:'center', gap:'10px', marginBottom:'12px' }}>
            <span style={{ fontSize:'18px' }}>⚡</span>
            <div>
              <div style={{ fontWeight:700, fontSize:'14px' }}>Generate with AI</div>
              <div style={{ color:'var(--text2)', fontSize:'12px' }}>Describe what you want and Claude fills in the questions</div>
            </div>
          </div>
          <div style={{ display:'grid', gridTemplateColumns:'1fr auto', gap:'8px' }}>
            <textarea className="input" value={aiPrompt} onChange={e => setAiPrompt(e.target.value)}
              rows={2} placeholder="e.g. 10 MCQ questions on probability for Year 5, mix of easy and medium"
              style={{ resize:'vertical' }} />
            <button className="btn btn-primary" onClick={generateWithAI} disabled={aiLoading || !aiPrompt.trim()}>
              {aiLoading ? 'wait...' : 'Generate'}
            </button>
          </div>
          {aiError && <div className="notice notice-danger">{aiError}</div>}
        </div>
      )}
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:'16px' }}>
        <div style={{ color:'var(--text2)', fontSize:'14px' }}>{questions.length} questions</div>
        <div style={{ display:'flex', gap:'8px' }}>
          {!locked && (
            <button className="btn btn-secondary btn-sm"
              onClick={() => setQuestions(p => [...p, { id:Date.now(), type:'mcq', question:'', answer:'', options:['','','','',''], points:2, timeLimit:60, imageUrl:'' }])}>
              + Add Q
            </button>
          )}
          {!locked && (
            <button className="btn btn-primary btn-sm" disabled={saving} onClick={onSave}>
              {saving ? 'Saving...' : 'Save Questions'}
            </button>
          )}
        </div>
      </div>
      <div style={{ display:'flex', flexDirection:'column', gap:'16px' }}>
        {questions.map((q, i) => (
          <div key={q.id} className="card">
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:'14px' }}>
              <div style={{ display:'flex', alignItems:'center', gap:'10px' }}>
                <div style={{ fontFamily:'var(--font-mono)', color:'var(--accent)', fontSize:'18px', fontWeight:700 }}>Q{i+1}</div>
                {!locked && (
                  <div style={{ display:'flex', gap:'4px' }}>
                    {['mcq','open'].map(type => (
                      <button key={type} className={`btn btn-sm ${q.type===type?'btn-primary':'btn-secondary'}`}
                        onClick={() => updateQ(i,'type',type)}>
                        {type==='mcq'?'MCQ':'Open'}
                      </button>
                    ))}
                  </div>
                )}
                {locked && <span className="tag tag-orange">{q.type.toUpperCase()}</span>}
              </div>
              <div style={{ display:'flex', alignItems:'center', gap:'10px' }}>
                <div style={{ display:'flex', alignItems:'center', gap:'6px' }}>
                  <label className="label" style={{ margin:0 }}>Secs:</label>
                  <input className="input" type="number" value={q.timeLimit||60}
                    onChange={e => updateQ(i,'timeLimit',Number(e.target.value))}
                    style={{ width:'65px' }} min="10" max="300" disabled={locked} />
                </div>
                <div style={{ display:'flex', alignItems:'center', gap:'6px' }}>
                  <label className="label" style={{ margin:0 }}>Pts:</label>
                  <input className="input" type="number" value={q.points||2}
                    onChange={e => updateQ(i,'points',Number(e.target.value))}
                    style={{ width:'60px' }} disabled={locked} />
                </div>
                {!locked && (
                  <button className="btn btn-sm btn-danger"
                    onClick={() => setQuestions(p => p.filter((_,qi) => qi!==i))}>X</button>
                )}
              </div>
            </div>
            <div style={{ marginBottom:'12px' }}>
              <label className="label">Question</label>
              <textarea className="input" value={q.question} onChange={e => updateQ(i,'question',e.target.value)}
                rows={2} placeholder={`Question ${i+1}...`} style={{ resize:'vertical' }} disabled={locked} />
              {q.question && (
                <div style={{ marginTop:'6px', padding:'8px 12px', background:'var(--bg2)', borderRadius:'var(--radius)', fontSize:'14px' }}>
                  <MathText text={q.question} />
                </div>
              )}
            </div>
            {!locked && (
              <div style={{ marginBottom:'12px' }}>
                <label className="label">Image (optional)</label>
                {q.imageUrl ? (
                  <div style={{ position:'relative', display:'inline-block' }}>
                    <img src={q.imageUrl} alt="" style={{ maxWidth:'100%', maxHeight:'180px', borderRadius:'var(--radius)', border:'1px solid var(--border)', display:'block' }} />
                    <button className="btn btn-sm btn-danger" onClick={() => handleRemoveImage(i)} style={{ position:'absolute', top:'8px', right:'8px' }}>X</button>
                  </div>
                ) : (
                  <label style={{ display:'inline-flex', alignItems:'center', gap:'8px', padding:'10px 16px', background:'var(--bg2)', border:'1px dashed var(--border)', borderRadius:'var(--radius)', cursor:'pointer', fontSize:'14px', color:'var(--text2)' }}>
                    <input type="file" accept="image/*" style={{ display:'none' }} onChange={e => handleImageUpload(i, e.target.files[0])} />
                    {uploadingImg===i ? 'Uploading...' : 'Upload Image'}
                  </label>
                )}
              </div>
            )}
            {locked && q.imageUrl && (
              <img src={q.imageUrl} alt="" style={{ maxWidth:'100%', maxHeight:'160px', borderRadius:'var(--radius)', marginBottom:'12px', objectFit:'contain' }} />
            )}
            {q.type === 'mcq' && (
              <div style={{ marginBottom:'8px' }}>
                <label className="label">Options</label>
                <div style={{ display:'flex', flexDirection:'column', gap:'8px' }}>
                  {['A','B','C','D','E'].map((letter, oi) => (
                    <div key={oi} style={{ display:'grid', gridTemplateColumns:'auto 1fr auto', gap:'8px', alignItems:'center' }}>
                      <div className="option-letter" style={q.answer===letter?{background:'var(--accent)',color:'#000'}:{}}>{letter}</div>
                      <input className="input" value={q.options[oi]||''} onChange={e => updateOption(i,oi,e.target.value)}
                        placeholder={`Option ${letter}`} disabled={locked} />
                      {q.options[oi] && <div style={{ fontSize:'13px', padding:'4px 8px', minWidth:'60px' }}><MathText text={q.options[oi]} /></div>}
                      {!locked && (
                        <button className={`btn btn-sm ${q.answer===letter?'btn-success':'btn-secondary'}`}
                          onClick={() => updateQ(i,'answer',letter)}>
                          {q.answer===letter?'Correct':'Set'}
                        </button>
                      )}
                      {locked && q.answer===letter && <span className="tag tag-green">correct</span>}
                    </div>
                  ))}
                </div>
              </div>
            )}
            {q.type === 'open' && (
              <div>
                <label className="label">Correct Answer (number)</label>
                <input className="input" value={q.answer} onChange={e => updateQ(i,'answer',e.target.value)}
                  placeholder="e.g. 42" style={{ maxWidth:'200px' }} disabled={locked} />
              </div>
            )}
            {q.type === 'mcq' && q.answer && (
              <span className="tag tag-green" style={{ display:'inline-flex', marginTop:'8px' }}>Option {q.answer} is correct</span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function SessionDetail({ session, classId, students, onBack, onRefresh, answers, notify }) {
  const [questions, setQuestions] = useState(session.questions || defaultQuestions());
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [liveSession, setLiveSession] = useState(session);

  useEffect(() => {
    const unsub = onSessionChange(classId, session.id, s => { if (s) setLiveSession(s); });
    return unsub;
  }, [session.id]);

  function getStudentName(id) {
    const s = students.find(s => s.id === id);
    return s ? (s.nickname || s.name) : id;
  }

  async function handleSaveQuestions() {
    setSaving(true);
    await updateSession(classId, session.id, { questions });
    setSaving(false);
    notify('Questions saved');
  }

  async function handleControl(status) {
    await updateSession(classId, session.id, { status });
    notify('Session ' + status);
  }

  async function handleEndSession() {
    await updateSession(classId, session.id, { status: 'ended' });
    notify('Ending session and saving scores...');
    const q = questions;
    const pairs = liveSession.pairs || [];
    const entries = [];
    for (const { a: aId, b: bId } of pairs) {
      const aScore = answers.filter(x => x.studentId===aId && x.correct)
        .reduce((sum, x) => sum + (q[x.questionIdx]?.points || 2), 0);
      const bScore = answers.filter(x => x.studentId===bId && x.correct)
        .reduce((sum, x) => sum + (q[x.questionIdx]?.points || 2), 0);
      const sA = students.find(s => s.id===aId);
      const sB = students.find(s => s.id===bId);
      const className = sessionStorage.getItem('teacherClassName') || classId;
      if (sA) entries.push(saveLeaderboardEntry(classId, { studentId:aId, name:sA.name, nickname:sA.nickname||sA.name, className, points:aScore, won:aScore>bScore }));
      if (sB) entries.push(saveLeaderboardEntry(classId, { studentId:bId, name:sB.name, nickname:sB.nickname||sB.name, className, points:bScore, won:bScore>aScore }));
    }
    await Promise.all(entries);
    notify('Scores saved!');
    onRefresh();
  }

  async function handleReset() {
    if (!confirm('Reset this session? All answers will be cleared and students can play again. Scores will NOT be saved to the leaderboard.')) return;
    setResetting(true);
    await resetSession(classId, session.id);
    setResetting(false);
    notify('Session reset — students can rejoin and play again.');
  }

  const liveScores = {};
  answers.forEach(a => {
    if (!liveScores[a.studentId]) liveScores[a.studentId] = { correct:0, total:0 };
    liveScores[a.studentId].total++;
    if (a.correct) liveScores[a.studentId].correct++;
  });

  return (
    <div>
      <div style={{ display:'flex', alignItems:'center', gap:'12px', marginBottom:'24px', flexWrap:'wrap' }}>
        <button className="btn btn-secondary btn-sm" onClick={onBack}>Back</button>
        <div style={{ flex:1 }}>
          <div style={{ fontFamily:'var(--font-display)', fontSize:'28px' }}>{liveSession.name}</div>
          <div style={{ display:'flex', gap:'8px', marginTop:'4px', flexWrap:'wrap' }}>
            <span className="tag tag-gold">Round {liveSession.round}</span>
            <span className={`tag ${liveSession.status==='active'?'tag-green':liveSession.status==='paused'?'tag-orange':liveSession.status==='ended'?'tag-red':'tag-orange'}`}>
              {liveSession.status?.toUpperCase()}
            </span>
            <span style={{ color:'var(--text2)', fontFamily:'var(--font-mono)', fontSize:'12px', alignSelf:'center' }}>
              {liveSession.played?.length||0}/{(liveSession.pairs||[]).length} played
            </span>
          </div>
        </div>
        <div style={{ display:'flex', gap:'8px', flexWrap:'wrap' }}>
          {liveSession.status==='waiting' && <button className="btn btn-success" onClick={() => handleControl('active')}>Start</button>}
          {liveSession.status==='active' && <button className="btn btn-secondary" onClick={() => handleControl('paused')}>Pause</button>}
          {liveSession.status==='paused' && <button className="btn btn-success" onClick={() => handleControl('active')}>Resume</button>}
          {(liveSession.status==='active'||liveSession.status==='paused') && (
            <button className="btn btn-danger" onClick={handleEndSession}>End and Save</button>
          )}
          {liveSession.status !== 'active' && (
            <button className="btn btn-secondary" onClick={handleReset} disabled={resetting}
              style={{ borderColor:'var(--accent2)', color:'var(--accent2)' }}>
              {resetting ? 'Resetting...' : 'Reset Session'}
            </button>
          )}
        </div>
      </div>

      <div className="card" style={{ marginBottom:'24px' }}>
        <div style={{ fontWeight:700, marginBottom:'16px' }}>Matchups ({(liveSession.pairs||[]).length} pairs)</div>
        <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill,minmax(200px,1fr))', gap:'8px' }}>
          {(liveSession.pairs||[]).map(({a,b},i) => {
            const aS = liveScores[a]||{correct:0,total:0};
            const bS = liveScores[b]||{correct:0,total:0};
            const played_a = liveSession.played?.includes(a);
            const played_b = liveSession.played?.includes(b);
            return (
              <div key={i} style={{ padding:'10px 14px', background:'var(--bg2)', borderRadius:'var(--radius)', border:'1px solid var(--border)' }}>
                <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:'6px' }}>
                  <span style={{ fontWeight:600, fontSize:'13px', color: played_a ? 'var(--success)' : 'var(--text)' }}>
                    {getStudentName(a)}{played_a ? ' done' : ''}
                  </span>
                  <span style={{ color:'var(--accent)', fontFamily:'var(--font-mono)', fontSize:'11px' }}>VS</span>
                  <span style={{ fontWeight:600, fontSize:'13px', color: played_b ? 'var(--success)' : 'var(--text)' }}>
                    {getStudentName(b)}{played_b ? ' done' : ''}
                  </span>
                </div>
                {liveSession.status === 'active' && (
                  <div style={{ display:'flex', justifyContent:'space-between', color:'var(--text2)', fontFamily:'var(--font-mono)', fontSize:'11px' }}>
                    <span>{aS.total}/{questions.length}</span>
                    <span>{bS.total}/{questions.length}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div style={{ fontWeight:700, fontSize:'16px', marginBottom:'16px' }}>Questions for this Session</div>
      <QuestionEditor
        questions={questions}
        setQuestions={setQuestions}
        onSave={handleSaveQuestions}
        saving={saving}
        sessionStatus={liveSession.status}
      />
    </div>
  );
}

export default function TeacherPanel() {
  const nav = useNavigate();
  const { classId } = useParams();
  const [tab, setTab] = useState('Sessions');
  const [students, setStudents] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [openSession, setOpenSession] = useState(null);
  const [activeAnswers, setActiveAnswers] = useState([]);
  const [newName, setNewName] = useState('');
  const [has50, setHas50] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [roundRobin, setRoundRobin] = useState([]);
  const [selectedRound, setSelectedRound] = useState(0);
  const [sessionName, setSessionName] = useState('');
  const [creating, setCreating] = useState(false);
  const answersUnsubRef = useRef(null);
  const className = sessionStorage.getItem('teacherClassName') || classId;

  function notify(m) { setMsg(m); setTimeout(() => setMsg(''), 3000); }

  useEffect(() => {
    if (!classId) { nav('/teacher'); return; }
    if (sessionStorage.getItem('teacherClassId') !== classId) { nav('/teacher'); return; }
    loadData();
  }, [classId]);

  async function loadData() {
    const [s, sess] = await Promise.all([getStudents(classId), getSessions(classId)]);
    setStudents(s);
    setSessions(sess);
  }

  useEffect(() => {
    if (students.length > 1) {
      const played = sessions.flatMap(s => (s.pairs||[]).map(({a,b}) => [a,b]));
      setRoundRobin(generateRoundRobin(students, played));
    }
  }, [students, sessions]);

  useEffect(() => {
    if (answersUnsubRef.current) answersUnsubRef.current();
    if (!openSession) return;
    answersUnsubRef.current = onAnswersChange(classId, openSession.id, setActiveAnswers);
    return () => { if (answersUnsubRef.current) answersUnsubRef.current(); };
  }, [openSession?.id]);

  async function handleSaveRoster() {
    setSaving(true);
    await saveStudents(classId, students);
    setSaving(false);
    notify('Roster saved');
  }

  function addStudent() {
    if (!newName.trim()) return;
    setStudents(p => [...p, { id:Date.now().toString(), name:newName.trim(), nickname:'', has50, online:false }]);
    setNewName(''); setHas50(false);
  }

  async function handleCreateSession() {
    const pairs = roundRobin[selectedRound] || [];
    if (pairs.length === 0) { alert('No pairs available. Add students to the roster first.'); return; }
    setCreating(true);
    const id = Date.now().toString();
    const name = sessionName.trim() || 'Round ' + (sessions.length + 1);
    await createSession(classId, { id, name, round: sessions.length + 1, pairs, questions: defaultQuestions(), totalQuestions: 5 });
    notify('Session created! Click it to add questions.');
    const sess = await getSessions(classId);
    setSessions(sess);
    setOpenSession(sess.find(s => s.id === id));
    setSessionName('');
    setCreating(false);
    setTab('Sessions');
  }

  async function handleDeleteSession(sessionId, e) {
    e.stopPropagation();
    if (!confirm('Delete this session? This cannot be undone.')) return;
    await deleteSession(classId, sessionId);
    if (openSession?.id === sessionId) setOpenSession(null);
    setSessions(await getSessions(classId));
    notify('Session deleted.');
  }

  function getStudentName(id) {
    const s = students.find(s => s.id === id);
    return s ? (s.nickname || s.name) : id;
  }

  const activeSession = sessions.find(s => s.status === 'active' || s.status === 'paused' || s.status === 'waiting');

  return (
    <div className="page animate-in">
      <div className="nav">
        <div>
          <div className="nav-logo">MATHLEAGUE</div>
          <div style={{ color:'var(--accent)', fontFamily:'var(--font-mono)', fontSize:'13px' }}>{className}</div>
        </div>
        <div style={{ display:'flex', gap:'8px', alignItems:'center', flexWrap:'wrap' }}>
          {msg && <span className="tag tag-green">{msg}</span>}
          <div className="nav-tabs">
            {TABS.map(t => <button key={t} className={`nav-tab ${tab===t?'active':''}`} onClick={() => { setTab(t); setOpenSession(null); }}>{t}</button>)}
          </div>
          <button className="btn btn-secondary btn-sm" onClick={() => { sessionStorage.removeItem('teacherClassId'); nav('/teacher'); }}>Sign Out</button>
        </div>
      </div>

      {tab === 'Roster' && (
        <div className="animate-in">
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:'24px' }}>
            <div>
              <div style={{ fontFamily:'var(--font-display)', fontSize:'32px' }}>Student Roster</div>
              <p style={{ color:'var(--text2)', marginTop:'4px' }}>{students.length} students</p>
            </div>
            <button className="btn btn-primary" disabled={saving} onClick={handleSaveRoster}>
              {saving ? 'Saving...' : 'Save Roster'}
            </button>
          </div>
          <div className="card" style={{ marginBottom:'20px' }}>
            <div style={{ fontWeight:700, marginBottom:'16px' }}>Add Student</div>
            <div style={{ display:'grid', gridTemplateColumns:'1fr auto auto', gap:'12px', alignItems:'end' }}>
              <div>
                <label className="label">Full Name</label>
                <input className="input" value={newName} onChange={e => setNewName(e.target.value)}
                  onKeyDown={e => e.key==='Enter'&&addStudent()} placeholder="e.g. Amara Okafor" />
              </div>
              <div>
                <label className="label">50/50?</label>
                <button className={'btn ' + (has50?'btn-primary':'btn-secondary')} onClick={() => setHas50(p=>!p)}>
                  {has50?'Yes':'No'}
                </button>
              </div>
              <button className="btn btn-success" onClick={addStudent}>Add</button>
            </div>
          </div>
          <div className="card">
            {students.length === 0 && <p style={{ color:'var(--text2)', textAlign:'center' }}>No students yet.</p>}
            {students.map((s, i) => (
              <div key={s.id} style={{ display:'flex', alignItems:'center', gap:'12px', padding:'12px 0', borderBottom:i<students.length-1?'1px solid var(--border)':'none' }}>
                <div style={{ width:'40px', height:'40px', borderRadius:'50%', background:'linear-gradient(135deg,var(--bg3),var(--border))', display:'flex', alignItems:'center', justifyContent:'center', fontFamily:'var(--font-display)', fontSize:'18px', color:'var(--accent)', flexShrink:0 }}>
                  {s.name[0]}
                </div>
                <div style={{ flex:1 }}>
                  <div style={{ fontWeight:600 }}>{s.name}</div>
                  {s.nickname && <div style={{ color:'var(--text2)', fontSize:'13px' }}>"{s.nickname}"</div>}
                </div>
                <div style={{ display:'flex', gap:'8px' }}>
                  {s.has50 && <span className="tag tag-gold">50/50</span>}
                  <button className="btn btn-sm btn-secondary" onClick={() => setStudents(p => p.map(x => x.id===s.id?{...x,has50:!x.has50}:x))}>
                    {s.has50?'Remove 50/50':'Give 50/50'}
                  </button>
                  <button className="btn btn-sm btn-danger" onClick={() => setStudents(p => p.filter(x => x.id!==s.id))}>Remove</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'Sessions' && !openSession && (
        <div className="animate-in">
          <div style={{ fontFamily:'var(--font-display)', fontSize:'32px', marginBottom:'24px' }}>Sessions</div>
          {activeSession && (
            <div className="card" style={{ marginBottom:'24px', borderColor:'rgba(0,212,170,0.3)', cursor:'pointer' }}
              onClick={() => setOpenSession(activeSession)}>
              <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center' }}>
                <div>
                  <div style={{ fontWeight:700 }}>{activeSession.name}</div>
                  <div style={{ display:'flex', gap:'8px', marginTop:'6px' }}>
                    <span className={'tag ' + (activeSession.status==='active'?'tag-green':'tag-orange')}>{activeSession.status.toUpperCase()}</span>
                    <span style={{ color:'var(--text2)', fontSize:'13px', fontFamily:'var(--font-mono)', alignSelf:'center' }}>
                      {activeSession.played?.length||0}/{(activeSession.pairs||[]).length} played
                    </span>
                  </div>
                </div>
                <button className="btn btn-primary btn-sm">Open</button>
              </div>
            </div>
          )}
          <div className="card" style={{ marginBottom:'24px' }}>
            <div style={{ fontWeight:700, fontSize:'16px', marginBottom:'16px' }}>New Session</div>
            <div style={{ marginBottom:'16px' }}>
              <label className="label">Session Name (optional)</label>
              <input className="input" value={sessionName} onChange={e => setSessionName(e.target.value)}
                placeholder={'e.g. Week ' + (sessions.length+1) + ' Fractions Battle'} />
            </div>
            <div style={{ marginBottom:'16px' }}>
              <label className="label">Select Round (auto round-robin)</label>
              <div style={{ display:'flex', gap:'6px', flexWrap:'wrap', marginBottom:'12px' }}>
                {roundRobin.length === 0 && <p style={{ color:'var(--text2)', fontSize:'14px' }}>Add students to roster first.</p>}
                {roundRobin.map((_, i) => (
                  <button key={i} className={'btn btn-sm ' + (selectedRound===i?'btn-primary':'btn-secondary')}
                    onClick={() => setSelectedRound(i)}>Round {i+1}</button>
                ))}
              </div>
              {roundRobin[selectedRound] && (
                <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill,minmax(180px,1fr))', gap:'8px' }}>
                  {roundRobin[selectedRound].map(([aId,bId],i) => (
                    <div key={i} style={{ padding:'8px 12px', background:'var(--bg2)', borderRadius:'var(--radius)', border:'1px solid var(--border)', fontSize:'13px', display:'flex', gap:'6px', alignItems:'center' }}>
                      <span style={{ fontWeight:600 }}>{getStudentName(aId)}</span>
                      <span style={{ color:'var(--accent)', fontFamily:'var(--font-mono)', fontSize:'11px' }}>VS</span>
                      <span style={{ fontWeight:600 }}>{getStudentName(bId)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <button className="btn btn-primary" onClick={handleCreateSession}
              disabled={creating || students.length < 2 || roundRobin.length === 0}>
              {creating ? 'Creating...' : 'Create Session'}
            </button>
            <p style={{ color:'var(--text2)', fontSize:'13px', marginTop:'8px' }}>
              After creating, click the session to add questions before starting.
            </p>
          </div>
          <div style={{ fontWeight:700, fontSize:'16px', marginBottom:'12px' }}>All Sessions ({sessions.length})</div>
          {sessions.length === 0 && <p style={{ color:'var(--text2)' }}>No sessions yet.</p>}
          {sessions.map(s => (
            <div key={s.id} style={{ display:'flex', alignItems:'center', gap:'12px', padding:'14px 16px', background:'var(--surface)', border:'1px solid var(--border)', borderRadius:'var(--radius)', marginBottom:'8px', cursor:'pointer', transition:'border-color 0.18s' }}
              onClick={() => setOpenSession(s)}
              onMouseOver={e => e.currentTarget.style.borderColor='var(--accent)'}
              onMouseOut={e => e.currentTarget.style.borderColor='var(--border)'}>
              <div style={{ flex:1 }}>
                <div style={{ fontWeight:600 }}>{s.name}</div>
                <div style={{ display:'flex', gap:'8px', marginTop:'4px' }}>
                  <span className={'tag ' + (s.status==='active'?'tag-green':s.status==='ended'?'tag-red':s.status==='paused'?'tag-orange':'tag-orange')} style={{ fontSize:'11px' }}>
                    {s.status}
                  </span>
                  <span style={{ color:'var(--text2)', fontSize:'12px', fontFamily:'var(--font-mono)' }}>
                    {(s.pairs||[]).length} pairs · {(s.questions||[]).length} questions · {s.played?.length||0} played
                  </span>
                </div>
              </div>
              <button className="btn btn-sm btn-danger" onClick={e => handleDeleteSession(s.id, e)}>Delete</button>
              <span style={{ color:'var(--text2)' }}>→</span>
            </div>
          ))}
        </div>
      )}

      {tab === 'Sessions' && openSession && (
        <SessionDetail
          session={openSession}
          classId={classId}
          students={students}
          answers={activeAnswers}
          onBack={() => { setOpenSession(null); loadData(); }}
          onRefresh={loadData}
          notify={notify}
        />
      )}

      {tab === 'Live' && (
        <div className="animate-in">
          <div style={{ fontFamily:'var(--font-display)', fontSize:'32px', marginBottom:'24px' }}>Live Monitor</div>
          {!activeSession ? (
            <p style={{ color:'var(--text2)' }}>No active session right now.</p>
          ) : (
            <div>
              <div style={{ display:'flex', gap:'8px', marginBottom:'20px', alignItems:'center' }}>
                <span style={{ fontWeight:700 }}>{activeSession.name}</span>
                <span className={'tag ' + (activeSession.status==='active'?'tag-green':'tag-orange')}>{activeSession.status.toUpperCase()}</span>
                <span style={{ color:'var(--text2)', fontFamily:'var(--font-mono)', fontSize:'12px' }}>{activeAnswers.length} answers</span>
              </div>
              {(activeSession.pairs||[]).map(({a:aId,b:bId},i) => {
                const q = activeSession.questions || [];
                const aS = {}; const bS = {};
                activeAnswers.forEach(x => {
                  if (x.studentId===aId) { if(!aS.correct) aS.correct=0; if(!aS.total) aS.total=0; aS.total++; if(x.correct) aS.correct++; }
                  if (x.studentId===bId) { if(!bS.correct) bS.correct=0; if(!bS.total) bS.total=0; bS.total++; if(x.correct) bS.correct++; }
                });
                const aPoints = activeAnswers.filter(x=>x.studentId===aId&&x.correct).reduce((s,x)=>s+(q[x.questionIdx]?.points||2),0);
                const bPoints = activeAnswers.filter(x=>x.studentId===bId&&x.correct).reduce((s,x)=>s+(q[x.questionIdx]?.points||2),0);
                return (
                  <div key={i} style={{ display:'grid', gridTemplateColumns:'1fr auto 1fr', alignItems:'center', gap:'20px', padding:'20px', background:'var(--surface)', border:'1px solid var(--border)', borderRadius:'var(--radius-lg)', marginBottom:'12px' }}>
                    <div style={{ textAlign:'center' }}>
                      <div style={{ width:'44px', height:'44px', borderRadius:'50%', background:'linear-gradient(135deg,var(--bg3),var(--border))', display:'flex', alignItems:'center', justifyContent:'center', fontFamily:'var(--font-display)', fontSize:'20px', color:'var(--accent)', margin:'0 auto 8px' }}>{getStudentName(aId)[0]}</div>
                      <div style={{ fontWeight:700 }}>{getStudentName(aId)}</div>
                      <div style={{ fontFamily:'var(--font-display)', fontSize:'32px', color:'var(--accent)' }}>{aPoints}</div>
                      <div style={{ color:'var(--text2)', fontFamily:'var(--font-mono)', fontSize:'12px' }}>{aS.total||0}/{q.length} answered</div>
                    </div>
                    <div style={{ fontFamily:'var(--font-display)', fontSize:'24px', color:'var(--accent2)', background:'rgba(255,107,53,0.1)', width:'48px', height:'48px', borderRadius:'50%', display:'flex', alignItems:'center', justifyContent:'center', border:'2px solid rgba(255,107,53,0.3)' }}>VS</div>
                    <div style={{ textAlign:'center' }}>
                      <div style={{ width:'44px', height:'44px', borderRadius:'50%', background:'linear-gradient(135deg,var(--bg3),var(--border))', display:'flex', alignItems:'center', justifyContent:'center', fontFamily:'var(--font-display)', fontSize:'20px', color:'var(--accent)', margin:'0 auto 8px' }}>{getStudentName(bId)[0]}</div>
                      <div style={{ fontWeight:700 }}>{getStudentName(bId)}</div>
                      <div style={{ fontFamily:'var(--font-display)', fontSize:'32px', color:'var(--accent)' }}>{bPoints}</div>
                      <div style={{ color:'var(--text2)', fontFamily:'var(--font-mono)', fontSize:'12px' }}>{bS.total||0}/{q.length} answered</div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}