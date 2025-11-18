/**
 * Voice Announcement Manager
 * Handles voice selection, queue management, and announcement playback
 */

import { generateAnnouncement, type AnnouncementContext, type AnnouncementText } from './smartAnnouncement';

export type AnnouncementLanguage = 'ARABIC' | 'ENGLISH' | 'BOTH';

export type VoiceSettings = {
  arabicVoiceName?: string | null;
  englishVoiceName?: string | null;
  speechRate?: number;
  speechPitch?: number;
  speechVolume?: number;
};

export type AnnouncementConfig = {
  language: AnnouncementLanguage;
  delay?: number; // milliseconds between announcements
  enableAnnouncements?: boolean;
  voiceSettings?: VoiceSettings;
};

class VoiceAnnouncementManager {
  private queue: Array<{ text: AnnouncementText; config: AnnouncementConfig }> = [];
  private isPlaying = false;
  private currentUtterance: SpeechSynthesisUtterance | null = null;

  /**
   * Get available voices from browser
   */
  private getVoices(): SpeechSynthesisVoice[] {
    if (typeof window === 'undefined' || !window.speechSynthesis) {
      return [];
    }
    return window.speechSynthesis.getVoices();
  }

  /**
   * Find Arabic voice by name or fallback
   */
  private findArabicVoice(voiceName?: string | null): SpeechSynthesisVoice | null {
    const voices = this.getVoices();
    
    if (voiceName) {
      // Try exact match
      let voice = voices.find(v => v.name === voiceName);
      
      // Try case-insensitive match
      if (!voice) {
        voice = voices.find(v => v.name.toLowerCase() === voiceName.toLowerCase());
      }
      
      // Try partial match
      if (!voice) {
        voice = voices.find(v => 
          v.name.toLowerCase().includes(voiceName.toLowerCase()) ||
          voiceName.toLowerCase().includes(v.name.toLowerCase())
        );
      }
      
      if (voice) return voice;
    }
    
    // Fallback to any Arabic voice
    return voices.find(v => v.lang.startsWith('ar')) || null;
  }

  /**
   * Find English voice by name or fallback
   */
  private findEnglishVoice(voiceName?: string | null): SpeechSynthesisVoice | null {
    const voices = this.getVoices();
    
    if (voiceName) {
      // Try exact match
      let voice = voices.find(v => v.name === voiceName);
      
      // Try case-insensitive match
      if (!voice) {
        voice = voices.find(v => v.name.toLowerCase() === voiceName.toLowerCase());
      }
      
      // Try partial match
      if (!voice) {
        voice = voices.find(v => 
          v.name.toLowerCase().includes(voiceName.toLowerCase()) ||
          voiceName.toLowerCase().includes(v.name.toLowerCase())
        );
      }
      
      if (voice) return voice;
    }
    
    // Fallback to any English voice
    return voices.find(v => v.lang.startsWith('en')) || null;
  }

  /**
   * Play a single utterance
   */
  private playUtterance(
    text: string,
    lang: string,
    voice: SpeechSynthesisVoice | null,
    settings: VoiceSettings
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      if (typeof window === 'undefined' || !window.speechSynthesis) {
        reject(new Error('Speech synthesis not available'));
        return;
      }

      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = lang;
      utterance.rate = settings.speechRate ?? 1.0;
      utterance.pitch = settings.speechPitch ?? 1.0;
      utterance.volume = settings.speechVolume ?? 1.0;

      if (voice) {
        utterance.voice = voice;
      }

      utterance.onend = () => resolve();
      utterance.onerror = (error) => reject(error);

      this.currentUtterance = utterance;
      window.speechSynthesis.speak(utterance);
    });
  }

  /**
   * Process announcement queue
   */
  private async processQueue(): Promise<void> {
    if (this.isPlaying || this.queue.length === 0) {
      return;
    }

    this.isPlaying = true;
    const { text, config } = this.queue.shift()!;
    const settings = config.voiceSettings || {};

    try {
      if (config.language === 'ARABIC' || config.language === 'BOTH') {
        const arabicVoice = this.findArabicVoice(settings.arabicVoiceName);
        if (arabicVoice || !settings.arabicVoiceName) {
          await this.playUtterance(text.arabic, 'ar-SA', arabicVoice, settings);
          
          // Add delay between languages if both
          if (config.language === 'BOTH' && config.delay) {
            await new Promise(resolve => setTimeout(resolve, config.delay));
          }
        }
      }

      if (config.language === 'ENGLISH' || config.language === 'BOTH') {
        const englishVoice = this.findEnglishVoice(settings.englishVoiceName);
        if (englishVoice || !settings.englishVoiceName) {
          await this.playUtterance(text.english, 'en-US', englishVoice, settings);
        }
      }
    } catch (error) {
      console.error('Announcement playback error:', error);
    } finally {
      this.isPlaying = false;
      this.currentUtterance = null;
      
      // Process next in queue
      if (this.queue.length > 0) {
        setTimeout(() => this.processQueue(), config.delay || 500);
      }
    }
  }

  /**
   * Announce a patient call
   */
  public announce(context: AnnouncementContext, config: AnnouncementConfig): void {
    if (!config.enableAnnouncements) {
      return;
    }

    if (typeof window === 'undefined' || !window.speechSynthesis) {
      console.warn('Speech synthesis not available');
      return;
    }

    const text = generateAnnouncement(context);
    this.queue.push({ text, config });
    this.processQueue();
  }

  /**
   * Cancel all announcements
   */
  public cancel(): void {
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    this.queue = [];
    this.isPlaying = false;
    this.currentUtterance = null;
  }

  /**
   * Check if currently playing
   */
  public isCurrentlyPlaying(): boolean {
    return this.isPlaying;
  }
}

// Singleton instance
export const voiceAnnouncementManager = new VoiceAnnouncementManager();

