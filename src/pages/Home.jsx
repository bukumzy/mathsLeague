import { useNavigate } from 'react-router-dom';

export default function Home() {
  const nav = useNavigate();
  return (
    <div style={{ minHeight:'100vh', display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', padding:'24px', position:'relative', overflow:'hidden' }}>
      <div style={{ position:'absolute', inset:0, backgroundImage:'linear-gradient(rgba(245,197,24,0.03) 1px, transparent 1px), linear-gradient(90deg, rgba(245,197,24,0.03) 1px, transparent 1px)', backgroundSize:'40px 40px', pointerEvents:'none' }} />
      <div style={{ position:'absolute', top:'20%', left:'50%', transform:'translateX(-50%)', width:'600px', height:'300px', background:'radial-gradient(ellipse, rgba(245,197,24,0.08) 0%, transparent 70%)', pointerEvents:'none' }} />
      <div style={{ position:'relative', textAlign:'center', animation:'fadeIn 0.6s ease' }}>
        <div style={{ fontFamily:'var(--font-display)', fontSize:'72px', lineHeight:0.95, color:'var(--accent)', marginBottom:'4px' }}>MATH</div>
        <div style={{ fontFamily:'var(--font-display)', fontSize:'72px', lineHeight:0.95, color:'var(--text)', marginBottom:'32px' }}>LEAGUE</div>
        <p style={{ color:'var(--text2)', fontSize:'17px', maxWidth:'400px', margin:'0 auto 48px', lineHeight:1.6 }}>
          Weekly head-to-head math battles. Prove your skill. Climb the standings.
        </p>
        <div style={{ display:'flex', gap:'12px', justifyContent:'center', flexWrap:'wrap' }}>
          <button className="btn btn-primary btn-lg" onClick={() => nav('/join')}>🎮 Join as Student</button>
          <button className="btn btn-secondary btn-lg" onClick={() => nav('/leaderboard')}>🏆 Leaderboard</button>
          <button className="btn btn-secondary btn-lg" onClick={() => nav('/teacher')}>🔧 Teacher Portal</button>
        </div>
      </div>
    </div>
  );
}
