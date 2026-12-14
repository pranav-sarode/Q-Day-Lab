"""
The voiceover for the seven chapter films: written for beginners, spoken by Kokoro, an open-weight text-to-speech
model (Apache-2.0) that runs on your own computer (github.com/thewh1teagle/kokoro-onnx; model files from its
GitHub releases).

Each scene has a few short subtitle cards. Each card is spoken on its own, so the subtitles match the voice
exactly. For each film the script:
  1. speaks the intro, the cards of every scene and the outro;
  2. lengthens a scene when its words need more time than its animation (the player then plays that animation
     up to 1.5 times slower, and holds its last frame for the rest);
  3. lays every card at its place on one track as long as the film: apps/web/public/films/voice/<chapter>.mp3,
     with the subtitles beside it as <chapter>.vtt (tools/export_films.py puts both into the MP4);
  4. writes the timings and subtitles to apps/web/src/learn/narration.ts, for the player in the site.

Needs: pip install kokoro-onnx soundfile numpy, the model files kokoro-v1.0.onnx and voices-v1.0.bin in
tools/kokoro/ (or KOKORO_DIR), and ffmpeg on the PATH.
    python tools/make_voice.py
"""

import hashlib
import json
import os
import subprocess
import tempfile
from pathlib import Path

import numpy as np
import soundfile as sf

ROOT = Path(__file__).resolve().parent.parent
MODELS = Path(os.environ.get("KOKORO_DIR", ROOT / "tools" / "kokoro"))
AUDIO = ROOT / "apps" / "web" / "public" / "films" / "voice"
TS = ROOT / "apps" / "web" / "src" / "learn" / "narration.ts"
VOICE = "af_heart"
RATE = 24000
LEAD = 0.4  # quiet before a scene's first card
PAUSE = 0.28  # quiet between two cards of one scene
INTRO, OUTRO, GAP = 3.2, 4.0, 0.8  # the silent film's own timings (Film.tsx)

# A card is (what the subtitle shows, what the voice says): numbers and acronyms are spelled out for the voice.
OUTRO_CARDS = [("Now try it yourself: open the lab, change the numbers, and predict what happens.",
                "Now try it yourself. Open the lab, change the numbers, and predict what happens.")]

FILMS = {
    "threat": {
        "scenes": [10.5, 8.2, 9.5, 11, 9.6],
        "intro": [("Room 00: The Threat.", "Room zero. The Threat."),
                  ("Can data sent today be read once a quantum computer exists?",
                   "Can data sent today be read, once a quantum computer exists?")],
        "cards": [
            [("Bob hands out an open padlock. Anyone can copy it, but it can only lock.",
              "Bob hands out an open padlock. Anyone can copy it, but it can only lock."),
             ("Alice locks a fresh key in a box with it, and only Bob can open the box.",
              "Alice locks a fresh key in a box with it, and only Bob can open the box."),
             ("ML-KEM works like this.", "M L kem works like this.")],
            [("Diffie-Hellman works like mixing paint.", "Diffie Hellman works like mixing paint."),
             ("Each side mixes a secret colour into a public one, and they swap.",
              "Each side mixes a secret colour into a public one, and they swap."),
             ("Both end up with the same colour, and an eavesdropper can't un-mix it.",
              "Both end up with the same colour, and an eavesdropper can't un-mix it.")],
            [("Here's the catch: an attacker can record today's locked messages and simply wait.",
              "Here's the catch. An attacker can record today's locked messages, and simply wait."),
             ("On Q-Day, a quantum computer opens the old key exchanges.",
              "On Q Day, a quantum computer opens the old key exchanges."),
             ("But the hybrid ones stay shut.", "But the hybrid ones stay shut.")],
            [("Why is it hard today? Plant flags, then take giant steps.",
              "Why is it hard today? Plant flags, then take giant steps."),
             ("That turns 36 tries into 10.", "That turns thirty six tries into ten."),
             ("At real key sizes, the flag table alone would need 2^126 entries.",
              "At real key sizes, the flag table alone would need two to the power of a hundred and twenty six entries."),
             ("Far more than any computer can store.", "Far more than any computer can store.")],
            [("That's why browsers now put two locks on one door.",
              "That's why browsers now put two locks on one door."),
             ("A quantum computer can pick the Diffie-Hellman lock, but the ML-KEM lock holds.",
              "A quantum computer can pick the Diffie Hellman lock, but the M L kem lock holds."),
             ("And if young ML-KEM ever had a flaw, the old lock would still hold.",
              "And if the young M L kem ever had a flaw, the old lock would still hold."),
             ("Chrome does exactly this today.", "Chrome does exactly this, today.")],
        ],
    },
    "shor": {
        "scenes": [12, 12, 14, 11.5, 10.5, 9.6],
        "intro": [("Room 01: the Shor Lab.", "Room one. The Shor Lab."),
                  ("How would a quantum computer break RSA and Diffie-Hellman?",
                   "How would a quantum computer break RSA, and Diffie Hellman?")],
        "cards": [
            [("Multiplying two big primes is instant.", "Multiplying two big primes is instant."),
             ("Going backwards, from the product to the primes, is called factoring.",
              "Going backwards, from the product to the primes, is called factoring."),
             ("At RSA size, even 10^18 operations a second would need over 100 million years.",
              "At RSA size, even a billion billion operations a second would need over a hundred million years.")],
            [("Here's the trick: keep multiplying by 7 on a 15-hour clock.",
              "Here's the trick. Keep multiplying by seven, on a fifteen hour clock."),
             ("The values repeat every 4 steps.", "The values repeat every four steps."),
             ("That repeat length, the period, quickly gives the factors: 3 and 5.",
              "That repeat length, the period, quickly gives the factors. Three, and five.")],
            [("Finding the period is the quantum computer's job.", "Finding the period is the quantum computer's job."),
             ("Every possibility adds an arrow. For most readings, the arrows cancel out.",
              "Every possibility adds an arrow. For most readings, the arrows cancel out."),
             ("Only at multiples of 16/r do they line up into peaks.",
              "Only at multiples of sixteen over r, do they line up into peaks.")],
            [("One measurement gives 853, out of 1,024.",
              "One measurement gives eight hundred and fifty three, out of one thousand and twenty four."),
             ("Continued fractions turn that into 5/6, so the period is 6.",
              "Continued fractions turn that into five sixths. So the period is six."),
             ("And 21 splits into 3 \u00d7 7.", "And twenty one splits into three times seven.")],
            [("The same trick breaks Diffie-Hellman.", "The same trick breaks Diffie Hellman."),
             ("Its secret is a discrete logarithm, and the colours repeat with a step that is the secret itself.",
              "Its secret is a discrete logarithm, and the colours here repeat with a step that is the secret itself."),
             ("Shor's algorithm finds that step too.", "Shor's algorithm finds that step, too.")],
            [("So how close is this?", "So how close is this?"),
             ("The estimate for RSA-2048 fell from 20 million noisy qubits in 2019 to under a million in 2025.",
              "The estimate for RSA twenty forty eight fell from twenty million noisy qubits in twenty nineteen, to under a million in twenty twenty five."),
             ("No machine is close yet. But recorded data can wait.", "No machine is close yet. But recorded data can wait.")],
        ],
    },
    "grover": {
        "scenes": [10.5, 10, 8.6, 7.2],
        "intro": [("The Grover interlude.", "The Grover interlude."),
                  ("Why does AES survive a quantum computer?", "Why does AES survive a quantum computer?")],
        "cards": [
            [("Without a shortcut, finding a key means trying keys one by one.",
              "Without a shortcut, finding a key means trying keys one by one."),
             ("AES-256 has 2^256 of them: far too many to search.",
              "AES two fifty six has two to the power of two hundred and fifty six of them. Far too many to search.")],
            [("Grover's algorithm boosts the right answer.", "Grover's algorithm boosts the right answer."),
             ("Flip the key's sign, then reflect everything about the average.",
              "Flip the key's sign, then reflect everything about the average."),
             ("After three rounds, the key comes up 96% of the time.",
              "After three rounds, the key comes up ninety six percent of the time.")],
            [("But Grover only gives a square-root speed-up.", "But Grover only gives a square root speed up."),
             ("AES-256 against a quantum computer is about as hard as AES-128 is today: still out of reach.",
              "AES two fifty six against a quantum computer is about as hard as AES one twenty eight is today. Still out of reach.")],
            [("So NIST uses AES as the yardstick.", "So NIST uses AES as the yardstick."),
             ("ML-KEM-768, the one in this lab and in Chrome, is rated against AES-192: category 3.",
              "M L kem seven sixty eight, the one in this lab and in Chrome, is rated against AES one ninety two. Category three.")],
        ],
    },
    "lattice": {
        "scenes": [9.4, 10.4, 11.45, 8.4, 12],
        "intro": [("Room 02: the Lattice Lab.", "Room two. The Lattice Lab."),
                  ("What kind of maths replaces factoring and discrete logarithms?",
                   "What kind of maths replaces factoring, and discrete logarithms?")],
        "cards": [
            [("A lattice is an endless grid of dots.", "A lattice is an endless grid of dots."),
             ("Two short arrows reach every dot. But so do two long, slanted ones.",
              "Two short arrows reach every dot. But so do two long, slanted ones."),
             ("Same dots, different basis.", "Same dots, different basis.")],
            [("Now you only get the long arrows. Find the shortest step that lands on a dot.",
              "Now you only get the long arrows. Find the shortest step that lands on a dot."),
             ("On a flat page, you can just look.", "On a flat page, you can just look."),
             ("In hundreds of dimensions, nobody knows a fast way.", "In hundreds of dimensions, nobody knows a fast way.")],
            [("In two dimensions there's a neat method, called Gauss reduction.",
              "In two dimensions there's a neat method, called Gauss reduction."),
             ("Subtract one arrow from the other, again and again, until neither can shrink.",
              "Subtract one arrow from the other, again and again, until neither can shrink."),
             ("It finds the shortest arrow exactly.", "It finds the shortest arrow, exactly.")],
            [("ML-KEM-768 lives in 768 dimensions.",
              "M L kem seven sixty eight lives in seven hundred and sixty eight dimensions."),
             ("The best known attack is estimated at about 2^182 operations.",
              "The best known attack is estimated at about two to the power of a hundred and eighty two operations."),
             ("A quantum computer helps only a little: about 2^165.",
              "A quantum computer helps only a little. About two to the hundred and sixty five.")],
            [("The secret is hidden with noise.", "The secret is hidden with noise."),
             ("Without errors, school algebra solves the equations.", "Without errors, school algebra solves the equations."),
             ("Add tiny errors, and the same algebra gives nonsense.", "Add tiny errors, and the same algebra gives nonsense."),
             ("That problem is called Learning With Errors.", "That problem is called learning with errors.")],
        ],
    },
    "attack": {
        "scenes": [9.2, 9.4, 9, 8.6],
        "intro": [("Room 03: the Attack Lab.", "Room three. The Attack Lab."),
                  ("Can a lattice attack break a toy key? And where does it stop?",
                   "Can a lattice attack break a toy key? And where does it stop?")],
        "cards": [
            [("The attacker turns the noisy equations into a lattice.",
              "The attacker turns the noisy equations into a lattice."),
             ("Hidden inside is one very short vector, made of the noise itself.",
              "Hidden inside is one very short vector, made of the noise itself."),
             ("The needle in the haystack.", "The needle in the haystack.")],
            [("LLL tidies the basis, swapping and subtracting neighbouring rows over 16,000 times.",
              "L L L tidies the basis, swapping and subtracting neighbouring rows over sixteen thousand times."),
             ("Then the needle shows up as one deep dip.", "Then the needle shows up as one deep dip."),
             ("From the needle, the secret follows.", "From the needle, the secret follows.")],
            [("On bigger toys, the attack wins every time up to 64 unknowns.",
              "On bigger toys, the attack wins every time, up to sixty four unknowns."),
             ("Then it falls off a cliff.", "Then it falls off a cliff."),
             ("Real ML-KEM-768 has 768.", "Real M L kem seven sixty eight has seven hundred and sixty eight.")],
            [("Stronger tools exist, but their cost grows exponentially.",
              "Stronger tools exist, but their cost grows exponentially."),
             ("For ML-KEM-768 the estimate is about 2^182 operations: far beyond any computer.",
              "For M L kem seven sixty eight, the estimate is about two to the power of a hundred and eighty two operations. Far beyond any computer.")],
        ],
    },
    "kyber": {
        "scenes": [8.6, 8.4, 10, 8.4, 8.6],
        "intro": [("Room 04: the Kyber Glass Box.", "Room four. The Kyber Glass Box."),
                  ("What happens inside ML-KEM-768, step by step?",
                   "What happens inside M L kem seven sixty eight, step by step?")],
        "cards": [
            [("In ML-KEM, a number is really a polynomial with 256 coefficients.",
              "In M L kem, a number is really a polynomial, with two hundred and fifty six coefficients."),
             ("Multiplying by x shifts them around a ring, flipping the sign of the one that wraps.",
              "Multiplying by x shifts them around a ring, flipping the sign of the one that wraps.")],
            [("Bob makes his key by hiding a small secret under random-looking numbers and a little noise.",
              "Bob makes his key by hiding a small secret under random looking numbers, and a little noise."),
             ("He publishes the result, and keeps the secret.", "He publishes the result, and keeps the secret.")],
            [("Alice turns each bit of her message into a hand on a clock: top for 0, bottom for 1.",
              "Alice turns each bit of her message into a hand on a clock. Top for zero, bottom for one."),
             ("The noise nudges the hands, but in this run never far enough to flip a bit.",
              "The noise nudges the hands, but in this run, never far enough to flip a bit.")],
            [("If anyone tampers with the ciphertext, Bob's check fails.",
              "If anyone tampers with the ciphertext, Bob's check fails."),
             ("He quietly returns a random-looking key instead, and the tamperer learns nothing.",
              "He quietly returns a random looking key instead, and the tamperer learns nothing.")],
            [("ML-KEM keeps a message secret, but it doesn't prove who sent it.",
              "M L kem keeps a message secret, but it doesn't prove who sent it."),
             ("For that, Alice also signs it with ML-DSA.", "For that, Alice also signs it, with M L D S A."),
             ("And Bob rejects anything that isn't really from her.", "And Bob rejects anything that isn't really from her.")],
        ],
    },
    "proof": {
        "scenes": [10, 9, 9, 8],
        "intro": [("Room 05: the Proof Room.", "Room five. The Proof Room."),
                  ("How do we know our ML-KEM is correct?", "How do we know our M L kem is correct?")],
        "cards": [
            [("NIST publishes an answer key: 240 test cases, with exact outputs.",
              "NIST publishes an answer key. Two hundred and forty test cases, with exact outputs."),
             ("Our code passes all 240.", "Our code passes all two hundred and forty."),
             ("And changing one answer on purpose makes exactly that test fail.",
              "And changing one answer on purpose makes exactly that test fail.")],
            [("How do we know the answer key is really NIST's?", "How do we know the answer key is really NIST's?"),
             ("Each file has a fingerprint, a SHA-256 hash, and the room checks it in your browser before using it.",
              "Each file has a fingerprint, a SHA two fifty six hash, and the room checks it in your browser before using it.")],
            [("Then independent witnesses join in.", "Then independent witnesses join in."),
             ("The open-source noble library makes the same keys, byte for byte.",
              "The open source noble library makes the same keys, byte for byte."),
             ("And your browser's own ML-KEM-768, if it has one, opens our ciphertexts to the same shared keys.",
              "And your browser's own M L kem seven sixty eight, if it has one, opens our ciphertexts to the same shared keys.")],
            [("And the limits, honestly: this shows the maths is right.",
              "And the limits, honestly. This shows the maths is right."),
             ("Not that the code resists timing attacks, and not an official NIST validation.",
              "Not that the code resists timing attacks. And it is not an official NIST validation.")],
        ],
    },
}


def speak(kokoro, text):
    """One card's speech, trimmed of the model's own silence at both ends, cached so a re-run only speaks what changed."""
    cache = MODELS / "cache" / (hashlib.sha1(f"{VOICE}|{text}".encode()).hexdigest() + ".npy")
    if cache.exists():
        return np.load(cache)
    samples, rate = kokoro.create(text, voice=VOICE, speed=1.0, lang="en-us")
    assert rate == RATE
    samples = np.asarray(samples, dtype=np.float32)
    loud = np.nonzero(np.abs(samples) > 0.01)[0]
    if len(loud):
        samples = samples[max(0, loud[0] - 240): loud[-1] + 480]
    cache.parent.mkdir(parents=True, exist_ok=True)
    np.save(cache, samples)
    return samples


def stamp(seconds):
    ms = int(round(seconds * 1000))
    return f"{ms // 3600000:02d}:{ms // 60000 % 60:02d}:{ms // 1000 % 60:02d}.{ms % 1000:03d}"


def main():
    from kokoro_onnx import Kokoro

    kokoro = Kokoro(str(MODELS / "kokoro-v1.0.onnx"), str(MODELS / "voices-v1.0.bin"))
    AUDIO.mkdir(parents=True, exist_ok=True)
    out = {}
    for chapter, film in FILMS.items():
        groups = [film["intro"], *film["cards"], OUTRO_CARDS]
        spoken = [[speak(kokoro, said) for _, said in group] for group in groups]
        # How long each group's speech takes, from its first word to its last.
        need = [sum(len(c) for c in clips) / RATE + PAUSE * (len(clips) - 1) for clips in spoken]
        intro = round(max(INTRO, LEAD + need[0] + 0.8), 2)
        scenes = [round(max(base + GAP, LEAD + n + 1.0), 2) for base, n in zip(film["scenes"], need[1:-1])]
        outro = round(max(OUTRO, LEAD + need[-1] + 1.4), 2)
        starts = [0.0]
        for length in [intro, *scenes]:
            starts.append(starts[-1] + length)
        total = starts[-1] + outro
        track = np.zeros(int(np.ceil(total * RATE)) + RATE // 10, dtype=np.float32)
        cards = []
        for group, clips, start in zip(groups, spoken, starts):
            at = start + LEAD
            for (shown, _), clip in zip(group, clips):
                i = int(round(at * RATE))
                track[i: i + len(clip)] += clip
                cards.append({"text": shown, "at": round(at, 2), "seconds": round(len(clip) / RATE, 2)})
                at += len(clip) / RATE + PAUSE
        track *= 0.89 / max(1e-6, float(np.max(np.abs(track))))
        with tempfile.TemporaryDirectory() as tmp:
            wav = os.path.join(tmp, f"{chapter}.wav")
            sf.write(wav, track, RATE)
            subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", wav, "-ac", "1", "-c:a", "libmp3lame", "-b:a", "64k",
                            str(AUDIO / f"{chapter}.mp3")], check=True)
        vtt = ["WEBVTT", ""]
        for n, card in enumerate(cards):
            end = card["at"] + card["seconds"] + 0.6
            if n + 1 < len(cards):
                end = min(end, cards[n + 1]["at"])
            vtt += [str(n + 1), f"{stamp(card['at'])} --> {stamp(end)}", card["text"], ""]
        (AUDIO / f"{chapter}.vtt").write_text("\n".join(vtt), encoding="utf-8")
        out[chapter] = {"src": f"/films/voice/{chapter}.mp3", "intro": intro, "clips": scenes, "outro": outro,
                        "total": round(total, 2), "lines": cards}
        was = INTRO + sum(b + GAP for b in film["scenes"]) + OUTRO
        print(f"{chapter}: {len(cards)} cards, film {total:.1f} s (was {was:.1f} s)")

    body = json.dumps(out, indent=2, ensure_ascii=True)
    TS.write_text(
        "// Generated by tools/make_voice.py: the voiceover's timings and subtitles. Do not edit by hand.\n"
        "import type { ChapterId } from './chapters';\n\n"
        "/** One subtitle card: its text, when its words start in the film (seconds), and how long they last. */\n"
        "export type VoiceLine = { text: string; at: number; seconds: number };\n"
        "/** A film's voice track and the segment lengths it needs: intro, each scene, outro. */\n"
        "export type FilmVoice = { src: string; intro: number; clips: number[]; outro: number; total: number; lines: VoiceLine[] };\n\n"
        f"export const VOICE: Partial<Record<ChapterId, FilmVoice>> = {body};\n",
        encoding="utf-8",
    )
    print(f"wrote {TS.relative_to(ROOT)}")


if __name__ == "__main__":
    main()