/**
 * Smart announcement text generator
 * Generates natural language announcements in Arabic and English
 * with context-aware phrasing based on urgency, call count, etc.
 */

import { tokenToArabic, tokenToEnglish } from './numberToArabic';

export type AnnouncementContext = {
  token: string;
  zoneName?: string;
  zoneNameAr?: string;
  roomCode?: string;
  roomCodeAr?: string;
  ctasLevel?: 1 | 2 | 3 | 4 | 5;
  callCount?: number;
  hospitalName?: string;
};

export type AnnouncementText = {
  arabic: string;
  english: string;
};

/**
 * Generates smart announcement text based on context
 */
export function generateAnnouncement(context: AnnouncementContext): AnnouncementText {
  const {
    token,
    zoneName,
    zoneNameAr,
    roomCode,
    roomCodeAr,
    ctasLevel,
    callCount = 1,
    hospitalName
  } = context;

  const isUrgent = ctasLevel === 1 || ctasLevel === 2;
  const isRecall = callCount > 1;
  const tokenAr = tokenToArabic(token);
  const tokenEn = tokenToEnglish(token);
  
  const zone = zoneNameAr || zoneName || '';
  const room = roomCodeAr || roomCode || '';
  const roomText = room ? (roomCodeAr ? ` غرفة ${room}` : ` room ${room}`) : '';

  // Arabic announcements
  let arabicText = '';
  
  if (isUrgent && isRecall) {
    // Urgent recall - most urgent
    arabicText = `تنبيه عاجل: المريض رقم ${tokenAr}، يرجى التوجه فوراً إلى ${zone}${roomText}. هذا استدعاء متكرر.`;
  } else if (isUrgent) {
    // Urgent first call
    arabicText = `تنبيه عاجل: المريض رقم ${tokenAr}، يرجى التوجه فوراً إلى ${zone}${roomText}.`;
  } else if (isRecall) {
    // Routine recall
    arabicText = `المريض رقم ${tokenAr}، يرجى التوجه فوراً إلى ${zone}${roomText}.`;
  } else {
    // Routine first call
    arabicText = `المريض رقم ${tokenAr}، توجه إلى ${zone}${roomText}.`;
  }

  // English announcements
  let englishText = '';
  
  if (isUrgent && isRecall) {
    // Urgent recall - most urgent
    englishText = `Urgent: Patient number ${tokenEn}, please proceed immediately to ${zoneName || zone}${room ? ` room ${roomCode || room}` : ''}. This is a repeat call.`;
  } else if (isUrgent) {
    // Urgent first call
    englishText = `Urgent: Patient number ${tokenEn}, please proceed immediately to ${zoneName || zone}${room ? ` room ${roomCode || room}` : ''}.`;
  } else if (isRecall) {
    // Routine recall
    englishText = `Patient number ${tokenEn}, please proceed immediately to ${zoneName || zone}${room ? ` room ${roomCode || room}` : ''}.`;
  } else {
    // Routine first call
    englishText = `Patient number ${tokenEn}, please proceed to ${zoneName || zone}${room ? ` room ${roomCode || room}` : ''}.`;
  }

  // Add hospital name prefix if provided
  if (hospitalName) {
    arabicText = `${hospitalName}. ${arabicText}`;
    englishText = `${hospitalName}. ${englishText}`;
  }

  return {
    arabic: arabicText,
    english: englishText
  };
}

/**
 * Generates shorter announcement for quick calls
 */
export function generateShortAnnouncement(context: AnnouncementContext): AnnouncementText {
  const {
    token,
    zoneName,
    zoneNameAr,
    roomCode,
    roomCodeAr
  } = context;

  const tokenAr = tokenToArabic(token);
  const tokenEn = tokenToEnglish(token);
  const zone = zoneNameAr || zoneName || '';
  const room = roomCodeAr || roomCode || '';
  const roomText = room ? (roomCodeAr ? ` غرفة ${room}` : ` room ${room}`) : '';

  return {
    arabic: `رقم ${tokenAr}، ${zone}${roomText}`,
    english: `Number ${tokenEn}, ${zoneName || zone}${room ? ` room ${roomCode || room}` : ''}`
  };
}

