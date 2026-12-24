import { useState } from 'react';
import { Mic, MicOff, Send, Volume2, VolumeX } from 'lucide-react';
import { MatchMindIcon } from '@/components/BrandIcons';
import { api, ApiError } from '@/lib/api';
import { useVoiceAsk } from '@/lib/useVoiceAsk';
import { cn } from '@/lib/utils';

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
  'Summarize the fall of wickets',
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
      setError(err instanceof ApiError ? err.message : 'Unable to answer right now.');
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
    <section className="space-y-4">
      <div className="rounded-2xl border border-white/[0.08] bg-[#11141a] p-4 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#4285f4]/30 bg-[#4285f4]/12 text-[#4285f4]">
              <MatchMindIcon size={16} />
            </span>
            <div>
              <h2 className="text-sm font-semibold tracking-tight text-white">Ask the Match</h2>
              <p className="text-[11px] text-zinc-400">
                Grounded strictly in live stored match stats
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setReadAloud((v) => !v)}
            aria-label={readAloud ? 'Mute voice answers' : 'Read answers aloud'}
            title={readAloud ? 'Voice readback enabled' : 'Voice readback disabled'}
            className={cn(
              'flex h-8 w-8 items-center justify-center rounded-full border transition-colors cursor-pointer',
              readAloud
                ? 'border-[#4285f4]/40 bg-[#4285f4]/15 text-[#4285f4]'
                : 'border-white/[0.08] bg-[#161b22] text-zinc-400 hover:text-white',
            )}
          >
            {readAloud ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submitQuestion(question);
          }}
          className="flex items-center gap-2"
        >
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            maxLength={300}
            placeholder="Ask about top scorer, wickets, run rate..."
            className="flex-1 rounded-xl border border-white/[0.10] bg-[#161b22] px-3.5 py-2.5 text-xs text-white placeholder:text-zinc-500 focus:border-white/[0.25] focus:outline-none"
          />

          <button
            type="button"
            onClick={toggleListening}
            aria-label={listening ? 'Stop voice input' : 'Ask with voice'}
            title={supported ? 'Voice input' : 'Voice input unsupported in this browser'}
            disabled={!supported}
            className={cn(
              'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-colors cursor-pointer disabled:opacity-35',
              listening
                ? 'border-[#ef4444]/50 bg-[#ef4444]/15 text-[#fca5a5]'
                : 'border-white/[0.10] bg-[#161b22] text-zinc-300 hover:bg-[#1c222b] hover:text-white',
            )}
          >
            {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          </button>

          <button
            type="submit"
            disabled={asking || question.trim().length < 2}
            aria-label="Submit question"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#090b0f] hover:bg-zinc-200 transition-colors disabled:opacity-40 cursor-pointer"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>

        <div className="flex flex-wrap gap-1.5">
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              type="button"
              disabled={asking}
              onClick={() => void submitQuestion(s)}
              className="rounded-full border border-white/[0.08] bg-[#161b22] px-3 py-1 text-[11px] text-zinc-300 transition-colors hover:border-white/[0.18] hover:text-white cursor-pointer"
            >
              {s}
            </button>
          ))}
        </div>

        {(error || voiceError) && (
          <p role="alert" className="text-xs text-[#fca5a5]">
            {error ?? voiceError}
          </p>
        )}
      </div>

      {asking && (
        <div className="rounded-2xl border border-[#4285f4]/25 bg-[#4285f4]/[0.08] p-4 text-xs text-[#8ab4f8]">
          Checking verified match scorecard...
        </div>
      )}

      {entries.length === 0 && !asking ? (
        <div className="rounded-2xl border border-white/[0.08] bg-[#11141a] p-10 text-center text-xs text-zinc-500">
          Select a prompt above or use voice input to query live match statistics.
        </div>
      ) : (
        <div className="space-y-3">
          {entries.map((entry) => (
            <article
              key={entry.id}
              className="rounded-2xl border border-white/[0.08] bg-[#11141a] p-4 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[#93c5fd]">{entry.question}</p>
                <span className="shrink-0 rounded-full border border-white/[0.08] bg-[#161b22] px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-zinc-400">
                  Verified Stats
                </span>
              </div>
              <p className="text-xs leading-relaxed text-zinc-200">{entry.answer}</p>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
