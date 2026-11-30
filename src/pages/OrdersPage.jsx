import DataPanel from "../components/DataPanel";
import FilterToolbar from "../components/FilterToolbar";
import IconButton from "../components/IconButton";
import { useState } from "react";
import { useSearchParams } from "react-router";
import LabelSelectionModal from "../components/LabelSelectionModal";
import { listOrders } from "../api/shipments";
import { useApi } from "../hooks/useApi";
import {
  Header,
  State,
  OrderList,
  Pagination,
  Field,
} from "../components/UI";
import { statuses } from "../utils/format";
// Lo Storico raccoglie le richieste concluse; Spedizioni e Ritiri solo quelle ancora in lavorazione.
const closedStatuses = ["delivered", "cancelled", "rejected"];
export default function OrdersPage({ pickups = false, history = false }) {
  const [printMessage, setPrintMessage] = useState("");
  const [printing, setPrinting] = useState(false);
  const [params, setParams] = useSearchParams();
  const values = Object.fromEntries([...params].filter(([key]) => ["q","status","from","to","shipping_type","page"].includes(key)));
  const section = pickups ? { kind: "pickup" } : { section: history ? "history" : "active" };
  const resource = useApi(listOrders, { ...values, ...section }, true);
  const printable = resource.data?.data?.filter(order => order.can_print !== false && order.parcel_count > 0) || [];
  function changeFilters(next) { setPrinting(false); setParams(next); }
  const base = pickups ? "/pickups" : "/shipments";
  const statusOptions = Object.entries(statuses).filter(([key]) => history ? closedStatuses.includes(key) : !closedStatuses.includes(key));
  return (
    <>
      <Header
        title={pickups ? "Ritiri" : history ? "Storico ordini" : "Le tue spedizioni"}
        description={pickups ? "Organizza i ritiri ancora da effettuare." : history ? "Spedizioni consegnate, annullate o rifiutate, sempre consultabili." : "Le richieste in corso, dal tuo negozio a destinazione."}
      >
        <IconButton action="print-multiple" label="Stampa etichette" aria-disabled={!printable.length} onClick={() => { if (!printable.length) { setPrintMessage("Al momento non ci sono ordini da stampare"); return; } setPrinting(true); setPrintMessage(""); }} />
        <IconButton action="add" to={pickups ? "/pickups/new" : "/shipments/new"} label={pickups ? "Programma ritiro" : "Nuova spedizione"} />
      </Header>
      {printMessage && <p className="muted small" role="status">{printMessage}</p>}
      {printing && <LabelSelectionModal open onClose={() => setPrinting(false)} printable={printable} filters={{...values, ...section}} />}
      <DataPanel title={pickups ? "Ritiri programmati" : history ? "Archivio spedizioni" : "Spedizioni in corso"} description={history ? "Esito, percorso e data di ritiro di ogni richiesta conclusa." : "Stato, percorso e fascia di ritiro per ogni richiesta."} className="orders-register data-panel--flush" count={resource.data?.meta?.total}>
        <FilterToolbar key={params.toString()} count={Object.entries(values).filter(([key,value]) => key !== 'page' && key !== 'q' && value).length}
          onApply={changeFilters} onReset={() => changeFilters({})}
          search={<Field label="Cerca" name="q" placeholder="Cerca ordine, destinatario o città…" defaultValue={values.q || ""} maxLength={100} />}
          primary={<Field label="Stato"><select name="status" defaultValue={values.status || ""}><option value="">Tutti gli stati</option>{statusOptions.map(([key,label]) => <option key={key} value={key}>{label}</option>)}</select></Field>}
          secondary={<>
            <Field label="Ritiro dal" name="from" type="date" defaultValue={values.from || ""}/>
            <Field label="Al" name="to" type="date" defaultValue={values.to || ""}/>
            <Field label="Servizio"><select name="shipping_type" defaultValue={values.shipping_type || ""}><option value="">Tutti</option><option value="regional">Regionali</option><option value="external">Fuori regione</option></select></Field>
          </>}/>
        <State resource={resource}>
          {(data) => (
            <>
              <OrderList orders={data.data} base={base}
                empty={history && !Object.entries(values).some(([key, value]) => key !== "page" && value) ? { title: "Lo storico è ancora vuoto.", text: "Le spedizioni consegnate, annullate o rifiutate compariranno qui.", icon: "clock-history" } : undefined}
                firstRun={!pickups && !history && !Object.entries(values).some(([key, value]) => key !== "page" && value) && { title: "Nessuna spedizione in corso", text: "Prenota un ritiro: appena lo confermiamo, qui potrai seguirlo tappa per tappa. Le spedizioni concluse restano nello Storico ordini.", action: "Prenota un ritiro" }} />
              <Pagination
                meta={data.meta}
                onPage={(page) => changeFilters({ ...values, page })}
              />
            </>
          )}
        </State>
      </DataPanel>
    </>
  );
}
