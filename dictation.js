// The recognizer only receives microphone input. Never pass it the plan or field contents.
(() => {
  'use strict';
  const language = 'en-US';
  const optIn = 'On-device dictation is unavailable. Your browser may send audio to its provider for transcription. Avoid names, addresses, pricing and other confidential details.\n\nAllow browser dictation for this session only?';

  function keyboardHint() {
    const platform = globalThis.navigator?.platform || '';
    if (/Mac/.test(platform)) return 'Click in the text box and choose Edit > Start Dictation, or type.';
    if (/Win/.test(platform)) return 'Click in the text box and press Windows + H, or type.';
    return 'Type in the text box or tap the microphone on your keyboard.';
  }

  async function useLocal(Recognition, mic) {
    if (!('processLocally' in mic)) return false;
    if (typeof Recognition.available === 'function') {
      const state = await Recognition.available({langs:[language], processLocally:true});
      if (state !== 'available') return false;
    }
    mic.processLocally = true;
    return mic.processLocally === true;
  }

  function attach({field, button, status}) {
    const Recognition = globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition;
    const doc = field.ownerDocument;
    const initial = [...button.childNodes];
    const label = button.getAttribute('aria-label');
    const wasHidden = button.hidden;
    let session = null, disposed = false;
    status.setAttribute('aria-live', 'polite');
    button.type = 'button';

    function show(text) {
      status.textContent = text;
    }
    function action(text) {
      if (text) button.textContent = text;
      else button.replaceChildren(...initial);
      if (text || label) button.setAttribute('aria-label', text || label);
      else button.removeAttribute('aria-label');
    }

    // Detach event handlers before aborting. Some engines emit an error on abort.
    function finish(message, abort = false) {
      if (!session) return;
      const {mic, timeout, started, dialog} = session;
      session = null;
      dialog?.removeEventListener('close', interrupt);
      clearTimeout(timeout);
      mic.onstart = mic.onresult = mic.onerror = mic.onend = null;
      if (abort && started) {
        try { mic.abort(); } catch { /* Already closed. */ }
      }
      action();
      show(message);
    }
    function fallback(message, hide = false) {
      finish('', true);
      if (hide) button.hidden = true;
      show(message + ' ' + keyboardHint());
    }
    function interrupt() {
      finish('Dictation stopped. Check your text.', true);
    }
    function visibility() {
      if (doc.hidden) interrupt();
    }
    function outOfView() {
      const dialog = field.closest('dialog');
      return !button.isConnected || !field.isConnected || doc.hidden ||
        field.closest('[hidden]') || dialog !== session.dialog || (dialog && !dialog.open);
    }
    const observer = new MutationObserver(() => {
      if (!button.isConnected || !field.isConnected) cleanup();
      else if (session && outOfView()) interrupt();
    });
    function cleanup() {
      if (disposed) return;
      disposed = true;
      finish('', true);
      button.hidden = wasHidden;
      observer.disconnect();
      button.removeEventListener('click', toggle);
      doc.removeEventListener('visibilitychange', visibility);
      doc.defaultView.removeEventListener('pagehide', interrupt);
    }

    function stop() {
      const current = session;
      if (!current.started || current.stopping) return interrupt();
      current.stopping = true;
      action('Cancel');
      show('Finishing dictation…');
      current.timeout = setTimeout(interrupt, 4000);
      try { current.mic.stop(); } catch { interrupt(); }
    }

    async function toggle(event) {
      event.preventDefault();
      if (session) return stop();
      let mic;
      try { mic = new Recognition(); }
      catch { return fallback('Browser dictation is unavailable.', true); }
      const current = session = {mic, started:false, stopping:false, dialog:field.closest('dialog')};
      current.dialog?.addEventListener('close', interrupt);
      action('Cancel');
      show('Checking for on-device dictation…');
      const local = await useLocal(Recognition, mic).catch(() => false);
      if (session !== current) return;
      if (outOfView()) return interrupt();
      if (!local && globalThis.confirm?.(optIn) !== true) {
        return fallback('Dictation canceled.');
      }

      let committed = 0;
      const listening = local ? 'Listening on this device' : 'Listening with your browser';
      mic.onstart = () => {
        if (!current.stopping) show(listening + '. Select Stop when done.');
      };
      mic.onresult = ({results}) => {
        // Results are cumulative. Only append new final phrases so interim
        // corrections and the salesperson's own edits never replace one another.
        const interim = [], final = [];
        for (let i = committed; i < results.length; i++) {
          const text = results[i][0]?.transcript?.trim();
          if (results[i].isFinal) {
            committed = i + 1;
            if (text) final.push(text);
          } else if (text) interim.push(text);
        }
        if (interim.length) show(listening + ' · ' + interim.join(' '));
        else show(current.stopping ? 'Finishing dictation…' : listening + '. Select Stop when done.');
        if (final.length) {
          const text = final.join(' ');
          const space = field.value && !/\s$/.test(field.value) && !/^[.,!?]/.test(text) ? ' ' : '';
          const next = field.value + space + text;
          if (field.maxLength >= 0 && next.length > field.maxLength) {
            return finish('That phrase is too long. Shorten the description and try again.', true);
          }
          field.value = next;
          field.dispatchEvent(new Event('input', {bubbles:true}));
        }
      };
      mic.onerror = ({error}) => {
        if (error === 'not-allowed' || error === 'service-not-allowed') {
          fallback('Microphone access was denied.', true);
        } else if (error === 'no-speech') {
          fallback('No speech detected. Try again.');
        } else {
          fallback(local ? 'On-device dictation stopped.' : 'Browser dictation stopped.');
        }
      };
      mic.onend = () => finish(committed ? 'Check the text and edit any measurements.' : 'No speech detected. ' + keyboardHint());
      try {
        mic.lang = language;
        mic.continuous = true;
        mic.interimResults = true;
        action('Stop');
        show('Waiting for microphone access…');
        current.started = true;
        mic.start();
      } catch (error) {
        fallback('Dictation could not start.', error.name === 'NotAllowedError');
      }
    }

    if (typeof Recognition !== 'function') {
      fallback('Browser dictation is unavailable.', true);
    } else {
      button.addEventListener('click', toggle);
      doc.addEventListener('visibilitychange', visibility);
      doc.defaultView.addEventListener('pagehide', interrupt);
      observer.observe(doc.documentElement, {childList:true, subtree:true, attributeFilter:['hidden', 'open']});
    }
    return cleanup;
  }
  globalThis.LabDictation = {attach};
})();
