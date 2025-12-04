import { useState } from 'react';

/**
 * SpeechTextarea: A textarea with integrated speech-to-text microphone button
 *
 * Props:
 * - value: string - Current textarea value
 * - onChange: function - Called when value changes (manual or speech)
 * - label: string - Field label
 * - placeholder: string - Textarea placeholder
 * - rows: number - Number of textarea rows
 * - appendMode: boolean - If true, append speech to existing text; if false, replace
 */
function SpeechTextarea({
  value,
  onChange,
  label,
  placeholder,
  rows = 2,
  appendMode = true,
}) {
  const [listening, setListening] = useState(false);
  const [error, setError] = useState('');
  const [recognizer, setRecognizer] = useState(null);

  const startListening = () => {
    setError('');

    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setError('Browser does not support speech recognition');
      return;
    }

    const rec = new SpeechRecognition();
    rec.continuous = false;
    rec.interimResults = true;
    rec.lang = 'en-US';

    let transcript = '';

    rec.onstart = () => {
      setListening(true);
      setError('');
    };

    rec.onresult = (event) => {
      transcript = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        transcript += event.results[i][0].transcript;
      }

      // Update field with transcribed text
      if (appendMode) {
        const newValue = value ? `${value} ${transcript}` : transcript;
        onChange({ target: { value: newValue } });
      } else {
        onChange({ target: { value: transcript } });
      }
    };

    rec.onerror = (event) => {
      setError(`Speech error: ${event.error}`);
    };

    rec.onend = () => {
      setListening(false);
      setRecognizer(null);
    };

    rec.start();
    setRecognizer(rec);
  };

  const stopListening = () => {
    if (recognizer) {
      recognizer.abort();
      setListening(false);
      setRecognizer(null);
    }
  };

  const toggleListening = () => {
    if (listening) {
      stopListening();
    } else {
      startListening();
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <label className="block text-[11px] font-medium text-slate-700">
          {label}
        </label>
        <button
          type="button"
          onClick={toggleListening}
          className={`text-xs px-2 py-0.5 rounded-full border transition ${
            listening
              ? 'border-red-300 bg-red-50 text-red-700 animate-pulse'
              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
          }`}
          title={listening ? 'Stop listening' : 'Start speech-to-text'}
        >
          {listening ? '🎤 Listening…' : '🎤'}
        </button>
      </div>
      <textarea
        rows={rows}
        value={value}
        onChange={onChange}
        className="w-full rounded-md border border-slate-200 shadow-sm text-xs px-2 py-1 focus:outline-none focus:ring-2 focus:ring-slate-900/80"
        placeholder={placeholder}
      />
      {error && (
        <p className="text-[10px] text-red-600 mt-1">{error}</p>
      )}
    </div>
  );
}

export default SpeechTextarea;
