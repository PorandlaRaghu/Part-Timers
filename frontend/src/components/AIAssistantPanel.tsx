import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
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
  Star,
  Clock,
} from 'lucide-react';
import { Button, Badge } from './UI';
import { api, getToken, IS_STATIC_DEMO } from '../lib/api';
import { useOptionalSelectedLocation } from '../lib/location';
import {
  confirmStaticDraft,
  runStaticAssistant,
  runStaticImageAnalysis,
} from '../lib/staticAssistant';
import type { AIMessage, Restaurant, UserRole } from '../types';
import { SERVICE_META } from './ServiceIcon';

export interface AIAssistantPanelProps {
  role: UserRole;
  initialPrompt?: string;
  lat?: number;
  lng?: number;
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

function normalizeToolResults(res: Record<string, unknown>): {
  toolCalls?: AIMessage['tool_calls'];
  restaurants?: Restaurant[];
  bookingDraft?: AIMessage['booking_draft'];
} {
  let toolCalls = Array.isArray(res.tool_calls) ? (res.tool_calls as AIMessage['tool_calls']) : undefined;
  let restaurants = Array.isArray(res.restaurants) ? (res.restaurants as Restaurant[]) : undefined;
  let bookingDraft = (res.booking_draft || res.draft) as AIMessage['booking_draft'];

  const toolResults = Array.isArray(res.tool_results)
    ? (res.tool_results as Array<Record<string, unknown>>)
    : [];

  if (toolResults.length > 0) {
    if (!toolCalls) {
      toolCalls = toolResults.map((tr) => ({
        tool: String(tr.tool || tr.name || 'assistant_tool'),
        result: tr.result ?? tr,
      }));
    }
    for (const tr of toolResults) {
      const resultObj = (tr.result && typeof tr.result === 'object' ? tr.result : tr) as Record<
        string,
        unknown
      >;
      if (!restaurants && Array.isArray(resultObj.restaurants)) {
        restaurants = resultObj.restaurants as Restaurant[];
      }
      if (!bookingDraft && (resultObj.draft || resultObj.booking_draft)) {
        bookingDraft = (resultObj.booking_draft || resultObj.draft) as AIMessage['booking_draft'];
      } else if (
        !bookingDraft &&
        (tr.tool === 'create_booking_draft' || resultObj.requires_confirmation) &&
        resultObj.service_type
      ) {
        bookingDraft = {
          draft_id: resultObj.draft_id ? String(resultObj.draft_id) : undefined,
          service_type: String(resultObj.service_type) as NonNullable<AIMessage['booking_draft']>['service_type'],
          pickup_address: String(resultObj.pickup_address || 'Current Location'),
          drop_address: String(resultObj.drop_address || 'Destination'),
          estimated_fare: Number(resultObj.estimated_fare ?? resultObj.total_fare ?? 0),
          distance_km: resultObj.distance_km ? Number(resultObj.distance_km) : undefined,
          duration_min: resultObj.duration_min ? Number(resultObj.duration_min) : undefined,
          requires_confirmation: true,
        };
      }
    }
  }

  if (restaurants) {
    restaurants = restaurants.map((r) => ({
      ...r,
      name: String(r.name || '').replace(/\s*\(Demo\)\s*/gi, '').trim(),
    }));
  }

  return { toolCalls, restaurants, bookingDraft };
}

type SpeechRecognitionErrorEventLike = { error?: string; message?: string };

type SpeechRecognitionCtor = new () => {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
};

export function AIAssistantPanel({
  role,
  initialPrompt,
  lat,
  lng,
  onClose,
  onBookingConfirmed,
  className = '',
  compact = false,
}: AIAssistantPanelProps) {
  const navigate = useNavigate();
  const locationCtx = useOptionalSelectedLocation();
  const activeLat = lat ?? locationCtx?.location.lat;
  const activeLng = lng ?? locationCtx?.location.lng;

  const [messages, setMessages] = useState<AIMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      provider: 'smart-local',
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
  const [voiceStatus, setVoiceStatus] = useState<{ type: 'info' | 'warning'; text: string } | null>(
    null
  );
  const [ttsEnabled, setTtsEnabled] = useState(false);
  const [activeProvider, setActiveProvider] = useState<string>('Smart Mode');
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);
  const initialSentRef = useRef(false);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, sending]);

  const speak = (text: string) => {
    if (!ttsEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text.replace(/\*\*/g, '').slice(0, 300));
      utter.lang = language;
      window.speechSynthesis.speak(utter);
    } catch {
      // ignore TTS errors cleanly
    }
  };

  const appendAssistantResponse = (res: Record<string, unknown>) => {
    const provider = String(res.provider || res.engine || 'smart-local');
    setActiveProvider(provider);

    const replyContent = String(
      res.reply || res.response || res.message || 'Done! Here is what I found.'
    );
    const { toolCalls, restaurants, bookingDraft } = normalizeToolResults(res);

    const assistantMsg: AIMessage = {
      id: `a-${Date.now()}`,
      role: 'assistant',
      content: replyContent,
      provider,
      model: res.model ? String(res.model) : undefined,
      language: extractMetaLabel(res.language, ['code', 'name', 'language', 'lang']),
      intent: extractMetaLabel(res.intent, ['intent', 'name', 'type', 'label']),
      tool_calls: toolCalls,
      booking_draft: bookingDraft,
      restaurants,
      suggestions: Array.isArray(res.suggestions) ? (res.suggestions as string[]) : undefined,
      timestamp: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, assistantMsg]);
    speak(replyContent);
  };

  const sendMessage = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text || sending) return;
    setInput('');
    setVoiceStatus(null);

    const userMsg: AIMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: text,
      timestamp: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setSending(true);

    const shortLang = language.split('-')[0];
    const hasToken = Boolean(getToken(role));

    try {
      if (IS_STATIC_DEMO || !hasToken) {
        if (!IS_STATIC_DEMO && role === 'admin') {
          appendAssistantResponse({
            provider: 'smart-local',
            reply: 'Please sign in as an Administrator to query live Operations Command Center metrics.',
            suggestions: ['Sign in to Admin Portal'],
          });
          return;
        }
        const staticRes = runStaticAssistant(role, {
          message: text,
          language: shortLang,
          preferred_language: shortLang,
          lat: activeLat,
          lng: activeLng,
        });
        appendAssistantResponse(staticRes);
        return;
      }

      const res = (await api.aiChat(role, {
        message: text,
        language: shortLang,
        preferred_language: shortLang,
        lat: activeLat,
        lng: activeLng,
      })) as Record<string, unknown>;
      appendAssistantResponse(res);
    } catch {
      const fallbackRes = runStaticAssistant(role, {
        message: text,
        language: shortLang,
        preferred_language: shortLang,
        lat: activeLat,
        lng: activeLng,
      });
      appendAssistantResponse(fallbackRes);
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
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore stop errors
      }
      setListening(false);
      setVoiceStatus({ type: 'info', text: 'Voice capture stopped. You can type or tap mic again.' });
      return;
    }

    const win =
      typeof window !== 'undefined'
        ? (window as unknown as {
            SpeechRecognition?: SpeechRecognitionCtor;
            webkitSpeechRecognition?: SpeechRecognitionCtor;
          })
        : {};
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRec) {
      setVoiceStatus({
        type: 'warning',
        text: 'Voice input is not supported in this browser. Type your request below instead.',
      });
      inputRef.current?.focus();
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = language;
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript || '';
        setListening(false);
        if (transcript) {
          setVoiceStatus(null);
          setInput(transcript);
          void sendMessage(transcript);
        } else {
          setVoiceStatus({
            type: 'info',
            text: 'Did not catch that clearly. Please try speaking again or type below.',
          });
          inputRef.current?.focus();
        }
      };
      rec.onerror = (event) => {
        setListening(false);
        const code = event?.error || '';
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          setVoiceStatus({
            type: 'warning',
            text: 'Microphone access denied. You can continue typing your request below.',
          });
        } else if (code === 'audio-capture') {
          setVoiceStatus({
            type: 'warning',
            text: 'No microphone detected. You can type your request below.',
          });
        } else if (code === 'no-speech') {
          setVoiceStatus({
            type: 'info',
            text: 'No speech detected. Try speaking again or type below.',
          });
        } else if (code === 'network') {
          setVoiceStatus({
            type: 'warning',
            text: 'Browser speech service unavailable offline. Type your request below.',
          });
        } else {
          setVoiceStatus({
            type: 'warning',
            text: 'Voice input interrupted. You can continue typing below.',
          });
        }
        inputRef.current?.focus();
      };
      rec.onend = () => setListening(false);
      recognitionRef.current = rec;
      setVoiceStatus(null);
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
      setVoiceStatus({
        type: 'warning',
        text: 'Could not start microphone capture. You can type your request below.',
      });
      inputRef.current?.focus();
    }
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
    const prompt = 'Identify this food, product, or parcel for delivery booking';

    try {
      if (IS_STATIC_DEMO || !getToken('customer')) {
        const res = runStaticImageAnalysis(file.name, prompt);
        appendAssistantResponse({
          provider: res.provider,
          reply: res.analysis,
          suggestions: res.suggestions,
        });
        return;
      }

      const formData = new FormData();
      formData.append('file', file);
      formData.append('prompt', prompt);
      const res = (await api.aiAnalyzeImage(formData)) as Record<string, unknown>;
      const reply = String(
        res.analysis || res.reply || res.description || 'Image analyzed! Suggested service ready.'
      );
      setActiveProvider(String(res.provider || 'smart-local'));
      setMessages((prev) => [
        ...prev,
        {
          id: `ia-${Date.now()}`,
          role: 'assistant',
          provider: String(res.provider || 'smart-local'),
          content: reply,
          suggestions: Array.isArray(res.suggestions) ? (res.suggestions as string[]) : undefined,
          timestamp: new Date().toISOString(),
        },
      ]);
      speak(reply);
    } catch {
      const res = runStaticImageAnalysis(file.name, prompt);
      appendAssistantResponse({
        provider: res.provider,
        reply: res.analysis,
        suggestions: res.suggestions,
      });
    } finally {
      setSending(false);
      e.target.value = '';
    }
  };

  const handleConfirmDraft = async (
    msgId: string,
    draft: NonNullable<AIMessage['booking_draft']>
  ) => {
    setConfirmingId(msgId);
    try {
      if (IS_STATIC_DEMO) {
        const res = confirmStaticDraft({
          draft_id: draft.draft_id,
          service_type: draft.service_type,
          pickup_address: draft.pickup_address,
          drop_address: draft.drop_address,
          estimated_fare: draft.estimated_fare,
          lat: activeLat,
          lng: activeLng,
        });
        setMessages((prev) =>
          prev.map((m) =>
            m.id === msgId && m.booking_draft
              ? {
                  ...m,
                  booking_draft: {
                    ...m.booking_draft,
                    confirmed: true,
                    requires_confirmation: false,
                    booking_id: res.booking_id,
                  },
                }
              : m
          )
        );
        if (res.booking_id && onBookingConfirmed) {
          onBookingConfirmed(res.booking_id);
        }
        return;
      }

      if (!getToken('customer')) {
        setMessages((prev) => [
          ...prev,
          {
            id: `auth-${Date.now()}`,
            role: 'assistant',
            provider: 'smart-local',
            content: 'Please sign in to confirm and dispatch your booking. Redirecting to Customer Sign In...',
            timestamp: new Date().toISOString(),
          },
        ]);
        onClose?.();
        navigate('/customer/login');
        return;
      }

      const res = (await api.aiConfirmDraft({
        draft_id: draft.draft_id,
        service_type: draft.service_type,
        pickup_address: draft.pickup_address,
        drop_address: draft.drop_address,
        estimated_fare: draft.estimated_fare,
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
          provider: 'smart-local',
          content:
            err instanceof Error
              ? `Booking confirmation failed: ${err.message}`
              : 'Confirmation failed.',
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
                    {msg.provider || 'smart-local'}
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
              <div className="mt-2 flex flex-wrap gap-1.5 max-w-[88%]">
                {msg.tool_calls.map((tc, i) => (
                  <div
                    key={i}
                    className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-sky-50 dark:bg-sky-500/10 border border-sky-200 dark:border-sky-500/30 text-[11px] text-sky-900 dark:text-sky-200"
                  >
                    <Wrench className="w-3 h-3 shrink-0" />
                    <span className="font-semibold">{tc.tool}</span>
                  </div>
                ))}
              </div>
            )}

            {/* Restaurant recommendations */}
            {msg.restaurants && msg.restaurants.length > 0 && (
              <div className="mt-2 w-full max-w-sm space-y-1.5">
                {msg.restaurants.slice(0, 3).map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => {
                      onClose?.();
                      navigate('/customer/food');
                    }}
                    className="w-full text-left p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 hover:border-amber-400 transition-colors flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {r.name}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">{r.cuisine}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 text-[11px] font-semibold">
                      <span className="inline-flex items-center gap-0.5 text-emerald-600">
                        <Star className="w-3 h-3 fill-current" />
                        {r.rating.toFixed(1)}
                      </span>
                      <span className="inline-flex items-center gap-0.5 text-slate-500">
                        <Clock className="w-3 h-3" />
                        {r.delivery_time_min}m
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}

            {/* Booking Draft Confirmation Card */}
            {msg.booking_draft && (
              <div className="mt-2 w-full max-w-sm rounded-2xl border border-amber-300 dark:border-amber-500/40 bg-amber-50/70 dark:bg-amber-500/10 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wide text-amber-800 dark:text-amber-300">
                    Booking Draft •{' '}
                    {SERVICE_META[msg.booking_draft.service_type]?.shortLabel ||
                      msg.booking_draft.service_type}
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
                    Confirmed
                    {msg.booking_draft.booking_id ? ` • Booking #${msg.booking_draft.booking_id}` : ''}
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

      {/* Voice status / fallback notice */}
      {voiceStatus && (
        <div
          className={`px-3.5 py-1.5 text-[11px] font-medium border-t flex items-center justify-between gap-2 ${
            voiceStatus.type === 'warning'
              ? 'bg-amber-50 dark:bg-amber-950/60 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200'
              : 'bg-sky-50 dark:bg-sky-950/60 border-sky-200 dark:border-sky-800 text-sky-800 dark:text-sky-200'
          }`}
        >
          <span>{voiceStatus.text}</span>
          <button
            type="button"
            onClick={() => setVoiceStatus(null)}
            aria-label="Dismiss voice notice"
            className="p-0.5 rounded hover:bg-black/10 shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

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
          aria-label={listening ? 'Stop voice input' : 'Start voice input'}
          className={`p-2.5 rounded-xl border transition-all shrink-0 ${
            listening
              ? 'bg-rose-600 border-rose-500 text-white animate-pulse'
              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-amber-400'
          }`}
        >
          {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
        </button>

        <input
          ref={inputRef}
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
