export interface KeyboardMenu {
  panel: HTMLElement;
  cancel(): void;
  confirm?(): void;
  numbered?: boolean;
}

/** Menu keys are consumed until key-up, so E/Space never leaks into the game. */
export function createMenuKeyboard(current: () => KeyboardMenu | null) {
  const held = new Set<string>();
  const consume = (event: KeyboardEvent) => { event.preventDefault(); event.stopImmediatePropagation(); };
  return {
    down(event: KeyboardEvent): void {
      const menu = current();
      if (!menu) { if (held.has(event.code)) consume(event); return; }
      if (event.altKey || event.metaKey || event.ctrlKey) return;
      const field = document.activeElement as HTMLElement | null;
      if (field && !menu.panel.contains(field) && field.matches('button,a[href],input,select,textarea')
        && ['Enter', 'NumpadEnter', 'Space'].includes(event.code)) return;
      const nativeField = field?.matches('input,select,textarea,[contenteditable="true"]');
      if (nativeField && event.code !== 'Escape' && event.code !== 'KeyE') return;
      const direction = ['ArrowDown', 'ArrowRight'].includes(event.code) ? 1 : ['ArrowUp', 'ArrowLeft'].includes(event.code) ? -1 : 0;
      const number = menu.numbered && /^Digit[1-5]$/.test(event.code) ? Number(event.code.slice(-1)) - 1 : -1;
      if (!direction && number < 0 && !['Escape', 'KeyE', 'Enter', 'NumpadEnter', 'Space'].includes(event.code)) return;
      consume(event);
      if (event.repeat && !direction) return;
      held.add(event.code);
      if (event.code === 'Escape') { menu.cancel(); return; }
      const selector = menu.numbered ? '.kf-mark-options button:not([disabled])' : 'button:not([disabled]),a[href],input:not([disabled]),select:not([disabled])';
      const items = [...menu.panel.querySelectorAll<HTMLElement>(selector)].filter(item => item.getClientRects().length > 0);
      if (!items.length) return;
      if (number >= 0) { items[number]?.click(); return; }
      if (direction) {
        const index = items.indexOf(field!);
        items[(index < 0 ? direction > 0 ? 0 : items.length - 1 : (index + direction + items.length) % items.length)]?.focus();
        return;
      }
      if (menu.confirm && nativeField) { menu.confirm(); return; }
      const selected = items.includes(field!) ? field! : menu.panel.querySelector<HTMLElement>('button.primary:not([disabled])') ?? items[0];
      selected.click();
    },
    up(event: KeyboardEvent): void { if (held.delete(event.code)) consume(event); },
    reset(): void { held.clear(); },
  };
}
