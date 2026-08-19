import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Home from './pages/Home.jsx';
import StudentJoin from './pages/StudentJoin.jsx';
import StudentGame from './pages/StudentGame.jsx';
import Leaderboard from './pages/Leaderboard.jsx';
import TeacherLogin from './pages/TeacherLogin.jsx';
import TeacherPanel from './pages/TeacherPanel.jsx';
import AdminPanel from './pages/AdminPanel.jsx';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/join" element={<StudentJoin />} />
        <Route path="/play" element={<StudentGame />} />
        <Route path="/leaderboard" element={<Leaderboard />} />
        <Route path="/teacher" element={<TeacherLogin />} />
        <Route path="/teacher/:classId" element={<TeacherPanel />} />
        <Route path="/admin" element={<AdminPanel />} />
        <Route path="*" element={<Navigate to="/" />} />
      </Routes>
    </BrowserRouter>
  );
}
