// Port of next-themes (attribute="class", defaultTheme="dark", enableSystem).
const storageKey = 'theme';

function resolve(theme) {
    if (theme === 'system')
        return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    return theme;
}

function apply(theme) {
    const resolved = resolve(theme);
    const root = document.documentElement;
    root.classList.remove('light', 'dark');
    root.classList.add(resolved);
    root.style.colorScheme = resolved;
}

export function setTheme(theme) {
    try {
        localStorage.setItem(storageKey, theme);
    } catch {
        // Storage not available
    }
    apply(theme);
}

window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    let theme = 'dark';
    try {
        theme = localStorage.getItem(storageKey) || 'dark';
    } catch {
        // Storage not available
    }
    if (theme === 'system') apply(theme);
});
