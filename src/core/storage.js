export let $, store;

export function setup1() {
    // ============================================================
    // 7. حالة المباراة والواجهة
    // ============================================================
    $ = id => document.getElementById(id);
    store = {
        get(k, d) {
            try {
                return localStorage.getItem('arena-' + k) || d;
            } catch (e) {
                return d;
            }
        },
        set(k, v) {
            try {
                localStorage.setItem('arena-' + k, v);
            } catch (e) {
                /* التخزين غير متاح */
            }
        }
    };
}
