// State variables
let adviceList = [];
let userMoods = [];
let selectedKeyword = "";
let currentAdvice = null;

// Default API Key provided by user
const DEFAULT_API_KEY = "AQ.Ab8RN6KzsKcFwQiFMtM0lyF9Zj8GV-dem9iKlxd6X9mJ131gYg";

// DOM Elements
const moodForm = document.getElementById('moodForm');
const userNameInput = document.getElementById('userName');
const moodDetailInput = document.getElementById('moodDetail');
const moodSelectBtns = document.querySelectorAll('.mood-select-btn');
const submitBtn = document.getElementById('submitBtn');

const adviceCard = document.getElementById('adviceCard');
const adviceText = document.getElementById('adviceText');
const adviceAuthor = document.getElementById('adviceAuthor');
const adviceTag = document.getElementById('adviceTag');

const copyBtn = document.getElementById('copyBtn');
const reRecommendBtn = document.getElementById('reRecommendBtn');
const historyBody = document.getElementById('historyBody');
const toast = document.getElementById('toast');

// API Settings Elements
const apiKeyInput = document.getElementById('apiKeyInput');
const saveApiKeyBtn = document.getElementById('saveApiKeyBtn');
const downloadCsvBtn = document.getElementById('downloadCsvBtn');
const settingsToggle = document.getElementById('settingsToggle');
const settingsPanel = document.querySelector('.api-settings-panel');
const settingsBody = document.getElementById('settingsBody');

// Initialize the app
window.addEventListener('DOMContentLoaded', async () => {
  initApiKey();
  setupEventListeners();
  await loadAdvice();
  loadMoodHistory();
});

// Initialize API Key in LocalStorage
function initApiKey() {
  let storedKey = localStorage.getItem('gemini_api_key');
  if (!storedKey) {
    localStorage.setItem('gemini_api_key', DEFAULT_API_KEY);
    storedKey = DEFAULT_API_KEY;
  }
  apiKeyInput.value = storedKey;
}

// Setup Event Listeners
function setupEventListeners() {
  // Toggle Settings Panel
  settingsToggle.addEventListener('click', () => {
    const isOpen = settingsPanel.classList.toggle('open');
    settingsBody.style.display = isOpen ? 'block' : 'none';
  });

  // Mood Selector Buttons
  moodSelectBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const keyword = btn.getAttribute('data-keyword');
      moodSelectBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      selectedKeyword = keyword;
      
      // If API key is set, generate personalized advice on click
      const apiKey = localStorage.getItem('gemini_api_key');
      if (apiKey && apiKey !== '') {
        const name = userNameInput.value.trim() || "익명";
        const detail = moodDetailInput.value.trim();
        generateAIAdvice(apiKey, name, keyword, detail);
      } else {
        recommendAdvice(keyword);
      }
    });
  });

  // Save API Key
  saveApiKeyBtn.addEventListener('click', () => {
    const key = apiKeyInput.value.trim();
    localStorage.setItem('gemini_api_key', key);
    showToast('API 키가 저장되었습니다.');
  });

  // Download CSV
  downloadCsvBtn.addEventListener('click', () => {
    exportToCSV();
  });

  // Form Submission
  moodForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const name = userNameInput.value.trim();
    const detail = moodDetailInput.value.trim();
    
    if (!name) {
      showToast('이름을 입력해주세요.');
      return;
    }
    
    if (!selectedKeyword) {
      showToast('오늘의 감정 키워드를 선택해주세요.');
      return;
    }
    
    submitBtn.disabled = true;
    const originalText = submitBtn.innerHTML;
    submitBtn.innerHTML = `<span class="btn-icon">⏳</span> 기록 중...`;

    try {
      // 1. Save locally in browser
      saveMoodLocally(name, selectedKeyword, detail);
      
      // 2. Call Gemini API if key is set, otherwise fallback to static CSV advice
      const apiKey = localStorage.getItem('gemini_api_key');
      if (apiKey && apiKey !== '') {
        await generateAIAdvice(apiKey, name, selectedKeyword, detail);
      } else {
        recommendAdvice(selectedKeyword);
      }
      
      showToast('감정이 성공적으로 기록되었습니다!');
      moodDetailInput.value = ''; // clear details
      loadMoodHistory(); // refresh history table
    } catch (error) {
      console.error('Error saving mood/generating advice:', error);
      showToast(`오류 발생: ${error.message}`);
      // Fallback
      recommendAdvice(selectedKeyword);
    } finally {
      submitBtn.disabled = false;
      submitBtn.innerHTML = originalText;
    }
  });

  // Re-recommend button
  reRecommendBtn.addEventListener('click', () => {
    if (selectedKeyword) {
      const apiKey = localStorage.getItem('gemini_api_key');
      if (apiKey && apiKey !== '') {
        const name = userNameInput.value.trim() || "익명";
        const detail = moodDetailInput.value.trim();
        generateAIAdvice(apiKey, name, selectedKeyword, detail);
      } else {
        recommendAdvice(selectedKeyword);
      }
    }
  });

  // Copy button
  copyBtn.addEventListener('click', () => {
    if (!currentAdvice) return;
    const textToCopy = `"${currentAdvice.content}"\n- ${currentAdvice.author} [${currentAdvice.keyword}]`;
    navigator.clipboard.writeText(textToCopy)
      .then(() => showToast('조언이 클립보드에 복사되었습니다.'))
      .catch(err => console.error('Failed to copy text: ', err));
  });
}

// Load advice.csv via standard Fetch API
async function loadAdvice() {
  try {
    const response = await fetch('advice.csv');
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    const csvData = await response.text();
    const parsedRows = parseCSV(csvData);
    
    adviceList = parsedRows.slice(1).map(row => ({
      keyword: row[0]?.trim() || '',
      content: row[1]?.trim() || '',
      author: row[2]?.trim() || ''
    })).filter(item => item.keyword && item.content);

    console.log(`Successfully loaded ${adviceList.length} advice entries from advice.csv.`);
  } catch (error) {
    console.error('Error loading advice.csv:', error);
    adviceText.innerHTML = `<span style="color: #ef4444;">조언 데이터를 불러오지 못했습니다.</span><br><span style="font-size: 0.9rem; color: var(--text-muted);">advice.csv 파일이 웹서버 경로에 존재해야 합니다. (${error.message})</span>`;
  }
}

// Load Mood History from LocalStorage
function loadMoodHistory() {
  try {
    const rawData = localStorage.getItem('user_moods');
    if (!rawData) {
      userMoods = [];
    } else {
      userMoods = JSON.parse(rawData);
    }
    renderHistory([...userMoods].reverse());
  } catch (error) {
    console.error('Error loading mood history from localStorage:', error);
    historyBody.innerHTML = `<tr><td colspan="4" class="no-data" style="color: #ef4444;">기록을 로드하지 못했습니다: ${error.message}</td></tr>`;
  }
}

// Save Mood Entry locally
function saveMoodLocally(name, emotion, detail) {
  const timestamp = new Date().toLocaleString('ko-KR');
  const newEntry = { name, emotion, detail, date: timestamp };
  userMoods.push(newEntry);
  localStorage.setItem('user_moods', JSON.stringify(userMoods));
}

// Render history to UI table
function renderHistory(moods) {
  if (moods.length === 0) {
    historyBody.innerHTML = `<tr><td colspan="4" class="no-data">아직 기록된 감정이 없습니다. 첫 하루를 기록해 보세요!</td></tr>`;
    return;
  }

  historyBody.innerHTML = moods.map(m => {
    const name = escapeHtml(m.name);
    const detail = escapeHtml(m.detail) || '<span style="color: var(--text-muted); font-style: italic;">내용 없음</span>';
    const date = escapeHtml(m.date);
    const emotionClass = escapeHtml(m.emotion);

    return `
      <tr>
        <td><strong>${name}</strong></td>
        <td><span class="mood-badge ${emotionClass}">${m.emotion}</span></td>
        <td title="${m.detail}">${detail}</td>
        <td style="color: var(--text-muted); font-size: 0.75rem;">${date}</td>
      </tr>
    `;
  }).join('');
}

// Recommend static advice
function recommendAdvice(keyword) {
  const filtered = adviceList.filter(a => a.keyword === keyword);

  if (filtered.length === 0) {
    displayAdvice({
      content: '해당 키워드로 등록된 조언이 없습니다.',
      author: '시스템',
      keyword: '안내'
    }, false);
    return;
  }

  let selected;
  if (filtered.length > 1 && currentAdvice) {
    const candidates = filtered.filter(a => a.content !== currentAdvice.content);
    selected = candidates[Math.floor(Math.random() * candidates.length)];
  } else {
    selected = filtered[Math.floor(Math.random() * filtered.length)];
  }

  currentAdvice = selected;
  displayAdvice(selected, false);
}

// Generate Personalized Advice using Gemini API in browser
async function generateAIAdvice(apiKey, name, emotion, detail) {
  // Show loading state in card
  adviceCard.classList.remove('active');
  adviceText.innerHTML = `<span class="btn-icon">⏳</span> Gemini AI가 따뜻한 위로글을 생성하고 있습니다...`;
  adviceAuthor.textContent = '';
  adviceTag.textContent = '';
  
  try {
    const prompt = `너는 마음을 치유하는 따뜻한 심리 상담가이자 문학가야.
사용자가 자신의 이름과 현재 감정 상태, 그리고 상세한 심정을 적었어. 이 사용자를 위로하고 격려하며, 상황에 맞는 조언을 문학적이고 따뜻하게 작성해줘.

사용자 정보:
- 이름: ${name}
- 오늘의 감정 키워드: ${emotion}
- 상세 심정: ${detail || '작성하지 않음'}

답변 가이드라인:
1. 사용자 이름(${name}님)을 다정하게 부르며 첫 문장을 시작해줘.
2. 2~3문장 정도로 너무 길지 않고 마음에 깊이 남도록 따뜻하고 정중한 어조(해요체)로 위로와 조언을 해줘.
3. 조언의 마지막에 따뜻한 조언에 어울리는 한 줄의 희망적인 메시지를 요약해서 덧붙여줘.
4. 조언 끝에 출처나 작성자를 "인공지능 마음 상담소" 또는 적절한 응원의 이름으로 표시해줘.
5. 마크다운 기호(예: **, *, # 등)는 생략하고 줄바꿈만 사용해서 깔끔한 텍스트로만 제공해줘.`;

    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] })
    });

    if (!response.ok) {
      const errJson = await response.json().catch(() => ({}));
      throw new Error(errJson.error?.message || `HTTP ${response.status}`);
    }

    const resData = await response.json();
    const aiText = resData.candidates?.[0]?.content?.parts?.[0]?.text;
    
    if (!aiText) {
      throw new Error('Gemini API 응답 구조가 유효하지 않습니다.');
    }

    const adviceObj = {
      content: aiText.trim(),
      author: '인공지능 마음 상담소 (Gemini)',
      keyword: `${emotion} (AI)`
    };

    currentAdvice = adviceObj;
    displayAdvice(adviceObj, true);
  } catch (error) {
    console.error('Gemini API Fetch Error:', error);
    showToast(`AI 조언 생성 실패: ${error.message}. 기본 조언을 로드합니다.`);
    // Fallback to static advice
    recommendAdvice(emotion);
  }
}

// Display advice with fade animations
function displayAdvice(advice, isAI) {
  adviceText.style.opacity = '0';
  adviceText.style.transform = 'translateY(-10px)';
  
  const meta = adviceCard.querySelector('.advice-meta');
  if (meta) {
    meta.style.opacity = '0';
    meta.style.transform = 'translateY(10px)';
  }

  setTimeout(() => {
    adviceText.textContent = advice.content;
    adviceAuthor.textContent = advice.author;
    adviceTag.textContent = advice.keyword;
    
    if (isAI) {
      adviceTag.style.borderColor = '#c5a059';
      adviceTag.style.color = '#c5a059';
    } else {
      adviceTag.style.borderColor = 'rgba(255, 255, 255, 0.08)';
      adviceTag.style.color = 'var(--text-muted)';
    }

    adviceCard.classList.add('active');

    adviceText.style.opacity = '1';
    adviceText.style.transform = 'translateY(0)';
    
    if (meta) {
      meta.style.opacity = '1';
      meta.style.transform = 'translateY(0)';
    }

    copyBtn.disabled = false;
    reRecommendBtn.disabled = false;
  }, 200);
}

// Export LocalStorage History to CSV File Download
function exportToCSV() {
  if (userMoods.length === 0) {
    showToast('다운로드할 감정 기록이 없습니다.');
    return;
  }

  // Helper to escape CSV fields
  function escapeCSV(val) {
    if (!val) return '';
    let escaped = val.toString().replace(/"/g, '""');
    if (escaped.includes(',') || escaped.includes('\n') || escaped.includes('\r') || escaped.includes('"')) {
      return `"${escaped}"`;
    }
    return escaped;
  }

  let csvContent = "\ufeff"; // UTF-8 BOM to display Korean correctly in Excel
  csvContent += "이름,감정,상세감정,날짜\n";

  userMoods.forEach(m => {
    csvContent += `${escapeCSV(m.name)},${escapeCSV(m.emotion)},${escapeCSV(m.detail)},${escapeCSV(m.date)}\n`;
  });

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute("download", "user_moods.csv");
  link.style.visibility = 'hidden';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  
  showToast('user_moods.csv 파일이 다운로드되었습니다.');
}

// Show Toast Notification
function showToast(message) {
  toast.textContent = message;
  toast.classList.add('show');
  
  if (window.toastTimeout) {
    clearTimeout(window.toastTimeout);
  }
  
  window.toastTimeout = setTimeout(() => {
    toast.classList.remove('show');
  }, 2500);
}

// Helper to escape HTML characters
function escapeHtml(text) {
  if (!text) return '';
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

// Robust CSV Parser
function parseCSV(text) {
  const lines = [];
  let row = [""];
  let insideQuote = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const nextChar = text[i + 1];

    if (char === '"') {
      if (insideQuote && nextChar === '"') {
        row[row.length - 1] += '"';
        i++;
      } else {
        insideQuote = !insideQuote;
      }
    } else if (char === ',' && !insideQuote) {
      row.push("");
    } else if ((char === '\r' || char === '\n') && !insideQuote) {
      if (char === '\r' && nextChar === '\n') {
        i++;
      }
      if (row.length > 1 || row[0] !== "") {
        lines.push(row);
      }
      row = [""];
    } else {
      row[row.length - 1] += char;
    }
  }
  
  if (row.length > 1 || row[0] !== "") {
    lines.push(row);
  }
  
  return lines;
}
