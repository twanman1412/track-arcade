/** True when the device asks for reduced motion. Read through `matchMedia`, so tests can stub it. */
export function prefersReducedMotion(): boolean {
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}
