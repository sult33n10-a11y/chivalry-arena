const browser = Object.fromEntries(
    [
        'window',
        'document',
        'navigator',
        'location',
        'localStorage',
        'sessionStorage',
        'performance',
        'requestAnimationFrame',
        'setTimeout',
        'clearTimeout',
        'setInterval',
        'clearInterval',
        'addEventListener',
        'removeEventListener',
        'matchMedia',
        'getComputedStyle',
        'innerWidth',
        'innerHeight',
        'devicePixelRatio',
        'screen',
        'WebSocket',
        'RTCPeerConnection',
        'RTCSessionDescription',
        'RTCIceCandidate',
        'AudioContext',
        'Audio',
        'Image',
        'Blob',
        'URL',
        'fetch',
        'crypto',
        'TextEncoder',
        'TextDecoder',
        'console',
        'confirm',
        'MediaStream',
        'queueMicrotask',
        'history',
        'cancelAnimationFrame',
        'CustomEvent',
        'Event'
    ].map(n => [n, 'readonly'])
);

module.exports = [
    {
        files: ['src/**/*.js'],
        languageOptions: { ecmaVersion: 2022, sourceType: 'module', globals: { ...browser, THREE: 'readonly', BABYLON: 'readonly' } },
        linterOptions: { reportUnusedDisableDirectives: true },
        rules: { 'no-undef': 'error', 'no-const-assign': 'error', 'no-dupe-keys': 'error', 'no-unreachable': 'error', 'no-import-assign': 'error' }
    }
];
