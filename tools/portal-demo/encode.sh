#!/bin/sh
# Turns the newest recording of one walkthrough into the files the site serves, and writes its chapter list.
#   sh encode.sh clearance "Cleared. The gate opens"     (the second argument picks the poster: a caption's opening words)
#   sh encode.sh autopilot "The parachute test"
# Needs an ffmpeg with libx264 and libvpx-vp9 (FFMPEG=/path/to/ffmpeg to pick one).
set -eu
NAME=$1
POSTER_AT=$2
FF=${FFMPEG:-ffmpeg}
OUT=../../web/public/media
REC=/tmp/$NAME-demo-rec
SRC=$(ls -t $REC/*.webm | head -1)
mkdir -p "$OUT"
# The page is loaded and the first caption is up a moment after the recording starts: trim to there.
SS=$(node -e "const r=require('$REC/chapters.raw.json');console.log((r.offset+0.2).toFixed(2))")
POSTER=$(node -e "const r=require('$REC/chapters.raw.json');const m=r.marks.find(x=>x[1].startsWith(process.argv[1]));console.log((Number(m[0])+r.offset-($SS)+2.5).toFixed(2))" "$POSTER_AT")
"$FF" -y -loglevel error -ss "$SS" -i "$SRC" -c:v libx264 -preset slow -crf 26 -tune stillimage -pix_fmt yuv420p -movflags +faststart -an "$OUT/$NAME-walkthrough.mp4"
"$FF" -y -loglevel error -ss "$SS" -i "$SRC" -c:v libvpx-vp9 -b:v 0 -crf 40 -row-mt 1 -an "$OUT/$NAME-walkthrough.webm"
"$FF" -y -loglevel error -ss "$POSTER" -i "$OUT/$NAME-walkthrough.mp4" -frames:v 1 -q:v 3 "$OUT/$NAME-walkthrough-poster.jpg"
node -e "
const r = require('$REC/chapters.raw.json');
const ss = $SS;
const mmss = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
const chapters = r.chapters.map((c, i) => { const t = i === 0 ? 0 : Math.max(0, c.t + r.offset - ss); return { start: mmss(t), seconds: Math.round(t * 10) / 10, title: c.title }; });
const total = Math.round((r.total + r.offset - ss) * 10) / 10;
require('fs').writeFileSync('$NAME-chapters.json', JSON.stringify({ video: '/media/$NAME-walkthrough.mp4', duration: mmss(total), durationSeconds: total, chapters }, null, 2) + '\n');
console.log(JSON.stringify(chapters));
"
ls -la "$OUT"/$NAME-walkthrough*
