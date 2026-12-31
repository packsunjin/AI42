#!/bin/bash
# 찍은 장면(shoot.mjs)에 빛 번짐을 더해 사진과 영상으로. 사용: ./sculta/film.sh [all]
cd "$(dirname "$0")"; P=../public/intro; mkdir -p $P
G="format=gbrp,split=3[a][b][c];[b]curves=all='0/0 0.35/0 1/0.75',gblur=sigma=11[b1];[c]curves=all='0/0 0.4/0 1/0.6',gblur=sigma=52[c1];[a][b1]blend=all_mode=screen[x];[x][c1]blend=all_mode=screen"
ffmpeg -y -loglevel error -i end/0020.png -filter_complex "[0]$G" -q:v 4 $P/end.jpg
ffmpeg -y -loglevel error -i wide/0000.png -filter_complex "[0]$G" -q:v 4 $P/hero.jpg
ffmpeg -y -loglevel error -i wide/0000.png -filter_complex "[0]$G,crop=900:810:400:0" -q:v 4 $P/hero-s.jpg
[ "$1" = all ] || exit 0
ffmpeg -y -loglevel error -framerate 24 -i wide/%04d.png -filter_complex "[0]$G,noise=alls=3:allf=t,format=yuv420p" -c:v libx264 -preset slow -crf 24 -movflags +faststart -an $P/hero.mp4 &
ffmpeg -y -loglevel error -framerate 24 -i wide/%04d.png -filter_complex "[0]$G,crop=900:810:400:0,scale=800:720,format=yuv420p" -c:v libx264 -preset slow -crf 26 -movflags +faststart -an $P/hero-s.mp4 &
wait; ls -la $P
