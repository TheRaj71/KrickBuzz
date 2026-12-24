import { useState } from 'react';
import { Mic, MicOff, Send, Sparkles, Volume2, VolumeX } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { useVoiceAsk } from '../lib/useVoiceAsk';

interface AskEntry {
  id: string;
  question: string;
  answer: string;
}

const SUGGESTIONS = [
  'Who is the top scorer?',
  'Who is the best bowler?',
  'How many sixes so far?',
  'What is the current run rate?',
  'What is the weather tomorrow?',
];

export function AskMatch({ matchId }: { matchId: string }) {
  const [question, setQuestion] = useState('');
  const [entries, setEntries] = useState<AskEntry[]>([]);
  const [asking, setAsking] = useState(false);
  const [readAloud, setReadAloud] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submitQuestion = async (q: string) => {
    const trimmed = q.trim();
    if (trimmed.length < 2) return;
    setAsking(true);
    setError(null);
    setQuestion('');
    try {
      const res = await api.askMatch(matchId, trimmed);
      setEntries((prev) => [
        { id: `${Date.now()}-${Math.random()}`, question: trimmed, answer: res.answer },
        ...prev,
      ]);
      if (readAloud) speak(res.answer);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to ask right now.');
    } finally {
      setAsking(false);
    }
  };

  const { supported, listening, voiceError, toggleListening, speak } = useVoiceAsk(
    (transcript) => {
      setQuestion(transcript);
      void submitQuestion(transcript);
    },
  );

  return (
    <section className="space-y-3">
      <div className="glass rounded-3xl p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-400/30 to-sky-400/30 border border-emerald-300/40 text-emerald-200">
              <Sparkles className="h-4 w-4" />
            </span>
            <div>
              <h2 className="font-display text-sm font-bold text-white">Ask the Match</h2>
              <p className="text-[10px] text-slate-400">
                Grounded strictly in live stored match stats — zero hallucination
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setReadAloud((v) => !v)}
            aria-label={readAloud ? 'Mute voice answers' : 'Read answers aloud'}
            title={readAloud ? 'Voice readback ON' : 'Voice readback OFF'}
            className={`glass-pill flex h-8 w-8 items-center justify-center rounded-full transition cursor-pointer ${
              readAloud ? 'text-emerald-300 border-emerald-400/40' : 'text-slate-400'
            }`}
          >
            {readAloud ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submitQuestion(question);
          }}
          className="mt-3 flex items-center gap-2"
        >
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            maxLength={300}
            placeholder="Ask about top scorer, wickets, RRR…"
            className="flex-1 rounded-2xl border border-white/15 bg-black/30 px-3.5 py-2.5 text-xs text-white placeholder:text-slate-400 focus:border-emerald-400/60 focus:outline-none"
          />

          <button
            type="button"
            onClick={toggleListening}
            aria-label={listening ? 'Stop voice input' : 'Ask with voice'}
            title={supported ? 'Voice Ask (en-IN)' : 'Voice input unsupported in this browser'}
            disabled={!supported}
            className={`flex h-10 w-10 items-center justify-center rounded-2xl border transition shrink-0 cursor-pointer disabled:opacity-35 ${
              listening
                ? 'bg-rose-500/30 border-rose-400/60 text-rose-100 animate-pulse'
                : 'bg-white/10 border-white/15 text-slate-200 hover:bg-white/15'
            }`}
          >
            {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          </button>

          <button
            type="submit"
            disabled={asking || question.trim().length < 2}
            aria-label="Submit question"
            className="glass-btn flex h-10 w-10 items-center justify-center rounded-2xl transition disabled:opacity-45 cursor-pointer shrink-0"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              type="button"
              disabled={asking}
              onClick={() => void submitQuestion(s)}
              className="rounded-full border border-white/12 bg-white/[0.05] px-2.5 py-1 text-[11px] text-slate-300 transition hover:bg-white/12 hover:text-white cursor-pointer"
            >
              {s}
            </button>
          ))}
        </div>

        {(error || voiceError) && (
          <p role="alert" className="mt-2.5 text-xs text-rose-200">
            {error ?? voiceError}
          </p>
        )}
      </div>

      {asking && (
        <div className="glass rounded-2xl p-4 text-xs text-emerald-200 animate-pulse">
          Checking verified match scorecard…
        </div>
      )}

      {entries.length === 0 && !asking ? (
        <div className="glass rounded-3xl p-8 text-center text-xs text-slate-400">
          Tap a suggestion chip or use the mic to ask anything about the live match!
        </div>
      ) : (
        <div className="space-y-2.5">
          {entries.map((entry) => (
            <article key={entry.id} className="glass rounded-2xl p-3.5 space-y-2 animate-ball-pop">
              <p className="text-xs font-semibold text-sky-200">{entry.question}</p>
              <p className="text-xs text-slate-100 leading-relaxed">{entry.answer}</p>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
