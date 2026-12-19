import MetricTile from "../components/MetricTile";
import DataPanel from "../components/DataPanel";
import { Link, useSearchParams } from "react-router";
import { request, query } from "../api/client";
import { useApi } from "../hooks/useApi";
import { Header, State, Empty, Pagination } from "../components/UI";
import { date, money } from "../utils/format";

const loadGoods = params => request(`/goods-payments${query(params)}`);
const tones = { to_settle: "orange", partially_settled: "orange", awaiting_registration: "blue", awaiting_delivery: "blue", settled: "green", advance_open: "green", advance_recovered: "green" };

/** Pagamenti merce: quanto EA-Express ti deve ancora per le spedizioni pagate dal destinatario alla consegna, e perché. */
export default function GoodsPaymentsPage() {
  const [params, setParams] = useSearchParams();
  const resource = useApi(loadGoods, { page: params.get("page") || 1 }, false, 30000);
  return <>
    <Header title="Pagamenti merce" description="Le spedizioni pagate dal destinatario alla consegna: quanto devi ancora ricevere da EA-Express e a che punto è ogni pagamento." />
    <State resource={resource}>{data => <>
      <section className="pending-metrics" aria-label="Somme da ricevere">
        <MetricTile label="Da ricevere: già pagato dal destinatario" value={money(data.totals.to_settle)} icon="arrow-down-left" note="EA-Express te lo deve restituire" tone="attention" />
        <MetricTile label="In attesa della consegna" value={money(data.totals.awaiting)} icon="hourglass-split" note="Lo riceverai dopo la consegna e il pagamento" />
      </section>
      {data.data.length ? <div className="entity-card-list">{data.data.map(row => <DataPanel key={row.slug} title={row.recipient_name} description={row.reference} className="goods-payment-panel" actions={<span className={`status ${tones[row.state] || "blue"}`}>{row.state_label}</span>} footer={<Link className="button secondary" to={`/shipments/${row.slug}`}>Apri spedizione →</Link>}>
        <p className="goods-payment-reason">{row.reason}</p>
        <dl className="facts">
          <div><dt>Valore della merce</dt><dd>{money(row.goods_cents)}</dd></div>
          {!row.paid_at_pickup && <div><dt>Devi ancora ricevere</dt><dd>{money(row.due_cents)}</dd></div>}
          {row.returned_cents > 0 && <div><dt>Già ricevuto</dt><dd>{money(row.returned_cents)}</dd></div>}
          <div><dt>Consegnato</dt><dd>{row.delivered_at ? date(row.delivered_at, true) : "Non ancora"}</dd></div>
          {!row.paid_at_pickup && <div><dt>Pagamento del destinatario</dt><dd>{row.collected ? "Ricevuto da EA-Express" : "Non ancora"}</dd></div>}
          {row.settled_at && <div><dt>Pagato il</dt><dd>{date(row.settled_at, true)}</dd></div>}
        </dl>
      </DataPanel>)}</div> : <Empty title="Nessun pagamento merce" text="Qui compariranno le spedizioni pagate dal destinatario alla consegna." icon="bag-check" />}
      <Pagination meta={data.meta} onPage={page => setParams({ page })} />
    </>}</State>
  </>;
}
