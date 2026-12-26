// The two ways AI Router answers. The ids come from the saved question records.
const STYLES = {
  fast_model: 'Quick answer',
  smart_model: 'Full answer',
};

export function answerStyleLabel(modelId) {
  return STYLES[modelId] || 'Answer';
}

// "868" -> "0.9 seconds"
export function secondsLabel(ms) {
  const seconds = (ms || 0) / 1000;
  return `${seconds < 10 ? seconds.toFixed(1) : Math.round(seconds)} seconds`;
}
