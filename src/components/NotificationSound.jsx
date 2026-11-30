import { useCallback, useEffect, useRef, useState } from "react";
import { createNotificationMonitor } from "../services/notification-monitor";
import { notificationFeed, readNotification } from "../api/workspace";
import { useAuth } from "../hooks/useAuth";
import { Link, useNavigate } from "react-router";
import { Icon } from "./UI";
import LiveToasts from "./LiveToasts";

const toastLifetime = 7000;
export default function NotificationSound() {
  const { user, updateDisplayPreferences } = useAuth();
  const monitor = useRef(null);
  const [state, setState] = useState({ enabled: false, unread: 0 });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const soundEnabled = Boolean(user.portal_preferences?.notification_sound);
  const [toasts, setToasts] = useState([]);
  const toastTimers = useRef(new Map());
  const navigate = useNavigate();
  const closeToast = useCallback((id) => {
    window.clearTimeout(toastTimers.current.get(id));
    toastTimers.current.delete(id);
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);
  const showToasts = useCallback((items) => {
    const fresh = items.filter((item) => item.order_slug).slice(0, 3);
    setToasts((current) => [...fresh, ...current.filter((toast) => !fresh.some((item) => item.id === toast.id))].slice(0, 3));
    for (const item of fresh) {
      window.clearTimeout(toastTimers.current.get(item.id));
      toastTimers.current.set(item.id, window.setTimeout(() => closeToast(item.id), toastLifetime));
    }
  }, [closeToast]);
  useEffect(() => { const timers = toastTimers.current; return () => timers.forEach((timer) => window.clearTimeout(timer)); }, []);
  async function openToast(toast) {
    closeToast(toast.id);
    navigate(`/${toast.is_message ? "messages" : "shipments"}/${toast.order_slug}`);
    try {
      await readNotification(toast.id);
      window.dispatchEvent(new CustomEvent("ea:workspace-updated", { detail: { kind: "notifications" } }));
    } catch { /* La notifica resta da leggere nella campanella. */ }
  }
  useEffect(() => {
    const current = createNotificationMonitor({
      scope: `customer:${user.slug}`,
      load: notificationFeed,
      initialEnabled: false,
      saveEnabled: value => updateDisplayPreferences({notification_sound: value}),
      onChange: (next) => setState((previous) => ({ ...previous, ...next })),
      onFresh: (items) => {
        showToasts(items);
        // Senza collegamento in tempo reale le novità trovate dal controllo periodico aggiornano comunque chat ed elenchi.
        if (!window.eaRealtimeConnected) window.dispatchEvent(new CustomEvent("ea:workspace-updated", { detail: { kind: "poll" } }));
      },
    });
    monitor.current = current;
    const update = (event) => { if (event.detail?.kind !== "poll") current.refresh(); };
    window.addEventListener('ea:workspace-updated', update);
    return () => { current.dispose(); window.removeEventListener('ea:workspace-updated', update); };
  }, [user.slug, updateDisplayPreferences, showToasts]);
  useEffect(() => { monitor.current?.setEnabled(soundEnabled); }, [soundEnabled]);
  async function toggle() {
    if (busy) return;
    setBusy(true); setError('');
    try { await monitor.current?.toggle(); }
    catch { setError('Preferenza audio non salvata. Riprova.'); }
    finally { setBusy(false); }
  }
  return (
    <>
    <button
      className="sound-toggle"
      type="button"
      disabled={busy}
      aria-pressed={state.enabled}
      aria-label={
        state.enabled ? "Disattiva suoni notifiche" : "Attiva suoni notifiche"
      }
      title={
        state.available === false
          ? "Aggiornamenti temporaneamente non disponibili. Nuovo tentativo automatico."
          : "Avvisi per nuovi eventi. Nessun suono per gli aggiornamenti già ricevuti."
      }
      onClick={toggle}
    >
      <Icon name={state.enabled ? "volume-up" : "volume-mute"} />
      <span>{state.enabled ? "Suoni attivi" : "Attiva suoni"}</span>
    </button>
    {error && <span className="preference-error" role="alert">{error}</span>}
    <Link className="icon-button notification-bell" to="/notifications" aria-label={state.unread > 0 ? `Notifiche: ${state.unread} non lette` : 'Notifiche'}>
      <Icon name="bell" />
      {state.unread > 0 && <span className="notification-badge" aria-hidden="true">{state.unread > 99 ? '99+' : state.unread}</span>}
    </Link>
    <LiveToasts toasts={toasts} onOpen={openToast} onClose={closeToast} />
    </>
  );
}
