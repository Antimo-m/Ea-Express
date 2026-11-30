import { observeMessageReceipts } from "../services/message-receipts";
import { useEffect, useRef, useState } from "react";
import { listMessages, sendMessage, readMessages } from "../api/messages";
import { useApi } from "../hooks/useApi";
import { State, Feedback, Empty, Icon, Pagination } from "./UI";
import { date } from "../utils/format";
export default function MessageThread({ slug }) {
  const [page, setPage] = useState(1);
  const resource = useApi(listMessages, { slug, page }, true);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const submission = useRef(null);
  const submitting = useRef(false);
  const list = useRef(null);
  const nearEnd = useRef(true);
  const [newMessages, setNewMessages] = useState(false);
  // Chiusa alla consegna: il server lo indica a ogni lettura e rifiuta comunque nuovi invii.
  const closed = Boolean(resource.data?.meta?.closed);
  const closesAt = resource.data?.meta?.closes_at;
  useEffect(() => {
    const container = list.current;
    if (!container || !resource.data) return;
    if (nearEnd.current) container.scrollTop = container.scrollHeight;
    return observeMessageReceipts(container, resource.data.data, (ids, state) => readMessages(slug, ids, state), 'customer', setError);
  }, [slug, resource.data]);
  useEffect(() => {
    const incoming = event => { if (event.detail.kind === 'messages' && event.detail.order_slug === slug && (!nearEnd.current || page !== 1)) setNewMessages(true); };
    window.addEventListener('ea:workspace-updated', incoming);
    return () => window.removeEventListener('ea:workspace-updated', incoming);
  }, [slug, page]);
  async function submit(event) {
    event.preventDefault();
    if (!body.trim() || submitting.current) return;
    submitting.current = true;
    if (submission.current?.body !== body.trim()) submission.current = { body: body.trim(), key: crypto.randomUUID() };
    setBusy(true);
    setError(null);
    try {
      await sendMessage(slug, body.trim(), submission.current.key);
      submission.current = null;
      setBody("");
      nearEnd.current = true;
      setPage(1);
      resource.reload();
    } catch (error) {
      setError(error);
      if (error.status === 409) resource.reload();
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }
  return (
    <section className="panel conversation" id="conversation">
      <div className="section-heading">
        <div>
          <h2>
            <Icon name={closed ? "lock" : "chat-left-text"} /> {closed ? "Conversazione chiusa" : "In contatto con il rider"}
          </h2>
          <p className="muted">
            {closed ? "La spedizione è stata consegnata: puoi rileggere i messaggi di questa conversazione." : "Una conversazione dedicata a questa spedizione. Il pagamento è confermato soltanto dalla registrazione dell’incasso nel gestionale."}
          </p>
        </div>
      </div>
      <State resource={resource}>
        {(data) => (
          <>
            <Pagination meta={data.meta} onPage={setPage} />
            {newMessages && <button className="button secondary" onClick={() => { setPage(1); nearEnd.current = true; setNewMessages(false); list.current?.scrollTo({ top: list.current.scrollHeight, behavior: 'smooth' }); }}>Vai ai nuovi messaggi ↓</button>}
            <div ref={list} className="messages" aria-label="Messaggi" onScroll={() => { const node = list.current; nearEnd.current = node.scrollHeight - node.scrollTop - node.clientHeight < 60; if (nearEnd.current && page === 1) setNewMessages(false); }}>
              {data.data.length ? (
                [...data.data].reverse().map((message) => (
                  <article
                    className={`message ${message.sender === "customer" ? "outgoing" : ""}`}
                    key={message.slug}
                    data-message-id={message.slug}
                  >
                    <strong>
                      {message.sender === "customer" ? "Tu" : "Rider"}
                    </strong>
                    <p>{message.body}</p>
                    <small>
                      {date(message.created_at, true)}
                      {message.sender === "customer" &&
                        ` · ${message.read_at ? "Letto" : message.delivered_at ? "Consegnato" : "Inviato"}`}
                    </small>
                  </article>
                ))
              ) : (
                <Empty
                  icon="chat-dots"
                  title="La conversazione inizia qui"
                  text="Invia indicazioni o chiedi un aggiornamento sulla consegna."
                />
              )}
            </div>
          </>
        )}
      </State>
      <Feedback error={error} />
      {!closed && closesAt && <p className="conversation-closing" role="note"><Icon name="clock" /> Spedizione consegnata: puoi scrivere fino alle {new Intl.DateTimeFormat("it-IT", { timeStyle: "short", timeZone: "Europe/Rome" }).format(new Date(closesAt))}, poi la conversazione resterà consultabile in sola lettura.</p>}
      {closed ? <div className="conversation-closed" role="note"><Icon name="lock" /><p><strong>Non è più possibile inviare messaggi.</strong> Per una nuova esigenza usa Feedback e segnalazioni.</p></div> :
      <form className="message-compose" onSubmit={submit}>
        <label className="sr-only" htmlFor="message-body">
          Messaggio al rider
        </label>
        <textarea
          id="message-body"
          rows={2}
          value={body}
          onChange={(event) => setBody(event.target.value)}
          maxLength={2000}
          required
          placeholder="Scrivi un messaggio…"
        />
        <button className="button message-send" disabled={busy || !body.trim()} aria-label={busy ? "Invio in corso" : "Invia messaggio"} aria-busy={busy || undefined} data-tooltip="Invia">
          <Icon name={busy ? "hourglass-split" : "send"} />
        </button>
      </form>}
    </section>
  );
}
