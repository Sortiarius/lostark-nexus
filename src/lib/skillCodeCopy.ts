/**
 * Copy buttons for skill codes (`<SkillCode>`, `<ChaosBuild>`). Call
 * `bindSkillCodeCopy()` from any component that renders `[data-copy-code]`
 * buttons; the document listener is registered once per page.
 */
const COPIED_MS = 2000;

let bound = false;

function copyViaTextarea(text: string): Promise<void> {
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.opacity = '0';
  document.body.appendChild(area);
  area.select();
  const ok = document.execCommand('copy');
  area.remove();
  return ok ? Promise.resolve() : Promise.reject(new Error('copy command failed'));
}

// Clipboard API first; fall back to execCommand when it is unavailable
// (non-secure context, e.g. a LAN preview) or refused.
function copyText(text: string): Promise<void> {
  if (navigator.clipboard && window.isSecureContext) {
    return navigator.clipboard.writeText(text).catch(() => copyViaTextarea(text));
  }
  return copyViaTextarea(text);
}

function selectAll(el: HTMLElement) {
  const range = document.createRange();
  range.selectNodeContents(el);
  const sel = window.getSelection();
  sel?.removeAllRanges();
  sel?.addRange(range);
}

export function bindSkillCodeCopy(): void {
  if (bound) return;
  bound = true;

  document.addEventListener('click', (event) => {
    const target = event.target as HTMLElement;

    const copyBtn = target.closest<HTMLButtonElement>('[data-copy-code]');
    if (copyBtn) {
      const code = copyBtn.dataset.copyCode ?? '';
      const original = copyBtn.dataset.label ?? copyBtn.textContent ?? 'Copy code';
      copyBtn.dataset.label = original;
      copyText(code).then(
        () => {
          copyBtn.textContent = 'Copied ✓';
          copyBtn.classList.add('copied');
          window.setTimeout(() => {
            copyBtn.textContent = original;
            copyBtn.classList.remove('copied');
          }, COPIED_MS);
        },
        () => {
          // Copy failed: select the code so the reader can press Ctrl+C.
          const pre = copyBtn.closest('.skill-code-card, .chaos-build')?.querySelector<HTMLElement>('[data-skill-code-text]');
          if (pre) selectAll(pre);
          copyBtn.textContent = 'Press Ctrl+C';
          window.setTimeout(() => (copyBtn.textContent = original), COPIED_MS);
        },
      );
      return;
    }

    const pre = target.closest<HTMLElement>('[data-skill-code-text]');
    if (pre) selectAll(pre);
  });
}
