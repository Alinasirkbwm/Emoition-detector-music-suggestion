import base64
import json
import time
import urllib.parse
import urllib.request

from django.conf import settings
from django.http import JsonResponse
from django.shortcuts import redirect


# ── OAuth helpers ─────────────────────────────────────────────────────────────

def _spotify_token_request(data: dict) -> dict:
    """POST to Spotify token endpoint with client credentials."""
    creds = f"{settings.SPOTIFY_CLIENT_ID}:{settings.SPOTIFY_CLIENT_SECRET}"
    b64   = base64.b64encode(creds.encode()).decode()

    body = urllib.parse.urlencode(data).encode()
    req  = urllib.request.Request(
        'https://accounts.spotify.com/api/token',
        data=body,
        headers={
            'Authorization': f'Basic {b64}',
            'Content-Type': 'application/x-www-form-urlencoded',
        },
        method='POST',
    )
    with urllib.request.urlopen(req) as resp:
        return json.loads(resp.read().decode())


# ── Views ─────────────────────────────────────────────────────────────────────

def spotify_login(request):
    """Redirect user to Spotify authorization page."""
    scopes = ' '.join([
    'streaming',
    'user-read-email',
    'user-read-private',
    'user-modify-playback-state',
    'user-read-playback-state',
    'user-read-currently-playing',
    ])
    params = urllib.parse.urlencode({
        'response_type': 'code',
        'client_id':     settings.SPOTIFY_CLIENT_ID,
        'scope':         scopes,
        'redirect_uri':  settings.SPOTIFY_REDIRECT_URI,
    })
    return redirect(f'https://accounts.spotify.com/authorize?{params}')


def spotify_callback(request):
    """Handle OAuth callback, exchange code for tokens, store in session."""
    code  = request.GET.get('code')
    error = request.GET.get('error')

    if error or not code:
        return redirect('/?error=spotify_denied')

    try:
        token_data = _spotify_token_request({
            'grant_type':   'authorization_code',
            'code':         code,
            'redirect_uri': settings.SPOTIFY_REDIRECT_URI,
        })

        request.session['spotify_access_token']  = token_data['access_token']
        request.session['spotify_refresh_token'] = token_data.get('refresh_token', '')
        request.session['spotify_token_expiry']  = int(time.time()) + token_data.get('expires_in', 3600)

    except Exception as exc:
        print(f'Spotify callback error: {exc}')
        return redirect('/?error=token_exchange_failed')

    return redirect('player')


def spotify_refresh(request):
    """Refresh access token using refresh token; return JSON."""
    refresh_token = request.session.get('spotify_refresh_token')
    if not refresh_token:
        return JsonResponse({'error': 'no_refresh_token'}, status=401)

    try:
        token_data = _spotify_token_request({
            'grant_type':    'refresh_token',
            'refresh_token': refresh_token,
        })
        request.session['spotify_access_token'] = token_data['access_token']
        request.session['spotify_token_expiry'] = int(time.time()) + token_data.get('expires_in', 3600)

        return JsonResponse({'access_token': token_data['access_token']})

    except Exception as exc:
        print(f'Refresh error: {exc}')
        return JsonResponse({'error': str(exc)}, status=500)


def spotify_logout(request):
    """Clear Spotify tokens from session."""
    for key in ('spotify_access_token', 'spotify_refresh_token', 'spotify_token_expiry'):
        request.session.pop(key, None)
    return redirect('index')


def spotify_token(request):
    """Return current token (or refresh if close to expiry) for JS consumption."""
    token   = request.session.get('spotify_access_token')
    expiry  = request.session.get('spotify_token_expiry', 0)

    if not token:
        return JsonResponse({'error': 'not_authenticated'}, status=401)

    # Auto-refresh if within 5 minutes of expiry
    if int(time.time()) > expiry - 300:
        return spotify_refresh(request)

    return JsonResponse({'access_token': token})
