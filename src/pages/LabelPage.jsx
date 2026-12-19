import { BrandLogo } from "../components/Brand";
import IconButton from "../components/IconButton";
import { contentLabel } from "../utils/order-content";
import { useState } from 'react';
import { useParams } from 'react-router';
import { getLabels } from '../api/shipments';
import { useApi } from '../hooks/useApi';
import { Header, State, Field, Empty } from '../components/UI';
import { date, money } from '../utils/format';
/** Importo da riscuotere calcolato dal server: per i nuovi ordini sostituisce il vecchio «Totale finale». */
function ChargeTotal({ charge }) {
  if (charge.goods_payment === 'prepaid') {
    return <section className="label-total label-paid"><small>PAGAMENTO ALLA CONSEGNA</small><strong>GIÀ PAGATO</strong><span>Non riscuotere denaro dal destinatario</span></section>;
  }
  return <section className="label-total"><small>DA RISCUOTERE ALLA CONSEGNA</small><strong>{charge.total_cents == null ? 'Da confermare' : money(charge.total_cents)}</strong><span>Merce {money(charge.goods_cents)} + spedizione {charge.tariff_cents == null ? 'da confermare' : money(charge.tariff_cents)}</span></section>;
}

export function Label({ order, showTools = true }) {
  const [format, setFormat] = useState('a6');
  return <>
    {showTools && <div className="print-toolbar">
      <Header title="Documento di spedizione" description="Etichetta da applicare al pacco o ricevuta completa da conservare. La stampa include soltanto il documento." backTo={`/shipments/${order.slug}`} backLabel="Torna alla spedizione" toolbar={<IconButton action="print" label={format === 'a6' ? 'Stampa etichetta' : 'Stampa ricevuta'} onClick={() => window.print()} />} />
      <div className="form-grid">
        <Field label="Documento"><select value={format} onChange={event => setFormat(event.target.value)}><option value="a6">Etichetta pacco · A6</option><option value="a4">Ricevuta completa · A4</option></select></Field>

      </div>
      <p className="muted small">Per un foglio pulito disattiva le intestazioni e i piè di pagina aggiunti dal browser.</p>
    </div>}
    <article className={`parcel-label document-${format}`}>
      <header className="logistic-header"><div><BrandLogo className="ea-logo--paper" /><small>{format === 'a6' ? 'ETICHETTA DI SPEDIZIONE' : 'RICEVUTA DI SPEDIZIONE'}</small></div><b>COLLI<br/>{order.parcel_count}</b></header>
      <div className="label-reference"><small>CODICE SPEDIZIONE</small><strong>{order.reference}</strong></div>
      <section className="label-sender"><small>MITTENTE / RITIRARE DA</small><dl className="label-address"><div className="label-person"><dt>Nome mittente:</dt><dd>{order.store_name}</dd></div><div className="label-route"><dt>Indirizzo di ritiro:</dt><dd>{order.pickup_address} {order.pickup_street_number}</dd></div><div className="label-route"><dt>Città di ritiro:</dt><dd>{order.pickup_postal_code} {order.pickup_city}</dd></div></dl></section>
      <section className="label-destination"><small>DESTINATARIO / CONSEGNARE A</small><dl className="label-address"><div className="label-person"><dt>Nome destinatario:</dt><dd>{order.recipient_name}</dd></div><div className="label-route"><dt>Indirizzo di consegna:</dt><dd>{order.delivery_address} {order.delivery_street_number}</dd></div><div className="label-route"><dt>Comune di consegna:</dt><dd>{order.delivery_city}</dd></div><div><dt>CAP:</dt><dd>{order.delivery_postal_code || "Non indicato"}</dd></div><div><dt>Numero di cellulare:</dt><dd>{order.recipient_phone}</dd></div>{order.delivery_province && <div><dt>Provincia:</dt><dd>{order.delivery_province}</dd></div>}{order.delivery_region && <div><dt>Regione:</dt><dd>{order.delivery_region}</dd></div>}</dl></section>
      <section className="label-facts"><div><small>RITIRO PROGRAMMATO</small><strong>{date(order.pickup_date)}</strong><span>Orario: {order.pickup_from} – {order.pickup_to}</span></div><div><small>CARATTERISTICHE</small><strong>{order.package_type==='fragile'?'FRAGILE':order.package_type==='other'?order.package_description:'Standard'}</strong></div></section>
      {format === 'a4' && <section className="receipt-details"><h3>Informazioni di consegna</h3><dl><div><dt>Stato al momento della stampa</dt><dd>{order.status_label}</dd></div><div><dt>Rider</dt><dd>{order.rider?.name || 'Da assegnare'}</dd></div><div><dt>Contenuto</dt><dd>{contentLabel(order)}</dd></div><div><dt>Valore merce dichiarato</dt><dd>{order.parcel_value_cents == null ? 'Non dichiarato' : money(order.parcel_value_cents)}</dd></div><div><dt>Costo spedizione</dt><dd>{order.price_cents == null ? 'Tariffa da verificare' : money(order.price_cents)}</dd></div>{order.recipient_charge && <><div><dt>Pagamento merce</dt><dd>{order.recipient_charge.goods_payment === 'cod' ? 'Paga il destinatario alla consegna' : 'Merce già pagata'}</dd></div><div><dt>Spedizione pagata da</dt><dd>{order.recipient_charge.shipping_payer === 'recipient' ? 'Destinatario' : 'Mittente'}</dd></div></>}</dl>{order.customer_notes && <div className="receipt-instructions"><h3>Istruzioni per il rider</h3><p>{order.customer_notes}</p></div>}</section>}
      <section className="label-service"><dl className="label-address"><div><dt>Contenuto:</dt><dd>{contentLabel(order)}</dd></div><div><dt>Servizio:</dt><dd>{order.shipping_type === 'external' ? 'Fuori regione' : 'Regionale'}</dd></div><div><dt>Rete:</dt><dd>EA-Express</dd></div>{order.carrier_tracking && <div><dt>Tracking spedizione:</dt><dd>{order.carrier_tracking}</dd></div>}</dl></section>
      {order.recipient_charge ? <ChargeTotal charge={order.recipient_charge} /> : <section className="label-total"><small>TOTALE FINALE · SPEDIZIONE INCLUSA</small><strong>{order.total_cents == null ? "Da confermare" : money(order.total_cents)}</strong></section>}
      <footer>Conservare il codice per identificare la spedizione.{format === 'a4' && ' Documento operativo non fiscale.'}</footer>
    </article>
  </>;
}
export default function LabelPage() {
  const { slug } = useParams();
  const resource = useApi(getLabels, { ids: [slug] });
  return <State resource={resource} notFound>{data => data.data?.length ? <Label order={data.data[0]} /> : <Empty>Al momento non ci sono ordini da stampare</Empty>}</State>;
}
