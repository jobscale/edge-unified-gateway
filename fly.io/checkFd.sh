#!/usr/bin/env bash

for p in /proc/[0-9]*; do
  if grep -q node "$p/comm" 2>/dev/null; then
    echo "=== PID: ${p#/proc/} ==="
    ls -l "$p/fd" 2>/dev/null \
      | awk '{print $11}' \
      | sed 's/:\[.*\]/:[...]/' \
      | sort \
      | uniq -c \
      | sort -nr \
      | head -n 20
  fi
done
TZ=Asia/Tokyo date --rfc-3339=seconds
