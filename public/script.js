let QUESTIONS = [];
const TOTAL_MINUTES = 110;
let timeLeft = TOTAL_MINUTES * 60;
let timerInterval = null;
let answers = {}; // qid -> selected index
let currentIdx = 0;
let participant = { name: '', email: '' };

async function loadQuestions(){
  const res = await fetch('questions.json');
  QUESTIONS = await res.json();
  document.getElementById('total').textContent = QUESTIONS.length;
  buildNav();
  renderQuestion(0);
}

function buildNav(){
  const nav = document.getElementById('navGrid');
  nav.innerHTML = '';
  QUESTIONS.forEach((q,i)=>{
    const btn = document.createElement('button');
    btn.textContent = i+1;
    btn.className = 'w-8 h-8 rounded border text-xs font-medium transition-colors';
    btn.addEventListener('click',()=>{ renderQuestion(i); });
    nav.appendChild(btn);
  });
  updateNavState();
}

function updateNavState(){
  const nav = document.getElementById('navGrid');
  Array.from(nav.children).forEach((btn, i)=>{
    // Reset classes
    btn.className = 'w-8 h-8 rounded border text-xs font-medium transition-colors';
    
    // Add appropriate styling
    if(i === currentIdx) {
      btn.classList.add('bg-blue-500', 'text-white', 'border-blue-500');
    } else if(answers[`q${QUESTIONS[i].id}`] !== undefined && answers[`q${QUESTIONS[i].id}`] !== null) {
      btn.classList.add('bg-green-500', 'text-white', 'border-green-500');
    } else {
      btn.classList.add('bg-gray-100', 'hover:bg-gray-200', 'border-gray-300');
    }
  });
  
  // Update counters
  const answeredCount = Object.keys(answers).filter(k => answers[k] !== undefined && answers[k] !== null).length;
  document.getElementById('answeredCount').textContent = answeredCount;
  document.getElementById('currentIndex').textContent = currentIdx + 1;
  
  // Update progress to server
  updateProgress();
}

function renderQuestion(idx){
  currentIdx = idx;
  const q = QUESTIONS[idx];
  const card = document.getElementById('questionCard');
  
  // Determine question type color
  let typeColor = 'bg-blue-100 text-blue-700';
  if(q.type === 'TWK') typeColor = 'bg-green-100 text-green-700';
  else if(q.type === 'TIU') typeColor = 'bg-purple-100 text-purple-700';
  else if(q.type === 'TKP') typeColor = 'bg-orange-100 text-orange-700';
  
  card.innerHTML = `
    <div class="flex justify-between items-center mb-4">
      <h3 class="text-lg font-semibold">Soal ${idx+1}</h3>
      <div class="px-3 py-1 ${typeColor} rounded-full text-sm font-medium">${q.type}</div>
    </div>
    <p class="text-gray-700 mb-6 leading-relaxed">${q.question}</p>
    <div id="optionsDiv" class="space-y-3"></div>
  `;
  
  const opts = document.getElementById('optionsDiv');
  q.options.forEach((opt, i)=>{
    const div = document.createElement('label');
    div.className = 'flex items-start p-4 border rounded-lg cursor-pointer hover:bg-gray-50 transition-colors';
    
    const isSelected = answers[`q${q.id}`] === i;
    if(isSelected) {
      div.classList.add('bg-blue-50', 'border-blue-300');
    }
    
    div.innerHTML = `
      <input type="radio" name="opt_${q.id}" value="${i}" class="mt-1 mr-3 text-blue-600 focus:ring-blue-500" ${isSelected ? 'checked' : ''}>
      <div class="flex-1">
        <span class="font-medium text-gray-700">${String.fromCharCode(65+i)}.</span>
        <span class="ml-2 text-gray-700">${opt}</span>
      </div>
    `;
    
    div.addEventListener('click', (e) => {
      // Prevent double trigger from radio button
      if(e.target.type !== 'radio') {
        const radio = div.querySelector('input[type="radio"]');
        radio.checked = true;
      }
      
      // Save answer
      answers[`q${q.id}`] = i;
      
      // Update visual state
      opts.querySelectorAll('label').forEach(label => {
        label.classList.remove('bg-blue-50', 'border-blue-300');
        label.classList.add('border-gray-300');
      });
      div.classList.add('bg-blue-50', 'border-blue-300');
      div.classList.remove('border-gray-300');
      
      // Update navigation state
      updateNavState();
      
      // Save to localStorage if available
      try {
        localStorage.setItem('onlinetest_answers', JSON.stringify(answers));
      } catch(e) {
        // localStorage not available
      }
    });
    
    opts.appendChild(div);
  });
  
  updateNavState();
}

// Navigation buttons
document.getElementById('prevBtn').addEventListener('click', ()=>{
  if(currentIdx > 0) renderQuestion(currentIdx - 1);
});

document.getElementById('nextBtn').addEventListener('click', ()=>{
  if(currentIdx < QUESTIONS.length - 1) renderQuestion(currentIdx + 1);
});

document.getElementById('saveBtn').addEventListener('click', ()=>{
  try {
    localStorage.setItem('onlinetest_answers', JSON.stringify(answers));
    alert('Jawaban disimpan lokal.');
  } catch(e) {
    alert('Tidak dapat menyimpan ke penyimpanan lokal.');
  }
});

document.getElementById('submitBtn').addEventListener('click', ()=>{
  const answeredCount = Object.keys(answers).filter(k => answers[k] !== undefined && answers[k] !== null).length;
  const totalQuestions = QUESTIONS.length;
  
  if(answeredCount < totalQuestions) {
    const unanswered = totalQuestions - answeredCount;
    if(!confirm(`Anda masih memiliki ${unanswered} soal yang belum dijawab. Yakin ingin mengirim jawaban sekarang? Setelah submit tidak bisa diubah.`)) {
      return;
    }
  } else {
    if(!confirm('Yakin kirim semua jawaban? Setelah submit tidak bisa diubah.')) {
      return;
    }
  }
  
  submitAll();
});

function startTimer(){
  timerInterval = setInterval(()=>{
    const min = Math.floor(timeLeft/60);
    const sec = timeLeft%60;
    document.getElementById('timer').textContent = `${min}:${String(sec).padStart(2,'0')}`;
    timeLeft--;
    if(timeLeft < 0){ 
      clearInterval(timerInterval); 
      alert('Waktu habis! Jawaban akan dikirim otomatis.');
      submitAll(); 
    }
  }, 1000);
}

async function submitAll(){
  clearInterval(timerInterval);
  
  // Validate participant info
  if(!participant.name || participant.name.trim() === '') { 
    alert('Nama wajib diisi'); 
    return; 
  }
  
  // Show loading state
  const submitBtn = document.getElementById('submitBtn');
  const originalText = submitBtn.textContent;
  submitBtn.textContent = 'Mengirim...';
  submitBtn.disabled = true;
  
  const payload = { 
    participant: {
      name: participant.name.trim(),
      email: participant.email.trim()
    }, 
    answers, 
    submittedAt: new Date().toISOString() 
  };
  
  try {
    const res = await fetch('/submit', { 
      method:'POST', 
      headers:{'Content-Type':'application/json'}, 
      body: JSON.stringify(payload) 
    });
    
    const result = await res.json();
    
    if(result.success){ 
      // Show score result immediately
      showScoreResult(result.scoreResult, participant);
      
      // Clear localStorage after successful submit
      try {
        localStorage.removeItem('onlinetest_answers');
      } catch(e) {
        // localStorage not available
      }
    } else {
      alert('Gagal kirim: ' + (result.message || 'Server error'));
      // Reset button
      submitBtn.textContent = originalText;
      submitBtn.disabled = false;
    }
  } catch (error) {
    console.error('Submit error:', error);
    alert('Gagal mengirim jawaban. Periksa koneksi internet Anda.');
    // Reset button
    submitBtn.textContent = originalText;
    submitBtn.disabled = false;
  }
}

// Progress tracking
async function updateProgress() {
  if(!participant.name) return;
  
  const progress = ((currentIdx + 1) / QUESTIONS.length) * 100;
  const answeredCount = Object.keys(answers).filter(k => answers[k] !== undefined && answers[k] !== null).length;
  
  try {
    await fetch('/update-progress', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: participant.name,
        progress: Math.round(progress),
        answeredCount: answeredCount
      })
    });
  } catch (error) {
    // Ignore progress update errors
    console.log('Progress update failed:', error);
  }
}

// Show score result modal
function showScoreResult(scoreResult, participantInfo) {
  const modal = document.createElement('div');
  modal.className = 'fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50';
  modal.innerHTML = `
    <div class="bg-white rounded-2xl p-8 max-w-2xl w-full m-4 max-h-96 overflow-y-auto">
      <div class="text-center mb-6">
        <div class="text-6xl mb-4">🎉</div>
        <h2 class="text-3xl font-bold text-gray-800 mb-2">Test Selesai!</h2>
        <p class="text-gray-600">Berikut adalah hasil test Anda</p>
      </div>
      
      <div class="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        <div class="text-center bg-green-50 rounded-lg p-4">
          <div class="text-2xl font-bold text-green-600">${scoreResult.scores.TWK || 0}</div>
          <div class="text-sm text-green-800">TWK</div>
        </div>
        <div class="text-center bg-purple-50 rounded-lg p-4">
          <div class="text-2xl font-bold text-purple-600">${scoreResult.scores.TIU || 0}</div>
          <div class="text-sm text-purple-800">TIU</div>
        </div>
        <div class="text-center bg-blue-50 rounded-lg p-4">
          <div class="text-2xl font-bold text-blue-600">${scoreResult.scores.TKP || 0}</div>
          <div class="text-sm text-blue-800">TKP</div>
        </div>
        <div class="text-center bg-orange-50 rounded-lg p-4">
          <div class="text-3xl font-bold text-orange-600">${scoreResult.scores.total || 0}</div>
          <div class="text-sm text-orange-800">Total</div>
        </div>
      </div>
      
      <div class="text-center space-y-4">
        <p class="text-gray-600">
          Untuk melihat hasil lengkap dan analisis detail, 
          kunjungi halaman hasil dengan menggunakan nama: <strong>${participantInfo.name}</strong>
        </p>
        
        <div class="flex justify-center gap-4">
          <button onclick="window.open('/result.html', '_blank')" class="px-6 py-3 bg-blue-500 hover:bg-blue-600 text-white rounded-full font-medium">
            📊 Lihat Detail Hasil
          </button>
          <button onclick="location.reload()" class="px-6 py-3 bg-green-500 hover:bg-green-600 text-white rounded-full font-medium">
            🏠 Kembali ke Beranda
          </button>
        </div>
        
        <p class="text-xs text-gray-500">
          Simpan nama Anda untuk melihat hasil kapan saja di kemudian hari
        </p>
      </div>
    </div>
  `;
  
  document.body.appendChild(modal);
}

async function checkParticipant(name, email) {
  try {
    const res = await fetch('/check-participant', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email })
    });
    
    const result = await res.json();
    return result;
  } catch (error) {
    return { canStart: true }; // Allow if can't check (fallback)
  }
}

// Start button event listener
document.getElementById('startBtn').addEventListener('click', async ()=>{
  const name = document.getElementById('nameInput').value.trim();
  const email = document.getElementById('emailInput').value.trim();
  
  if(!name){ 
    alert('Silakan masukkan nama.'); 
    return; 
  }
  
  // Show loading state
  const startBtn = document.getElementById('startBtn');
  const originalText = startBtn.textContent;
  startBtn.textContent = 'Memeriksa...';
  startBtn.disabled = true;
  
  // Check if participant can start
  const checkResult = await checkParticipant(name, email);
  
  // Reset button
  startBtn.textContent = originalText;
  startBtn.disabled = false;
  
  if (!checkResult.canStart) {
    alert(checkResult.message || 'Anda tidak dapat mengerjakan test ini lagi.');
    return;
  }
  
  // Store participant info
  participant.name = name;
  participant.email = email;
  
  // Hide landing page and show test interface
  document.getElementById('landing').classList.add('hidden');
  document.getElementById('app').classList.remove('hidden');
  document.getElementById('participantName').textContent = name;
  
  // Start session tracking
  try {
    await fetch('/start-session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email })
    });
  } catch (error) {
    console.log('Session tracking failed:', error);
    // Continue even if session tracking fails
  }
  
  startTimer();
  loadQuestions();
});

// Try to reload saved answers on page load
try {
  const saved = localStorage.getItem('onlinetest_answers');
  if(saved) {
    answers = JSON.parse(saved);
  }
} catch (e) {
  // localStorage not available or corrupted
  answers = {};
}