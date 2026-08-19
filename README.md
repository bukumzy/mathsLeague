# MathsLeague

A multi-school math competition platform. Students join live quiz sessions with
a school code + class code, teachers run sessions from a teacher
portal, and a site admin manages schools and classes from a central dashboard.

Built with React + Vite on the frontend, Firebase Firestore as the
database and deployed on Vercel.


## How it's structured

- **Student flow**: Home → "Join as Student" → enters **School Code** + **Class
  Code** → picks their name from the class roster → joins the live session.
- **Teacher flow**: Home → "Teacher Portal" → enters **School Code** + **Class
  Code** + **Teacher PIN** → lands on that class's teacher dashboard.
- **Admin flow**: `/admin` → enters the **Admin PIN** → dashboard to create,
  disable, or delete schools, and to manage the classes (and teacher PINs)
  within each school.

### Data model (Firestore)

```
schools/{schoolId}
  { id, name, code, disabled, createdAt }

classes/{schoolId}_{classCode}
  { id, schoolId, schoolName, name, code, teacherPin, createdAt }
  students/{studentId}
  sessions/{sessionId}
    answers/{answerId}
    progress/{progressId}
  leaderboard/{entryId}
```

A class's Firestore document ID is `${schoolCode}_${classCode}`, so the same
short class code (e.g. `5A`) can be reused across different schools without
colliding — codes only need to be unique *within* a school.

Deleting a school cascades: every class under it, and every
student/session/answer/progress/leaderboard record under each of those
classes, is deleted too. Disabling a school (instead of deleting) blocks new
student and teacher logins but keeps all data intact.

---

## Local setup

```bash
npm install
```

Create a `.env` file in the project root:

```
VITE_FIREBASE_API_KEY=your_key
VITE_FIREBASE_AUTH_DOMAIN=your_project.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your_project_id
VITE_FIREBASE_STORAGE_BUCKET=your_project.appspot.com
VITE_FIREBASE_MESSAGING_SENDER_ID=your_sender_id
VITE_FIREBASE_APP_ID=your_app_id
ADMIN_PIN=choose_a_pin
GROQ_API_KEY=your_groq_key (for AI generated questions)
```

Then:

```bash
npm run dev
```

---

## Deploying (Vercel)

1. Push the repo to GitHub and import it into Vercel.
2. In Vercel → Project Settings → Environment Variables, add the same seven
   variables listed above, scoped to **Production** (and Preview/Development
   if you want branch deploys to work too).
3. Redeploy after adding/changing env vars — Vercel does not apply variable
   changes to a deployment that's already running; you need a fresh deploy.
---

## Tech stack

- **Frontend**: React 18 + Vite 7, React Router
- **Database**: Firebase Firestore (client SDK)
- **Math rendering**: KaTeX / react-katex
- **AI question generation**: Groq API, called via `/api/generate-questions.js`
- **Hosting**: Vercel (static frontend + serverless functions in `/api`)
