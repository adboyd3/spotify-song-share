# Spotify Song Share: design

## Brief
- Subject: a one-time setup page (plus a 6-monthly renewal) for the "Current Song to Alex" shortcut.
- Audience: one friend at a time, on an iPhone, not technical. Sent a private link by Alex.
- Job: get them from link to working Control Center button in about 5 minutes without help.
- Constraints: static files on GitHub Pages, no build step, all app.js hooks kept. The only third-party request is a progress ping to ntfy.sh (step names and Spotify error codes, never the number, key, Client ID or tokens).
- Reference the owner gave: ElevenLabs (quiet, premium, monochrome, crisp type, generous space).

## Concept
Three candidates:
1. **Turntable** (profession's material). The page is a turntable between your Spotify and your friend; a record spins while you set it up. Anchor: the thing being shared is a song. Originality 4, fit 5, feasibility 5, portability 2.
2. **Signal path** (formal system). A single line runs from the Spotify dot through each step to the friend's name. Originality 3, fit 4, feasibility 5, portability 3.
3. **Liner notes** (place/culture). Setup steps styled as an album's liner notes and track list. Originality 4, fit 3, feasibility 4, portability 2.

Picked 1, with the step rail from 2 doing the wayfinding: the record gives the page one memorable object; the rail keeps a non-technical person oriented.

```
Idea:        Setting this up puts a record on: the disc keeps turning while you work through four steps.
Metaphor:    a turntable, quiet and well made
Signature:   the record: grooves, a green label, a slow idle spin; it spins up and the label glows when Shortcuts takes over
Emotion:     calm, "this is simple and someone made it properly"
Motion verb: settle like a needle drop (short, soft ease-out, small distances)
Screenshot:  the record above "Hi Ryan, let's get your songs to Alex"
```

## System
- Palette: ground #f6f6f3 (warm paper white), ink #0e0e0d, muted #6d6d68, line #e4e4df, accent #1ed760 (Spotify green, only on the record label, the active rail node and focus rings), curtain #0e0e0d.
- Type: Satoshi (Fontshare, self-hosted). 900 for display at -0.045em, 500 body 17px/1.55, 700 for labels. Fluid display clamp(2.4rem, 8vw, 4.6rem).
- Grid: one column of 34rem on phones; on wide screens a 5/7 split with the record and title sticky on the left.
- Shape: cards 24px radius; every button and input is a full pill.
- Motion: one ease cubic-bezier(.2,.7,.1,1); 180ms for buttons, 600ms for the record spin-up; idle spin 28s per turn; all off under reduced motion.
- Buttons: primary is a black pill whose white arrow slides on press; secondary is a white pill with a hairline border that lifts on press. Hover only refines; nothing depends on hover (touch first).
- Genericness check: a generic model would make a dark green Spotify clone with glass cards. Changed to light paper ground with green only on the record label, so it reads as a quiet utility, not a Spotify knock-off.
- Idle: the record turns slowly; that is the page's only ambient motion.

## Revision 2026-12-01 (Alex's direction)
- Background: grainy gradient ported from noiseandgradient.com's own shader (bg.js), colors #ed625d #42b6c6 #f79f88 #b2dfe6 #03232d, chaos 0.4, grain 0.35, fixed seed 8 so every visit looks the same. Drawn once with WebGL; CSS gradient fallback.
- UI is flat: navy panels, white text, white and coral pill buttons, no shadows, no glass. The record is removed.
- Fonts match the VOLPB site: Bitter (headings) and Public Sans (text), self-hosted.
