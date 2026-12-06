import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, ArrowUpRight, Guitar, Loader2, Send, Sparkles } from 'lucide-react';
import { ChordVoicing, GuitarStringConfig, GuitarStyleId, NotationStyle } from '../types/tuner';
import { GUITAR_STYLES } from '../data/guitarStyles';
import { formatNoteName } from '../utils/musicTheory';

interface TutorSuggestedChord {
  name: string;
  frets: number[];
  fingers: number[];
  strumNote: string;
}

interface TutorApiResponse {
  reply: string;
  fingerTips: string[];
  practiceStep: string;
  includeChord: boolean;
  suggestedChord?: TutorSuggestedChord;
}

interface TutorMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  fingerTips?: string[];
  practiceStep?: string;
  chord?: ChordVoicing;
}

interface AiGuitarTutorProps {
  strings: GuitarStringConfig[];
  tuningName: string;
  capoFret: number;
  notation: NotationStyle;
  guitarStyle: GuitarStyleId;
  selectedChord: ChordVoicing | null;
  onApplyChordToFretboard: (chord: ChordVoicing) => void;
  externalPromptRequest: { id: number; prompt: string } | null;
}

const QUICK_LESSONS = [
  'Teach me G Major fingering & hand posture',
  'Why does my C Major chord buzz on string 3?',
  'Show me an easy beginner F chord alternative',
  'Teach me a 3-chord beginner progression',
  'How should I position my left thumb?',
];

export const AiGuitarTutor: React.FC<AiGuitarTutorProps> = ({
  strings,
  tuningName,
  capoFret,
  notation,
  guitarStyle,
  selectedChord,
  onApplyChordToFretboard,
  externalPromptRequest,
}) => {
  const [messages, setMessages] = useState<TutorMessage[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const lastHandledRequestIdRef = useRef<number | null>(null);

  const styleObj = GUITAR_STYLES.find((s) => s.id === guitarStyle) ?? GUITAR_STYLES[0];

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isLoading]);

  const sendQuestion = useCallback(
    async (rawQuestion: string) => {
      const question = rawQuestion.trim();
      if (!question || isLoading) return;

      setError(null);
      const userMsg: TutorMessage = {
        id: `u-${Date.now()}`,
        role: 'user',
        text: question,
      };
      setMessages((prev) => [...prev, userMsg]);
      setInput('');
      setIsLoading(true);

      try {
        const tuningNotes = strings.map((s) => formatNoteName(s.midi, notation, true));
        const history = messages.slice(-6).map((m) => ({
          role: m.role,
          text: m.text,
        }));

        const res = await fetch('/api/tutor', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            question,
            styleName: styleObj.name,
            tuningName,
            tuningNotes,
            capoFret,
            currentChordName: selectedChord?.name ?? 'None',
            history,
          }),
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error || `Tutor request failed (${res.status}).`);
        }

        const parsed = data as TutorApiResponse;
        let loadedChord: ChordVoicing | undefined;

        if (
          parsed.includeChord &&
          parsed.suggestedChord &&
          Array.isArray(parsed.suggestedChord.frets) &&
          parsed.suggestedChord.frets.length === strings.length
        ) {
          loadedChord = {
            id: `ai-${Date.now()}`,
            name: parsed.suggestedChord.name,
            category: 'AI Suggested',
            difficulty: 'Beginner',
            frets: parsed.suggestedChord.frets,
            fingers:
              Array.isArray(parsed.suggestedChord.fingers) &&
              parsed.suggestedChord.fingers.length === strings.length
                ? parsed.suggestedChord.fingers
                : strings.map(() => 0),
            strumNote: parsed.suggestedChord.strumNote || 'Strum cleanly from the lowest sounding string.',
          };
          onApplyChordToFretboard(loadedChord);
        }

        const assistantMsg: TutorMessage = {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: parsed.reply,
          fingerTips: Array.isArray(parsed.fingerTips) ? parsed.fingerTips : [],
          practiceStep: parsed.practiceStep,
          chord: loadedChord,
        };

        setMessages((prev) => [...prev, assistantMsg]);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Unable to reach AI Guitar Tutor.';
        setError(msg);
      } finally {
        setIsLoading(false);
      }
    },
    [
      isLoading,
      strings,
      notation,
      messages,
      styleObj.name,
      tuningName,
      capoFret,
      selectedChord,
      onApplyChordToFretboard,
    ]
  );

  // Triggered when user clicks "Ask AI Tutor" from the Virtual Fretboard
  useEffect(() => {
    if (
      externalPromptRequest &&
      externalPromptRequest.id !== lastHandledRequestIdRef.current
    ) {
      lastHandledRequestIdRef.current = externalPromptRequest.id;
      void sendQuestion(externalPromptRequest.prompt);
    }
  }, [externalPromptRequest, sendQuestion]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendQuestion(input);
  };

  return (
    <section className="w-full p-5 sm:p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111621] flex flex-col gap-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-500" />
            AI Guitar Tutor — Beginner Fingering & Chords
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Context-aware coaching for {styleObj.name} · {tuningName}
            {capoFret > 0 ? ` · Capo ${capoFret}` : ''}
          </p>
        </div>
        {messages.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setMessages([]);
              setError(null);
            }}
            className="text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-slate-200 cursor-pointer"
          >
            Clear Session
          </button>
        )}
      </div>

      {/* Quick Lesson Prompts */}
      <div className="flex flex-wrap items-center gap-2">
        {QUICK_LESSONS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            disabled={isLoading}
            onClick={() => void sendQuestion(prompt)}
            className="px-3 py-1.5 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-slate-700 dark:text-slate-300 hover:border-amber-500 hover:text-amber-600 dark:hover:text-amber-400 transition-colors cursor-pointer disabled:opacity-50"
          >
            {prompt}
          </button>
        ))}
      </div>

      {/* Conversation Feed */}
      <div
        ref={scrollRef}
        className="min-h-[220px] max-h-[400px] overflow-y-auto space-y-4 pr-1"
      >
        {messages.length === 0 && !isLoading ? (
          <div className="h-[200px] flex flex-col items-center justify-center text-center px-4 rounded-lg border border-dashed border-slate-200 dark:border-slate-800">
            <Guitar className="w-7 h-7 text-amber-500/80 mb-2" />
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
              Ask anything about beginner chords, finger placement, or fret buzz
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md">
              Recommended chords automatically appear on the Virtual Fretboard above so you can hear them and check every string with your microphone.
            </p>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`p-4 rounded-lg border ${
                msg.role === 'user'
                  ? 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 ml-6 sm:ml-12'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] mr-2 sm:mr-8'
              }`}
            >
              <div className="text-[11px] font-mono text-slate-400 dark:text-slate-500 mb-1">
                {msg.role === 'user' ? 'You' : 'Guitar Tutor'}
              </div>
              <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                {msg.text}
              </p>

              {msg.fingerTips && msg.fingerTips.length > 0 && (
                <ul className="mt-3 space-y-1.5 border-t border-slate-200/70 dark:border-slate-800 pt-2.5">
                  {msg.fingerTips.map((tip, i) => (
                    <li
                      key={i}
                      className="text-xs text-slate-600 dark:text-slate-300 flex items-start gap-2"
                    >
                      <span className="font-mono text-amber-500 font-semibold shrink-0">
                        0{i + 1}.
                      </span>
                      <span>{tip}</span>
                    </li>
                  ))}
                </ul>
              )}

              {msg.practiceStep && (
                <div className="mt-3 pt-2.5 border-t border-slate-200/70 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300">
                  <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                    Next 60-Second Drill:{' '}
                  </span>
                  {msg.practiceStep}
                </div>
              )}

              {msg.chord && (
                <div className="mt-3 pt-2.5 border-t border-slate-200/70 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                    Diagram: <strong className="text-slate-800 dark:text-slate-200">{msg.chord.name}</strong>{' '}
                    ({msg.chord.frets.map((f) => (f < 0 ? 'X' : f)).join(' ')})
                  </div>
                  <button
                    type="button"
                    onClick={() => onApplyChordToFretboard(msg.chord!)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 hover:bg-amber-500/25 cursor-pointer"
                  >
                    Show on Fretboard
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          ))
        )}

        {isLoading && (
          <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E131D] flex items-center gap-2.5 text-xs text-slate-500 dark:text-slate-400">
            <Loader2 className="w-4 h-4 animate-spin text-amber-500" />
            <span>Preparing fingering guidance and fretboard diagram...</span>
          </div>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 p-3 rounded-lg border border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300 text-xs"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Input Form */}
      <form onSubmit={handleSubmit} className="flex items-center gap-2">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about a chord, finger position, barre technique, or strumming..."
          className="flex-1 min-w-0 px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-amber-500"
        />
        <button
          type="submit"
          disabled={isLoading || !input.trim()}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 disabled:opacity-40 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Send className="w-3.5 h-3.5" />
          Ask Tutor
        </button>
      </form>
    </section>
  );
};
