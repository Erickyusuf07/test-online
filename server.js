const express = require('express');
const path = require('path');
const fs = require('fs-extra');
const bodyParser = require('body-parser');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(bodyParser.json({ limit: '5mb' }));
app.use(express.static(path.join(__dirname, 'public')));

const DATA_FILE = path.join(__dirname, 'results.json');
const PARTICIPANTS_FILE = path.join(__dirname, 'participants.json');
const ACTIVE_SESSIONS_FILE = path.join(__dirname, 'active_sessions.json');

// Scoring system - adjust according to your needs
const SCORING_CONFIG = {
  TKP: { correct: 1-5, wrong: 0 }, // TKP biasanya 1-5 point tergantung jawaban
  TWK: { correct: 1, wrong: 0 }, // TWK benar = 5, salah = 0
  TIU: { correct: 1, wrong: 0 }  // TIU benar = 5, salah = 0
};

// For demo purposes - you should have correct answers in your system
const ANSWER_KEY = {}; // qid -> correct option index

// Start session (when participant starts test)
app.post('/start-session', async (req, res) => {
  try {
    const { name, email } = req.body;
    
    let sessions = [];
    if (await fs.pathExists(ACTIVE_SESSIONS_FILE)) {
      sessions = await fs.readJSON(ACTIVE_SESSIONS_FILE);
    }
    
    // Remove any existing session for this participant
    sessions = sessions.filter(s => s.name.toLowerCase() !== name.toLowerCase());
    
    // Add new session
    sessions.push({
      name,
      email: email || '',
      startTime: new Date().toISOString(),
      status: 'active',
      progress: 0,
      lastActivity: new Date().toISOString()
    });
    
    await fs.writeJSON(ACTIVE_SESSIONS_FILE, sessions, { spaces: 2 });
    res.json({ success: true });
  } catch (e) {
    console.error(e);
    res.status(500).json({ success: false });
  }
});

// Update progress
app.post('/update-progress', async (req, res) => {
  try {
    const { name, progress, answeredCount } = req.body;
    
    if (await fs.pathExists(ACTIVE_SESSIONS_FILE)) {
      let sessions = await fs.readJSON(ACTIVE_SESSIONS_FILE);
      const sessionIndex = sessions.findIndex(s => s.name.toLowerCase() === name.toLowerCase());
      
      if (sessionIndex !== -1) {
        sessions[sessionIndex].progress = progress;
        sessions[sessionIndex].answeredCount = answeredCount;
        sessions[sessionIndex].lastActivity = new Date().toISOString();
        await fs.writeJSON(ACTIVE_SESSIONS_FILE, sessions, { spaces: 2 });
      }
    }
    
    res.json({ success: true });
  } catch (e) {
    console.error(e);
    res.status(500).json({ success: false });
  }
});

// Check if participant has already submitted
app.post('/check-participant', async (req, res) => {
  try {
    const { email, name } = req.body;
    
    if (await fs.pathExists(PARTICIPANTS_FILE)) {
      const participants = await fs.readJSON(PARTICIPANTS_FILE);
      
      const identifier = email?.trim() || name?.trim();
      const hasSubmitted = participants.some(p => {
        if (email?.trim()) {
          return p.email?.toLowerCase() === email.toLowerCase();
        } else {
          return p.name?.toLowerCase() === name.toLowerCase();
        }
      });
      
      if (hasSubmitted) {
        return res.json({ 
          canStart: false, 
          message: 'Anda sudah pernah mengerjakan test ini sebelumnya.' 
        });
      }
    }
    
    res.json({ canStart: true });
  } catch (e) {
    console.error(e);
    res.status(500).json({ canStart: false, message: 'Server error' });
  }
});

// Calculate score
function calculateScore(answers, questions) {
  let scores = { TKP: 0, TWK: 0, TIU: 0, total: 0 };
  let details = { TKP: {correct: 0, total: 0}, TWK: {correct: 0, total: 0}, TIU: {correct: 0, total: 0} };
  
  questions.forEach(q => {
    const userAnswer = answers[`q${q.id}`];
    const correctAnswer = ANSWER_KEY[q.id];
    const type = q.type;
    
    details[type].total++;
    
    if (userAnswer !== undefined && userAnswer !== null) {
      // For demo - since we don't have answer key, let's assume random scoring
      // In real implementation, compare with correct answer
      if (type === 'TKP') {
        // TKP scoring is usually 1-5 based on answer quality
        const points = Math.floor(Math.random() * 3) + 3; // Random 3-5 for demo
        scores[type] += points;
        details[type].correct++;
      } else {
        // TWK and TIU - binary correct/wrong
        const isCorrect = Math.random() > 0.4; // 60% chance correct for demo
        if (isCorrect) {
          scores[type] += SCORING_CONFIG[type].correct;
          details[type].correct++;
        }
      }
    }
  });
  
  scores.total = scores.TKP + scores.TWK + scores.TIU;
  return { scores, details };
}

app.post('/submit', async (req, res) => {
  try {
    const payload = req.body;
    
    // Load questions for scoring
    const questionsPath = path.join(__dirname, 'public', 'questions.json');
    const questions = await fs.readJSON(questionsPath);
    
    // Calculate score
    const scoreResult = calculateScore(payload.answers, questions);
    payload.scoreResult = scoreResult;
    
    // Save to results
    let arr = [];
    if (await fs.pathExists(DATA_FILE)) arr = await fs.readJSON(DATA_FILE);
    arr.push(payload);
    await fs.writeJSON(DATA_FILE, arr, { spaces: 2 });
    
    // Save participant info to prevent re-entry
    let participants = [];
    if (await fs.pathExists(PARTICIPANTS_FILE)) {
      participants = await fs.readJSON(PARTICIPANTS_FILE);
    }
    
    participants.push({
      name: payload.participant.name,
      email: payload.participant.email,
      submittedAt: payload.submittedAt,
      scores: scoreResult.scores
    });
    
    await fs.writeJSON(PARTICIPANTS_FILE, participants, { spaces: 2 });
    
    // Remove from active sessions
    if (await fs.pathExists(ACTIVE_SESSIONS_FILE)) {
      let sessions = await fs.readJSON(ACTIVE_SESSIONS_FILE);
      sessions = sessions.filter(s => s.name.toLowerCase() !== payload.participant.name.toLowerCase());
      await fs.writeJSON(ACTIVE_SESSIONS_FILE, sessions, { spaces: 2 });
    }
    
    res.json({ 
      success: true, 
      message: 'Terkirim',
      scoreResult: scoreResult
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

// API for admin - get active sessions
app.get('/api/active-sessions', async (req, res) => {
  try {
    if (await fs.pathExists(ACTIVE_SESSIONS_FILE)) {
      const sessions = await fs.readJSON(ACTIVE_SESSIONS_FILE);
      res.json(sessions);
    } else {
      res.json([]);
    }
  } catch (e) {
    res.status(500).json({ error: 'failed' });
  }
});

// API for admin - get results
app.get('/api/results', async (req, res) => {
  try {
    if (await fs.pathExists(DATA_FILE)) {
      const data = await fs.readJSON(DATA_FILE);
      res.json(data);
    } else {
      res.json([]);
    }
  } catch (e) {
    res.status(500).json({ error: 'failed' });
  }
});

// Get participant score
app.post('/get-score', async (req, res) => {
  try {
    const { name, email } = req.body;
    
    if (await fs.pathExists(DATA_FILE)) {
      const results = await fs.readJSON(DATA_FILE);
      const result = results.find(r => {
        if (email) {
          return r.participant.email?.toLowerCase() === email.toLowerCase();
        } else {
          return r.participant.name?.toLowerCase() === name.toLowerCase();
        }
      });
      
      if (result && result.scoreResult) {
        res.json({ 
          success: true, 
          scoreResult: result.scoreResult,
          participant: result.participant,
          submittedAt: result.submittedAt
        });
      } else {
        res.json({ success: false, message: 'Hasil tidak ditemukan' });
      }
    } else {
      res.json({ success: false, message: 'Hasil tidak ditemukan' });
    }
  } catch (e) {
    console.error(e);
    res.status(500).json({ success: false, message: 'Server error' });
  }
});

app.listen(PORT, () => console.log('Server listening on http://localhost:' + PORT));