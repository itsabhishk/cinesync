/**
 * CineSync content script
 * Runs on OTT pages. Finds the HTML5 <video> element and hooks into
 * play / pause / seeked events, forwarding them to the background worker.
 * Also listens for sync commands from the background and applies them.
 */

(function () {
  'use strict';

  let video = null;
  let suppressRemoteEvents = false; // prevent echo when applying remote commands

  // ── Find video element ────────────────────────────────────────────────────
  function findVideo() {
    return document.querySelector('video');
  }

  function attachVideoListeners(v) {
    if (v._cinesyncAttached) return;
    v._cinesyncAttached = true;
    video = v;

    v.addEventListener('play', () => {
      if (suppressRemoteEvents) return;
      chrome.runtime.sendMessage({ type: 'VIDEO_PLAY', currentTime: v.currentTime });
    });

    v.addEventListener('pause', () => {
      if (suppressRemoteEvents) return;
      chrome.runtime.sendMessage({ type: 'VIDEO_PAUSE', currentTime: v.currentTime });
    });

    v.addEventListener('seeked', () => {
      if (suppressRemoteEvents) return;
      chrome.runtime.sendMessage({ type: 'VIDEO_SEEK', currentTime: v.currentTime });
    });
  }

  // ── Observe DOM for video elements added later (SPA navigation) ───────────
  const observer = new MutationObserver(() => {
    const v = findVideo();
    if (v && !v._cinesyncAttached) attachVideoListeners(v);
  });

  observer.observe(document.documentElement, { childList: true, subtree: true });

  // Try immediately
  const existing = findVideo();
  if (existing) attachVideoListeners(existing);

  // ── Receive commands from the background ──────────────────────────────────
  chrome.runtime.onMessage.addListener((msg) => {
    if (!video) {
      video = findVideo();
      if (!video) return;
    }

    suppressRemoteEvents = true;

    try {
      if (msg.type === 'REMOTE_PLAY') {
        if (typeof msg.currentTime === 'number') video.currentTime = msg.currentTime;
        video.play().catch(() => {});
      } else if (msg.type === 'REMOTE_PAUSE') {
        if (typeof msg.currentTime === 'number') video.currentTime = msg.currentTime;
        video.pause();
      } else if (msg.type === 'REMOTE_SEEK') {
        if (typeof msg.currentTime === 'number') video.currentTime = msg.currentTime;
      }
    } finally {
      // Release after a short delay so the echoed events are ignored
      setTimeout(() => { suppressRemoteEvents = false; }, 400);
    }
  });
})();
