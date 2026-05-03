from django.shortcuts import render, redirect


def index(request):
    """Landing page — connect Spotify or go to player."""
    token = request.session.get('spotify_access_token')
    return render(request, 'core/index.html', {'token': token})


def player(request):
    """Main player page — requires Spotify token."""
    token = request.session.get('spotify_access_token')
    if not token:
        return redirect('index')
    return render(request, 'core/player.html', {'token': token})
