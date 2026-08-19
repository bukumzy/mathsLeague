import { db, storage } from './config.js';
import {
  doc, collection, setDoc, getDoc, getDocs, updateDoc, increment,
  onSnapshot, query, orderBy, serverTimestamp, deleteDoc, writeBatch, where
} from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL, deleteObject } from 'firebase/storage';

// ─── SCHOOLS ─────────────────────────────────────────────────
function normCode(code) {
  return (code || '').toUpperCase().replace(/\s/g, '');
}

export async function createSchool(schoolData) {
  await setDoc(doc(db, 'schools', schoolData.id), schoolData);
}

export async function getSchools() {
  const snap = await getDocs(collection(db, 'schools'));
  return snap.docs.map(d => d.data());
}

export async function getSchool(schoolId) {
  const snap = await getDoc(doc(db, 'schools', schoolId));
  return snap.exists() ? snap.data() : null;
}

export async function getSchoolByCode(code) {
  const snap = await getDoc(doc(db, 'schools', normCode(code)));
  return snap.exists() ? snap.data() : null;
}

export async function updateSchool(schoolId, data) {
  await updateDoc(doc(db, 'schools', schoolId), data);
}

export function onSchoolsChange(callback) {
  return onSnapshot(collection(db, 'schools'), snap => {
    callback(snap.docs.map(d => d.data()));
  });
}

// Deletes a school AND every class (and all their sub-data) that belongs to it.
export async function deleteSchool(schoolId) {
  const classesSnap = await getDocs(query(collection(db, 'classes'), where('schoolId', '==', schoolId)));
  for (const clsDoc of classesSnap.docs) {
    await deleteClassCascade(clsDoc.id);
  }
  await deleteDoc(doc(db, 'schools', schoolId));
}

// ─── CLASSES ─────────────────────────────────────────────────
export async function createClass(classData) {
  await setDoc(doc(db, 'classes', classData.id), classData);
}

export async function getClasses() {
  const snap = await getDocs(collection(db, 'classes'));
  return snap.docs.map(d => d.data());
}

export async function getClassesBySchool(schoolId) {
  const snap = await getDocs(query(collection(db, 'classes'), where('schoolId', '==', schoolId)));
  return snap.docs.map(d => d.data());
}

// Classes are looked up by the combination of school code + class code, so the
// same short class code (e.g. "5A") can be reused across different schools.
export async function getClassByCode(schoolCode, classCode) {
  const id = `${normCode(schoolCode)}_${normCode(classCode)}`;
  const snap = await getDoc(doc(db, 'classes', id));
  return snap.exists() ? snap.data() : null;
}

export function onClassesChange(callback) {
  return onSnapshot(collection(db, 'classes'), snap => {
    callback(snap.docs.map(d => d.data()));
  });
}

// Recursively removes a class and everything nested under it (students,
// sessions + their answers/progress, and the leaderboard).
async function deleteClassCascade(classId) {
  const sessionsSnap = await getDocs(collection(db, 'classes', classId, 'sessions'));
  for (const sessDoc of sessionsSnap.docs) {
    const answers = await getDocs(collection(db, 'classes', classId, 'sessions', sessDoc.id, 'answers'));
    const progress = await getDocs(collection(db, 'classes', classId, 'sessions', sessDoc.id, 'progress'));
    const b = writeBatch(db);
    answers.docs.forEach(d => b.delete(d.ref));
    progress.docs.forEach(d => b.delete(d.ref));
    b.delete(sessDoc.ref);
    await b.commit();
  }
  const students = await getDocs(collection(db, 'classes', classId, 'students'));
  const leaderboard = await getDocs(collection(db, 'classes', classId, 'leaderboard'));
  const b2 = writeBatch(db);
  students.docs.forEach(d => b2.delete(d.ref));
  leaderboard.docs.forEach(d => b2.delete(d.ref));
  b2.delete(doc(db, 'classes', classId));
  await b2.commit();
}

export async function deleteClass(classId) {
  await deleteClassCascade(classId);
}

export async function updateClass(classId, data) {
  await updateDoc(doc(db, 'classes', classId), data);
}

// ─── STUDENTS ────────────────────────────────────────────────
export async function saveStudents(classId, students) {
  const existing = await getDocs(collection(db, 'classes', classId, 'students'));
  const batch = writeBatch(db);
  existing.docs.forEach(d => batch.delete(d.ref));
  students.forEach(s => batch.set(doc(db, 'classes', classId, 'students', s.id), s));
  await batch.commit();
}

export async function getStudents(classId) {
  const snap = await getDocs(collection(db, 'classes', classId, 'students'));
  return snap.docs.map(d => d.data());
}

export async function updateStudentNickname(classId, studentId, nickname) {
  await updateDoc(doc(db, 'classes', classId, 'students', studentId), { nickname });
}

export async function updateStudentOnline(classId, studentId, online) {
  await updateDoc(doc(db, 'classes', classId, 'students', studentId), { online, lastSeen: serverTimestamp() });
}

// ─── SESSIONS ────────────────────────────────────────────────
export async function createSession(classId, sessionData) {
  const id = sessionData.id || Date.now().toString();
  const pairs = (sessionData.pairs || []).map(([a, b]) => ({ a, b }));
  await setDoc(doc(db, 'classes', classId, 'sessions', id), {
    ...sessionData,
    id,
    pairs,
    status: 'waiting',
    played: [],
    createdAt: serverTimestamp()
  });
  return id;
}

export async function getSessions(classId) {
  const snap = await getDocs(query(collection(db, 'classes', classId, 'sessions'), orderBy('createdAt', 'desc')));
  return snap.docs.map(d => d.data());
}

export async function getSession(classId, sessionId) {
  const snap = await getDoc(doc(db, 'classes', classId, 'sessions', sessionId));
  return snap.exists() ? snap.data() : null;
}

export async function updateSession(classId, sessionId, data) {
  await updateDoc(doc(db, 'classes', classId, 'sessions', sessionId), data);
}

export async function deleteSession(classId, sessionId) {
  const answers = await getDocs(collection(db, 'classes', classId, 'sessions', sessionId, 'answers'));
  const progress = await getDocs(collection(db, 'classes', classId, 'sessions', sessionId, 'progress'));
  const batch = writeBatch(db);
  answers.docs.forEach(d => batch.delete(d.ref));
  progress.docs.forEach(d => batch.delete(d.ref));
  batch.delete(doc(db, 'classes', classId, 'sessions', sessionId));
  await batch.commit();
}

export async function resetSession(classId, sessionId) {
  // Clear answers and progress
  const answers = await getDocs(collection(db, 'classes', classId, 'sessions', sessionId, 'answers'));
  const progress = await getDocs(collection(db, 'classes', classId, 'sessions', sessionId, 'progress'));
  const batch = writeBatch(db);
  answers.docs.forEach(d => batch.delete(d.ref));
  progress.docs.forEach(d => batch.delete(d.ref));
  await batch.commit();
  // Reset session state
  await updateDoc(doc(db, 'classes', classId, 'sessions', sessionId), {
    status: 'waiting',
    played: []
  });
}

export function onSessionChange(classId, sessionId, callback) {
  return onSnapshot(doc(db, 'classes', classId, 'sessions', sessionId), snap => {
    callback(snap.exists() ? snap.data() : null);
  });
}

export async function markStudentPlayed(classId, sessionId, studentId) {
  const ref = doc(db, 'classes', classId, 'sessions', sessionId);
  await updateDoc(ref, { played: [...((await getDoc(ref)).data()?.played || []), studentId] });
}

// ─── PROGRESS TRACKING ───────────────────────────────────────
// Saves where a student is mid-game so refreshing restores their position
export async function saveProgress(classId, sessionId, studentId, currentQ, phase) {
  await setDoc(doc(db, 'classes', classId, 'sessions', sessionId, 'progress', studentId), {
    studentId, currentQ, phase, updatedAt: serverTimestamp()
  });
}

export async function getProgress(classId, sessionId, studentId) {
  const snap = await getDoc(doc(db, 'classes', classId, 'sessions', sessionId, 'progress', studentId));
  return snap.exists() ? snap.data() : null;
}

export async function clearProgress(classId, sessionId, studentId) {
  try {
    await deleteDoc(doc(db, 'classes', classId, 'sessions', sessionId, 'progress', studentId));
  } catch (e) {}
}

// ─── ANSWERS ─────────────────────────────────────────────────
export async function submitAnswer(classId, sessionId, studentId, questionIdx, answer, correct, timeTaken) {
  const id = `${studentId}_q${questionIdx}`;
  await setDoc(doc(db, 'classes', classId, 'sessions', sessionId, 'answers', id), {
    studentId, questionIdx, answer, correct, timeTaken, submittedAt: serverTimestamp()
  });
}

export function onAnswersChange(classId, sessionId, callback) {
  return onSnapshot(collection(db, 'classes', classId, 'sessions', sessionId, 'answers'), snap => {
    callback(snap.docs.map(d => d.data()));
  });
}

export async function clearAnswers(classId, sessionId) {
  const snap = await getDocs(collection(db, 'classes', classId, 'sessions', sessionId, 'answers'));
  const batch = writeBatch(db);
  snap.docs.forEach(d => batch.delete(d.ref));
  await batch.commit();
}

// ─── LEADERBOARD ─────────────────────────────────────────────
export async function saveLeaderboardEntry(classId, entry) {
  await setDoc(doc(db, 'classes', classId, 'leaderboard', entry.studentId), {
    studentId: entry.studentId,
    name: entry.name,
    nickname: entry.nickname,
    className: entry.className,
    totalPoints: increment(entry.points),
    wins: increment(entry.won ? 1 : 0),
    gamesPlayed: increment(1),
  }, { merge: true });
}

export function onLeaderboardChange(classId, callback) {
  return onSnapshot(
    query(collection(db, 'classes', classId, 'leaderboard'), orderBy('totalPoints', 'desc')),
    snap => callback(snap.docs.map(d => d.data()))
  );
}

export async function getAllLeaderboard() {
  const classes = await getClasses();
  const all = [];
  for (const cls of classes) {
    const snap = await getDocs(collection(db, 'classes', cls.id, 'leaderboard'));
    snap.docs.forEach(d => all.push({ ...d.data(), className: cls.name }));
  }
  return all.sort((a, b) => (b.totalPoints || 0) - (a.totalPoints || 0));
}

// ─── QUESTION IMAGES ─────────────────────────────────────────
export async function uploadQuestionImage(file, questionId) {
  if (!storage) throw new Error('Firebase Storage is not enabled.');
  const storageRef = ref(storage, `question-images/${questionId}`);
  await uploadBytes(storageRef, file);
  return await getDownloadURL(storageRef);
}

export async function deleteQuestionImage(questionId) {
  if (!storage) return;
  try {
    await deleteObject(ref(storage, `question-images/${questionId}`));
  } catch (e) {}
}