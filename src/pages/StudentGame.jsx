import 'katex/dist/katex.min.css';
import { InlineMath } from 'react-katex';
import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  getStudents, onSessionChange, submitAnswer, onAnswersChange,
  markStudentPlayed, saveProgress, getProgress, clearProgress
} from '../firebase/db.js';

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

export default function StudentGame() {
  const nav = useNavigate();
  const studentId = sessionStorage.getItem('studentId');
  const studentNick = sessionStorage.getItem('studentNick');
  const classId = sessionStorage.getItem('classId');

  const [session, setSession] = useState(null);
  const [students, setStudents] = useState([]);
  const [answers, setAnswers] = useState([]);
  const [phase, setPhase] = useState('waiting');
  const [currentQ, setCurrentQ] = useState(0);
  const [selected, setSelected] = useState(null);
  const [openAnswer, setOpenAnswer] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [timeLeft, setTimeLeft] = useState(30);
  const [used50, setUsed50] = useState(false);
  const [eliminated, setEliminated] = useState([]);
  const [myScore, setMyScore] = useState(0);
  const [oppScore, setOppScore] = useState(0);
  const [feedback, setFeedback] = useState(null);
  const [paused, setPaused] = useState(false);
  const [alreadyPlayed, setAlreadyPlayed] = useState(false);
  const timerRef = useRef(null);
  const phaseRef = useRef('waiting');
  const finalScoresRef = useRef({ my: 0, opp: 0 });
  const sessionUnsubRef = useRef(null);
  const answersUnsubRef = useRef(null);
  const currentQRef = useRef(0); // track currentQ in ref so timer callbacks see latest value

  function setPhaseSync(p) { phaseRef.current = p; setPhase(p); }

  function setCurrentQSync(q) { currentQRef.current = q; setCurrentQ(q); }

  function subscribeToSession(sessionId) {
    if (sessionUnsubRef.current) sessionUnsubRef.current();
    if (answersUnsubRef.current) answersUnsubRef.current();

    sessionUnsubRef.current = onSessionChange(classId, sessionId, s => {
      setSession(s);
      if (!s) return;
      if (s.played?.includes(studentId) && phaseRef.current === 'waiting') {
        setAlreadyPlayed(true);
        return;
      }
      if (s.status === 'active' && phaseRef.current === 'waiting') setPhaseSync('matchup');
      if (s.status === 'ended' && phaseRef.current !== 'results') {
        clearInterval(timerRef.current);
        setPhaseSync('results');
      }
      if (s.status === 'paused' && phaseRef.current === 'playing') {
        clearInterval(timerRef.current);
        setPaused(true);
      }
      if (s.status === 'active' && phaseRef.current === 'playing') {
        setPaused(false);
        setTimeLeft(prev => {
          const remaining = prev > 0 ? prev : 30;
          clearInterval(timerRef.current);
          timerRef.current = setInterval(() => {
            setTimeLeft(p => {
              if (p <= 1) { clearInterval(timerRef.current); handleSubmit(true); return 0; }
              return p - 1;
            });
          }, 1000);
          return remaining;
        });
      }
    });

    answersUnsubRef.current = onAnswersChange(classId, sessionId, a => {
      if (a.length === 0) return;
      setAnswers(a);
    });
  }

  useEffect(() => {
    if (!studentId || !classId) { nav('/join'); return; }
    getStudents(classId).then(setStudents);

    import('../firebase/db.js').then(({ getSessions }) => {
      getSessions(classId).then(async sessions => {
        const stored = sessionStorage.getItem('sessionId');
        let target = stored ? sessions.find(s => s.id === stored) : null;
        if (!target || target.status === 'ended') {
          target = sessions.find(s => s.status === 'active' || s.status === 'waiting' || s.status === 'paused');
        }
        if (target) {
          sessionStorage.setItem('sessionId', target.id);
          setSession(target);

          if (target.played?.includes(studentId)) {
            setAlreadyPlayed(true);
            subscribeToSession(target.id);
            return;
          }

          // ── Check for saved progress ──
          if (target.status === 'active' || target.status === 'paused') {
            const progress = await getProgress(classId, target.id, studentId);
            if (progress && progress.phase === 'playing') {
              // Resume mid-game
              setCurrentQSync(progress.currentQ);
              setPhaseSync('playing');
              if (target.status === 'active') {
                startTimer((target.questions?.[progress.currentQ]?.timeLimit) || 30);
              } else {
                setPaused(true);
              }
            }
          }

          subscribeToSession(target.id);
        }
      });
    });

    return () => {
      if (sessionUnsubRef.current) sessionUnsubRef.current();
      if (answersUnsubRef.current) answersUnsubRef.current();
      clearInterval(timerRef.current);
    };
  }, []);

  useEffect(() => {
    if (answers.length === 0) return;
    const sessionQuestions = session?.questions || [];
    const mine = answers.filter(a => a.studentId === studentId && a.correct)
      .reduce((sum, a) => sum + (sessionQuestions[a.questionIdx]?.points || 5), 0);
    const opp = opponentId ? answers.filter(a => a.studentId === opponentId && a.correct)
      .reduce((sum, a) => sum + (sessionQuestions[a.questionIdx]?.points || 5), 0) : 0;
    setMyScore(mine);
    setOppScore(opp);
    finalScoresRef.current = { my: mine, opp };
  }, [answers]);

  function startTimer(timeLimit) {
    clearInterval(timerRef.current);
    setTimeLeft(timeLimit);
    timerRef.current = setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 1) { clearInterval(timerRef.current); handleSubmit(true); return 0; }
        return prev - 1;
      });
    }, 1000);
  }

  const questions = session?.questions || [];
  const myPair = session?.pairs?.find(({ a, b }) => a === studentId || b === studentId);
  const opponentId = myPair ? (myPair.a === studentId ? myPair.b : myPair.a) : null;
  const opponent = students.find(s => s.id === opponentId);
  const me = students.find(s => s.id === studentId);

  async function startGame() {
    const sessionId = sessionStorage.getItem('sessionId') || session?.id || '';
    setPhaseSync('playing');
    setCurrentQSync(0);
    // Save progress so refresh resumes here
    await saveProgress(classId, sessionId, studentId, 0, 'playing');
    startTimer(questions[0]?.timeLimit || 30);
  }

  async function handleSubmit(timedOut = false) {
    if (submitted) return;
    setSubmitted(true);
    clearInterval(timerRef.current);
    const q = questions[currentQRef.current];
    if (!q) return;
    let answer = q.type === 'mcq' ? selected : openAnswer.trim();
    let correct = false;
    if (!timedOut && answer !== null && answer !== '') {
      if (q.type === 'mcq') correct = answer === q.answer;
      else correct = parseFloat(answer) === parseFloat(q.answer);
    }
    setFeedback(correct ? 'correct' : 'wrong');
    const sessionId = sessionStorage.getItem('sessionId') || session?.id || '';
    await submitAnswer(classId, sessionId, studentId, currentQRef.current, answer, correct, (q.timeLimit || 30) - timeLeft);

    setTimeout(async () => {
      const nextQ = currentQRef.current + 1;
      if (nextQ < questions.length) {
        setCurrentQSync(nextQ);
        setSelected(null); setOpenAnswer('');
        setSubmitted(false); setFeedback(null); setEliminated([]);
        // Update saved progress to new question
        await saveProgress(classId, sessionId, studentId, nextQ, 'playing');
        startTimer(questions[nextQ]?.timeLimit || 30);
      } else {
        // All done — clear progress, mark as played
        await clearProgress(classId, sessionId, studentId);
        await markStudentPlayed(classId, sessionId, studentId);
        setTimeout(() => setPhaseSync('results'), 600);
      }
    }, 1500);
  }

  function handle50() {
    if (used50 || eliminated.length > 0) return;
    const q = questions[currentQ];
    const wrong = ['A','B','C','D','E'].filter(l => l !== q.answer);
    setEliminated(wrong.sort(() => Math.random()-0.5).slice(0,2));
    setUsed50(true);
  }

  // ── ALREADY PLAYED ──
  if (alreadyPlayed) {
    return (
      <div style={{ minHeight:'100vh', display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', padding:'24px', textAlign:'center' }}>
        <div className="animate-in">
          <div style={{ fontSize:'64px', marginBottom:'16px' }}>🔒</div>
          <div style={{ fontFamily:'var(--font-display)', fontSize:'36px', marginBottom:'8px' }}>Already Played</div>
          <p style={{ color:'var(--text2)', marginBottom:'24px' }}>You've already completed this round. Check the leaderboard!</p>
          <button className="btn btn-primary" onClick={() => nav('/leaderboard')}>🏆 View Leaderboard</button>
        </div>
      </div>
    );
  }

  // ── WAITING ──
  if (phase === 'waiting' || !session || session.status === 'waiting' || session.status === 'ended') {
    return (
      <div style={{ minHeight:'100vh', display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', padding:'24px', textAlign:'center' }}>
        <div className="animate-in">
          <div style={{ fontSize:'48px', marginBottom:'16px' }}>{session?.status === 'ended' ? '🏁' : '⏳'}</div>
          <div style={{ fontFamily:'var(--font-display)', fontSize:'36px', marginBottom:'8px' }}>
            {session?.status === 'ended' ? 'Session Ended' : 'Waiting for Teacher'}
          </div>
          <p style={{ color:'var(--text2)' }}>
            {!session ? 'No active session yet.' : session.status === 'waiting' ? 'Session ready — waiting for teacher to start...' : 'Session has ended.'}
          </p>
          {session?.status === 'ended' && (
            <button className="btn btn-primary" style={{ marginTop:'24px' }} onClick={() => nav('/leaderboard')}>🏆 View Leaderboard</button>
          )}
        </div>
      </div>
    );
  }

  // ── MATCHUP ──
  if (phase === 'matchup') {
    return (
      <div style={{ minHeight:'100vh', display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', padding:'24px' }}>
        <div style={{ width:'100%', maxWidth:'640px', textAlign:'center' }}>
          <div style={{ fontFamily:'var(--font-mono)', color:'var(--accent)', fontSize:'13px', letterSpacing:'0.15em', marginBottom:'24px' }}>
            ROUND {session?.round} · YOUR MATCHUP
          </div>
          <div className="matchup-card">
            <div className="player-side slide-left">
              <div className="player-avatar">{(studentNick||'Y')[0]}</div>
              <div style={{ fontWeight:700, fontSize:'18px' }}>{studentNick}</div>
              <div style={{ color:'var(--text2)', fontSize:'13px', marginTop:'4px' }}>YOU</div>
            </div>
            <div className="vs-badge vs-pop">VS</div>
            <div className="player-side slide-right">
              <div className="player-avatar">{(opponent?.nickname||opponent?.name||'?')[0]}</div>
              <div style={{ fontWeight:700, fontSize:'18px' }}>{opponent?.nickname||opponent?.name||'Unknown'}</div>
              <div style={{ color:'var(--text2)', fontSize:'13px', marginTop:'4px' }}>OPPONENT</div>
            </div>
          </div>
          {!myPair && <div className="notice notice-warn" style={{ marginTop:'16px' }}>You have a bye this round — no opponent.</div>}
          {session?.status === 'paused' && <div className="notice notice-warn" style={{ marginTop:'16px' }}>Game is paused. Please wait.</div>}
          <button className="btn btn-primary btn-lg" style={{ marginTop:'24px' }}
            onClick={startGame} disabled={session?.status !== 'active'}>
            {session?.status === 'active' ? "⚡ I'm Ready — Let's Go!" : '⏳ Waiting for teacher...'}
          </button>
        </div>
      </div>
    );
  }

  // ── PLAYING ──
  if (phase === 'playing' && questions.length > 0) {
    const q = questions[currentQ];
    const urgent = timeLeft <= 10;
    const qTimeLimit = q?.timeLimit || 30;
    return (
      <div style={{ minHeight:'100vh', padding:'24px', maxWidth:'680px', margin:'0 auto' }}>
        {paused && (
          <div style={{ position:'fixed', inset:0, background:'rgba(10,10,15,0.95)', display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', zIndex:999, textAlign:'center' }}>
            <div style={{ fontSize:'64px', marginBottom:'16px' }}>⏸</div>
            <div style={{ fontFamily:'var(--font-display)', fontSize:'40px', marginBottom:'8px' }}>GAME PAUSED</div>
            <p style={{ color:'var(--text2)' }}>Your teacher has paused the session. Your progress is safe.</p>
          </div>
        )}

        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:'24px' }}>
          <div>
            <div style={{ fontFamily:'var(--font-mono)', color:'var(--text2)', fontSize:'12px', letterSpacing:'0.1em' }}>Q{currentQ+1} OF {questions.length}</div>
            <div className="progress-bar" style={{ width:'160px', marginTop:'6px' }}>
              <div className="progress-fill" style={{ width:`${(currentQ/questions.length)*100}%` }} />
            </div>
          </div>
          <div style={{ position:'relative', display:'inline-flex', alignItems:'center', justifyContent:'center' }}>
            <svg width="64" height="64" viewBox="0 0 64 64">
              <circle cx="32" cy="32" r="28" fill="none" stroke="var(--border)" strokeWidth="4" />
              <circle cx="32" cy="32" r="28" fill="none" stroke={urgent?'var(--danger)':'var(--accent)'} strokeWidth="4"
                strokeDasharray={`${2*Math.PI*28}`}
                strokeDashoffset={`${2*Math.PI*28*(1-timeLeft/qTimeLimit)}`}
                strokeLinecap="round" transform="rotate(-90 32 32)"
                style={{ transition:'stroke-dashoffset 1s linear' }} />
            </svg>
            <span className={`timer-value ${urgent?'urgent':''}`}>{timeLeft}</span>
          </div>
          <div style={{ textAlign:'right' }}>
            <div style={{ color:'var(--text2)', fontFamily:'var(--font-mono)', fontSize:'12px' }}>SCORE</div>
            <div style={{ fontFamily:'var(--font-display)', fontSize:'28px', color:'var(--accent)' }}>{myScore}</div>
          </div>
        </div>

        <div style={{ display:'flex', justifyContent:'space-between', padding:'10px 16px', background:'var(--surface)', borderRadius:'var(--radius)', marginBottom:'24px', border:'1px solid var(--border)', fontSize:'14px' }}>
          <div style={{ fontWeight:600 }}>{studentNick} <span style={{ color:'var(--accent)', fontFamily:'var(--font-mono)' }}>{myScore}</span></div>
          <div style={{ color:'var(--text2)', fontFamily:'var(--font-mono)', fontSize:'12px' }}>VS</div>
          <div style={{ fontWeight:600 }}><span style={{ color:'var(--accent)', fontFamily:'var(--font-mono)' }}>{oppScore}</span> {opponent?.nickname||opponent?.name||'?'}</div>
        </div>

        {me?.has50 && q.type === 'mcq' && (
          <div style={{ display:'flex', justifyContent:'flex-end', marginBottom:'12px' }}>
            <button className={`btn btn-sm ${used50?'btn-secondary':'btn-primary'}`} onClick={handle50} disabled={used50||submitted}>
              {used50 ? '✓ 50/50 used' : '⚡ Use 50/50'}
            </button>
          </div>
        )}

        <div className={`card animate-in ${feedback==='correct'?'flash-correct':feedback==='wrong'?'shake-wrong':''}`} style={{ marginBottom:'20px' }}>
          <div style={{ fontFamily:'var(--font-mono)', color:'var(--accent)', fontSize:'12px', marginBottom:'8px' }}>QUESTION {currentQ+1} · {q.points||5} pts</div>
          {q.imageUrl && <img src={q.imageUrl} alt="question" style={{ width:'100%', maxHeight:'220px', objectFit:'contain', borderRadius:'var(--radius)', marginBottom:'12px', background:'var(--bg2)' }} />}
          <div style={{ fontSize:'20px', fontWeight:600, lineHeight:1.5 }}><MathText text={q.question} /></div>
        </div>

        {q.type === 'mcq' ? (
          <div style={{ display:'flex', flexDirection:'column', gap:'10px' }}>
            {['A','B','C','D','E'].map((letter, oi) => {
              if (!q.options?.[oi]) return null;
              const isElim = eliminated.includes(letter);
              let cls = 'mcq-option';
              if (isElim) cls += ' eliminated';
              else if (submitted) { if (letter===q.answer) cls+=' correct'; else if (letter===selected) cls+=' wrong'; }
              else if (selected===letter) cls+=' selected';
              return (
                <div key={letter} className={cls} onClick={() => !submitted&&!isElim&&setSelected(letter)}>
                  <div className="option-letter" style={selected===letter&&!submitted?{background:'var(--accent)',color:'#000'}:{}}>{letter}</div>
                  <span style={{ fontSize:'16px' }}><MathText text={q.options[oi]} /></span>
                  {submitted&&letter===q.answer&&<span style={{ marginLeft:'auto' }}>✓</span>}
                </div>
              );
            })}
          </div>
        ) : (
          <div>
            <label className="label">Your Answer (number)</label>
            <input className="input" type="number" value={openAnswer} onChange={e => setOpenAnswer(e.target.value)}
              onKeyDown={e => e.key==='Enter'&&!submitted&&handleSubmit()}
              placeholder="Type your answer..." disabled={submitted}
              style={{ fontSize:'24px', textAlign:'center' }} autoFocus />
            {submitted && (
              <div className={`notice ${feedback==='correct'?'notice-info':'notice-danger'}`}>
                {feedback==='correct' ? `✓ Correct! +${q.points||5} points` : `✗ Wrong. Answer was: ${q.answer}`}
              </div>
            )}
          </div>
        )}

        {!submitted && (
          <button className="btn btn-primary btn-lg" style={{ width:'100%', marginTop:'24px' }}
            disabled={q.type==='mcq'?!selected:!openAnswer.trim()} onClick={() => handleSubmit()}>
            Submit Answer →
          </button>
        )}
        {submitted && feedback && q.type==='mcq' && (
          <div className={`notice ${feedback==='correct'?'notice-info':'notice-danger'}`} style={{ marginTop:'16px' }}>
            {feedback==='correct' ? `✓ Correct! +${q.points||5} points` : `✗ Wrong. Correct: ${q.answer}`}
          </div>
        )}
      </div>
    );
  }

  // ── RESULTS ──
  if (phase === 'results') {
    const myFinal = finalScoresRef.current.my;
    const oppFinal = finalScoresRef.current.opp;
    const won = myFinal > oppFinal;
    const tied = myFinal === oppFinal;
    return (
      <div style={{ minHeight:'100vh', display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', padding:'24px', textAlign:'center' }}>
        <div className="animate-scale" style={{ maxWidth:'500px', width:'100%' }}>
          <div className="bounce-in" style={{ fontSize:'64px', marginBottom:'16px' }}>{won?'🏆':tied?'🤝':'💪'}</div>
          <div className="bounce-in" style={{ fontFamily:'var(--font-display)', fontSize:'48px', marginBottom:'8px', animationDelay:'0.1s', color:won?'var(--accent)':tied?'var(--text)':'var(--text2)' }}>
            {won?'YOU WIN!':tied?"IT'S A DRAW":'NICE TRY'}
          </div>
          <div className="matchup-card" style={{ marginTop:'24px', marginBottom:'24px' }}>
            <div className="player-side">
              <div className="player-avatar">{(studentNick||'Y')[0]}</div>
              <div style={{ fontWeight:700 }}>{studentNick}</div>
              <div style={{ fontFamily:'var(--font-display)', fontSize:'48px', color:'var(--accent)' }}>{myFinal}</div>
            </div>
            <div className="vs-badge">VS</div>
            <div className="player-side">
              <div className="player-avatar">{(opponent?.nickname||opponent?.name||'?')[0]}</div>
              <div style={{ fontWeight:700 }}>{opponent?.nickname||opponent?.name||'?'}</div>
              <div style={{ fontFamily:'var(--font-display)', fontSize:'48px', color:'var(--accent)' }}>{oppFinal}</div>
            </div>
          </div>
          <div className="card" style={{ marginBottom:'24px' }}>
            <div style={{ fontWeight:700, fontSize:'18px', marginBottom:'12px' }}>Your Performance</div>
            <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:'12px' }}>
              <div style={{ textAlign:'center' }}>
                <div style={{ fontFamily:'var(--font-display)', fontSize:'36px', color:'var(--success)' }}>
                  {answers.filter(a => a.studentId===studentId&&a.correct).length}
                </div>
                <div style={{ color:'var(--text2)', fontSize:'13px' }}>Correct</div>
              </div>
              <div style={{ textAlign:'center' }}>
                <div style={{ fontFamily:'var(--font-display)', fontSize:'36px', color:'var(--danger)' }}>
                  {answers.filter(a => a.studentId===studentId&&!a.correct).length}
                </div>
                <div style={{ color:'var(--text2)', fontSize:'13px' }}>Wrong</div>
              </div>
            </div>
          </div>
          <div style={{ display:'flex', gap:'12px', justifyContent:'center' }}>
            <button className="btn btn-primary" onClick={() => nav('/leaderboard')}>🏆 Leaderboard</button>
            <button className="btn btn-secondary" onClick={() => nav('/')}>Home</button>
          </div>
        </div>
      </div>
    );
  }

  return <div style={{ textAlign:'center', padding:'48px', color:'var(--text2)' }}>Loading...</div>;
}