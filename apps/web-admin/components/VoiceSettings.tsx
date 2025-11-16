import { useState, useEffect } from 'react';

interface Voice {
  name: string;
  lang: string;
}

interface VoiceSettingsProps {
  englishVoiceName?: string | null;
  arabicVoiceName?: string | null;
  speechRate?: number;
  speechPitch?: number;
  speechVolume?: number;
  onChange: (settings: {
    englishVoiceName?: string;
    arabicVoiceName?: string;
    speechRate?: number;
    speechPitch?: number;
    speechVolume?: number;
  }) => void;
}

export function VoiceSettings({
  englishVoiceName,
  arabicVoiceName,
  speechRate = 1.0,
  speechPitch = 1.0,
  speechVolume = 1.0,
  onChange
}: VoiceSettingsProps) {
  const [englishVoices, setEnglishVoices] = useState<Voice[]>([]);
  const [arabicVoices, setArabicVoices] = useState<Voice[]>([]);
  const [localEnglishVoice, setLocalEnglishVoice] = useState(englishVoiceName || '');
  const [localArabicVoice, setLocalArabicVoice] = useState(arabicVoiceName || '');
  const [localRate, setLocalRate] = useState(speechRate);
  const [localPitch, setLocalPitch] = useState(speechPitch);
  const [localVolume, setLocalVolume] = useState(speechVolume);
  const [isInitialized, setIsInitialized] = useState(false);

  useEffect(() => {
    if (englishVoiceName !== undefined) {
      setLocalEnglishVoice(englishVoiceName || '');
    }
    if (arabicVoiceName !== undefined) {
      setLocalArabicVoice(arabicVoiceName || '');
    }
    if (speechRate !== undefined) {
      setLocalRate(speechRate);
    }
    if (speechPitch !== undefined) {
      setLocalPitch(speechPitch);
    }
    if (speechVolume !== undefined) {
      setLocalVolume(speechVolume);
    }
    setIsInitialized(true);
  }, [englishVoiceName, arabicVoiceName, speechRate, speechPitch, speechVolume]);

  useEffect(() => {
    loadVoices();
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.onvoiceschanged = loadVoices;
    }
  }, []);

  function loadVoices() {
    if (typeof window === 'undefined' || !window.speechSynthesis) return;

    const voices = window.speechSynthesis.getVoices();
    
    const english = voices.filter(voice => 
      voice.lang.startsWith('en') || 
      voice.lang.includes('EN')
    );
    
    const arabic = voices.filter(voice => 
      voice.lang.startsWith('ar') || 
      voice.lang.includes('AR') ||
      voice.name.toLowerCase().includes('arabic')
    );

    setEnglishVoices(english.map(v => ({ name: v.name, lang: v.lang })));
    setArabicVoices(arabic.map(v => ({ name: v.name, lang: v.lang })));
  }

  function handleChange() {
    if (!isInitialized) return;
    
    onChange({
      englishVoiceName: localEnglishVoice || undefined,
      arabicVoiceName: localArabicVoice || undefined,
      speechRate: localRate,
      speechPitch: localPitch,
      speechVolume: localVolume
    });
  }

  useEffect(() => {
    handleChange();
  }, [localEnglishVoice, localArabicVoice, localRate, localPitch, localVolume, isInitialized]);

  function testVoice(text: string, voiceName: string, lang: string) {
    if (typeof window === 'undefined' || !window.speechSynthesis) return;

    window.speechSynthesis.cancel();
    
    const voices = window.speechSynthesis.getVoices();
    const voice = voices.find(v => v.name === voiceName);
    
    if (!voice) {
      alert('Voice not found. Please select a different voice.');
      return;
    }

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.voice = voice;
    utterance.rate = localRate;
    utterance.pitch = localPitch;
    utterance.volume = localVolume;
    utterance.lang = lang;
    
    window.speechSynthesis.speak(utterance);
  }

  return (
    <div className="space-y-6">
      <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-4 flex items-start justify-between">
        <div>
          <h4 className="font-medium text-blue-900 dark:text-blue-100 mb-1">
            Need More Arabic Voices?
          </h4>
          <p className="text-sm text-blue-800 dark:text-blue-200">
            Install free high-quality Arabic voices on your device to get more options. See our detailed guide for Windows, Mac, and Linux.
          </p>
        </div>
        <a
          href="/voice-diagnostics"
          target="_blank"
          rel="noopener noreferrer"
          className="px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded-md text-sm whitespace-nowrap ml-4"
        >
          🔊 Voice Guide
        </a>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
            English Voice
          </label>
          <select
            value={localEnglishVoice}
            onChange={(e) => setLocalEnglishVoice(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md 
                     bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100
                     focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          >
            <option value="">Default (Browser Default)</option>
            {englishVoices.map((voice) => (
              <option key={voice.name} value={voice.name}>
                {voice.name} ({voice.lang})
              </option>
            ))}
          </select>
          {localEnglishVoice && (
            <button
              onClick={() => testVoice('Token number fifteen, room A1', localEnglishVoice, 'en-US')}
              className="mt-2 px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded-md text-sm"
            >
              🔊 Test English Voice
            </button>
          )}
          {englishVoices.length === 0 && (
            <p className="mt-2 text-sm text-yellow-600 dark:text-yellow-400">
              ⚠️ No English voices detected. Browser may not support TTS.
            </p>
          )}
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
            Arabic Voice (صوت عربي)
          </label>
          <select
            value={localArabicVoice}
            onChange={(e) => setLocalArabicVoice(e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md 
                     bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100
                     focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          >
            <option value="">Default (Browser Default)</option>
            {arabicVoices.map((voice) => (
              <option key={voice.name} value={voice.name}>
                {voice.name} ({voice.lang})
              </option>
            ))}
          </select>
          {localArabicVoice && (
            <button
              onClick={() => testVoice('الرقم خمسة عشر، غرفة الطوارئ', localArabicVoice, 'ar-SA')}
              className="mt-2 px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded-md text-sm"
            >
              🔊 Test Arabic Voice (اختبار)
            </button>
          )}
          {arabicVoices.length === 0 && (
            <p className="mt-2 text-sm text-yellow-600 dark:text-yellow-400">
              ⚠️ No Arabic voices detected. Install Arabic language pack in your OS.
            </p>
          )}
        </div>
      </div>

      <div className="border-t border-gray-200 dark:border-gray-700 pt-6">
        <h3 className="text-lg font-medium text-gray-900 dark:text-gray-100 mb-4">
          Speech Properties
        </h3>
        
        <div className="space-y-4">
          <div>
            <div className="flex justify-between items-center mb-2">
              <label className="text-sm font-medium text-gray-700 dark:text-gray-300">
                Speech Rate
              </label>
              <span className="text-sm font-mono text-gray-600 dark:text-gray-400">
                {localRate.toFixed(1)}x
              </span>
            </div>
            <input
              type="range"
              min="0.5"
              max="2"
              step="0.1"
              value={localRate}
              onChange={(e) => setLocalRate(parseFloat(e.target.value))}
              className="w-full h-2 bg-gray-200 dark:bg-gray-700 rounded-lg appearance-none cursor-pointer"
            />
            <div className="flex justify-between text-xs text-gray-500 dark:text-gray-400 mt-1">
              <span>Slow (0.5x)</span>
              <span>Normal (1.0x)</span>
              <span>Fast (2.0x)</span>
            </div>
          </div>

          <div>
            <div className="flex justify-between items-center mb-2">
              <label className="text-sm font-medium text-gray-700 dark:text-gray-300">
                Speech Pitch
              </label>
              <span className="text-sm font-mono text-gray-600 dark:text-gray-400">
                {localPitch.toFixed(1)}
              </span>
            </div>
            <input
              type="range"
              min="0.5"
              max="2"
              step="0.1"
              value={localPitch}
              onChange={(e) => setLocalPitch(parseFloat(e.target.value))}
              className="w-full h-2 bg-gray-200 dark:bg-gray-700 rounded-lg appearance-none cursor-pointer"
            />
            <div className="flex justify-between text-xs text-gray-500 dark:text-gray-400 mt-1">
              <span>Low (0.5)</span>
              <span>Normal (1.0)</span>
              <span>High (2.0)</span>
            </div>
          </div>

          <div>
            <div className="flex justify-between items-center mb-2">
              <label className="text-sm font-medium text-gray-700 dark:text-gray-300">
                Volume
              </label>
              <span className="text-sm font-mono text-gray-600 dark:text-gray-400">
                {(localVolume * 100).toFixed(0)}%
              </span>
            </div>
            <input
              type="range"
              min="0"
              max="1"
              step="0.1"
              value={localVolume}
              onChange={(e) => setLocalVolume(parseFloat(e.target.value))}
              className="w-full h-2 bg-gray-200 dark:bg-gray-700 rounded-lg appearance-none cursor-pointer"
            />
            <div className="flex justify-between text-xs text-gray-500 dark:text-gray-400 mt-1">
              <span>Mute (0%)</span>
              <span>Normal (50%)</span>
              <span>Max (100%)</span>
            </div>
          </div>
        </div>
      </div>

      <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-md p-4">
        <p className="text-sm text-blue-800 dark:text-blue-200">
          💡 <strong>Tip:</strong> Voice availability depends on your operating system and browser. 
          For Arabic voices, ensure Arabic language support is installed on your device.
        </p>
      </div>
    </div>
  );
}
