import { $ } from '../core/storage.js';

// رمز الاسترداد يظهر مرة واحدة
export function showRecovery(code) {
    $('recovery-code').textContent = code;
    $('recovery').classList.remove('hidden');
}
export async function copyText(text, button) {
    try {
        await navigator.clipboard.writeText(text);
        button.textContent = 'نُسخ';
    } catch {
        button.textContent = 'تعذر النسخ، انسخه يدوياً';
    }
}
export function setup1() {
    $('recovery-copy').addEventListener('click', e => copyText($('recovery-code').textContent, e.target));
    $('recovery-ok').addEventListener('click', () => {
        $('recovery').classList.add('hidden');
        $('recovery-code').textContent = '';
        $('recovery-copy').textContent = 'نسخ';
    });
    const close = () => $('promo').classList.add('hidden');
    $('promo-close').addEventListener('click', close);
    $('promo-equip').addEventListener('click', () => {
        close();
        document.dispatchEvent(new CustomEvent('open-loadout'));
    });
}
