module.exports = {
  LANGUAGES: {
    en: 'English', te: 'Telugu', hi: 'Hindi', ta: 'Tamil', kn: 'Kannada',
    ml: 'Malayalam', bn: 'Bengali', mr: 'Marathi', gu: 'Gujarati', pa: 'Punjabi', or: 'Odia',
  },
  // If the AI is less sure than this, the doubt is sent to a professor automatically
  DOUBT_CONFIDENCE_THRESHOLD: 0.6,
  MAX_NOTES_CHARS: 12000,
  MAX_QUIZ_QUESTIONS: 100,
  ALLOWED_IMAGE_TYPES: ['image/jpeg', 'image/png', 'image/gif', 'image/webp'],
  MAX_IMAGE_BASE64_CHARS: 7000000, // ~5 MB image
};
