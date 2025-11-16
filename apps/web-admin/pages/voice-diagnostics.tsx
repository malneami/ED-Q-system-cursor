import { useState, useEffect } from 'react';
import { Layout } from '../components/Layout';

interface VoiceInfo {
  name: string;
  lang: string;
  localService: boolean;
  default: boolean;
  voiceURI: string;
}

export default function VoiceDiagnostics() {
  const [browserVoices, setBrowserVoices] = useState<VoiceInfo[]>([]);
  const [arabicVoices, setArabicVoices] = useState<VoiceInfo[]>([]);
  const [englishVoices, setEnglishVoices] = useState<VoiceInfo[]>([]);
  const [otherVoices, setOtherVoices] = useState<VoiceInfo[]>([]);
  const [testingVoice, setTestingVoice] = useState<string | null>(null);
  const [speechSynthSupported, setSpeechSynthSupported] = useState(false);
  const [showInstallGuide, setShowInstallGuide] = useState(false);
  const [showAllArabic, setShowAllArabic] = useState(false);
  const [showAllEnglish, setShowAllEnglish] = useState(false);
  const [showAllOther, setShowAllOther] = useState(false);

  useEffect(() => {
    checkBrowserSupport();
    loadBrowserVoices();

    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.onvoiceschanged = loadBrowserVoices;
    }
  }, []);

  function checkBrowserSupport() {
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      setSpeechSynthSupported(true);
    } else {
      setSpeechSynthSupported(false);
    }
  }

  function loadBrowserVoices() {
    if (typeof window === 'undefined' || !window.speechSynthesis) return;

    const voices = window.speechSynthesis.getVoices();
    
    const voiceList: VoiceInfo[] = voices.map(v => ({
      name: v.name,
      lang: v.lang,
      localService: v.localService,
      default: v.default,
      voiceURI: v.voiceURI
    }));

    setBrowserVoices(voiceList);

    const arabic = voiceList.filter(v => 
      v.lang.startsWith('ar') || 
      v.lang.includes('AR') ||
      v.name.toLowerCase().includes('arabic')
    );

    const english = voiceList.filter(v => 
      v.lang.startsWith('en') || 
      v.lang.includes('EN')
    );

    const other = voiceList.filter(v => {
      const lang = v.lang.toLowerCase();
      return !lang.startsWith('ar') && !lang.startsWith('en') && 
             !v.name.toLowerCase().includes('arabic');
    });

    setArabicVoices(arabic);
    setEnglishVoices(english);
    setOtherVoices(other);
  }


  function testBrowserVoice(voiceName: string, lang: string) {
    if (typeof window === 'undefined' || !window.speechSynthesis) return;

    setTestingVoice(voiceName);
    window.speechSynthesis.cancel();
    
    const voices = window.speechSynthesis.getVoices();
    const voice = voices.find(v => v.name === voiceName);
    
    if (!voice) {
      alert('Voice not found');
      setTestingVoice(null);
      return;
    }

    const text = lang.startsWith('ar') 
      ? 'رقم خمسة عشر، توجه إلى غرفة أ واحد'
      : 'Token number fifteen, proceed to room A1';

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.voice = voice;
    utterance.rate = 0.85;
    utterance.pitch = 1.0;
    utterance.volume = 1.0;
    utterance.lang = lang;
    
    utterance.onend = () => setTestingVoice(null);
    utterance.onerror = () => {
      alert('Failed to play voice');
      setTestingVoice(null);
    };
    
    window.speechSynthesis.speak(utterance);
  }

  return (
    <Layout>
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 p-6">
        <div className="max-w-7xl mx-auto">
          <h1 className="text-3xl font-bold text-gray-900 dark:text-gray-100 mb-6 flex items-center">
            <span className="mr-3">🔊</span> Voice Diagnostics
          </h1>
        
        <div className="space-y-6">
        
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-6">
          <h2 className="text-xl font-semibold text-gray-900 dark:text-gray-100 mb-4">
            System Status
          </h2>
          
          <div className="space-y-3">
            <div className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-700 rounded">
              <span className="font-medium text-gray-700 dark:text-gray-300">Browser Speech Synthesis</span>
              <span className={`px-3 py-1 rounded-full text-sm font-medium ${
                speechSynthSupported 
                  ? 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200'
                  : 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200'
              }`}>
                {speechSynthSupported ? '✓ Supported' : '✗ Not Supported'}
              </span>
            </div>

            <div className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-700 rounded">
              <span className="font-medium text-gray-700 dark:text-gray-300">Total Browser Voices Detected</span>
              <span className="px-3 py-1 bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200 rounded-full text-sm font-medium">
                {browserVoices.length}
              </span>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-6">
          <h2 className="text-xl font-semibold text-gray-900 dark:text-gray-100 mb-4">
            🇸🇦 Arabic Voices ({arabicVoices.length})
          </h2>
          
          {arabicVoices.length === 0 ? (
            <div className="text-center py-8">
              <p className="text-gray-500 dark:text-gray-400 mb-4">
                No Arabic voices detected on your system
              </p>
              <button 
                onClick={() => setShowInstallGuide(true)}
                className="px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded-md"
              >
                📖 View Installation Guide
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {(showAllArabic ? arabicVoices : arabicVoices.slice(0, 5)).map((voice) => (
                <div key={voice.voiceURI} className="flex items-center justify-between p-4 border border-gray-200 dark:border-gray-700 rounded-lg">
                  <div className="flex-1">
                    <h3 className="font-medium text-gray-900 dark:text-gray-100">
                      {voice.name}
                    </h3>
                    <p className="text-sm text-gray-500 dark:text-gray-400">
                      Language: {voice.lang} • {voice.localService ? 'Local' : 'Network'} {voice.default ? '• Default' : ''}
                    </p>
                  </div>
                  <button
                    onClick={() => testBrowserVoice(voice.name, voice.lang)}
                    disabled={testingVoice === voice.name}
                    className="px-4 py-2 bg-green-500 hover:bg-green-600 disabled:bg-gray-400 text-white rounded-md text-sm whitespace-nowrap ml-4"
                  >
                    {testingVoice === voice.name ? '⟳ Playing...' : '🔊 Test'}
                  </button>
                </div>
              ))}
              {arabicVoices.length > 5 && !showAllArabic && (
                <button
                  onClick={() => setShowAllArabic(true)}
                  className="w-full py-2 text-sm text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300"
                >
                  Show all {arabicVoices.length} Arabic voices
                </button>
              )}
              {showAllArabic && arabicVoices.length > 5 && (
                <button
                  onClick={() => setShowAllArabic(false)}
                  className="w-full py-2 text-sm text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300"
                >
                  Show less
                </button>
              )}
            </div>
          )}
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-6">
          <h2 className="text-xl font-semibold text-gray-900 dark:text-gray-100 mb-4">
            🇬🇧 English Voices ({englishVoices.length})
          </h2>
          
          {englishVoices.length === 0 ? (
            <p className="text-gray-500 dark:text-gray-400">No English voices detected</p>
          ) : (
            <div className="space-y-3">
              {(showAllEnglish ? englishVoices : englishVoices.slice(0, 5)).map((voice) => (
                <div key={voice.voiceURI} className="flex items-center justify-between p-4 border border-gray-200 dark:border-gray-700 rounded-lg">
                  <div className="flex-1">
                    <h3 className="font-medium text-gray-900 dark:text-gray-100">
                      {voice.name}
                    </h3>
                    <p className="text-sm text-gray-500 dark:text-gray-400">
                      {voice.lang} • {voice.localService ? 'Local' : 'Network'}
                    </p>
                  </div>
                  <button
                    onClick={() => testBrowserVoice(voice.name, voice.lang)}
                    disabled={testingVoice === voice.name}
                    className="px-4 py-2 bg-green-500 hover:bg-green-600 disabled:bg-gray-400 text-white rounded-md text-sm whitespace-nowrap ml-4"
                  >
                    {testingVoice === voice.name ? '⟳ Playing...' : '🔊 Test'}
                  </button>
                </div>
              ))}
              {englishVoices.length > 5 && !showAllEnglish && (
                <button
                  onClick={() => setShowAllEnglish(true)}
                  className="w-full py-2 text-sm text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300"
                >
                  Show all {englishVoices.length} English voices
                </button>
              )}
              {showAllEnglish && englishVoices.length > 5 && (
                <button
                  onClick={() => setShowAllEnglish(false)}
                  className="w-full py-2 text-sm text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300"
                >
                  Show less
                </button>
              )}
            </div>
          )}
        </div>

        {otherVoices.length > 0 && (
          <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-6">
            <h2 className="text-xl font-semibold text-gray-900 dark:text-gray-100 mb-4">
              🌍 Other Languages ({otherVoices.length})
            </h2>
            
            <div className="space-y-3">
              {(showAllOther ? otherVoices : otherVoices.slice(0, 5)).map((voice) => (
                <div key={voice.voiceURI} className="flex items-center justify-between p-4 border border-gray-200 dark:border-gray-700 rounded-lg">
                  <div className="flex-1">
                    <h3 className="font-medium text-gray-900 dark:text-gray-100">
                      {voice.name}
                    </h3>
                    <p className="text-sm text-gray-500 dark:text-gray-400">
                      {voice.lang} • {voice.localService ? 'Local' : 'Network'}
                    </p>
                  </div>
                  <button
                    onClick={() => testBrowserVoice(voice.name, voice.lang)}
                    disabled={testingVoice === voice.name}
                    className="px-4 py-2 bg-green-500 hover:bg-green-600 disabled:bg-gray-400 text-white rounded-md text-sm whitespace-nowrap ml-4"
                  >
                    {testingVoice === voice.name ? '⟳ Playing...' : '🔊 Test'}
                  </button>
                </div>
              ))}
              {otherVoices.length > 5 && !showAllOther && (
                <button
                  onClick={() => setShowAllOther(true)}
                  className="w-full py-2 text-sm text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300"
                >
                  Show all {otherVoices.length} voices
                </button>
              )}
              {showAllOther && otherVoices.length > 5 && (
                <button
                  onClick={() => setShowAllOther(false)}
                  className="w-full py-2 text-sm text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300"
                >
                  Show less
                </button>
              )}
            </div>
          </div>
        )}
        </div>
        </div>
      </div>

      {showInstallGuide && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-lg shadow-xl max-w-4xl w-full max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 px-6 py-4 flex justify-between items-center">
              <h2 className="text-2xl font-bold text-gray-900 dark:text-gray-100">
                📖 Installing Free Arabic Voices
              </h2>
              <button
                onClick={() => setShowInstallGuide(false)}
                className="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 text-2xl"
              >
                ×
              </button>
            </div>

            <div className="p-6 space-y-6">
              
              <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-4">
                <p className="text-blue-900 dark:text-blue-100">
                  <strong>Note:</strong> After installing voices, restart your browser and return to this page to see the new voices.
                </p>
              </div>

              <div className="space-y-6">
                <div className="border border-gray-200 dark:border-gray-700 rounded-lg p-6">
                  <h3 className="text-xl font-semibold text-gray-900 dark:text-gray-100 mb-4 flex items-center">
                    <span className="mr-2">💻</span> Windows 10/11
                  </h3>
                  <ol className="space-y-3 list-decimal list-inside text-gray-700 dark:text-gray-300">
                    <li>Open <strong>Settings</strong> (Win + I)</li>
                    <li>Go to <strong>Time & Language</strong> → <strong>Language & Region</strong></li>
                    <li>Click <strong>Add a language</strong></li>
                    <li>Search for and select <strong>Arabic (Saudi Arabia)</strong> or any Arabic dialect</li>
                    <li>Click <strong>Next</strong>, then <strong>Install</strong></li>
                    <li>After installation, click on the installed language</li>
                    <li>Click <strong>Options</strong> → <strong>Speech</strong></li>
                    <li>Download the available speech voices</li>
                    <li>Restart your browser</li>
                  </ol>
                  <div className="mt-4 p-3 bg-green-50 dark:bg-green-900/20 rounded">
                    <p className="text-sm text-green-800 dark:text-green-200">
                      ✓ <strong>Recommended voices:</strong> Microsoft Hoda (ar-EG), Microsoft Naayf (ar-SA)
                    </p>
                  </div>
                </div>

                <div className="border border-gray-200 dark:border-gray-700 rounded-lg p-6">
                  <h3 className="text-xl font-semibold text-gray-900 dark:text-gray-100 mb-4 flex items-center">
                    <span className="mr-2">🍎</span> macOS
                  </h3>
                  <ol className="space-y-3 list-decimal list-inside text-gray-700 dark:text-gray-300">
                    <li>Open <strong>System Settings</strong></li>
                    <li>Go to <strong>Accessibility</strong></li>
                    <li>Select <strong>Spoken Content</strong> in the left sidebar</li>
                    <li>Click <strong>System Voice</strong> dropdown</li>
                    <li>Click <strong>Manage Voices...</strong></li>
                    <li>Find <strong>Arabic</strong> section and check available voices:
                      <ul className="ml-6 mt-2 space-y-1">
                        <li>• Maged (Enhanced) - Saudi Arabic</li>
                        <li>• Majed - Saudi Arabic</li>
                        <li>• Tarik - Saudi Arabic</li>
                      </ul>
                    </li>
                    <li>Click <strong>Download</strong> next to each voice you want</li>
                    <li>Wait for download to complete</li>
                    <li>Restart your browser</li>
                  </ol>
                  <div className="mt-4 p-3 bg-green-50 dark:bg-green-900/20 rounded">
                    <p className="text-sm text-green-800 dark:text-green-200">
                      ✓ <strong>Recommended:</strong> Maged (Enhanced) - High quality neural voice
                    </p>
                  </div>
                </div>

                <div className="border border-gray-200 dark:border-gray-700 rounded-lg p-6">
                  <h3 className="text-xl font-semibold text-gray-900 dark:text-gray-100 mb-4 flex items-center">
                    <span className="mr-2">🐧</span> Linux (Ubuntu/Debian)
                  </h3>
                  <p className="mb-3 text-gray-700 dark:text-gray-300">
                    Install eSpeak NG with Arabic support:
                  </p>
                  <div className="bg-gray-900 text-green-400 p-4 rounded-lg font-mono text-sm mb-4">
                    <div>$ sudo apt update</div>
                    <div>$ sudo apt install espeak-ng</div>
                    <div>$ sudo apt install espeak-ng-data</div>
                  </div>
                  <p className="mb-3 text-gray-700 dark:text-gray-300">
                    Or install Festival with Arabic voices:
                  </p>
                  <div className="bg-gray-900 text-green-400 p-4 rounded-lg font-mono text-sm">
                    <div>$ sudo apt install festival festvox-kallpc16k</div>
                    <div>$ sudo apt install festvox-ar*</div>
                  </div>
                  <div className="mt-4 p-3 bg-yellow-50 dark:bg-yellow-900/20 rounded">
                    <p className="text-sm text-yellow-800 dark:text-yellow-200">
                      ⚠️ Note: Linux browser voice support varies. Chrome/Chromium has the best support.
                    </p>
                  </div>
                </div>

                <div className="border border-gray-200 dark:border-gray-700 rounded-lg p-6">
                  <h3 className="text-xl font-semibold text-gray-900 dark:text-gray-100 mb-4 flex items-center">
                    <span className="mr-2">🌐</span> Browser-Specific Tips
                  </h3>
                  <div className="space-y-3 text-gray-700 dark:text-gray-300">
                    <div>
                      <strong className="text-gray-900 dark:text-gray-100">Chrome/Edge:</strong>
                      <p className="ml-4">Best support for system voices. Automatically detects all installed voices.</p>
                    </div>
                    <div>
                      <strong className="text-gray-900 dark:text-gray-100">Firefox:</strong>
                      <p className="ml-4">May require manual enabling in about:config. Set <code className="bg-gray-200 dark:bg-gray-700 px-1 rounded">media.webspeech.synth.enabled</code> to true.</p>
                    </div>
                    <div>
                      <strong className="text-gray-900 dark:text-gray-100">Safari:</strong>
                      <p className="ml-4">Uses macOS system voices automatically. Excellent voice quality on Mac.</p>
                    </div>
                  </div>
                </div>

                <div className="border-l-4 border-blue-500 bg-blue-50 dark:bg-blue-900/20 p-4">
                  <h4 className="font-semibold text-blue-900 dark:text-blue-100 mb-2">Troubleshooting</h4>
                  <ul className="space-y-2 text-sm text-blue-800 dark:text-blue-200">
                    <li>• <strong>No voices showing?</strong> Restart your browser after installing voices</li>
                    <li>• <strong>Sound not playing?</strong> Check browser permissions and system volume</li>
                    <li>• <strong>Quality poor?</strong> Look for "Enhanced" or "Premium" voices in your OS settings</li>
                    <li>• <strong>Arabic not available?</strong> Your OS may need Arabic language pack installed first</li>
                  </ul>
                </div>

              </div>

              <div className="flex justify-end pt-4 border-t border-gray-200 dark:border-gray-700">
                <button
                  onClick={() => setShowInstallGuide(false)}
                  className="px-6 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded-md font-medium"
                >
                  Got it!
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
}
