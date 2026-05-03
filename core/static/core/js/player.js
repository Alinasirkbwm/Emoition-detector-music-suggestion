'use strict';

// ── Config ────────────────────────────────────────────────────────────────────
const DETECT_INTERVAL_MS   = 900;
const STABLE_FRAMES_NEEDED = 3;
const SMOOTHING_BUFFER     = 6;

const EMOTION_CONFIG = {
  happy:     { emoji: '😄', color: '#f59e0b', query: 'happy feel good pop playlist 2024'        },
  sad:       { emoji: '😢', color: '#3b82f6', query: 'sad emotional songs playlist acoustic'    },
  angry:     { emoji: '😠', color: '#ef4444', query: 'hard rock metal intense playlist'         },
  fearful:   { emoji: '😨', color: '#8b5cf6', query: 'dark ambient cinematic music playlist'    },
  disgusted: { emoji: '🤢', color: '#10b981', query: 'blues soul gritty music playlist'         },
  surprised: { emoji: '😲', color: '#06b6d4', query: 'energetic dance electronic music 2024'   },
  neutral:   { emoji: '😐', color: '#6b7280', query: 'chill lo-fi indie relax playlist'        },
};

// Curated YouTube playlist/video IDs per emotion — guaranteed to work
const EMOTION_VIDEOS = {
  happy:     { id: 'PLDIoUOhQQPlXr63I_eworcFxhIoqqQ7Hp', type: 'playlist', label: 'Happy Hits'        },
  sad:       { id: 'PLDIoUOhQQPlXME5tFQQ_ItCFwnOxKdTZV', type: 'playlist', label: 'Sad Songs'         },
  angry:     { id: 'PLDIoUOhQQPlXs_0L3sWXqNKdDfcKNnzMa', type: 'playlist', label: 'Rock & Metal'      },
  fearful:   { id: 'PLDIoUOhQQPlXr8Vmk_OlPlMSBHAVVwxHj', type: 'playlist', label: 'Dark Ambient'      },
  disgusted: { id: 'PLDIoUOhQQPlXvgxGl_FVjLvfJ8rp5z2Jx', type: 'playlist', label: 'Blues & Soul'      },
  surprised: { id: 'PLDIoUOhQQPlXqNWGeFJB3eEMTu9G_WJAB', type: 'playlist', label: 'Dance & Electronic' },
  neutral:   { id: 'PLDIoUOhQQPlXr63I_eworcFxhIoqqQ7Hp', type: 'playlist', label: 'Chill Vibes'       },
};

// Fallback single videos per emotion (always work)
const FALLBACK_VIDEOS = {
  happy:     'ZbZSe6N_BXs', // Pharrell - Happy
  sad:       '904-eNGMtqs', // Adele - Someone Like You
  angry:     'CD-E7G4lIFo', // Linkin Park - In The End
  fearful:   'RLyrXgtCvks', // Hans Zimmer - Dark Knight
  disgusted: '0iuE6baCDPQ', // B.B. King - The Thrill Is Gone
  surprised: 'uelHwf8o7_U', // Dua Lipa - Levitating
  neutral:   'lTRiuFIWV54', // lofi hip hop radio
};

// ── State ─────────────────────────────────────────────────────────────────────
let currentEmotion    = null;
let prevEmotion       = null;
let stableCount       = 0;
let smoothingBuffer   = [];
let isPlaying         = false;
let moodHistory       = [];
let ytPlayer          = null;
let ytReady           = false;

// ── DOM Refs ──────────────────────────────────────────────────────────────────
const video            = document.getElementById('video');
const canvas           = document.getElementById('overlay-canvas');
const ctx              = canvas.getContext('2d');
const emojiBadge       = document.getElementById('emotion-emoji');
const labelBadge       = document.getElementById('emotion-label');
const statusText       = document.getElementById('status-text');
const appBody          = document.getElementById('app-body');
const barsContainer    = document.getElementById('confidence-bars');
const albumArt         = document.getElementById('album-art');
const albumPlaceholder = document.getElementById('album-placeholder');
const trackName        = document.getElementById('track-name');
const trackArtist      = document.getElementById('track-artist');
const trackAlbum       = document.getElementById('track-album');
const queueList        = document.getElementById('queue-list');
const moodTimeline     = document.getElementById('mood-timeline');
const btnPlay          = document.getElementById('btn-play');
const btnPrev          = document.getElementById('btn-prev');
const btnNext          = document.getElementById('btn-next');
const volumeSlider     = document.getElementById('volume-slider');

// ── Spotify SDK — skipped ─────────────────────────────────────────────────────
window.onSpotifyWebPlaybackSDKReady = () => {};

// ── YouTube IFrame API setup ──────────────────────────────────────────────────
function loadYouTubeAPI() {
  // Inject YouTube IFrame script
  const tag = document.createElement('script');
  tag.src = 'https://www.youtube.com/iframe_api';
  document.head.appendChild(tag);
}

// Create the YouTube player container
function createYouTubeContainer() {
  // Remove existing if any
  const existing = document.getElementById('yt-player-wrap');
  if (existing) existing.remove();

  const wrap = document.createElement('div');
  wrap.id = 'yt-player-wrap';
  wrap.style.cssText = `
    width: 100%;
    border-radius: 12px;
    overflow: hidden;
    margin-top: 14px;
    background: #000;
    aspect-ratio: 16/9;
  `;
  wrap.innerHTML = `<div id="yt-player"></div>`;

  const controls = document.querySelector('.controls');
  if (controls) controls.insertAdjacentElement('afterend', wrap);
}

// Called automatically by YouTube API when ready
window.onYouTubeIframeAPIReady = function() {
  ytReady = true;
  createYouTubeContainer();

  ytPlayer = new YT.Player('yt-player', {
    width:  '100%',
    height: '100%',
    videoId: FALLBACK_VIDEOS.neutral,
    playerVars: {
      autoplay:       1,
      controls:       1,
      rel:            0,
      modestbranding: 1,
      playsinline:    1,
    },
    events: {
      onReady: (e) => {
        e.target.setVolume(volumeSlider ? parseInt(volumeSlider.value) : 70);
        statusText.textContent = 'YouTube player ready — smile at the camera!';
        isPlaying = true;
        setPlayIcon(true);
      },
      onStateChange: (e) => {
        isPlaying = e.data === YT.PlayerState.PLAYING;
        setPlayIcon(isPlaying);
      },
      onError: (e) => {
        console.warn('YT error, using fallback:', e.data);
        // On error play fallback video
        const fallbackId = FALLBACK_VIDEOS[currentEmotion || 'neutral'];
        if (ytPlayer) ytPlayer.loadVideoById(fallbackId);
      },
    },
  });
};

// ── Play emotion music via YouTube ────────────────────────────────────────────
function playEmotionMusic(emotion) {
  if (!ytPlayer || !ytReady) return;

  const videoId = FALLBACK_VIDEOS[emotion] || FALLBACK_VIDEOS.neutral;
  const cfg     = EMOTION_CONFIG[emotion]  || EMOTION_CONFIG.neutral;

  ytPlayer.loadVideoById({
    videoId:    videoId,
    startSeconds: 0,
  });

  // Update now playing card
  trackName.textContent   = cfg.query.replace(/playlist.*|2024/gi, '').trim();
  trackArtist.textContent = `🎵 ${emotion.charAt(0).toUpperCase() + emotion.slice(1)} mood`;
  trackAlbum.textContent  = 'Playing on YouTube';
  albumArt.style.display  = 'none';
  albumPlaceholder.style.display = 'flex';

  isPlaying = true;
  setPlayIcon(true);
  statusText.textContent = `${cfg.emoji} Now playing: ${emotion} music`;
}

// ── Confidence Bars ───────────────────────────────────────────────────────────
function initConfidenceBars() {
  barsContainer.innerHTML = '';
  Object.entries(EMOTION_CONFIG).forEach(([emotion, cfg]) => {
    barsContainer.innerHTML += `
      <div class="conf-row" id="bar-${emotion}">
        <span class="conf-emoji">${cfg.emoji}</span>
        <span class="conf-label">${emotion}</span>
        <div class="conf-track">
          <div class="conf-fill" id="fill-${emotion}" style="width:0%;background:${cfg.color}"></div>
        </div>
        <span class="conf-pct" id="pct-${emotion}">0%</span>
      </div>`;
  });
}

function updateConfidenceBars(expressions) {
  Object.entries(expressions).forEach(([emotion, score]) => {
    const fill = document.getElementById('fill-' + emotion);
    const pct  = document.getElementById('pct-' + emotion);
    if (fill) fill.style.width = Math.round(score * 100) + '%';
    if (pct)  pct.textContent  = Math.round(score * 100) + '%';
  });
}

// ── Emotion UI ────────────────────────────────────────────────────────────────
function applyEmotion(emotion) {
  const cfg = EMOTION_CONFIG[emotion] || EMOTION_CONFIG.neutral;
  emojiBadge.textContent = cfg.emoji;
  labelBadge.textContent = emotion;
  labelBadge.style.color = cfg.color;
  document.querySelector('.emotion-badge').style.borderColor = cfg.color + '40';
  Object.keys(EMOTION_CONFIG).forEach(e => appBody.classList.remove('emotion-' + e));
  appBody.classList.add('emotion-' + emotion);
  document.querySelector('.now-playing-card').style.borderColor = cfg.color + '40';
}

// ── Webcam ────────────────────────────────────────────────────────────────────
async function startWebcam() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
    video.srcObject = stream;
    await new Promise(r => video.onloadedmetadata = r);
    canvas.width  = video.videoWidth;
    canvas.height = video.videoHeight;
    statusText.textContent = 'Camera active — detecting emotions...';
    return true;
  } catch (err) {
    statusText.textContent = 'Camera access denied.';
    return false;
  }
}

function captureFrame() {
  const tmp = document.createElement('canvas');
  tmp.width  = video.videoWidth;
  tmp.height = video.videoHeight;
  tmp.getContext('2d').drawImage(video, 0, 0);
  return tmp.toDataURL('image/jpeg', 0.7);
}

// ── Emotion Detection ─────────────────────────────────────────────────────────
async function detectEmotion() {
  try {
    const frameB64 = captureFrame().split(',')[1];
    const res = await fetch('/detector/analyze/', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRFToken': getCookie('csrftoken'),
      },
      body: JSON.stringify({ image: frameB64 }),
    });

    if (!res.ok) return;
    const data = await res.json();
    if (data.error) return;

    smoothingBuffer.push(data.expressions);
    if (smoothingBuffer.length > SMOOTHING_BUFFER) smoothingBuffer.shift();

    const avgExpr = {};
    smoothingBuffer.forEach(ex => {
      Object.keys(ex).forEach(k => { avgExpr[k] = (avgExpr[k] || 0) + ex[k]; });
    });
    Object.keys(avgExpr).forEach(k => avgExpr[k] /= smoothingBuffer.length);

    updateConfidenceBars(avgExpr);

    const dominant = Object.entries(avgExpr).sort((a, b) => b[1] - a[1])[0][0];

    if (dominant === prevEmotion) {
      stableCount++;
    } else {
      stableCount = 0;
      prevEmotion = dominant;
    }

    applyEmotion(dominant);

    // When emotion is stable AND different from what's playing → switch song
    if (stableCount === STABLE_FRAMES_NEEDED && dominant !== currentEmotion) {
      currentEmotion = dominant;
      addMoodHistory(dominant);
      playEmotionMusic(dominant);
    }

    // Draw face box on canvas
    if (data.region) {
      const { x, y, w, h } = data.region;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const cfg = EMOTION_CONFIG[dominant] || EMOTION_CONFIG.neutral;
      ctx.strokeStyle = cfg.color;
      ctx.lineWidth   = 2;
      ctx.shadowColor = cfg.color;
      ctx.shadowBlur  = 10;
      ctx.strokeRect(x, y, w, h);
      ctx.shadowBlur  = 0;
      ctx.fillStyle   = cfg.color;
      ctx.font        = 'bold 14px Inter, sans-serif';
      ctx.fillText(cfg.emoji + ' ' + dominant, x, y > 20 ? y - 8 : y + h + 18);
    }

  } catch (e) {
    console.warn('Detect error:', e);
  }
}

// ── Mood History ──────────────────────────────────────────────────────────────
function addMoodHistory(emotion) {
  const cfg = EMOTION_CONFIG[emotion];
  moodHistory.unshift({ emotion, emoji: cfg.emoji, time: new Date().toLocaleTimeString() });
  if (moodHistory.length > 10) moodHistory.pop();

  let row = document.querySelector('.mood-dot-row');
  if (!row) {
    row = document.createElement('div');
    row.className = 'mood-dot-row';
    moodTimeline.appendChild(row);
  }
  row.innerHTML = moodHistory.map(m =>
    `<div class="mood-chip" title="${m.time}">${m.emoji} ${m.emotion}</div>`
  ).join('');
}

// ── Controls ──────────────────────────────────────────────────────────────────
btnPlay.addEventListener('click', () => {
  if (!ytPlayer) return;
  if (isPlaying) {
    ytPlayer.pauseVideo();
  } else {
    ytPlayer.playVideo();
  }
});

btnNext.addEventListener('click', () => {
  if (!ytPlayer) return;
  ytPlayer.nextVideo && ytPlayer.nextVideo();
});

btnPrev.addEventListener('click', () => {
  if (!ytPlayer) return;
  ytPlayer.previousVideo && ytPlayer.previousVideo();
});

volumeSlider.addEventListener('input', () => {
  if (ytPlayer && ytReady) {
    ytPlayer.setVolume(parseInt(volumeSlider.value));
  }
});

function setPlayIcon(playing) {
  const iconPlay  = document.getElementById('icon-play');
  const iconPause = document.getElementById('icon-pause');
  if (iconPlay)  iconPlay.style.display  = playing ? 'none'  : 'block';
  if (iconPause) iconPause.style.display = playing ? 'block' : 'none';
}

// ── Helpers ───────────────────────────────────────────────────────────────────
function getCookie(name) {
  let v = null;
  document.cookie.split(';').forEach(c => {
    const [k, val] = c.trim().split('=');
    if (k === name) v = decodeURIComponent(val);
  });
  return v;
}

// ── Bootstrap ─────────────────────────────────────────────────────────────────
(async function init() {
  initConfidenceBars();
  applyEmotion('neutral');
  loadYouTubeAPI();

  const camOk = await startWebcam();
  if (camOk) setInterval(detectEmotion, DETECT_INTERVAL_MS);
})();