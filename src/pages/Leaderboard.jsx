import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { onLeaderboardChange, getClasses, getAllLeaderboard } from '../firebase/db.js';

export default function Leaderboard() {
  const nav = useNavigate();
  const [classes, setClasses] = useState([]);
  const [selectedClass, setSelectedClass] = useState('all');
  const [classBoard, setClassBoard] = useState([]);
  const [allBoard, setAllBoard] = useState([]);
  const [loading, setLoading] = useState(true);
  const studentId = sessionStorage.getItem('studentId');
  const studentClassId = sessionStorage.getItem('classId');

  const medals = ['🥇','🥈','🥉'];

  useEffect(() => {
    getClasses().then(cls => {
      setClasses(cls);
      // Default to student's own class if they have one
      if (studentClassId) setSelectedClass(studentClassId);
      setLoading(false);
    });
    getAllLeaderboard().then(setAllBoard);
  }, []);

  useEffect(() => {
    if (selectedClass === 'all') return;
    const unsub = onLeaderboardChange(selectedClass, setClassBoard);
    return unsub;
  }, [selectedClass]);

  const board = selectedClass === 'all' ? allBoard : classBoard;

  function BoardRow({ s, i }) {
    const isMe = s.studentId === studentId;
    return (
      <div style={{
        display:'grid', gridTemplateColumns:'44px 1fr 56px 80px', gap:'8px',
        padding:'12px 16px', alignItems:'center',
        background: isMe ? 'rgba(245,197,24,0.06)' : 'transparent',
        borderBottom:'1px solid var(--border)',
        borderLeft: isMe ? '3px solid var(--accent)' : '3px solid transparent',
      }}>
        <div style={{ fontFamily:'var(--font-mono)', fontWeight:700, fontSize:'16px', textAlign:'center',
          color: i===0?'#ffd700':i===1?'#c0c0c0':i===2?'#cd7f32':'var(--text2)' }}>
          {i < 3 ? medals[i] : i + 1}
        </div>
        <div style={{ display:'flex', alignItems:'center', gap:'10px', minWidth:0 }}>
          <div style={{ width:'34px', height:'34px', borderRadius:'50%', background:'linear-gradient(135deg,var(--bg3),var(--border))', display:'flex', alignItems:'center', justifyContent:'center', fontFamily:'var(--font-display)', fontSize:'15px', color:'var(--accent)', flexShrink:0 }}>
            {(s.nickname||s.name||'?')[0]}
          </div>
          <div style={{ minWidth:0 }}>
            <div style={{ fontWeight:600, fontSize:'14px', whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>
              {s.nickname||s.name}
              {isMe && <span style={{ marginLeft:'6px', padding:'2px 6px', borderRadius:'100px', fontSize:'10px', fontWeight:700, background:'rgba(245,197,24,0.15)', color:'var(--accent)', border:'1px solid rgba(245,197,24,0.3)' }}>YOU</span>}
            </div>
            {selectedClass === 'all' && s.className && (
              <div style={{ color:'var(--text2)', fontSize:'11px' }}>{s.className}</div>
            )}
          </div>
        </div>
        <div style={{ textAlign:'center', fontFamily:'var(--font-mono)', fontWeight:700, color:'var(--success)', fontSize:'15px' }}>
          {s.wins||0}
        </div>
        <div style={{ textAlign:'right', fontFamily:'var(--font-display)', fontSize:'22px', color:'var(--accent)' }}>
          {s.totalPoints||0}
        </div>
      </div>
    );
  }

  return (
    <div style={{ minHeight:'100vh', padding:'16px', maxWidth:'700px', margin:'0 auto' }}>
      <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', paddingBottom:'16px', marginBottom:'24px', borderBottom:'1px solid var(--border)', flexWrap:'wrap', gap:'12px' }}>
        <div style={{ fontFamily:'var(--font-display)', fontSize:'24px', color:'var(--accent)' }}>MATHLEAGUE</div>
        <div style={{ display:'flex', gap:'8px' }}>
          <button className="btn btn-secondary btn-sm" onClick={() => nav('/join')}>🎮 Play</button>
          <button className="btn btn-secondary btn-sm" onClick={() => nav('/')}>Home</button>
        </div>
      </div>

      <div style={{ textAlign:'center', marginBottom:'24px' }}>
        <div style={{ fontFamily:'var(--font-display)', fontSize:'40px', color:'var(--accent)' }}>LEADERBOARD</div>
        <p style={{ color:'var(--text2)', marginTop:'4px', fontSize:'14px' }}>Season standings · Updated live</p>
      </div>

      {/* Class selector */}
      <div style={{ display:'flex', gap:'8px', flexWrap:'wrap', marginBottom:'24px', justifyContent:'center' }}>
        <button className={`btn btn-sm ${selectedClass==='all'?'btn-primary':'btn-secondary'}`} onClick={() => setSelectedClass('all')}>
          🌍 Overall
        </button>
        {classes.map(cls => (
          <button key={cls.id} className={`btn btn-sm ${selectedClass===cls.id?'btn-primary':'btn-secondary'}`}
            onClick={() => setSelectedClass(cls.id)}>
            {cls.name}
          </button>
        ))}
      </div>

      {loading ? (
        <p style={{ textAlign:'center', color:'var(--text2)' }}>Loading...</p>
      ) : board.length === 0 ? (
        <div style={{ textAlign:'center', padding:'48px' }}>
          <div style={{ fontSize:'48px', marginBottom:'16px' }}>🏆</div>
          <div style={{ fontWeight:700, fontSize:'18px' }}>No scores yet</div>
          <p style={{ color:'var(--text2)', marginTop:'8px' }}>Scores appear after the first session.</p>
        </div>
      ) : (
        <>
          {/* Top 3 podium */}
          {board.length >= 1 && (
            <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(130px,1fr))', gap:'12px', marginBottom:'24px' }}>
              {board.slice(0, Math.min(3, board.length)).map((s, i) => (
                <div key={s.studentId} style={{
                  background:'var(--surface)',
                  border:`1px solid ${i===0?'rgba(255,215,0,0.4)':i===1?'rgba(192,192,192,0.25)':'rgba(205,127,50,0.25)'}`,
                  borderRadius:'var(--radius-lg)', padding:'16px', textAlign:'center'
                }}>
                  <div style={{ fontSize:'28px', marginBottom:'6px' }}>{medals[i]}</div>
                  <div style={{ fontWeight:700, fontSize:'14px', marginBottom:'4px', whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>{s.nickname||s.name}</div>
                  {selectedClass==='all' && <div style={{ color:'var(--text2)', fontSize:'11px', marginBottom:'4px' }}>{s.className}</div>}
                  <div style={{ fontFamily:'var(--font-display)', fontSize:'30px', color:'var(--accent)', lineHeight:1 }}>{s.totalPoints||0}</div>
                  <div style={{ color:'var(--text2)', fontSize:'12px', marginTop:'4px', fontFamily:'var(--font-mono)' }}>{s.wins||0} wins</div>
                </div>
              ))}
            </div>
          )}

          {/* Full table */}
          <div style={{ background:'var(--surface)', border:'1px solid var(--border)', borderRadius:'var(--radius-lg)', overflow:'hidden' }}>
            <div style={{ display:'grid', gridTemplateColumns:'44px 1fr 56px 80px', gap:'8px', padding:'10px 16px', borderBottom:'1px solid var(--border)', color:'var(--text2)', fontSize:'12px', fontWeight:700, textTransform:'uppercase', letterSpacing:'0.08em' }}>
              <div>#</div><div>Student</div><div style={{ textAlign:'center' }}>Wins</div><div style={{ textAlign:'right' }}>Points</div>
            </div>
            {board.map((s, i) => <BoardRow key={s.studentId} s={s} i={i} />)}
          </div>
        </>
      )}
    </div>
  );
}
