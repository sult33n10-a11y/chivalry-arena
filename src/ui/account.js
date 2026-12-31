import { $ } from '../core/storage.js';

// رمز الاسترداد يظهر مرة واحدة
export function showRecovery(code) {
    $('recovery-code').textContent = code;
    $('recovery').classList.remove('hidden');
}
