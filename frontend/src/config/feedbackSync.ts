const DEFAULT_FEEDBACK_SYNC_URL =
  'https://script.google.com/macros/s/AKfycbxkURDET7mJoyKHJRpY3W79FCl7junwyBTdHEHq-7K5KsgbRhERgcDVbNMnP8cRVbJG/exec';
const DEFAULT_FEEDBACK_SYNC_TOKEN = 'change-me';

export const feedbackSyncConfig = {
  url: (import.meta.env.VITE_FEEDBACK_URL ?? DEFAULT_FEEDBACK_SYNC_URL).trim(),
  token: (import.meta.env.VITE_FEEDBACK_TOKEN ?? DEFAULT_FEEDBACK_SYNC_TOKEN).trim(),
};

export function isFeedbackSyncEnabled(): boolean {
  return feedbackSyncConfig.url.length > 0;
}
