"""Records texts with a Piper voice. Called by voice.ts with a JSON list of {file, text} on stdin."""

import json
import os
import subprocess
import sys

from piper_tts import PiperVoice, SynthesisConfig

# The male speaker of the sharvard voice, which speech recognition understood best of the voices from Spain. A little slower than
# normal speech, for a beginner, and with less variation than Piper's default, which keeps short words clear.
MANNER = SynthesisConfig(speaker_id=0, length_scale=1.25, noise_scale=0.35, noise_w_scale=0.35)
# Trims the silence around the text, evens out the volume and leaves a short pause at the end, so that nothing is cut off.
CLEAN = (
    "silenceremove=start_periods=1:start_threshold=-50dB,areverse,"
    "silenceremove=start_periods=1:start_threshold=-50dB,areverse,"
    "loudnorm=I=-16:TP=-1.5,adelay=60,apad=pad_dur=0.15"
)

voice = PiperVoice.load(sys.argv[1])
for clip in json.load(sys.stdin):
    # Without a full stop, a single word often ends as if there was more to come.
    text = clip["text"] if clip["text"][-1] in ".?!" else clip["text"] + "."
    sound = b"".join(chunk.audio_int16_bytes for chunk in voice.synthesize(text, MANNER))
    ffmpeg = ["ffmpeg", "-loglevel", "error", "-y", "-f", "s16le", "-ar", str(voice.config.sample_rate), "-ac", "1", "-i", "-"]
    part = clip["file"] + ".part"
    subprocess.run([*ffmpeg, "-af", CLEAN, "-ar", "24000", "-b:a", "48k", "-f", "mp3", part], input=sound, check=True)
    os.replace(part, clip["file"])
