import IconButton from "../components/IconButton";
import ConfirmDeleteModal from "../components/ConfirmDeleteModal";
import { contentLabel } from "../utils/order-content";
import { useState } from "react";
import { useLocation, useParams } from "react-router";
import { getOrder, cancelOrder } from "../api/shipments";
import { useApi } from "../hooks/useApi";
import { Header, State, Status, Feedback, Icon, Empty, KeyValues } from "../components/UI";
import ShippingPrice from "../components/ShippingPrice";
import ShipmentJourney from "../components/ShipmentJourney";
import MessageThread from "../components/MessageThread";
import { date, money, displayName } from "../utils/format";
import { sectionReturn } from "../utils/section-return";
function ServiceBadge({ type }) {
  const external = type === "external";
  return <span className={`service-badge service-badge--${external ? "external" : "regional"}`}><Icon name={external ? "signpost-split" : "geo-alt"} />{external ? "Fuori regione" : "Regionale"}</span>;
}
function Detail({ order, reload, pickups, messages }) {
  const [cancelOpen, setCancelOpen] = useState(false);
  const location = useLocation();
  const [success, setSuccess] = useState(location.state?.success || "");
  const [notice, setNotice] = useState("");
  const base = pickups ? "/pickups" : "/shipments";
  const concluded = ["delivered", "cancelled", "rejected"].includes(order.status);
  async function cancel(data) {
    await cancelOrder(order.slug, { version: order.version, reason: data.get('reason') });
    setSuccess('Richiesta annullata.');
    reload();
  }
  const street = (address, number) => [address, number].filter(Boolean).join(" ");
  const senderType = order.sender_type === "private" ? "Privato" : order.sender_type === "online_shop" ? "Shop online" : order.business_type || "Attività";
  const packageLabel = order.package_type === 'fragile' ? 'Fragile' : order.package_type === 'other' ? order.package_description : 'Standard';
  return (
    <>
      <Header
        backTo={sectionReturn(location, messages ? "/messages" : !pickups && concluded ? "/history" : base)}
        backLabel={messages ? "Torna ai messaggi" : pickups ? "Torna ai ritiri" : concluded ? "Torna allo storico" : "Torna alle spedizioni"}
        toolbar={<IconButton action="print" label="Stampa etichetta" to={order.can_print === false ? undefined : `/shipments/${order.slug}/label`} aria-disabled={order.can_print === false} onClick={event => { if (order.can_print === false) { event.preventDefault(); setNotice(order.status === "received" ? "L’etichetta sarà disponibile dopo la conferma dell’ordine." : "L’etichetta non è più disponibile per questa spedizione."); } }} />}
        eyebrow={messages ? "CONVERSAZIONE" : "SPEDIZIONE"}
        title={messages ? `Conversazione · ${displayName(order)}` : displayName(order)}
        description={`${order.reference} · ${order.pickup_city} → ${order.delivery_city}`}
      >
        <div className="order-state-actions">
          <Status order={order} />
          {order.can_edit && (
            <IconButton action="edit" label="Modifica spedizione" to={`${base}/${order.slug}/edit`} />
          )}
        </div>
      </Header>
      {!messages && order.can_cancel && <div className="order-manage-bar"><p className="muted">Puoi annullare la richiesta finché non viene presa in carico.</p><button type="button" className="button danger order-cancel-button" onClick={() => setCancelOpen(true)}><Icon name="x-circle" /> Annulla richiesta</button></div>}
      <Feedback success={success} notice={notice} />
      {!messages && order.can_cancel && (
        <ConfirmDeleteModal onReload={reload} open={cancelOpen} name={displayName(order)} actionLabel="Annulla richiesta" description="La richiesta sarà annullata e resterà consultabile nello storico." onClose={() => setCancelOpen(false)} onConfirm={cancel}>
          <label className="field"><span>Motivo dell’annullamento</span><textarea name="reason" required maxLength={500} rows={3}/></label>
        </ConfirmDeleteModal>
      )}
      {!messages && <ShipmentJourney progress={order.progress} from={order.pickup_city} to={order.delivery_city} celebrationId={order.slug} />}
      {!messages && (
        <div className="detail-grid">
          <div>
            <section className="panel" aria-labelledby="route-heading">
              <div className="section-heading">
                <h2 id="route-heading">Mittente e destinatario</h2>
                <ServiceBadge type={order.shipping_type} />
              </div>
              <div className="journey">
                <div>
                  <span className="journey-point" />
                  <h3 className="eyebrow">Mittente · ritiro</h3>
                  <KeyValues items={[["Mittente", order.store_name], ["Tipologia", senderType], ["Indirizzo di ritiro", street(order.pickup_address, order.pickup_street_number)], ["CAP", order.pickup_postal_code], ["Città", order.pickup_city], ["Data del ritiro", date(order.pickup_date)], ["Fascia oraria", order.pickup_from && order.pickup_to ? `${order.pickup_from}–${order.pickup_to}` : null]]} />
                </div>
                <div>
                  <span className="journey-point destination" />
                  <h3 className="eyebrow">Destinatario · consegna</h3>
                  <KeyValues items={[["Destinatario", order.recipient_name], ["Telefono destinatario", order.recipient_phone], ["Indirizzo di consegna", street(order.delivery_address, order.delivery_street_number)], ["CAP", order.delivery_postal_code], ["Città", order.delivery_city], ["Zona", order.delivery_zone], ["Preferenza di consegna", order.delivery_window]]} />
                </div>
              </div>
            </section>
            <section className="panel">
              {order.shipping_type === 'external' && <div className="carrier-summary"><h2>Consegna con Rete EA-Express</h2><dl className="facts"><div><dt>Servizio</dt><dd>Rete EA-Express</dd></div><div><dt>Stato spedizione</dt><dd>{{booked:'Prenotata',handed_over:'Affidata alla rete',in_transit:'In transito',delivery_issue:'Problema di consegna',delivered:'Consegnata'}[order.carrier_status] || 'In attesa di affidamento'}</dd></div>{order.estimated_delivery_from && <div><dt>Consegna stimata</dt><dd>{date(order.estimated_delivery_from)} – {date(order.estimated_delivery_to)}</dd></div>}</dl><p className="muted small">Stima dal ritiro, da confermare con EA-Express. Gli aggiornamenti sono registrati da EA-Express.</p></div>}
              <h2>Ogni passo, in ordine</h2>
              {order.events?.length ? (
                <ol className="timeline">
                  {order.events.map((event) => (
                    <li key={event.slug}>
                      <span className="timeline-dot" />
                      <div>
                        <strong>{event.label}</strong>
                        <time>{date(event.created_at, true)}</time>
                        {event.message && <p>{event.message}</p>}
                      </div>
                    </li>
                  ))}
                </ol>
              ) : (
                <Empty title="In attesa di aggiornamenti" />
              )}
            </section>
          </div>
          <aside>
            <section className="panel request-details" aria-labelledby="request-details-heading">
              <div className="section-heading"><h2 id="request-details-heading">Dettagli della richiesta</h2>{order.package_type === 'fragile' && <span className="fragile-badge">FRAGILE</span>}</div>
              <KeyValues items={[["Stato della richiesta", order.status_label], ["Rider", order.rider?.name || "Da assegnare"], ["Numero colli", order.parcel_count], ["Caratteristiche", packageLabel], ["Contenuto", contentLabel(order)], ["Priorità", order.urgency === "urgent" ? "Urgente" : "Standard"], ["Valore merce dichiarato", order.parcel_value_cents == null ? "Non dichiarato" : money(order.parcel_value_cents)], ...(order.recipient_charge ? [["Pagamento merce", order.recipient_charge.goods_payment === "cod" ? `Paga il destinatario alla consegna${order.recipient_charge.cod_confirmed ? "" : " (da confermare)"}` : "Merce già pagata"], ["Spedizione pagata da", order.recipient_charge.shipping_payer === "recipient" ? "Destinatario" : "Mittente"], ["Da riscuotere alla consegna", order.recipient_charge.goods_payment === "prepaid" ? "Già pagato" : order.recipient_charge.total_cents == null ? "Da confermare" : money(order.recipient_charge.total_cents)]] : []), ["Arrivo stimato", order.estimated_at ? date(order.estimated_at, true) : null], ["Consegnata il", order.delivered_at ? date(order.delivered_at, true) : null]]} />
              {/* Alla consegna la chat si chiude: resta solo da rileggere, e solo se è stato scritto qualcosa. */}
              {!order.messages_closed ? <IconButton action="message" icon="chat-dots" label="Contatta il rider" to={`/messages/${order.slug}`} />
                : order.messages_count > 0 && <IconButton action="message" icon="chat-left-text" label="Rileggi la conversazione" to={`/messages/${order.slug}`} />}
            </section>
            {order.customer_notes && (
              <section className="panel notes">
                <h3>Le tue istruzioni</h3>
                <p>{order.customer_notes}</p>
              </section>
            )}
          </aside>
        </div>
      )}
      {order.packages?.length > 0 && <section className="panel"><h2>I tuoi pacchi</h2>{order.packages.map((item, index) => <p key={index}><strong>Pacco {index + 1}</strong> · {item.weight_kg} kg · {item.length_cm} × {item.width_cm} × {item.height_cm} cm</p>)}</section>}
      <ShippingPrice order={order} reload={reload}/>
      {!order.messages_closed || order.messages_count > 0 ? <MessageThread slug={order.slug} />
        : messages && <section className="panel"><Empty icon="lock" title="Conversazione non disponibile" text="La spedizione è stata consegnata senza messaggi: non è più possibile avviare una conversazione." /></section>}
    </>
  );
}
export default function OrderDetailPage({ pickups = false, messages = false }) {
  const { slug } = useParams();
  const resource = useApi(getOrder, { slug }, true);
  return (
    <State resource={resource} notFound>
      {(data) => (
        <Detail
          key={slug}
          order={data.data}
          reload={resource.reload}
          pickups={pickups}
          messages={messages}
        />
      )}
    </State>
  );
}
