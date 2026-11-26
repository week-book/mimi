#!/usr/bin/env python3
"""
Рисует мелодию будильника «Утренний колокольчик» в WAV для Android.

    python3 scripts/make-alarm-sound.py

Результат: android/app/src/main/res/raw/morning_bell.wav (моно, 22,05 кГц, ~13 секунд, зациклен без шва).

Ноты и «тембр» те же, что в app/composables/useAlarmMelody.ts (предпрослушивание в приложении).
Поменяешь мелодию здесь: поменяй и там, чтобы то, что слушаешь при создании будильника,
совпадало с тем, что звонит утром.
"""
import math
import struct
import wave
from pathlib import Path

RATE = 22050
BPM = 72
BEAT = 60 / BPM
BEATS = 16
LOOP = BEATS * BEAT

# (доля такта, MIDI-нота, громкость)
BELLS = [
    (0, 76, 1.0), (1, 79, 0.8), (2, 84, 0.9), (3, 79, 0.7),
    (4, 74, 1.0), (5, 79, 0.8), (6, 81, 0.9), (7, 79, 0.7),
    (8, 76, 1.0), (9, 81, 0.8), (10, 84, 0.9), (11, 88, 0.8),
    (12, 86, 1.0), (13, 84, 0.8), (14, 81, 0.7), (15, 79, 0.6),
]
PADS = [(0, 60, 0.7), (4, 55, 0.7), (8, 57, 0.7), (12, 53, 0.7)]

# колокольчик: (множитель частоты, громкость, постоянная затухания в секундах)
BELL_PARTIALS = [(1.0, 1.0, 1.1), (2.0, 0.30, 0.6), (3.0, 0.10, 0.35), (4.2, 0.05, 0.2)]
PAD_PARTIALS = [(1.0, 0.5, 1.4)]
ATTACK_BELL = 0.006
ATTACK_PAD = 0.15


def freq(midi: float) -> float:
    return 440.0 * 2 ** ((midi - 69) / 12)


def render() -> list[float]:
    tail = 4.5  # звучание последних нот переходит в начало петли
    total = int((LOOP + tail) * RATE)
    buf = [0.0] * total

    def note(beat, midi, vel, partials, attack):
        start = int(beat * BEAT * RATE)
        f0 = freq(midi)
        for mult, gain, tau in partials:
            f = f0 * mult
            length = int(min(tail + 1.0, 6 * tau) * RATE)
            for n in range(length):
                i = start + n
                if i >= total:
                    break
                t = n / RATE
                env = min(1.0, t / attack) * math.exp(-t / tau)
                buf[i] += vel * gain * env * math.sin(2 * math.pi * f * t)

    for b, m, v in BELLS:
        note(b, m, v, BELL_PARTIALS, ATTACK_BELL)
    for b, m, v in PADS:
        note(b, m, v, PAD_PARTIALS, ATTACK_PAD)

    n_loop = int(LOOP * RATE)
    out = buf[:n_loop]
    for i in range(n_loop, total):
        out[i - n_loop] += buf[i]  # складываем хвост с началом: петля без шва
    peak = max(abs(x) for x in out)
    return [x / peak * 0.85 for x in out]


def main():
    samples = render()
    target = Path(__file__).resolve().parent.parent / 'android/app/src/main/res/raw/morning_bell.wav'
    target.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(target), 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes(b''.join(struct.pack('<h', int(x * 32767)) for x in samples))
    print(f'{target} ({target.stat().st_size // 1024} КБ, {LOOP:.1f} с)')


if __name__ == '__main__':
    main()
