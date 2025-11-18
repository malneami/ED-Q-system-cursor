/**
 * Converts numbers to Arabic text representation
 * Supports numbers 1-999 with proper Arabic grammar
 */

const ARABIC_ONES = [
  '', 'واحد', 'اثنان', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة',
  'عشرة', 'أحد عشر', 'اثنا عشر', 'ثلاثة عشر', 'أربعة عشر', 'خمسة عشر',
  'ستة عشر', 'سبعة عشر', 'ثمانية عشر', 'تسعة عشر'
];

const ARABIC_TENS = [
  '', '', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون'
];

const ARABIC_HUNDREDS = [
  '', 'مائة', 'مائتان', 'ثلاثمائة', 'أربعمائة', 'خمسمائة',
  'ستمائة', 'سبعمائة', 'ثمانمائة', 'تسعمائة'
];

/**
 * Extracts numeric part from token (e.g., "ED-15" -> 15)
 */
export function extractNumber(token: string): number {
  const match = token.match(/\d+/);
  return match ? parseInt(match[0], 10) : 0;
}

/**
 * Converts a number (1-999) to Arabic text
 */
export function numberToArabic(num: number): string {
  if (num <= 0 || num > 999) {
    return num.toString();
  }

  if (num < 20) {
    return ARABIC_ONES[num];
  }

  if (num < 100) {
    const ones = num % 10;
    const tens = Math.floor(num / 10);
    
    if (ones === 0) {
      return ARABIC_TENS[tens];
    }
    return `${ARABIC_ONES[ones]} و${ARABIC_TENS[tens]}`;
  }

  // 100-999
  const hundreds = Math.floor(num / 100);
  const remainder = num % 100;
  
  if (remainder === 0) {
    return ARABIC_HUNDREDS[hundreds];
  }
  
  const remainderText = numberToArabic(remainder);
  return `${ARABIC_HUNDREDS[hundreds]} و${remainderText}`;
}

/**
 * Converts token to Arabic text (e.g., "ED-15" -> "خمسة عشر")
 */
export function tokenToArabic(token: string): string {
  const num = extractNumber(token);
  if (num === 0) {
    return token; // Return original if no number found
  }
  return numberToArabic(num);
}

/**
 * Converts number to English text (e.g., 15 -> "fifteen")
 */
const ENGLISH_ONES = [
  '', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine',
  'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen',
  'sixteen', 'seventeen', 'eighteen', 'nineteen'
];

const ENGLISH_TENS = [
  '', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'
];

export function numberToEnglish(num: number): string {
  if (num <= 0 || num > 999) {
    return num.toString();
  }

  if (num < 20) {
    return ENGLISH_ONES[num];
  }

  if (num < 100) {
    const ones = num % 10;
    const tens = Math.floor(num / 10);
    
    if (ones === 0) {
      return ENGLISH_TENS[tens];
    }
    return `${ENGLISH_TENS[tens]}-${ENGLISH_ONES[ones]}`;
  }

  // 100-999
  const hundreds = Math.floor(num / 100);
  const remainder = num % 100;
  
  if (remainder === 0) {
    return `${ENGLISH_ONES[hundreds]} hundred`;
  }
  
  const remainderText = numberToEnglish(remainder);
  return `${ENGLISH_ONES[hundreds]} hundred ${remainderText}`;
}

/**
 * Converts token to English text (e.g., "ED-15" -> "fifteen")
 */
export function tokenToEnglish(token: string): string {
  const num = extractNumber(token);
  if (num === 0) {
    return token; // Return original if no number found
  }
  return numberToEnglish(num);
}

