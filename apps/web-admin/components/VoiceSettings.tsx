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
  enableAnnouncements?: boolean;
  announcementLanguage?: 'ARABIC' | 'ENGLISH' | 'BOTH';
  announcementDelay?: number;
  enableStaffAnnouncements?: boolean;
  onChange: (settings: {
    englishVoiceName?: string;
    arabicVoiceName?: string;
    speechRate?: number;
    speechPitch?: number;
    speechVolume?: number;
    enableAnnouncements?: boolean;
    announcementLanguage?: 'ARABIC' | 'ENGLISH' | 'BOTH';
    announcementDelay?: number;
    enableStaffAnnouncements?: boolean;
  }) => void;
}

export function VoiceSettings({
  englishVoiceName,
  arabicVoiceName,
  speechRate = 1.0,
  speechPitch = 1.0,
  speechVolume = 1.0,
  enableAnnouncements = true,
  announcementLanguage = 'BOTH',
  announcementDelay = 500,
  enableStaffAnnouncements = true,
  onChange
}: VoiceSettingsProps) {
  const [englishVoices, setEnglishVoices] = useState<Voice[]>([]);
  const [arabicVoices, setArabicVoices] = useState<Voice[]>([]);
  const [localEnglishVoice, setLocalEnglishVoice] = useState(englishVoiceName || '');
  const [localArabicVoice, setLocalArabicVoice] = useState(arabicVoiceName || '');
  const [localRate, setLocalRate] = useState(speechRate);
  const [localPitch, setLocalPitch] = useState(speechPitch);
  const [localVolume, setLocalVolume] = useState(speechVolume);
  const [localEnableAnnouncements, setLocalEnableAnnouncements] = useState(enableAnnouncements);
  const [localAnnouncementLanguage, setLocalAnnouncementLanguage] = useState<'ARABIC' | 'ENGLISH' | 'BOTH'>(announcementLanguage);
  const [localAnnouncementDelay, setLocalAnnouncementDelay] = useState(announcementDelay);
  const [localEnableStaffAnnouncements, setLocalEnableStaffAnnouncements] = useState(enableStaffAnnouncements);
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
    if (enableAnnouncements !== undefined) {
      setLocalEnableAnnouncements(enableAnnouncements);
    }
    if (announcementLanguage !== undefined) {
      setLocalAnnouncementLanguage(announcementLanguage);
    }
    if (announcementDelay !== undefined) {
      setLocalAnnouncementDelay(announcementDelay);
    }
    if (enableStaffAnnouncements !== undefined) {
      setLocalEnableStaffAnnouncements(enableStaffAnnouncements);
    }
    setIsInitialized(true);
  }, [englishVoiceName, arabicVoiceName, speechRate, speechPitch, speechVolume, enableAnnouncements, announcementLanguage, announcementDelay, enableStaffAnnouncements]);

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
    
    const detectedArabic = voices.filter(voice => 
      voice.lang.startsWith('ar') || 
      voice.lang.includes('AR') ||
      voice.name.toLowerCase().includes('arabic')
    );

    // Predefined Arabic voice names to look for (common names that might be installed)
    const predefinedArabicNames = [
      // Microsoft Windows Arabic Voices
      'Microsoft Hoda',
      'Microsoft Naayf',
      'Microsoft Zira',
      'Microsoft Salma',
      'Microsoft Hoda - Arabic (Egypt)',
      'Microsoft Naayf - Arabic (Saudi Arabia)',
      'Microsoft Hoda Desktop',
      'Microsoft Naayf Desktop',
      // macOS Arabic Voices
      'Maged (Enhanced)',
      'Maged',
      'Majed',
      'Tarik',
      'Laila',
      'Mariam',
      'Siri (Arabic)',
      'Siri Arabic',
      'Maged Enhanced',
      'Majed Enhanced',
      'Tarik Enhanced',
      'Laila Enhanced',
      // Google/Azure Arabic Voices
      'ar-XA-Wavenet-A',
      'ar-XA-Wavenet-B',
      'ar-XA-Wavenet-C',
      'ar-XA-Wavenet-D',
      'ar-SA-Wavenet-A',
      'ar-SA-Wavenet-B',
      'ar-SA-Wavenet-C',
      'ar-SA-Wavenet-D',
      'ar-EG-Wavenet-A',
      'ar-EG-Wavenet-B',
      'ar-EG-Wavenet-C',
      'ar-EG-Wavenet-D',
      // Amazon Polly Arabic Voices
      'Zeina',
      'Zeina - Arabic',
      // Other Common Arabic Voices
      'Arabic',
      'Arabic Male',
      'Arabic Female',
      'Saudi Arabic',
      'Egyptian Arabic',
      'Gulf Arabic',
      'Levantine Arabic',
    ];

    // Only include predefined voices if they're actually detected
    const allArabic: Voice[] = [];
    
    // First, add all detected Arabic voices
    detectedArabic.forEach(v => {
      allArabic.push({ name: v.name, lang: v.lang });
    });

    // Then, check for predefined voices by name (case-insensitive partial match)
    predefinedArabicNames.forEach(predefinedName => {
      const found = voices.find(v => 
        v.name.toLowerCase().includes(predefinedName.toLowerCase()) ||
        predefinedName.toLowerCase().includes(v.name.toLowerCase())
      );
      if (found && !allArabic.some(a => a.name === found.name)) {
        allArabic.push({ name: found.name, lang: found.lang });
      }
    });

    // Sort Arabic voices: put common ones first
    allArabic.sort((a, b) => {
      const aIsCommon = predefinedArabicNames.some(p => a.name.toLowerCase().includes(p.toLowerCase()));
      const bIsCommon = predefinedArabicNames.some(p => b.name.toLowerCase().includes(p.toLowerCase()));
      if (aIsCommon && !bIsCommon) return -1;
      if (!aIsCommon && bIsCommon) return 1;
      return a.name.localeCompare(b.name);
    });

    setEnglishVoices(english.map(v => ({ name: v.name, lang: v.lang })));
    setArabicVoices(allArabic);
  }

  function handleChange() {
    if (!isInitialized) return;
    
    onChange({
      englishVoiceName: localEnglishVoice || undefined,
      arabicVoiceName: localArabicVoice || undefined,
      speechRate: localRate,
      speechPitch: localPitch,
      speechVolume: localVolume,
      enableAnnouncements: localEnableAnnouncements,
      announcementLanguage: localAnnouncementLanguage,
      announcementDelay: localAnnouncementDelay,
      enableStaffAnnouncements: localEnableStaffAnnouncements
    });
  }

  useEffect(() => {
    handleChange();
  }, [localEnglishVoice, localArabicVoice, localRate, localPitch, localVolume, localEnableAnnouncements, localAnnouncementLanguage, localAnnouncementDelay, localEnableStaffAnnouncements, isInitialized]);

  function testVoice(text: string, voiceName: string, lang: string) {
    if (typeof window === 'undefined' || !window.speechSynthesis) return;

    window.speechSynthesis.cancel();
    
    const voices = window.speechSynthesis.getVoices();
    // Try exact match first
    let voice = voices.find(v => v.name === voiceName);
    
    // If not found, try case-insensitive match
    if (!voice) {
      voice = voices.find(v => v.name.toLowerCase() === voiceName.toLowerCase());
    }
    
    // If still not found, try partial match
    if (!voice) {
      voice = voices.find(v => 
        v.name.toLowerCase().includes(voiceName.toLowerCase()) ||
        voiceName.toLowerCase().includes(v.name.toLowerCase())
      );
    }
    
    // If still not found, try to find any Arabic voice as fallback
    if (!voice && lang.startsWith('ar')) {
      voice = voices.find(v => v.lang.startsWith('ar'));
      if (voice) {
        alert(`Voice "${voiceName}" not found. Using "${voice.name}" as fallback.`);
      }
    }
    
    if (!voice) {
      alert(`Voice "${voiceName}" not found. Please install Arabic language support or select a different voice from the dropdown.`);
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
            <div className="mt-2 p-3 bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-800 rounded-md">
              <p className="text-sm text-yellow-800 dark:text-yellow-200 font-medium mb-1">
                ⚠️ No Arabic voices detected
              </p>
              <p className="text-xs text-yellow-700 dark:text-yellow-300 mb-2">
                Install Arabic language support in your operating system, then restart your browser.
              </p>
              <a
                href="/voice-diagnostics"
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-yellow-800 dark:text-yellow-200 underline hover:text-yellow-900 dark:hover:text-yellow-100"
              >
                📖 View installation guide →
              </a>
            </div>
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

      <div className="border-t border-gray-200 dark:border-gray-700 pt-6">
        <h3 className="text-lg font-medium text-gray-900 dark:text-gray-100 mb-4">
          Announcement Settings
        </h3>
        
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <label className="text-sm font-medium text-gray-700 dark:text-gray-300">
                Enable Announcements
              </label>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                Enable voice announcements on display board
              </p>
            </div>
            <input
              type="checkbox"
              checked={localEnableAnnouncements}
              onChange={(e) => setLocalEnableAnnouncements(e.target.checked)}
              className="w-5 h-5 text-blue-600 rounded focus:ring-blue-500"
            />
          </div>

          {localEnableAnnouncements && (
            <>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  Announcement Language
                </label>
                <select
                  value={localAnnouncementLanguage}
                  onChange={(e) => setLocalAnnouncementLanguage(e.target.value as 'ARABIC' | 'ENGLISH' | 'BOTH')}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md 
                           bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100
                           focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                >
                  <option value="BOTH">Both (Arabic + English)</option>
                  <option value="ARABIC">Arabic Only</option>
                  <option value="ENGLISH">English Only</option>
                </select>
              </div>

              <div>
                <div className="flex justify-between items-center mb-2">
                  <label className="text-sm font-medium text-gray-700 dark:text-gray-300">
                    Delay Between Languages
                  </label>
                  <span className="text-sm font-mono text-gray-600 dark:text-gray-400">
                    {localAnnouncementDelay}ms
                  </span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="2000"
                  step="100"
                  value={localAnnouncementDelay}
                  onChange={(e) => setLocalAnnouncementDelay(Number(e.target.value))}
                  className="w-full h-2 bg-gray-200 dark:bg-gray-700 rounded-lg appearance-none cursor-pointer"
                />
                <div className="flex justify-between text-xs text-gray-500 dark:text-gray-400 mt-1">
                  <span>No delay (0ms)</span>
                  <span>Normal (500ms)</span>
                  <span>Long (2000ms)</span>
                </div>
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <label className="text-sm font-medium text-gray-700 dark:text-gray-300">
                    Enable Staff Announcements
                  </label>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                    Play announcements when calling patients in Flow Board and Triage
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={localEnableStaffAnnouncements}
                  onChange={(e) => setLocalEnableStaffAnnouncements(e.target.checked)}
                  className="w-5 h-5 text-blue-600 rounded focus:ring-blue-500"
                />
              </div>
            </>
          )}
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
