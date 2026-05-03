# Emotion Music Player — Django + DeepFace + Spotify

A full-stack Django web app that detects your **real-time facial emotions**
via your webcam and automatically plays Spotify music that matches your mood.

---

## Features

- Live webcam emotion detection powered by **DeepFace** (Python)
- 7 emotions: happy, sad, angry, fearful, disgusted, surprised, neutral
- Spotify OAuth 2.0 login with automatic token refresh
- Music recommendations via **Spotify Recommendations API** (valence + energy targeting)
- Full playback controls via **Spotify Web Playback SDK**
- Animated confidence bars for all 7 emotions
- Face bounding box overlay on webcam feed
- UI color theme shifts per emotion
- Mood history timeline
- Responsive design

---

## Requirements

- Python 3.9+
- A **Spotify Premium** account (required for Web Playback SDK)
- A Spotify Developer app (free to create)

---

## Quick Start

### 1. Clone / unzip the project

```bash
cd emotion_music_player
```

### 2. Create virtual environment

```bash
python -m venv venv

# Linux / Mac
source venv/bin/activate

# Windows
venv\Scripts\activate
```

### 3. Install dependencies

```bash
pip install -r requirements.txt
```

> **Note:** DeepFace will automatically download model weights (~500MB) on first use.
> This is a one-time download.

### 4. Set up Spotify Developer App

1. Go to https://developer.spotify.com/dashboard
2. Click **Create App**
3. Set **Redirect URI** to: `http://localhost:8000/spotify/callback/`
4. Copy your **Client ID** and **Client Secret**

### 5. Configure environment variables

```bash
cp .env.example .env
# Edit .env and fill in your Spotify credentials
```

Or export directly:

```bash
export SPOTIFY_CLIENT_ID=your_client_id
export SPOTIFY_CLIENT_SECRET=your_client_secret
export SPOTIFY_REDIRECT_URI=http://localhost:8000/spotify/callback/
```

### 6. Run migrations and start server

```bash
python manage.py migrate
python manage.py runserver
```

### 7. Open the app

Navigate to **http://localhost:8000**

Click **Connect with Spotify** → authorize → you'll land on the player.

Allow webcam access when prompted. The app will start detecting emotions immediately.

---

## Project Structure

```
emotion_music_player/
├── emotion_music_player/       # Django project config
│   ├── settings.py
│   ├── urls.py
│   └── wsgi.py
│
├── core/                       # Main app — pages & UI
│   ├── templates/core/
│   │   ├── index.html          # Landing page
│   │   └── player.html         # Main player UI
│   ├── static/core/
│   │   ├── css/
│   │   │   ├── base.css
│   │   │   └── player.css
│   │   └── js/
│   │       └── player.js       # Webcam loop, Spotify SDK, UI
│   ├── views.py
│   └── urls.py
│
├── spotify_auth/               # Spotify OAuth app
│   ├── views.py                # login, callback, refresh, logout
│   └── urls.py
│
├── detector/                   # Emotion detection app
│   ├── views.py                # /detector/analyze/ — DeepFace endpoint
│   └── urls.py
│
├── requirements.txt
├── manage.py
└── .env.example
```

---

## How It Works

```
Webcam frame (JPEG)
       │
       ▼
POST /detector/analyze/
       │  Django view
       ▼
DeepFace.analyze(frame)
       │  Returns 7 emotion scores + dominant emotion
       ▼
JavaScript smooths over 6-frame buffer
       │  Picks dominant stable emotion (3+ frames)
       ▼
Spotify Recommendations API
       │  seed_genres + target_valence + target_energy
       ▼
Spotify Web Playback SDK
       │  Plays track in browser
       ▼
UI updates: emoji badge, confidence bars,
            color theme, album art, queue
```

---

## Emotion → Music Mapping

| Emotion    | Genre       | Valence | Energy |
|------------|-------------|---------|--------|
| Happy      | Pop         | 0.85    | 0.80   |
| Sad        | Acoustic    | 0.15    | 0.25   |
| Angry      | Metal       | 0.20    | 0.95   |
| Fearful    | Ambient     | 0.30    | 0.70   |
| Disgusted  | Blues       | 0.25    | 0.55   |
| Surprised  | Electronic  | 0.75    | 0.90   |
| Neutral    | Indie       | 0.50    | 0.50   |

---

## Troubleshooting

**Camera not working:**
- Make sure you're accessing via `http://localhost:8000` (not an IP address)
- HTTPS is required for production deployments

**DeepFace slow first run:**
- Models download automatically (~500MB). Subsequent runs are fast.

**Spotify playback not working:**
- Spotify Premium is required for the Web Playback SDK
- Make sure your redirect URI in the Spotify dashboard matches exactly

**`ModuleNotFoundError: No module named 'cv2'`:**
```bash
pip install opencv-python-headless
```

---

## Production Notes

- Change `SECRET_KEY` in settings.py
- Set `DEBUG = False`
- Configure a proper database (PostgreSQL)
- Use `gunicorn` as WSGI server
- Serve static files with nginx or WhiteNoise
- Store secrets in environment variables (never in code)
