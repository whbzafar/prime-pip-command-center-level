import React from 'react';

// Heavy modals load only when opened (keeps the first download small).
export function lazyModal<P extends object>(load: () => Promise<any>, name: string): React.FC<P> {
  const C = React.lazy(async () => {
    const module = await load();
    // Vite can resolve to undefined when an update interrupted a preloaded import.
    if (!module?.[name]) throw new Error('Failed to fetch dynamically imported module: ' + name);
    return { default: module[name] };
  });
  return function DeferredModal(props: P) {
    // Load on first open, then keep the component mounted to preserve drafts.
    const open = (props as {isOpen?:boolean}).isOpen !== false;
    const [opened, setOpened] = React.useState(open);
    React.useEffect(() => { if (open) setOpened(true); }, [open]);
    if (!open && !opened) return null;
    return <React.Suspense fallback={null}><C {...(props as any)} /></React.Suspense>;
  };
}
export function deferredScreen<P extends object>(load:()=>Promise<{default:React.ComponentType<P>}>, fallback:React.ReactNode) {
  const Screen=React.lazy(load);
  return function Deferred(props:P){
    return <React.Suspense fallback={fallback}><Screen {...props as any}/></React.Suspense>
  };
}

/** Show helpers that are not part of the first screen (assistant dock, alerts) once the browser has finished drawing it. */
export function WhenIdle({ children, fallback = null }: { children: React.ReactNode; fallback?: React.ReactNode }) {
  const [ready, setReady] = React.useState(false);
  React.useEffect(() => {
    const go = () => setReady(true); const idle = window.requestIdleCallback;
    if (!idle) { const t = window.setTimeout(go, 600); return () => window.clearTimeout(t); }
    const id = idle(go, { timeout: 2500 }); return () => window.cancelIdleCallback(id);
  }, []);
  return ready ? <React.Suspense fallback={fallback}>{children}</React.Suspense> : <>{fallback}</>;
}
