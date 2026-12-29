import React, { useEffect, useRef, useState } from 'react';
import {
  Sparkles,
  Send,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Image as ImageIcon,
  CheckCircle2,
  X,
  Bot,
  Languages,
  MapPin,
  Wrench,
} from 'lucide-react';
import { Button, Badge } from './UI';
import { api } from '../lib/api';
import type { AIMessage, UserRole } from '../types';
import { SERVICE_META } from './ServiceIcon';

export interface AIAssistantPanelProps {
  role: UserRole;
  initialPrompt?: string;
  onClose?: () => void;
  onBookingConfirmed?: (bookingId: number) => void;
  className?: string;
  compact?: boolean;
}

const QUICK_PROMPTS: Record<UserRole, string[]> = {
  customer: [
    'Book a bike to Hyderabad railway station',
    'Naaku biryani kavali, nearby restaurants chupinchu',
    'Mujhe Banjara Hills ke liye auto chahiye',
    'Affordable veg food under 30 min',
  ],
  worker: [
    'Which nearby order should I accept?',
    'How many more orders for my ₹200 bonus?',
    'Which route has less traffic?',
    'Show my earnings today',
  ],
  admin: [
    'How many workers are online today?',
    'Show total completed bookings this week',
    'Which area has highest demand?',
    'Pending worker verification requests',
  ],
};

const LANGUAGES = [
  { code: 'en-IN', label: 'EN', short: 'English' },
  { code: 'te-IN', label: 'TE', short: 'Telugu' },
  { code: 'hi-IN', label: 'HI', short: 'Hindi' },
];

function extractMetaLabel(value: unknown, preferredKeys: string[]): string | undefined {
  if (!value) return undefined;
  if (typeof value === 'string') return value.trim() || undefined;
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    for (const key of preferredKeys) {
      if (typeof obj[key] === 'string' && obj[key]) {
        return String(obj[key]).trim();
      }
    }
  }
  return undefined;
}

function renderFormattedText(text: string): React.ReactNode[] {
  // Safely render **bold**, *italic*, and _italic_ inline tokens without dangerouslySetInnerHTML
  const pattern = /(\*\*[^*]+\*\*|(?<![a-zA-Z0-9])_[^_\n]+_(?![a-zA-Z0-9])|(?<!\*)\*[^*\n]+\*(?!\*))/g;
  const parts = text.split(pattern);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('_') && part.endsWith('_') && part.length > 2) {
      return (
        <em key={idx} className="italic opacity-80 text-[0.92em]">
          {part.slice(1, -1)}
        </em>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={idx} className="italic">
          {part.slice(1, -1)}
        </em>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

type SpeechRecognitionCtor = new () => {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
};

export function AIAssistantPanel({
  role,
  initialPrompt,
  onClose,
  onBookingConfirmed,
  className = '',
  compact = false,
}: AIAssistantPanelProps) {
  const [messages, setMessages] = useState<AIMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      provider: 'sandbox',
      content:
        role === 'customer'
          ? 'Hi! I am your Part-Timers Assistant. Ask me in English, Telugu (or Tenglish), or Hindi (or Hinglish) to book a ride, find biryani, order groceries, or scan a parcel photo!'
          : role === 'worker'
            ? 'Welcome Partner! Ask me about high-demand nearby orders, traffic-smart routes, today’s earnings, or how many orders remain for your next incentive bonus.'
            : 'Command Center Assistant ready. Query online workers, weekly completed bookings, demand hotspots, incentives paid, pending verifications, or complaint summaries.',
      suggestions: QUICK_PROMPTS[role],
      timestamp: new Date().toISOString(),
    },
  ]);

  const [input, setInput] = useState('');
  const [language, setLanguage] = useState('en-IN');
  const [sending, setSending] = useState(false);
  const [listening, setListening] = useState(false);
  const [ttsEnabled, setTtsEnabled] = useState(false);
  const [activeProvider, setActiveProvider] = useState<string>('Smart Mode');
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);
  const initialSentRef = useRef(false);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, sending]);

  const speak = (text: string) => {
    if (!ttsEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text.slice(0, 300));
      utter.lang = language;
      window.speechSynthesis.speak(utter);
    } catch {
      // ignore TTS errors
    }
  };

  const sendMessage = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text || sending) return;
    setInput('');

    const userMsg: AIMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: text,
      timestamp: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setSending(true);

    try {
      const res = (await api.aiChat(role, {
        message: text,
        language: language.split('-')[0],
      })) as Record<string, unknown>;

      const provider = String(res.provider || res.engine || 'sandbox');
      setActiveProvider(provider);

      const replyContent = String(
        res.reply || res.response || res.message || 'Done! Here is what I found.'
      );

      const aiMsg: AIMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: replyContent,
        provider,
        model: res.model ? String(res.model) : undefined,
        language: extractMetaLabel(res.language, ['code', 'name', 'language', 'lang']),
        intent: extractMetaLabel(res.intent, ['intent', 'name', 'type', 'label']),
        tool_calls: Array.isArray(res.tool_calls) ? res.tool_calls : undefined,
        booking_draft: (res.booking_draft || res.draft) as AIMessage['booking_draft'],
        restaurants: Array.isArray(res.restaurants) ? res.restaurants : undefined,
        suggestions: Array.isArray(res.suggestions) ? (res.suggestions as string[]) : undefined,
        timestamp: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, aiMsg]);
      speak(replyContent);
    } catch (err) {
      const fallbackText =
        err instanceof Error
          ? `Assistant is temporarily offline (${err.message}). Make sure the backend server is running on port 8000.`
          : 'Assistant could not reach the server.';
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          provider: 'sandbox',
          content: fallbackText,
          timestamp: new Date().toISOString(),
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  useEffect(() => {
    if (initialPrompt && !initialSentRef.current) {
      initialSentRef.current = true;
      void sendMessage(initialPrompt);
    }
  }, [initialPrompt]);

  const handleVoiceToggle = () => {
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setMessages((prev) => [
        ...prev,
        {
          id: `v-${Date.now()}`,
          role: 'assistant',
          provider: 'sandbox',
          content: 'Voice input requires a browser supporting Web Speech API (Chrome or Edge).',
          timestamp: new Date().toISOString(),
        },
      ]);
      return;
    }

    const rec = new SpeechRec();
    rec.lang = language;
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        setInput(transcript);
        void sendMessage(transcript);
      }
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const previewUrl = URL.createObjectURL(file);

    setMessages((prev) => [
      ...prev,
      {
        id: `img-${Date.now()}`,
        role: 'user',
        content: `Analyze uploaded image: ${file.name}`,
        image_url: previewUrl,
        timestamp: new Date().toISOString(),
      },
    ]);
    setSending(true);

    try {
      const formData = new FormData();
      formData.append('image', file);
      formData.append('prompt', 'Identify this food, product, or parcel for delivery booking');
      const res = (await api.aiAnalyzeImage(formData)) as Record<string, unknown>;
      const reply = String(
        res.analysis || res.reply || res.description || 'Image analyzed! Suggested service ready.'
      );
      setActiveProvider(String(res.provider || 'sandbox'));
      setMessages((prev) => [
        ...prev,
        {
          id: `ia-${Date.now()}`,
          role: 'assistant',
          provider: String(res.provider || 'sandbox'),
          content: reply,
          suggestions: Array.isArray(res.suggestions) ? (res.suggestions as string[]) : undefined,
          timestamp: new Date().toISOString(),
        },
      ]);
      speak(reply);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `ie-${Date.now()}`,
          role: 'assistant',
          provider: 'sandbox',
          content:
            err instanceof Error
              ? `Could not analyze image: ${err.message}`
              : 'Image analysis failed.',
          timestamp: new Date().toISOString(),
        },
      ]);
    } finally {
      setSending(false);
      e.target.value = '';
    }
  };

  const handleConfirmDraft = async (msgId: string, draft: NonNullable<AIMessage['booking_draft']>) => {
    setConfirmingId(msgId);
    try {
      const res = (await api.aiConfirmDraft({
        draft_id: draft.draft_id,
        service_type: draft.service_type,
        pickup_address: draft.pickup_address,
        drop_address: draft.drop_address,
        confirmed: true,
      })) as { booking_id?: number; id?: number; message?: string };

      const newBookingId = res.booking_id || res.id;
      setMessages((prev) =>
        prev.map((m) =>
          m.id === msgId && m.booking_draft
            ? {
                ...m,
                booking_draft: {
                  ...m.booking_draft,
                  confirmed: true,
                  requires_confirmation: false,
                  booking_id: newBookingId,
                },
              }
            : m
        )
      );
      if (newBookingId && onBookingConfirmed) {
        onBookingConfirmed(newBookingId);
      }
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `ce-${Date.now()}`,
          role: 'assistant',
          provider: 'sandbox',
          content: err instanceof Error ? `Booking confirmation failed: ${err.message}` : 'Confirmation failed.',
          timestamp: new Date().toISOString(),
        },
      ]);
    } finally {
      setConfirmingId(null);
    }
  };

  const providerBadgeColor = (p?: string) => {
    const lower = (p || '').toLowerCase();
    if (lower.includes('gemini')) return 'info' as const;
    if (lower.includes('openai')) return 'success' as const;
    return 'primary' as const;
  };

  return (
    <div
      className={`flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-soft ${
        compact ? 'h-[480px]' : 'h-[580px] sm:h-[620px]'
      } ${className}`}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-gradient-to-r from-amber-50 to-white dark:from-slate-900 dark:to-slate-900">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center text-slate-950 shadow-sm shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                Part-Timers Assistant
              </h3>
              <Badge variant={providerBadgeColor(activeProvider)} size="sm">
                {activeProvider}
              </Badge>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              EN • Telugu • Hindi • Voice & Vision
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setTtsEnabled((v) => !v)}
            title={ttsEnabled ? 'Disable voice replies' : 'Enable voice replies'}
            className={`p-1.5 rounded-lg border text-xs transition-colors ${
              ttsEnabled
                ? 'bg-amber-100 border-amber-300 text-amber-800 dark:bg-amber-500/20 dark:border-amber-500/40 dark:text-amber-300'
                : 'border-slate-200 dark:border-slate-700 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {ttsEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Close assistant"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Language Bar */}
      <div className="flex items-center gap-2 px-4 py-2 border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-950/40">
        <Languages className="w-3.5 h-3.5 text-slate-400 shrink-0" />
        <span className="text-[11px] text-slate-500 dark:text-slate-400">Voice & Lang:</span>
        <div className="flex items-center gap-1">
          {LANGUAGES.map((l) => (
            <button
              key={l.code}
              type="button"
              onClick={() => setLanguage(l.code)}
              className={`px-2 py-0.5 rounded-md text-[11px] font-semibold transition-colors ${
                language === l.code
                  ? 'bg-slate-900 text-white dark:bg-amber-400 dark:text-slate-950'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              {l.short}
            </button>
          ))}
        </div>
      </div>

      {/* Messages */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto scrollbar-thin p-4 space-y-4">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
          >
            <div
              className={`max-w-[88%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                msg.role === 'user'
                  ? 'bg-slate-900 text-white dark:bg-amber-400 dark:text-slate-950 rounded-br-sm'
                  : 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-slate-100 rounded-bl-sm'
              }`}
            >
              {msg.role === 'assistant' && (
                <div className="flex items-center gap-1.5 mb-1">
                  <Bot className="w-3.5 h-3.5 text-amber-500" />
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    {msg.provider || 'sandbox'}
                    {msg.language ? ` • ${msg.language}` : ''}
                    {msg.intent ? ` • ${msg.intent.replace(/_/g, ' ')}` : ''}
                  </span>
                </div>
              )}

              {msg.image_url && (
                <img
                  src={msg.image_url}
                  alt="Uploaded"
                  className="mb-2 rounded-xl max-h-40 object-cover border border-white/20"
                />
              )}

              <p className="whitespace-pre-wrap">{renderFormattedText(msg.content)}</p>
            </div>

            {/* Tool call result cards */}
            {msg.tool_calls && msg.tool_calls.length > 0 && (
              <div className="mt-2 space-y-1.5 max-w-[88%]">
                {msg.tool_calls.map((tc, i) => (
                  <div
                    key={i}
                    className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-sky-50 dark:bg-sky-500/10 border border-sky-200 dark:border-sky-500/30 text-xs text-sky-900 dark:text-sky-200"
                  >
                    <Wrench className="w-3.5 h-3.5 shrink-0" />
                    <span className="font-semibold">{tc.tool}</span>
                    <span className="opacity-70 truncate">executed</span>
                  </div>
                ))}
              </div>
            )}

            {/* Booking Draft Confirmation Card */}
            {msg.booking_draft && (
              <div className="mt-2 w-full max-w-sm rounded-2xl border border-amber-300 dark:border-amber-500/40 bg-amber-50/70 dark:bg-amber-500/10 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wide text-amber-800 dark:text-amber-300">
                    Booking Draft • {SERVICE_META[msg.booking_draft.service_type]?.shortLabel || msg.booking_draft.service_type}
                  </span>
                  <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                    ₹{Math.round(msg.booking_draft.estimated_fare || 0)}
                  </span>
                </div>
                <div className="text-xs text-slate-700 dark:text-slate-300 space-y-1">
                  <p className="flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    <span className="truncate">{msg.booking_draft.pickup_address}</span>
                  </p>
                  <p className="flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                    <span className="truncate">{msg.booking_draft.drop_address}</span>
                  </p>
                </div>
                {msg.booking_draft.confirmed ? (
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                    <CheckCircle2 className="w-4 h-4" />
                    Confirmed{msg.booking_draft.booking_id ? ` • Booking #${msg.booking_draft.booking_id}` : ''}
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="success"
                      className="flex-1"
                      loading={confirmingId === msg.id}
                      onClick={() => void handleConfirmDraft(msg.id, msg.booking_draft!)}
                    >
                      Confirm Booking
                    </Button>
                  </div>
                )}
              </div>
            )}

            {/* Suggestion chips */}
            {msg.suggestions && msg.suggestions.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-2 max-w-[92%]">
                {msg.suggestions.slice(0, 4).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => void sendMessage(s)}
                    className="text-left text-[11px] font-medium px-2.5 py-1 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-amber-400 hover:bg-amber-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors"
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}

        {sending && (
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <div className="flex gap-1">
              <span className="w-2 h-2 rounded-full bg-amber-400 animate-bounce" />
              <span className="w-2 h-2 rounded-full bg-amber-400 animate-bounce [animation-delay:0.15s]" />
              <span className="w-2 h-2 rounded-full bg-amber-400 animate-bounce [animation-delay:0.3s]" />
            </div>
            Thinking...
          </div>
        )}
      </div>

      {/* Input Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendMessage();
        }}
        className="p-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 flex items-center gap-2"
      >
        {role === 'customer' && (
          <>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleImageUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title="Upload food/product/parcel image"
              className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-amber-400 transition-colors shrink-0"
            >
              <ImageIcon className="w-4 h-4" />
            </button>
          </>
        )}

        <button
          type="button"
          onClick={handleVoiceToggle}
          title={listening ? 'Stop listening' : 'Voice input'}
          className={`p-2.5 rounded-xl border transition-all shrink-0 ${
            listening
              ? 'bg-rose-600 border-rose-500 text-white animate-pulse'
              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-amber-400'
          }`}
        >
          {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
        </button>

        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={
            listening
              ? 'Listening...'
              : role === 'customer'
                ? 'Ask in EN / Telugu / Hindi...'
                : role === 'worker'
                  ? 'Ask about orders, bonus, route...'
                  : 'Ask analytics query...'
          }
          className="flex-1 min-w-0 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-400/60"
        />

        <Button type="submit" size="icon" disabled={!input.trim() || sending} aria-label="Send message">
          <Send className="w-4 h-4" />
        </Button>
      </form>
    </div>
  );
}
