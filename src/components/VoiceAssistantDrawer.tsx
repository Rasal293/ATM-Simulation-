import React, { useEffect, useRef, useState } from 'react';
import { Globe, Mic, MicOff, Send, Volume2, X } from 'lucide-react';
import { AppLanguage, VoiceCommandResponse } from '../types/atm';

interface VoiceAssistantDrawerProps {
  open: boolean;
  onClose: () => void;
  currentTab: string;
  language: AppLanguage;
  onChangeLanguage: (lang: AppLanguage) => void;
  voiceGuidance: boolean;
  onExecuteAction: (res: VoiceCommandResponse) => void;
}

const SAMPLE_PROMPTS: Record<AppLanguage, string[]> = {
  en: ['Show cash dispenser in 3D', 'Enable X-Ray mode', 'Open withdraw ₹100', 'Start guided tour'],
  hi: ['3D में कैश डिस्पेंसर दिखाएं', 'एक्स-रे मोड चालू करें', '100 रुपये निकासी खोलें'],
  kn: ['3D ನಲ್ಲಿ ಕ್ಯಾಶ್ ಡಿಸ್ಪೆನ್ಸರ್ ತೋರಿಸಿ', 'ಎಕ್ಸ್-ರೇ ಮೋಡ್ ಆನ್ ಮಾಡಿ', '100 ರೂಪಾಯಿ ವಿತ್‌ಡ್ರಾ ತೆರೆಯಿರಿ'],
};

function speakReply(text: string, lang: AppLanguage) {
  try {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    const locales: Record<AppLanguage, string> = {
      en: 'en-US',
      hi: 'hi-IN',
      kn: 'kn-IN',
    };
    utter.lang = locales[lang] || 'en-US';
    window.speechSynthesis.speak(utter);
  } catch {
    // ignore speech error
  }
}

export const VoiceAssistantDrawer: React.FC<VoiceAssistantDrawerProps> = ({
  open,
  onClose,
  currentTab,
  language,
  onChangeLanguage,
  voiceGuidance,
  onExecuteAction,
}) => {
  const [input, setInput] = useState('');
  const [listening, setListening] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [history, setHistory] = useState<Array<{ role: 'user' | 'assistant'; text: string }>>([]);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  if (!open) return null;

  const submitCommand = async (cmdText: string) => {
    const trimmed = cmdText.trim();
    if (!trimmed || busy) return;
    setErrorMsg(null);
    setBusy(true);
    setHistory((prev) => [...prev, { role: 'user', text: trimmed }]);
    setInput('');
    try {
      const res = await fetch('/api/assistant/command', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          command: trimmed,
          language,
          currentTab,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'Voice assistant request failed.');
        return;
      }
      const parsed = data as VoiceCommandResponse;
      setHistory((prev) => [...prev, { role: 'assistant', text: parsed.reply }]);
      if (voiceGuidance || listening) {
        speakReply(parsed.reply, language);
      }
      onExecuteAction(parsed);
    } catch {
      setErrorMsg('Unable to reach server voice assistant endpoint.');
    } finally {
      setBusy(false);
    }
  };

  const toggleMicrophone = () => {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }

    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;

    if (!SpeechRec) {
      setErrorMsg('Web Speech voice recognition is unavailable in this browser. Type your command below instead.');
      return;
    }

    try {
      const rec = new SpeechRec() as {
        lang: string;
        interimResults: boolean;
        maxAlternatives: number;
        onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
      const locales: Record<AppLanguage, string> = {
        en: 'en-US',
        hi: 'hi-IN',
        kn: 'kn-IN',
      };
      rec.lang = locales[language] || 'en-US';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (ev) => {
        const transcript = ev.results?.[0]?.[0]?.transcript;
        if (transcript) {
          submitCommand(transcript);
        }
      };
      rec.onerror = () => {
        setListening(false);
        setErrorMsg('Microphone capture stopped or permission denied.');
      };
      rec.onend = () => {
        setListening(false);
      };
      recognitionRef.current = rec;
      setListening(true);
      setErrorMsg(null);
      rec.start();
    } catch {
      setListening(false);
      setErrorMsg('Could not start browser speech recognition.');
    }
  };

  return (
    <div className="fixed bottom-5 right-5 z-50 w-[380px] max-w-[calc(100vw-2rem)] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden flex flex-col max-h-[520px]">
      <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
        <div>
          <p className="text-xs font-bold">Smart ATM Voice Assistant</p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Multilingual Voice & Hardware Navigation</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex items-center gap-1 border border-slate-300 dark:border-slate-700 rounded px-1.5 py-0.5 text-[11px]">
            <Globe className="w-3 h-3 text-sky-600 dark:text-sky-400" />
            <select
              value={language}
              onChange={(e) => onChangeLanguage(e.target.value as AppLanguage)}
              aria-label="Assistant language"
              className="bg-transparent focus:outline-none text-[11px]"
            >
              <option value="en">EN</option>
              <option value="hi">HI</option>
              <option value="kn">KN</option>
            </select>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded text-slate-500 hover:text-slate-900 dark:hover:text-white"
            aria-label="Close voice assistant"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="p-3.5 space-y-3 flex-1 overflow-y-auto text-xs">
        {errorMsg && (
          <div className="rounded-lg border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-red-800 dark:text-red-200">
            {errorMsg}
          </div>
        )}

        {history.length === 0 && (
          <div className="space-y-2">
            <p className="text-slate-500 dark:text-slate-400">
              Speak or type commands to navigate banking panels, toggle 3D X-Ray mode, or explain ATM components:
            </p>
            <div className="flex flex-wrap gap-1.5">
              {SAMPLE_PROMPTS[language].map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => submitCommand(sample)}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 hover:border-sky-500 text-[11px] font-medium"
                >
                  {sample}
                </button>
              ))}
            </div>
          </div>
        )}

        {history.map((msg, i) => (
          <div
            key={i}
            className={`rounded-lg px-3 py-2 leading-relaxed ${
              msg.role === 'user'
                ? 'bg-sky-700 text-white ml-8'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 mr-6'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <span>{msg.text}</span>
              {msg.role === 'assistant' && (
                <button
                  type="button"
                  onClick={() => speakReply(msg.text, language)}
                  className="shrink-0 p-0.5 opacity-70 hover:opacity-100"
                  aria-label="Speak reply aloud"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          submitCommand(input);
        }}
        className="p-3 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2"
      >
        <button
          type="button"
          onClick={toggleMicrophone}
          aria-label={listening ? 'Stop voice input' : 'Start voice input'}
          className={`p-2 rounded-lg border transition-colors shrink-0 ${
            listening
              ? 'bg-red-600 text-white border-red-600'
              : 'border-slate-300 dark:border-slate-700 hover:border-sky-500'
          }`}
        >
          {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
        </button>
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={listening ? 'Listening...' : 'Ask ATM assistant...'}
          className="flex-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs focus:outline-none focus:ring-2 focus:ring-sky-500"
        />
        <button
          type="submit"
          disabled={busy || !input.trim()}
          className="p-2 rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-40 text-white shrink-0"
          aria-label="Send command"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
};
