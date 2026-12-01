# Spotify Song Share

A setup page for two iOS shortcuts that text a friend the Apple Music link for the song playing on your Spotify.

- Sign-in uses Spotify's PKCE flow in the browser. There is no client secret.
- Redirect URI to register in your Spotify app: `https://adboyd3.github.io/spotify-song-share/callback/`
- This repo contains no personal data. Personal settings travel only in the `#` part of each person's private link, which browsers do not send to the server.
