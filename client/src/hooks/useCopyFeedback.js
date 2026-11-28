import { useEffect, useRef, useState } from 'react';
import { copyText } from '../utils.js';

export default function useCopyFeedback(duration = 1400) {
  const [copied, setCopied] = useState(null);
  const timer = useRef();

  useEffect(() => () => clearTimeout(timer.current), []);

  async function copy(value, feedbackKey = value) {
    if (!await copyText(value)) return false;
    setCopied(feedbackKey);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(null), duration);
    return true;
  }

  return { copied, copy };
}
